"""Demo recorder (O06): plays a scenario against a running backend and saves
the real answers for the « replay » mode of the Next.js relay.

Usage (from the repository root, backend already started):

    uv run --project backend hal-record --medias <folder of the audio notes>

Each step of backend/config/demo-scenario.json becomes
frontend/lib/api/replay/<nom>.json (status and body of the real answer), and
frontend/lib/api/replay/index.json maps (method, path, normalized query and
body) to that file. The relay (frontend/app/api/_lib/relay.ts) reads them when
ECHO_MODE=replay, or when ECHO_MODE=auto and the backend does not answer.

Nothing is written if a step fails: the previous recording stays intact.
"""

from __future__ import annotations

import argparse
import json
import mimetypes
import re
import sys
import unicodedata
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import datetime
from functools import partial
from pathlib import Path
from typing import Any
from urllib.parse import parse_qsl, urlsplit
from zoneinfo import ZoneInfo

from hal.config import BACKEND_DIR

DEFAULT_SCENARIO = BACKEND_DIR / "config" / "demo-scenario.json"
DEFAULT_OUTPUT = BACKEND_DIR.parent / "frontend" / "lib" / "api" / "replay"
DEFAULT_BACKEND = "http://127.0.0.1:8000"
INDEX_FILE = "index.json"
ACCOUNTS_FILE = "comptes.json"
# Clear passwords of the demo accounts: Oscar's untracked file, never in Git.
DEFAULT_PASSWORDS = BACKEND_DIR.parent / ".vca-tmp" / "comptes-demo.json"
INDEX_VERSION = 1
# Whisper + Ministral on a laptop can take a while on the first call.
STEP_TIMEOUT_SECONDS = 300.0

NAME_PATTERN = re.compile(r"^[a-z0-9][a-z0-9-]*$")
PLACEHOLDER = re.compile(r"\{([^{}]+)\}")
# Path segments that are generated ids: sig_3f9a1c2b7d4e, prop_375196cd3d1c.
# O32: Formation source ids too (vid_michel_portes, doc_3f9a1c2b7d4e, ret_6aa6a21362d1).
# re.ASCII keeps \w to [A-Za-z0-9_], the same as \w in replay.ts (no accented letters).
ID_SEGMENT = re.compile(r"^(sig|prop|vid|aud|doc|ret)_\w+$", re.ASCII)
METHODS = {"GET", "POST", "PATCH"}


class ScenarioError(Exception):
    """The scenario file is malformed, or a reference cannot be resolved."""


# --- Normalization, shared with frontend/app/api/_lib/replay.ts -------------


def normalize(value: Any) -> Any:
    """Makes two requests that mean the same thing compare equal.

    Strings: Unicode NFC, lower case, spaces collapsed, trailing « ?!. » and
    spaces dropped. Objects and lists are normalized recursively. The relay
    applies the exact same rules (replay.ts, normalize()).
    """

    if isinstance(value, str):
        text = unicodedata.normalize("NFC", value).lower()
        text = re.sub(r"\s+", " ", text).strip()
        return text.rstrip(" ?!.")
    if isinstance(value, dict):
        return {str(key): normalize(item) for key, item in value.items()}
    if isinstance(value, list):
        return [normalize(item) for item in value]
    return value


def route_pattern(path: str) -> str:
    """/signalements/sig_3f9a1c2b7d4e -> /signalements/[id] (same rule in replay.ts)."""

    return "/".join("[id]" if ID_SEGMENT.match(segment) else segment for segment in path.split("/"))


# --- Scenario ---------------------------------------------------------------


@dataclass
class Step:
    nom: str
    methode: str
    route: str
    corps: Any = None
    audio: str | None = None
    champs: dict[str, str] = field(default_factory=dict)
    repli: bool = False
    indexer: bool = True
    ministral: bool = False
    note: str = ""
    # O15: the step runs signed in with this demo account (password from
    # --mots-de-passe, never in Git). Its level goes into the index.
    compte: str | None = None
    # O32: a written source sent as the multipart field « fichier » (file in --medias).
    fichier: str | None = None

    @property
    def upload(self) -> tuple[str, str] | None:
        """(multipart field, file name in --medias) of a voice note or a source, else None."""

        if self.audio is not None:
            return "audio", self.audio
        if self.fichier is not None:
            return "fichier", self.fichier
        return None


def load_scenario(path: Path) -> list[Step]:
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ScenarioError(f"Scénario illisible : {path} ({exc})") from exc
    steps_raw = raw.get("etapes") if isinstance(raw, dict) else None
    if not isinstance(steps_raw, list) or not steps_raw:
        raise ScenarioError("Le scénario doit avoir une liste « etapes » non vide.")

    steps: list[Step] = []
    seen: set[str] = set()
    for position, item in enumerate(steps_raw, start=1):
        step = _step(position, item, seen)
        seen.add(step.nom)
        steps.append(step)
    return steps


def _step(position: int, item: Any, seen: set[str]) -> Step:
    """One step of the scenario, checked (R02: split out of load_scenario)."""

    if not isinstance(item, dict):
        raise ScenarioError(f"Étape {position} : un objet est attendu.")
    nom = item.get("nom", "")
    if not isinstance(nom, str) or not NAME_PATTERN.match(nom) or nom == "index":
        raise ScenarioError(f"Étape {position} : « nom » en minuscules, chiffres et tirets (reçu : {nom!r}).")
    if nom in seen:
        raise ScenarioError(f"Étape {position} : le nom « {nom} » est déjà pris.")
    methode = str(item.get("methode", "")).upper()
    if methode not in METHODS:
        raise ScenarioError(f"Étape « {nom} » : méthode {methode!r} hors liste {sorted(METHODS)}.")
    route = item.get("route", "")
    if not isinstance(route, str) or not route.startswith("/"):
        raise ScenarioError(f"Étape « {nom} » : « route » commence par / (chemin du backend, sans /api).")
    audio = item.get("audio")
    fichier = item.get("fichier")
    if sum(value is not None for value in (audio, fichier, item.get("corps"))) > 1:
        raise ScenarioError(f"Étape « {nom} » : « audio », « fichier » ou « corps », pas les deux.")
    return Step(
        nom=nom,
        methode=methode,
        route=route,
        corps=item.get("corps"),
        audio=audio,
        champs={str(k): str(v) for k, v in (item.get("champs") or {}).items()},
        repli=bool(item.get("repli", False)),
        indexer=bool(item.get("indexer", True)),
        ministral=bool(item.get("ministral", False)),
        note=str(item.get("note", "")),
        compte=str(item["compte"]) if item.get("compte") else None,
        fichier=str(fichier) if fichier is not None else None,
    )


def lookup(results: dict[str, Any], reference: str) -> Any:
    """« transcrire-lena.fiche.id » -> results["transcrire-lena"]["fiche"]["id"]."""

    name, _, rest = reference.partition(".")
    if name not in results:
        raise ScenarioError(f"Référence « {reference} » : l'étape « {name} » n'a pas encore tourné.")
    value: Any = results[name]
    for part in rest.split(".") if rest else []:
        if isinstance(value, list) and part.isdigit() and int(part) < len(value):
            value = value[int(part)]
        elif isinstance(value, dict) and part in value:
            value = value[part]
        else:
            raise ScenarioError(f"Référence « {reference} » : « {part} » absent de la réponse.")
    return value


def resolve(value: Any, results: dict[str, Any], today: str) -> Any:
    """Fills the placeholders of a step from the answers already recorded.

    - "{today}" : the local date (Europe/Paris), e.g. 2026-12-05.
    - "{etape.champ.sous_champ}" in a string : that value of an earlier answer.
    - {"$ref": "etape.champ", "$defaut": {...}} : the whole value; "$defaut"
      fills the fields that came back empty (a draft card the agent completes).
    """

    if isinstance(value, str):
        return PLACEHOLDER.sub(lambda match: _placeholder(match.group(1), results, today), value)
    if isinstance(value, dict) and "$ref" in value:
        return _reference(value, results, today)
    if isinstance(value, dict):
        return {key: resolve(item, results, today) for key, item in value.items()}
    if isinstance(value, list):
        return [resolve(item, results, today) for item in value]
    return value


def _placeholder(key: str, results: dict[str, Any], today: str) -> str:
    """The text of « {key} » in a string (R02: split out of resolve)."""

    if key == "today":
        return today
    found = lookup(results, key)
    if isinstance(found, (dict, list)):
        raise ScenarioError(f"« {{{key}}} » vaut un objet : utilise {{\"$ref\": \"{key}\"}}.")
    return "" if found is None else str(found)


def _reference(value: dict[str, Any], results: dict[str, Any], today: str) -> Any:
    """A copy of the value named by « $ref », its empty fields filled from « $defaut »."""

    found = lookup(results, str(value["$ref"]))
    found = json.loads(json.dumps(found))  # copy
    defaults = resolve(value.get("$defaut") or {}, results, today)
    if isinstance(found, dict):
        for key, default in defaults.items():
            if found.get(key) in (None, ""):
                found[key] = default
    return found


# --- Playing ----------------------------------------------------------------


@dataclass
class Recorded:
    step: Step
    path: str
    query: dict[str, str]
    sent: Any
    status: int
    body: Any
    niveau: int = 1  # level of the account the step ran with (O15); 1 without account



def play(
    steps: list[Step],
    client: Any,
    *,
    medias: Path | None,
    today: str,
    log: Callable[[str], None] = print,
    results: dict[str, Any] | None = None,
    passwords: dict[str, str] | None = None,
) -> list[Recorded]:
    """Plays the steps in order on an httpx-like client. Stops at the first failure.

    `results` : answers already recorded, by step name (for --only, so that a
    replayed step can still use « {etape.champ} »).
    """

    results = dict(results or {})
    recorded: list[Recorded] = []
    for position, step in enumerate(steps, start=1):
        target = resolve(step.route, results, today)
        split = urlsplit(target)
        path = split.path
        query = dict(parse_qsl(split.query, keep_blank_values=True))
        log(f"{position:>2}/{len(steps)} {step.methode} {target}" + (" (Ministral)" if step.ministral else ""))
        niveau = sign_in(client, step, passwords or {}, log)
        response, sent = _send(step, client, path, query, medias, results, today)
        body = _json_body(response)
        if step.compte:
            client.post("/auth/deconnexion")
            client.cookies.clear()
        recorded.append(
            Recorded(step=step, path=path, query=query, sent=sent, status=response.status_code, body=body, niveau=niveau)
        )
        if not 200 <= response.status_code < 300:
            raise StepFailed(step, response.status_code, body)
        results[step.nom] = body
    return recorded


def _send(
    step: Step, client: Any, path: str, query: dict[str, str], medias: Path | None, results: dict[str, Any], today: str
) -> tuple[Any, Any]:
    """Sends one step: its voice note or source file, or its JSON body (R02: split out of play). Returns (response, sent)."""

    if step.upload is not None:
        return _send_upload(step, client, path, query, medias, partial(resolve, step.champs, results, today))
    sent = resolve(step.corps, results, today)
    response = client.request(
        step.methode,
        path,
        params=query or None,
        json=sent if sent is not None else None,
    )
    return response, sent


def _send_upload(
    step: Step, client: Any, path: str, query: dict[str, str], medias: Path | None, resolve_fields: Callable[[], Any]
) -> tuple[Any, Any]:
    """Sends a step's voice note (O06) or written source (O32) with its form fields (R02: split out of play)."""

    field_name, file_name = step.upload or ("audio", "")
    if medias is None:
        raise ScenarioError(f"Étape « {step.nom} » : fichier « {field_name} », ajoute --medias <dossier>.")
    file_path = (medias / file_name).expanduser()
    if not file_path.is_file():
        raise ScenarioError(f"Étape « {step.nom} » : fichier absent : {file_path}")
    mime = mimetypes.guess_type(file_path.name)[0] or "application/octet-stream"
    fields = resolve_fields()
    with file_path.open("rb") as handle:
        response = client.request(
            step.methode,
            path,
            params=query or None,
            data=fields,
            files={field_name: (file_path.name, handle, mime)},
        )
    return response, {field_name: file_name, **fields}


def _json_body(response: Any) -> Any:
    """The JSON answer, or its text when it is not JSON."""

    try:
        return response.json()
    except ValueError:
        return {"texte": response.text}


def sign_in(client: Any, step: Step, passwords: dict[str, str], log: Callable[[str], None]) -> int:
    """O15: signs in with the step's account. Returns the level the answer is recorded for."""

    client.cookies.clear()
    if not step.compte:
        return 1
    if step.compte not in passwords:
        raise ScenarioError(f"Étape « {step.nom} » : mot de passe de « {step.compte} » absent (--mots-de-passe).")
    response = client.post("/auth/connexion", json={"identifiant": step.compte, "mot_de_passe": passwords[step.compte]})
    if response.status_code != 200:
        raise StepFailed(step, response.status_code, response.json())
    session = response.json()
    log(f"      connecté : {step.compte} (niveau {session['niveau']}{', voit tout' if session['voit_tout'] else ''})")
    return int(session["niveau"])


class StepFailed(Exception):
    def __init__(self, step: Step, status: int, body: Any) -> None:
        super().__init__(f"Étape « {step.nom} » : statut {status} : {json.dumps(body, ensure_ascii=False)[:400]}")
        self.step = step
        self.status = status
        self.body = body


# --- Writing ----------------------------------------------------------------


def index_entry(item: Recorded) -> dict[str, Any]:
    step = item.step
    # A multipart step (voice note, or O32 written source) never matches by content:
    # any multipart request of that route gets the recorded one (« audio » in the index).
    upload = step.upload
    is_audio = upload is not None
    return {
        "nom": step.nom,
        "methode": step.methode,
        "chemin": item.path,
        "route": route_pattern(item.path),
        "requete": normalize(item.query),
        "corps": None if is_audio else normalize(item.sent),
        "champs": normalize({k: v for k, v in item.sent.items() if k != upload[0]}) if upload else None,
        "audio": is_audio,
        "repli": step.repli,
        "fichier": f"{step.nom}.json",
        "statut": item.status,
        # O15: the replay gives this answer only to a reader of this level or more.
        "niveau": item.niveau,
    }


def match_key(entry: dict[str, Any]) -> str:
    return json.dumps(
        [entry["methode"], entry["chemin"], entry["requete"], entry["corps"], entry["audio"], entry.get("niveau", 1)],
        sort_keys=True,
        ensure_ascii=False,
    )


def build_index(recorded: list[Recorded], *, backend: str, scenario: str, now: str) -> tuple[dict[str, Any], list[str]]:
    """Index of the indexed steps. Two steps with the same key: the first wins."""

    entries: list[dict[str, Any]] = []
    warnings: list[str] = []
    seen: dict[str, str] = {}
    for item in recorded:
        if not item.step.indexer:
            continue
        entry = index_entry(item)
        key = match_key(entry)
        if key in seen:
            warnings.append(f"« {item.step.nom} » a la même requête que « {seen[key]} » : seule la première est rejouée.")
            continue
        seen[key] = item.step.nom
        entries.append(entry)
    index = {
        "version": INDEX_VERSION,
        "enregistre_le": now,
        "backend": backend,
        "scenario": scenario,
        "entrees": entries,
    }
    return index, warnings


def load_recorded_answers(output: Path) -> dict[str, Any]:
    """The answers of an existing recording, by step name (for --only)."""

    answers: dict[str, Any] = {}
    for path in output.glob("*.json"):
        if path.name == INDEX_FILE:
            continue
        try:
            record = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        if isinstance(record, dict) and "nom" in record and "reponse" in record:
            answers[str(record["nom"])] = record["reponse"]
    return answers


def update_recording(output: Path, recorded: list[Recorded], *, now: str) -> list[Path]:
    """--only : rewrites the files of the replayed steps and their index entries.

    Every other file and index entry stays as it was. An indexed step keeps
    its place in the index (same request, new answer); a step new to the
    scenario is added at the end (O14).
    """

    index_path = output / INDEX_FILE
    try:
        index = json.loads(index_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ScenarioError(f"--only : enregistrement complet absent ou illisible dans {output} ({exc}).") from exc
    entries = index.get("entrees", [])
    written: list[Path] = []
    for item in recorded:
        if item.step.indexer:
            entry = index_entry(item)
            positions = [i for i, old in enumerate(entries) if old.get("nom") == item.step.nom]
            if positions:
                entries[positions[0]] = entry
            else:
                # A step new to the scenario (O14, O15) joins the index.
                entries.append(entry)
        written.extend(write_records(output, [item]))
    index["entrees"] = entries
    index["reenregistre_le"] = now
    index["reenregistre"] = sorted({*index.get("reenregistre", []), *(item.step.nom for item in recorded)})
    index_path.write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    written.append(index_path)
    return written


def write_records(output: Path, recorded: list[Recorded]) -> list[Path]:
    output.mkdir(parents=True, exist_ok=True)
    written: list[Path] = []
    for item in recorded:
        record = {
            "nom": item.step.nom,
            "methode": item.step.methode,
            "chemin": item.path,
            "requete": item.query,
            "envoye": item.sent,
            "statut": item.status,
            "reponse": item.body,
        }
        if item.step.note:
            record["note"] = item.step.note
        target = output / f"{item.step.nom}.json"
        target.write_text(json.dumps(record, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        written.append(target)
    return written


def write_accounts(output: Path, accounts_path: Path) -> Path | None:
    """O15: copies the demo accounts (hashes, never passwords) for the sign-in of the replay mode."""

    if not accounts_path.is_file():
        return None
    raw = json.loads(accounts_path.read_text(encoding="utf-8"))
    public = {
        "_note": "Copie de backend/config/comptes.json écrite par hal-record (O15) : connexion du mode rejoué, sans serveur Python. Hashes scrypt seulement.",
        "comptes": [
            {key: item[key] for key in ("identifiant", "nom", "role", "niveau", "hash")} for item in raw.get("comptes", [])
        ],
    }
    target = output / ACCOUNTS_FILE
    target.write_text(json.dumps(public, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return target


def write_recording(output: Path, recorded: list[Recorded], index: dict[str, Any]) -> list[Path]:
    """Writes one file per step and the index. Old step files that are gone are removed."""

    written = write_records(output, recorded)
    index_path = output / INDEX_FILE
    index_path.write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    written.append(index_path)
    keep = {path.name for path in written}
    for stale in output.glob("*.json"):
        if stale.name not in keep:
            stale.unlink()
    return written


# --- Command ----------------------------------------------------------------


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="hal-record",
        description="Joue le scénario de démo sur le backend lancé et enregistre ses vraies réponses pour le mode rejoué.",
    )
    parser.add_argument("--scenario", type=Path, default=DEFAULT_SCENARIO, help="scénario JSON (défaut : backend/config/demo-scenario.json)")
    parser.add_argument("--backend", default=DEFAULT_BACKEND, help=f"adresse du backend lancé (défaut : {DEFAULT_BACKEND})")
    parser.add_argument("--medias", type=Path, help="dossier des notes audio citées par le scénario")
    parser.add_argument("--sortie", type=Path, default=DEFAULT_OUTPUT, help="dossier des réponses (défaut : frontend/lib/api/replay)")
    parser.add_argument("--timezone", default="Europe/Paris", help="fuseau de {today}")
    parser.add_argument(
        "--only",
        action="append",
        metavar="ETAPE",
        help="rejoue seulement cette étape (répétable) sur la base existante ; les autres fichiers ne bougent pas",
    )
    parser.add_argument(
        "--mots-de-passe",
        type=Path,
        default=DEFAULT_PASSWORDS,
        help="JSON {identifiant: mot de passe} des comptes de démo, hors Git (défaut : .vca-tmp/comptes-demo.json)",
    )
    args = parser.parse_args(argv)

    import httpx

    from hal.config import get_settings

    passwords: dict[str, str] = {}
    if args.mots_de_passe.is_file():
        passwords = json.loads(args.mots_de_passe.read_text(encoding="utf-8"))

    try:
        steps, previous = _steps_to_play(args.scenario, args.only, args.sortie)
    except ScenarioError as exc:
        print(f"Erreur : {exc}", file=sys.stderr)
        return 1

    now = datetime.now(ZoneInfo(args.timezone))
    today = now.date().isoformat()
    backend = args.backend.rstrip("/")
    ministral = sum(1 for step in steps if step.ministral)
    print(f"Scénario : {args.scenario} ({len(steps)} étapes, {ministral} appels Ministral prévus)")
    print(f"Backend : {backend} · sortie : {args.sortie}")

    # O10: a server started with HAL_RELAY_KEY answers only with the key.
    from hal.relay_guard import RELAY_KEY_HEADER

    relay_key = get_settings().relay_key.get_secret_value()
    headers = {RELAY_KEY_HEADER: relay_key} if relay_key else {}
    with httpx.Client(base_url=backend, timeout=STEP_TIMEOUT_SECONDS, headers=headers) as client:
        try:
            health = client.get("/health", timeout=5)
            print(f"Santé : {health.status_code} {health.text.strip()[:200]}")
        except httpx.HTTPError as exc:
            print(f"Erreur : le backend ne répond pas sur {backend} ({exc}). Lance-le : uv run --project backend hal-serve", file=sys.stderr)
            return 1
        try:
            recorded = play(steps, client, medias=args.medias, today=today, results=previous, passwords=passwords)
        except (ScenarioError, StepFailed, httpx.HTTPError) as exc:
            print(f"Erreur : {exc}", file=sys.stderr)
            print("Rien n'est écrit : l'enregistrement précédent reste en place.", file=sys.stderr)
            return 1

    if args.only:
        try:
            written = update_recording(args.sortie, recorded, now=now.isoformat(timespec="seconds"))
        except ScenarioError as exc:
            print(f"Erreur : {exc}", file=sys.stderr)
            return 1
        write_accounts(args.sortie, get_settings().accounts_path)
        print(f"{len(written) - 1} réponse(s) réécrite(s) dans {args.sortie}, index mis à jour ; le reste ne bouge pas")
        for item in recorded:
            print(f"  {item.status} {item.step.nom}.json")
        return 0

    index, warnings = build_index(recorded, backend=backend, scenario=args.scenario.name, now=now.isoformat(timespec="seconds"))
    for warning in warnings:
        print(f"Attention : {warning}")
    written = write_recording(args.sortie, recorded, index)
    write_accounts(args.sortie, get_settings().accounts_path)
    print(f"{len(written) - 1} réponses et l'index écrits dans {args.sortie}")
    for item in recorded:
        print(_written_line(item))
    return 0


def _steps_to_play(scenario: Path, only: list[str] | None, output: Path) -> tuple[list[Step], dict[str, Any]]:
    """The scenario's steps; with --only, those steps and the answers already recorded (R02: split out of main)."""

    steps = load_scenario(scenario)
    if not only:
        return steps, {}
    unknown = sorted(set(only) - {step.nom for step in steps})
    if unknown:
        raise ScenarioError(f"--only : étape inconnue : {', '.join(unknown)}.")
    return [step for step in steps if step.nom in set(only)], load_recorded_answers(output)


def _written_line(item: Recorded) -> str:
    flags = [flag for flag, on in (("repli", item.step.repli), ("audio", item.step.audio is not None), ("non indexé", not item.step.indexer)) if on]
    return f"  {item.status} {item.step.nom}.json" + (f" ({', '.join(flags)})" if flags else "")


if __name__ == "__main__":
    raise SystemExit(main())

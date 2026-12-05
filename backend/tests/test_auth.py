"""Sign-in and access levels of the Formation base (O15).

The rule under test: a user never receives a chunk above their level, not in
the answer, not in the sources, not in the brief bridge, not in the brief
question, and not even in the excerpts sent to the model. The administrator
reads everything; without a session, level 1.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
from pathlib import Path

import pytest
from fakes import answer_only

from hal.auth.accounts import Account, AuthService, load_accounts
from hal.auth.passwords import hash_password, verify_password
from hal.auth.sessions import COOKIE_NAME, SessionCodec
from hal.config import BACKEND_DIR, Settings
from hal.formation.ingest import ingest_document
from hal.formation.store import FormationStore, MediaInfo

SUISSE = "gare-de-lyon-suisse"
CYBER_FILE = BACKEND_DIR / "demo" / "formation-cybersecurite-interne.md"
CYBER_ID = "doc_formation_cybersecurite_interne"
CYBER_QUESTION = "Que faire si un courriel me demande mon mot de passe ?"
CYBER_REPORT = "Un courriel demande le mot de passe du poste de maintenance, avec un lien à cliquer."
SECRET = b"secret-de-test-o15-32-octets-min"
PASSWORDS = {"stagiaire": "mdp-stagiaire", "technicien": "mdp-technicien", "referent": "mdp-referent", "admin": "mdp-admin"}
LEVELS = {"stagiaire": 1, "technicien": 2, "referent": 3, "admin": 3}


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    # The fake embedder is coarser than bge-m3: wider thresholds, as in test_brief.
    return Settings(
        data_dir=tmp_path / "data",
        formation_max_distance=0.8,
        formation_context_distance=0.9,
        brief_bridge_max_distance=0.8,
        brief_terrain_max_distance=0.8,
    )


@pytest.fixture
def clock():
    return {"now": 1_800_000_000.0}


@pytest.fixture
def services(services, clock):
    # Test accounts with known passwords (the demo passwords are not in Git).
    accounts = {
        name: Account(identifiant=name, nom=name.title(), role=name, niveau=LEVELS[name], password_hash=hash_password(pw))
        for name, pw in PASSWORDS.items()
    }
    services.auth = AuthService(accounts, SessionCodec(SECRET, ttl_seconds=3600, clock=lambda: clock["now"]))
    return services


@pytest.fixture
def cyber(settings, store, embedder):
    """The demo document, stored at level 3 as hal-ingest --niveau 3 does."""

    media = MediaInfo(
        media_id=CYBER_ID,
        file_name="",
        title="Formation cybersécurité interne (simulé)",
        author="Cellule sécurité (simulé)",
        media_type="document",
        niveau=3,
    )
    return ingest_document(CYBER_FILE, media, settings=settings, embedder=embedder, store=store)


def login(client, who: str, password: str | None = None):
    return client.post("/auth/connexion", json={"identifiant": who, "mot_de_passe": password or PASSWORDS[who]})


def ask(client, question: str = CYBER_QUESTION) -> dict:
    response = client.post("/formation/question", json={"question": question})
    assert response.status_code == 200, response.text
    return response.json()


def source_ids(body: dict) -> set[str]:
    return {source["id"] for source in body["sources"]}


# --- Passwords and accounts --------------------------------------------------


def test_password_hash_is_scrypt_salted_and_checked():
    first, second = hash_password("rame-63b"), hash_password("rame-63b")

    assert first.startswith("scrypt$16384$8$1$")
    assert first != second  # random salt
    assert verify_password("rame-63b", first)
    assert not verify_password("rame-63c", first)
    assert not verify_password("rame-63b", "pbkdf2$abc")
    assert not verify_password("rame-63b", "scrypt$pas$un$hash")


def test_live_field_data_requires_a_team_account(client):
    relay = {"x-forwarded-proto": "https"}
    for path in ("/brief", "/fil", "/metriques", "/formation/propositions", "/signalements/unknown/photo"):
        response = client.get(path, headers=relay)
        assert response.status_code == 401, path
        assert response.json()["error"]["code"] == "CONNEXION_REQUISE"
    assert login(client, "technicien").status_code == 200
    assert client.get("/fil", headers=relay).status_code == 200
    assert client.post("/formation/propositions/unknown/valider", headers=relay, json={}).status_code == 403
    assert login(client, "referent").status_code == 200
    assert client.post("/formation/propositions/unknown/rejeter", headers=relay, json={}).status_code == 404


@pytest.mark.parametrize("audience", ["replay", None])
def test_scene_and_legacy_sessions_cannot_authorize_live_requests(audience):
    codec = SessionCodec(SECRET, ttl_seconds=3600, clock=lambda: 1000)
    claims = {"u": "referent", "exp": 2000}
    if audience is not None:
        claims["aud"] = audience
    payload = base64.urlsafe_b64encode(json.dumps(claims).encode()).rstrip(b"=")
    signature = base64.urlsafe_b64encode(hmac.digest(SECRET, payload, hashlib.sha256)).rstrip(b"=")
    assert codec.read((payload + b"." + signature).decode()) is None
    assert codec.read(codec.create("referent")) == "referent"


def test_demo_accounts_file_has_the_four_roles_and_no_clear_password():
    raw = (BACKEND_DIR / "config" / "comptes.json").read_text(encoding="utf-8")
    accounts = load_accounts(BACKEND_DIR / "config" / "comptes.json")

    assert {a.identifiant: (a.role, a.niveau) for a in accounts.values()} == {
        "stagiaire": ("stagiaire", 1),
        "technicien": ("technicien", 2),
        "referent": ("referent", 3),
        "admin": ("admin", 3),
    }
    assert all(a.password_hash.startswith("scrypt$") for a in accounts.values())
    assert all(set(item) == {"identifiant", "nom", "role", "niveau", "hash"} for item in json.loads(raw)["comptes"])
    assert accounts["admin"].max_level is None and accounts["referent"].max_level == 3


# --- Routes /auth -------------------------------------------------------------


def test_login_sets_a_signed_httponly_samesite_cookie(client):
    response = login(client, "stagiaire")

    assert response.status_code == 200
    assert response.json() == {
        "utilisateur": {"identifiant": "stagiaire", "nom": "Stagiaire", "role": "stagiaire", "niveau": 1, "voit_tout": False},
        "niveau": 1,
        "voit_tout": False,
    }
    cookie = response.headers["set-cookie"]
    assert cookie.startswith(f"{COOKIE_NAME}=")
    assert "HttpOnly" in cookie and "SameSite=lax" in cookie and "Path=/" in cookie
    assert client.get("/auth/moi").json()["utilisateur"]["identifiant"] == "stagiaire"


def test_identifier_ignores_case_and_spaces(client):
    assert login(client, " Referent ", PASSWORDS["referent"]).json()["niveau"] == 3


def test_wrong_password_and_unknown_account_are_refused_the_same_way(client):
    wrong = login(client, "referent", "mauvais")
    unknown = login(client, "inconnu", "mauvais")

    for response in (wrong, unknown):
        assert response.status_code == 401
        assert response.json() == {"error": {"code": "IDENTIFIANTS_INVALIDES", "message": "Identifiant ou mot de passe incorrect."}}
        assert "set-cookie" not in response.headers
    assert client.get("/auth/moi").json() == {"utilisateur": None, "niveau": 1, "voit_tout": False}


def test_missing_fields_are_named(client):
    response = client.post("/auth/connexion", json={"identifiant": "referent"})

    assert response.status_code == 400
    assert response.json()["error"] == {"code": "CHAMP_MANQUANT", "message": "Champ à remplir : mot_de_passe."}


def test_forged_cookie_is_refused(client, cyber, chat):
    login(client, "stagiaire")
    genuine = client.cookies[COOKIE_NAME]
    payload, _, signature = genuine.partition(".")
    claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    claims["u"] = "admin"  # trainee tries to become admin, keeping the old signature
    altered = base64.urlsafe_b64encode(json.dumps(claims).encode()).rstrip(b"=").decode()
    forged_with_other_secret = SessionCodec(b"un-autre-secret-de-32-octets-xx", ttl_seconds=3600).create("admin")

    for token in (f"{altered}.{signature}", forged_with_other_secret, "n-importe-quoi"):
        client.cookies.clear()
        client.cookies.set(COOKIE_NAME, token)
        me = client.get("/auth/moi")
        assert me.status_code == 401
        assert me.json()["error"]["code"] == "SESSION_INVALIDE"
        assert 'hal_session=""' in me.headers["set-cookie"] and "Max-Age=0" in me.headers["set-cookie"]
        # Every other route treats it as no session: level 1, no level 3 excerpt.
        client.cookies.set(COOKIE_NAME, token)
        assert answer_only(ask(client)) == {"reponse": "Je ne sais pas.", "sources": [], "sait": False}
    assert chat.calls == []


def test_expired_cookie_is_refused(client, clock):
    login(client, "referent")
    clock["now"] += 3601

    assert client.get("/auth/moi").json()["error"]["code"] == "SESSION_INVALIDE"


def test_logout_clears_the_session(client, cyber, chat):
    login(client, "referent")
    chat.answer = "On transfère le courriel à la cellule sécurité [1]."
    assert ask(client)["sait"] is True

    response = client.post("/auth/deconnexion")

    assert response.status_code == 200
    assert response.json() == {"utilisateur": None, "niveau": 1, "voit_tout": False}
    assert "Max-Age=0" in response.headers["set-cookie"]
    assert COOKIE_NAME not in client.cookies
    assert client.get("/auth/moi").json()["utilisateur"] is None
    assert ask(client)["sait"] is False


# --- Levels in Formation ------------------------------------------------------


def test_trainee_gets_i_do_not_know_and_the_referent_a_cited_answer(client, cyber, chat):
    chat.answer = "On transfère le courriel à la cellule sécurité avant de le supprimer [1]."

    login(client, "stagiaire")
    trainee = ask(client)
    calls_after_trainee = len(chat.calls)
    login(client, "referent")
    referent = ask(client)

    assert answer_only(trainee) == {"reponse": "Je ne sais pas.", "sources": [], "sait": False}
    assert calls_after_trainee == 0  # nothing reliable at level 1: the model is not even called
    assert referent["sait"] is True
    assert referent["reponse"] == "On transfère le courriel à la cellule sécurité avant de le supprimer [1]."
    assert referent["sources"][0]["id"] == CYBER_ID
    assert referent["sources"][0]["url"] is None  # no public file for a level 3 document


@pytest.mark.parametrize(("who", "sees_level_3"), [(None, False), ("stagiaire", False), ("technicien", False), ("referent", True), ("admin", True)])
def test_every_level_sees_only_what_it_may(client, cyber, chat, who, sees_level_3):
    chat.answer = "On transfère le courriel à la cellule sécurité [1]."
    if who:
        login(client, who)

    body = ask(client)

    assert (CYBER_ID in source_ids(body)) is sees_level_3
    sent_to_model = " ".join(user for _, user in chat.calls)
    assert ("hameçonnage" in sent_to_model) is sees_level_3


def test_trainee_still_reads_level_one(client, ingested, cyber, chat):
    login(client, "stagiaire")
    chat.answer = "On contrôle la pression du circuit avant chaque départ [1]."

    body = ask(client, "Comment contrôler la pression des freins ?")

    assert source_ids(body) == {"vid_michel_portes"}


def test_filter_runs_inside_the_chroma_query(store, embedder, cyber):
    [vector] = embedder.embed([CYBER_QUESTION])

    everything = store.search(vector, 50)
    level_one = store.search(vector, 50, max_level=1)
    level_two = store.search(vector, 50, max_level=2)

    assert {hit.niveau for hit in everything} == {3}
    assert level_one == [] and level_two == []
    assert {hit.media_id for hit in store.search(vector, 50, max_level=3)} == {CYBER_ID}


def test_chunks_stored_before_o15_are_read_as_level_one(chroma, embedder):
    old = chroma.get_or_create_collection("formation", metadata={"hnsw:space": "cosine"}, embedding_function=None)
    [vector] = embedder.embed(["réarmer la porte depuis le pupitre"])
    old.upsert(
        ids=["vid_old:0000"],
        embeddings=[vector],
        documents=["réarmer la porte depuis le pupitre"],
        metadatas=[{"media_id": "vid_old", "fichier": "old.mp4", "titre": "Ancien", "auteur": "Michel",
                    "media_type": "video", "date": "", "debut": 0.0, "fin": 5.0, "index": 0, "page": 0}],
    )

    store = FormationStore(chroma)

    assert [hit.media_id for hit in store.search(vector, 4, max_level=1)] == ["vid_old"]
    assert store.search(vector, 4, max_level=1)[0].niveau == 1


def test_a_level_outside_one_to_three_is_refused(store):
    with pytest.raises(ValueError):
        store.replace_media(MediaInfo("doc_x", "", "x", "x", "document", niveau=4), [], [])


# --- Levels in the brief ------------------------------------------------------


def report(client, description: str = CYBER_REPORT) -> dict:
    response = client.post(
        "/signalements",
        json={"materiel": "Poste de maintenance", "organe": "Informatique", "heure": "2026-12-05T09:04:00+01:00",
              "lieu": "Atelier", "secteur": SUISSE, "gravite": "moyenne", "description": description, "auteur": "Léna"},
    )
    assert response.status_code == 201, response.text
    return response.json()["fiche"]


def bridge(client) -> dict | None:
    response = client.get("/brief", params={"secteur": SUISSE, "depuis": "2026-12-05T07:00:00+01:00"})
    assert response.status_code == 200, response.text
    return response.json()["problemes"][0]["pont"]


def test_brief_bridge_never_cites_a_chunk_above_the_level(client, cyber):
    report(client)

    anonymous = bridge(client)
    login(client, "stagiaire")
    trainee = bridge(client)
    login(client, "referent")
    referent = bridge(client)
    login(client, "admin")
    admin = bridge(client)

    assert anonymous is None and trainee is None
    assert referent["source"]["id"] == CYBER_ID and admin["source"]["id"] == CYBER_ID
    assert "cellule sécurité" in referent["texte"] or "hameçonnage" in referent["texte"]


def test_brief_question_never_reads_a_chunk_above_the_level(client, cyber, chat):
    report(client, "Le wifi de la gare ne marche pas sur la tablette de Léna.")
    chat.answer = "La valise de diagnostic ne se connecte jamais au wifi public de la gare [2]."
    question = {"secteur": SUISSE, "question": "La valise de diagnostic peut-elle utiliser le wifi public de la gare ?"}

    login(client, "stagiaire")
    trainee = client.post("/brief/question", json=question).json()
    trainee_prompt = chat.calls[-1][1] if chat.calls else ""
    login(client, "referent")
    referent = client.post("/brief/question", json=question).json()

    assert CYBER_ID not in source_ids(trainee)
    assert "réseau de l'atelier" not in trainee_prompt  # the level 3 excerpt never reaches the model
    assert CYBER_ID in source_ids(referent)
    assert "réseau de l'atelier" in chat.calls[-1][1]


# --- Recorder: one answer per level, for the replay mode ----------------------


def test_recorder_signs_in_per_step_and_indexes_the_level(client, cyber, chat, tmp_path):
    from hal.record import build_index, load_scenario, play, write_accounts

    chat.answer = "On transfère le courriel à la cellule sécurité [1]."
    steps = [
        {"nom": "cyber-stagiaire", "methode": "POST", "route": "/formation/question",
         "corps": {"question": CYBER_QUESTION}, "compte": "stagiaire"},
        {"nom": "cyber-referent", "methode": "POST", "route": "/formation/question",
         "corps": {"question": CYBER_QUESTION}, "compte": "referent", "ministral": True},
    ]
    path = tmp_path / "scenario.json"
    path.write_text(json.dumps({"etapes": steps}, ensure_ascii=False), encoding="utf-8")

    recorded = play(load_scenario(path), client, medias=None, today="2026-12-05", log=lambda _: None, passwords=PASSWORDS)
    index, warnings = build_index(recorded, backend="test", scenario="s", now="now")

    assert [item.body["sait"] for item in recorded] == [False, True]
    assert [(entry["nom"], entry["niveau"]) for entry in index["entrees"]] == [("cyber-stagiaire", 1), ("cyber-referent", 3)]
    assert warnings == []  # same request, two levels: both are kept
    assert COOKIE_NAME not in client.cookies  # signed out after each step
    assert len(chat.calls) == 1

    copy = json.loads(write_accounts(tmp_path, BACKEND_DIR / "config" / "comptes.json").read_text(encoding="utf-8"))
    assert {item["identifiant"] for item in copy["comptes"]} == {"stagiaire", "technicien", "referent", "admin"}
    assert all(set(item) == {"identifiant", "nom", "role", "niveau", "hash"} for item in copy["comptes"])


def test_recorder_needs_the_password_of_the_step_account(client, tmp_path):
    from hal.record import ScenarioError, load_scenario, play

    path = tmp_path / "scenario.json"
    path.write_text(json.dumps({"etapes": [{"nom": "moi", "methode": "GET", "route": "/auth/moi", "compte": "referent"}]}), encoding="utf-8")

    with pytest.raises(ScenarioError, match="mot de passe de « referent » absent"):
        play(load_scenario(path), client, medias=None, today="2026-12-05", log=lambda _: None, passwords={})

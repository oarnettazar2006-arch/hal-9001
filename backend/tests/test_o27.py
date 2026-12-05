"""O27: the repair time is the time said in the repair note, and a demo
(replay) session can never write on the Python server.

Server clock (conftest): Saturday 5 December 2026, 12:20 in Paris. The story
test moves the reports' clock to 15:54, when Marc validates the closing.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
from datetime import UTC, datetime
from pathlib import Path

import pytest

from hal.auth.accounts import AuthService
from hal.auth.sessions import COOKIE_NAME, SessionCodec
from hal.config import BACKEND_DIR, Settings
from hal.record import load_scenario, resolve

SUISSE = "gare-de-lyon-suisse"
DOOR = "La porte de la deuxième voiture ne se verrouille pas après réarmement depuis le pupitre."
REPAIR = "Nettoyage du capteur de fin de course de la porte de la deuxième voiture. Problème de verrouillage résolu."
MARC_NOTE = (
    "Ici Marc, il est 14h10, gare de Lyon, voie 11 sur la rame 63B. Je nettoie le capteur de fin de course "
    "de la porte de la deuxième voiture. Elle se verrouille de nouveau, c'est réparé."
)
# 15:54 in Paris: when Marc answers « oui » in the story (before O27, the time shown).
VALIDATED_AT = datetime(2026, 12, 5, 14, 54, tzinfo=UTC)
SECRET = b"secret-de-test-o27-32-octets-min"
RELAY = {"x-forwarded-proto": "https"}


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    # The fake embedder is coarser than bge-m3: wider thresholds, as in test_loop.
    return Settings(
        data_dir=tmp_path / "data",
        formation_max_distance=0.8,
        formation_context_distance=0.9,
        brief_bridge_max_distance=0.8,
        brief_terrain_max_distance=0.8,
        loop_max_distance=0.6,
        closure_max_distance=0.7,
    )


def report(client, *, heure="2026-12-05T09:04:00+01:00", auteur="Léna", description=DOOR) -> dict:
    response = client.post(
        "/signalements",
        json={
            "materiel": "Rame 63B",
            "organe": "Porte",
            "heure": heure,
            "lieu": "Gare de Lyon, voie 11",
            "secteur": SUISSE,
            "gravite": "haute",
            "description": description,
            "auteur": auteur,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["fiche"]


def close(client, report_id: str, **extra):
    return client.patch(
        f"/signalements/{report_id}", json={"statut": "resolu", "par": "Marc", "note": REPAIR, **extra}
    )


def repair_answer(heure: str) -> str:
    return json.dumps(
        {
            "materiel": "Rame 63B",
            "organe": "Porte",
            "heure": heure,
            "lieu": "voie 11",
            "secteur": SUISSE,
            "gravite": "",
            "description": REPAIR,
            "nature": "reparation",
        },
        ensure_ascii=False,
    )


def resolved_text(client) -> str:
    body = client.get("/brief", params={"secteur": SUISSE, "depuis": "2026-12-05T06:00:00+01:00"}).json()
    [item] = body["resolus"]
    return item["texte"]


# --- (1) Marc's hour ---------------------------------------------------------------


def test_marc_closing_at_15h54_keeps_the_14h10_said_in_his_note(client, chat):
    lena = report(client)
    client.app.state.services.signaler._clock = lambda: VALIDATED_AT
    chat.answer = repair_answer("14:10")

    draft = client.post("/signalements/transcrire", json={"texte": MARC_NOTE, "auteur": "Marc"}).json()
    assert draft["fiche"]["heure"] == "2026-12-05T14:10:00+01:00"
    assert draft["cloture_possible"] == {"id": lena["id"], "texte": "Ce message règle-t-il le problème de Léna de 9h04 ?"}

    # Marc answers « oui »: the front sends the draft's time with the closing.
    closed = close(client, lena["id"], heure=draft["fiche"]["heure"])

    assert closed.status_code == 200, closed.text
    assert closed.json()["fiche"]["resolution"] == {"par": "Marc", "le": "2026-12-05T14:10:00+01:00", "note": REPAIR}
    assert resolved_text(client).startswith("Réglé à 14h10 par Marc : nettoyage du capteur")
    assert "15h54" not in resolved_text(client)


def test_without_a_time_the_server_time_is_kept(client):
    lena = report(client)

    closed = close(client, lena["id"])

    assert closed.json()["fiche"]["resolution"]["le"] == "2026-12-05T12:20:00+01:00"


@pytest.mark.parametrize(
    ("said", "why"),
    [
        ("2026-12-05T14:10:00+01:00", "after now (12:20): not done yet"),
        ("2026-12-05T08:30:00+01:00", "before Léna's report (9:04)"),
        ("2026-12-04T23:00:00+01:00", "the day before the report"),
    ],
)
def test_an_impossible_repair_time_gives_the_server_time(client, said, why):
    lena = report(client)

    closed = close(client, lena["id"], heure=said)

    assert closed.status_code == 200, why
    assert closed.json()["fiche"]["resolution"]["le"] == "2026-12-05T12:20:00+01:00", why


def test_repair_time_is_read_in_paris_and_cut_to_the_minute(client):
    lena = report(client)

    utc = close(client, lena["id"], heure="2026-12-05T10:10:42Z")

    assert utc.json()["fiche"]["resolution"]["le"] == "2026-12-05T11:10:00+01:00"
    client.patch(f"/signalements/{lena['id']}", json={"statut": "ouvert"})
    naive = close(client, lena["id"], heure="2026-12-05T11:10:00")
    assert naive.json()["fiche"]["resolution"]["le"] == "2026-12-05T11:10:00+01:00"


def test_an_unreadable_repair_time_is_refused(client):
    lena = report(client)

    response = close(client, lena["id"], heure="quatorze heures dix")

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "REQUETE_INVALIDE"
    assert client.get("/brief", params={"secteur": SUISSE}).json()["problemes"][0]["fiche"]["statut"] == "ouvert"


def test_mean_time_to_resolve_uses_the_repair_time(client):
    lena = report(client)
    close(client, lena["id"], heure="2026-12-05T11:10:00+01:00")

    body = client.get("/metriques", params={"secteur": SUISSE}).json()

    # 9:04 -> 11:10, not 9:04 -> 12:20 (the PATCH).
    assert body["resolution_moyenne"] == {"nombre": 1, "minutes": 126, "texte": "2 h 06 min"}


def test_the_loop_notes_marc_solution_at_the_repair_time(client):
    for auteur, heure in (("Léna", "09:04"), ("Sami", "10:15"), ("Inès", "11:30")):
        report(client, auteur=auteur, heure=f"2026-12-05T{heure}:00+01:00")
    lena = client.get("/brief", params={"secteur": SUISSE}).json()["problemes"]
    lena_id = next(item["fiche"]["id"] for item in lena if item["fiche"]["auteur"] == "Léna")

    close(client, lena_id, heure="2026-12-05T11:40:00+01:00")

    [proposal] = client.get("/formation/propositions", params={"statut": "proposee"}).json()["propositions"]
    assert "(Marc, le 05/12 à 11h40)" in proposal["texte"]


def test_demo_scenario_sends_the_hour_of_marc_note():
    steps = {step.nom: step for step in load_scenario(BACKEND_DIR / "config" / "demo-scenario.json")}
    recorded = {"transcrire-reparation": {"cloture_possible": {"id": "sig_ca80d05b1110"}, "fiche": {"heure": "2026-12-05T14:10:00+01:00", "description": REPAIR}}}

    body = resolve(steps["signalement-resolu"].corps, recorded, "2026-12-05")

    assert body == {"statut": "resolu", "par": "Marc", "note": REPAIR, "heure": "2026-12-05T14:10:00+01:00"}


# --- (3) A demo session never writes on the Python server -----------------------------


def replay_token(claims: dict) -> str:
    """A token written by the Next.js relay (frontend/app/api/_lib/session.ts), same secret."""

    payload = base64.urlsafe_b64encode(json.dumps(claims).encode()).rstrip(b"=")
    signature = base64.urlsafe_b64encode(hmac.digest(SECRET, payload, hashlib.sha256)).rstrip(b"=")
    return (payload + b"." + signature).decode()


@pytest.mark.parametrize(
    "claims",
    [
        {"u": "demo", "exp": 2_000_000_000, "aud": "replay", "demo": True},
        {"u": "referent", "exp": 2_000_000_000, "aud": "replay"},
    ],
    ids=["demo-sign-in", "demo-scene"],
)
def test_a_replay_session_cannot_write_even_with_the_shared_secret(client, claims):
    lena = report(client)  # written by the local recorder path (no relay header)
    services = client.app.state.services
    services.auth = AuthService(services.auth.accounts, SessionCodec(SECRET, ttl_seconds=3600))
    client.cookies.set(COOKIE_NAME, replay_token(claims))
    count = services.signaler.repository.count()

    writes = [
        client.patch(f"/signalements/{lena['id']}", headers=RELAY, json={"statut": "resolu", "par": "Marc", "note": REPAIR}),
        client.post("/signalements", headers=RELAY, json={**lena, "auteur": "Marc"}),
        client.post("/signalements/transcrire", headers=RELAY, json={"texte": MARC_NOTE, "auteur": "Marc"}),
        client.post("/formation/propositions/prop_000000000000/valider", headers=RELAY, json={"par": "Nadia"}),
        client.post("/formation/demandes", headers=RELAY, json={"theme": "porte"}),
    ]

    assert [response.status_code for response in writes] == [401] * len(writes)
    assert {response.json()["error"]["code"] for response in writes} == {"CONNEXION_REQUISE"}
    assert services.signaler.repository.count() == count
    assert services.signaler.repository.get(lena["id"]).statut == "ouvert"

"""O29: third security review (CybeDefend scan, then a review by hand).

1. A valid ISO time outside 2000-2100 (« 0001-01-01T00:00:00+14:00 ») overflowed
   when converted to Paris time: 500. It is now refused like an unreadable time
   (400 REQUETE_INVALIDE); as a repair time (O27) it gives the server time, like
   any other impossible repair time.
4. A Formation or brief question is 500 characters at most (QUESTION_TROP_LONGUE):
   checked before any model call, and never kept for the metrics (O23).

Server clock (conftest): Saturday 5 December 2026, 12:20 in Paris.
"""

from __future__ import annotations

import sqlite3

import pytest
from fastapi.testclient import TestClient

from hal.main import create_app

SUISSE = "gare-de-lyon-suisse"
CARD = {
    "materiel": "Rame 63B",
    "organe": "Porte",
    "heure": "2026-12-05T09:04:00+01:00",
    "lieu": "Gare de Lyon, voie 11",
    "secteur": SUISSE,
    "gravite": "haute",
    "description": "La porte ne se verrouille plus.",
    "auteur": "Léna",
}
OUT_OF_RANGE = [
    "0001-01-01T00:00:00+14:00",  # overflowed: year 0 in UTC
    "9999-12-31T23:59:00-14:00",  # overflowed: year 10000 in UTC
    "9999-12-31T23:30:00+00:00",  # overflowed: year 10000 in Paris
    "1999-12-31T23:00:00+01:00",  # no overflow, but outside the window
]
TOO_LONG = "Comment débloquer la porte ? " * 20  # 580 characters
TOO_LONG_MESSAGE = "Question trop longue : 500 caractères au plus. Raccourcis-la."


@pytest.fixture
def api(services):
    # A 500 comes back as a response, as the relay would see it, instead of an exception.
    with TestClient(create_app(services), client=("127.0.0.1", 50000), raise_server_exceptions=False) as client:
        yield client


def error_code(response) -> str | None:
    try:
        return response.json()["error"]["code"]
    except (ValueError, KeyError, TypeError):
        return None


def lena(api) -> dict:
    response = api.post("/signalements", json=CARD)
    assert response.status_code == 201, response.text
    return response.json()["fiche"]


# --- (1) Times outside 2000-2100 ---------------------------------------------------------


@pytest.mark.parametrize("heure", OUT_OF_RANGE)
def test_a_time_outside_the_window_is_refused_with_400_never_500(api, heure):
    answers = {
        "POST /signalements": api.post("/signalements", json={**CARD, "heure": heure}),
        "GET /brief": api.get("/brief", params={"secteur": SUISSE, "depuis": heure}),
        "GET /metriques depuis": api.get("/metriques", params={"secteur": SUISSE, "depuis": heure}),
        "GET /metriques jusqua": api.get("/metriques", params={"secteur": SUISSE, "jusqua": heure}),
        "GET /fil": api.get("/fil", params={"depuis": heure}),
    }

    got = {route: (response.status_code, error_code(response)) for route, response in answers.items()}

    assert got == {route: (400, "REQUETE_INVALIDE") for route in answers}


@pytest.mark.parametrize("heure", OUT_OF_RANGE)
def test_a_repair_time_outside_the_window_gives_the_server_time(api, heure):
    fiche = lena(api)

    closed = api.patch(f"/signalements/{fiche['id']}", json={"statut": "resolu", "par": "Marc", "note": "Réglé.", "heure": heure})

    assert closed.status_code == 200, closed.text
    assert closed.json()["fiche"]["resolution"]["le"] == "2026-12-05T12:20:00+01:00"


def test_times_inside_the_window_are_unchanged(api):
    fiche = lena(api)

    closed = api.patch(
        f"/signalements/{fiche['id']}",
        json={"statut": "resolu", "par": "Marc", "note": "Réglé.", "heure": "2026-12-05T10:10:00+01:00"},
    )
    brief = api.get("/brief", params={"secteur": SUISSE, "depuis": "2026-12-05T06:00:00+01:00"})
    feed = api.get("/fil", params={"depuis": "2026-12-05T06:00:00+01:00"})
    metrics = api.get("/metriques", params={"secteur": SUISSE, "depuis": "2026-11-28T12:20:00+01:00"})

    assert fiche["heure"] == "2026-12-05T09:04:00+01:00"
    assert closed.json()["fiche"]["resolution"]["le"] == "2026-12-05T10:10:00+01:00"
    assert [r["fiche"]["id"] for r in brief.json()["resolus"]] == [fiche["id"]]
    assert feed.status_code == 200 and metrics.status_code == 200


# --- (4) Questions of 500 characters at most -------------------------------------------


def kept_questions(settings) -> list[str]:
    connection = sqlite3.connect(settings.sqlite_path)
    try:
        return [row[0] for row in connection.execute("SELECT texte FROM questions_posees ORDER BY id")]
    except sqlite3.OperationalError:
        return []
    finally:
        connection.close()


@pytest.mark.parametrize(
    ("route", "extra"),
    [("/formation/question", {}), ("/brief/question", {"secteur": SUISSE})],
)
def test_a_question_over_500_characters_is_refused_before_any_model_call(api, settings, chat, embedder, route, extra):
    embeds_before = len(embedder.calls)

    response = api.post(route, json={**extra, "question": TOO_LONG})

    assert len(TOO_LONG.strip()) > 500
    assert response.status_code == 400
    assert response.json() == {"error": {"code": "QUESTION_TROP_LONGUE", "message": TOO_LONG_MESSAGE}}
    assert chat.calls == [] and len(embedder.calls) == embeds_before
    assert kept_questions(settings) == []


@pytest.mark.parametrize(
    ("route", "extra"),
    [("/formation/question", {}), ("/brief/question", {"secteur": SUISSE})],
)
def test_a_question_of_exactly_500_characters_is_answered_and_kept(api, settings, route, extra):
    question = ("é" * 499) + "?"  # 500 characters, 1 000 bytes in UTF-8: characters are counted
    padded = f"  {question}\n"  # spaces around do not count

    response = api.post(route, json={**extra, "question": padded})

    assert response.status_code == 200, response.text
    assert kept_questions(settings) == [question]

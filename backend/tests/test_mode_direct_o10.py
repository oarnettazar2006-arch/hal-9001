"""O10: direct mode for the final.

- Relay key: with HAL_RELAY_KEY set, the server answers only requests carrying
  it (x-hal-relay-key), else 401 RELAIS_REFUSE with x-hal-relay: refuse.
  GET /health stays open, reduced to {"statut": "ok"}.
- Live feed GET /fil: latest reports of every sector, newest first.
- hal-demo-reset: a copy of the demo base back in the « depart » scene.
"""

from __future__ import annotations

import secrets
from datetime import UTC, date, datetime

import pytest
from pydantic import SecretStr

from hal.fil import FeedService
from hal.relay_guard import RELAY_KEY_HEADER, RELAY_REFUSED_HEADER
from hal.signaler.models import Fiche, Resolution

# Drawn for this test run only (R01): no secret-like literal in the repository.
KEY = secrets.token_urlsafe(24)


def _fiche(report_id: str, heure: str, secteur: str = "gare-de-lyon-suisse", auteur: str = "Léna") -> Fiche:
    return Fiche(
        id=report_id,
        materiel="Rame 63B",
        organe="Porte",
        heure=heure,
        lieu="Gare de Lyon, voie 11",
        secteur=secteur,
        gravite="haute",
        description="La porte ne se verrouille plus.",
        statut="ouvert",
        auteur=auteur,
        transcription="Note de test.",
    )


def _insert(repository, fiche: Fiche) -> None:
    utc = datetime.fromisoformat(fiche.heure).astimezone(UTC).isoformat()
    repository.insert(fiche, heure_utc=utc, created_at=fiche.heure)


# Relay key ---------------------------------------------------------------------


@pytest.fixture
def keyed(client, services):
    services.settings.relay_key = SecretStr(KEY)
    yield client
    services.settings.relay_key = SecretStr("")


def test_no_key_configured_means_no_check(client):
    assert client.get("/secteurs").status_code == 200
    assert "ollama" in client.get("/health").json()


@pytest.mark.parametrize("headers", [{}, {RELAY_KEY_HEADER: "fausse"}, {RELAY_KEY_HEADER: ""}])
@pytest.mark.parametrize(
    ("method", "path"),
    [("GET", "/secteurs"), ("GET", "/fil"), ("POST", "/formation/question"), ("GET", "/brief"), ("GET", "/docs")],
)
def test_without_the_key_every_route_is_refused(keyed, headers, method, path):
    response = keyed.request(method, path, headers=headers, json={"question": "x"} if method == "POST" else None)

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "RELAIS_REFUSE"
    assert response.headers[RELAY_REFUSED_HEADER] == "refuse"


def test_with_the_key_routes_answer(keyed):
    assert keyed.get("/secteurs", headers={RELAY_KEY_HEADER: KEY}).status_code == 200
    response = keyed.get("/fil", headers={RELAY_KEY_HEADER: KEY})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "CONNEXION_REQUISE"


def test_health_without_key_says_only_ok(keyed):
    response = keyed.get("/health")

    assert response.status_code == 200
    assert response.json() == {"statut": "ok"}


def test_health_with_key_is_complete(keyed):
    body = keyed.get("/health", headers={RELAY_KEY_HEADER: KEY}).json()

    assert body["statut"] == "ok"
    assert "ollama" in body and "formation" in body


def test_wrong_password_is_not_a_relay_refusal(keyed):
    response = keyed.post(
        "/auth/connexion",
        headers={RELAY_KEY_HEADER: KEY},
        json={"identifiant": "stagiaire", "mot_de_passe": "faux"},
    )

    assert response.status_code == 401
    assert RELAY_REFUSED_HEADER not in response.headers


def test_relay_key_is_read_from_the_environment(monkeypatch):
    from hal.config import Settings

    monkeypatch.setenv("HAL_RELAY_KEY", KEY)
    settings = Settings()

    assert settings.relay_key.get_secret_value() == KEY
    assert KEY not in repr(settings)


# Live feed ---------------------------------------------------------------------


def test_feed_is_newest_first_all_sectors(client, repository):
    _insert(repository, _fiche("sig_a", "2026-12-05T09:04:00+01:00"))
    _insert(repository, _fiche("sig_b", "2026-12-05T08:40:00+01:00", secteur="siege-informatique", auteur="Léo"))
    _insert(repository, _fiche("sig_c", "2026-12-05T11:30:00+01:00", auteur="Inès"))

    body = client.get("/fil").json()

    assert [f["id"] for f in body["fiches"]] == ["sig_c", "sig_a", "sig_b"]
    assert {f["secteur"] for f in body["fiches"]} == {"gare-de-lyon-suisse", "siege-informatique"}
    assert body["depuis"] is None
    assert body["maintenant"].endswith("+01:00")


def test_feed_since_and_limit(client, repository):
    for i, hour in enumerate(["08:00", "09:00", "10:00", "11:00"]):
        _insert(repository, _fiche(f"sig_{i}", f"2026-12-05T{hour}:00+01:00"))

    since = client.get("/fil", params={"depuis": "2026-12-05T09:00:00+01:00"}).json()
    limited = client.get("/fil", params={"limite": 2}).json()
    naive = client.get("/fil", params={"depuis": "2026-12-05T10:00:00"}).json()

    assert [f["id"] for f in since["fiches"]] == ["sig_3", "sig_2", "sig_1"]
    assert since["depuis"] == "2026-12-05T09:00:00+01:00"
    assert [f["id"] for f in limited["fiches"]] == ["sig_3", "sig_2"]
    assert [f["id"] for f in naive["fiches"]] == ["sig_3", "sig_2"]


def test_feed_shows_resolution(client, repository):
    _insert(repository, _fiche("sig_r", "2026-12-05T09:04:00+01:00"))
    repository.set_status("sig_r", Resolution(par="Marc", le="2026-12-05T15:54:00+01:00", note="Capteur changé."))

    fiche = client.get("/fil").json()["fiches"][0]

    assert fiche["statut"] == "resolu"
    assert fiche["resolution"]["par"] == "Marc"


@pytest.mark.parametrize("params", [{"depuis": "hier"}, {"limite": 0}, {"limite": "deux"}])
def test_feed_rejects_bad_parameters(client, params):
    response = client.get("/fil", params=params)

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "REQUETE_INVALIDE"


def test_feed_limit_is_capped(repository):
    service = FeedService(repository, timezone="Europe/Paris", default_limit=20, max_limit=3)
    for i in range(5):
        _insert(repository, _fiche(f"sig_{i}", f"2026-12-05T0{i + 1}:00:00+01:00"))

    assert len(service.feed(None, 50).fiches) == 3
    assert len(service.feed(None, None).fiches) == 3


# Demo reset --------------------------------------------------------------------


@pytest.fixture
def demo_base(settings, repository, terrain, embedder):
    """A tiny copy of the O14 demo base: the 3 door reports, Léna resolved by Marc, a stale proposal."""

    from hal.demo_reset import INES_ID, LENA_ID, SAMI_ID
    from hal.formation.loop import ProposalRepository

    for report_id, hour, author in [(LENA_ID, "09:04", "Léna"), (SAMI_ID, "10:15", "Sami"), (INES_ID, "11:30", "Inès")]:
        fiche = _fiche(report_id, f"2026-12-05T{hour}:00+01:00", auteur=author)
        _insert(repository, fiche)
        terrain.add(fiche, embedder.embed([fiche.description])[0])
    resolution = Resolution(par="Marc", le="2026-12-05T15:54:00+01:00", note="Capteur changé.")
    repository.set_status(LENA_ID, resolution, resolved_utc="2026-12-05T14:54:00+00:00")
    terrain.set_status(repository.get(LENA_ID))
    ProposalRepository(settings.sqlite_path).create("prop_ancienne", "gare-de-lyon-suisse", "Porte", [SAMI_ID], "x")
    return settings


def test_reset_puts_the_base_in_the_depart_scene(demo_base, repository, terrain):
    from hal.demo_reset import DOOR_REPORTS, LENA_ID, PROPOSAL_ID, reset_to_start
    from hal.formation.loop import ProposalRepository

    done = reset_to_start(demo_base, demo_day=date(2026, 12, 6))

    assert done == {"jours": 1, "fiches_decalees": 3, "portes_ouvertes": 3, "proposition": PROPOSAL_ID}
    lena = repository.get(LENA_ID)
    assert lena.statut == "ouvert" and lena.resolution is None
    assert lena.heure == "2026-12-06T09:04:00+01:00"
    assert terrain.get_metadata(LENA_ID)["statut"] == "ouvert"
    assert terrain.get_metadata(LENA_ID)["heure"] == "2026-12-06T09:04:00+01:00"
    proposals = ProposalRepository(demo_base.sqlite_path)
    assert [row["id"] for row in proposals.all()] == [PROPOSAL_ID]
    assert proposals.get(PROPOSAL_ID)["statut"] == "proposee"
    assert sorted(proposals.report_ids(PROPOSAL_ID)) == sorted(DOOR_REPORTS)


def test_reset_same_day_moves_no_date(demo_base, repository):
    from hal.demo_reset import LENA_ID, reset_to_start

    done = reset_to_start(demo_base, demo_day=date(2026, 12, 5))

    assert done["jours"] == 0
    assert repository.get(LENA_ID).heure == "2026-12-05T09:04:00+01:00"


def test_reset_refuses_another_base(settings, repository):
    from hal.demo_reset import ResetError, reset_to_start

    _insert(repository, _fiche("sig_autre", "2026-12-05T09:04:00+01:00"))
    with pytest.raises(ResetError):
        reset_to_start(settings, demo_day=date(2026, 12, 6))

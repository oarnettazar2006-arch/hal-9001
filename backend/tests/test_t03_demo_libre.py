"""T03: free live demo from a blank base (mode-direct.sh --vierge).

Constat d'Oscar à 10h44 : ce qu'il tape dans Informer doit arriver dans le
brief de Quentin, et rien de ferroviaire ne doit s'afficher qu'il n'a pas tapé.
Côté serveur : une base sans fiche ni question, la Formation de Michel gardée,
un seul secteur au nom neutre.
"""

from __future__ import annotations

import re
import subprocess
from datetime import UTC, datetime
from pathlib import Path

import pytest

from hal.config import BACKEND_DIR, Settings
from hal.signaler.models import Fiche
from hal.signaler.reference import load_sectors

# The sector of Quentin's Relève in the front (SECTEUR_RELEVE, frontend/lib/hal/demo.ts).
RELEVE = "gare-de-lyon-suisse"
SCRIPT = BACKEND_DIR / "bin" / "mode-direct.sh"
BLANK_SECTORS = BACKEND_DIR / "config" / "secteurs-vierge.json"
RAIL_WORDS = re.compile(r"\b(gare|train|trains|rame|voie|suisse|lyon|ferroviaire|sncf)\b", re.IGNORECASE)


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    # Same thresholds as test_brief.py: the fake embedder is coarser than bge-m3.
    return Settings(
        data_dir=tmp_path / "data",
        formation_max_distance=0.8,
        formation_context_distance=0.9,
        brief_bridge_max_distance=0.8,
        brief_terrain_max_distance=0.8,
    )


def _fiche(report_id: str, materiel: str, organe: str, description: str, heure: str) -> Fiche:
    return Fiche(
        id=report_id,
        materiel=materiel,
        organe=organe,
        heure=heure,
        lieu="",
        secteur=RELEVE,
        gravite="haute",
        description=description,
        statut="ouvert",
        auteur="Quentin",
        transcription=description,
    )


def _insert(repository, terrain, embedder, fiche: Fiche) -> None:
    utc = datetime.fromisoformat(fiche.heure).astimezone(UTC).isoformat()
    repository.insert(fiche, heure_utc=utc, created_at=fiche.heure)
    terrain.add(fiche, embedder.embed([fiche.description])[0])


@pytest.fixture
def rail_base(settings, repository, terrain, embedder, store, ingested):
    """A small demo base: rail reports, a logged question, a proposal, Michel's video ingested."""

    from hal.formation.loop import ProposalRepository
    from hal.metriques.questions import QuestionLog

    for n in range(3):
        _insert(
            repository,
            terrain,
            embedder,
            _fiche(f"sig_rail{n}", "Rame 63B", "Porte", "La porte ne se verrouille plus, voie 11.", "2026-12-05T09:04:00+01:00"),
        )
    ProposalRepository(settings.sqlite_path).create("prop_rail", RELEVE, "Porte", ["sig_rail0"], "x")
    QuestionLog(settings.sqlite_path)
    return settings


def test_blank_reset_empties_field_data_and_keeps_formation(rail_base, repository, chroma, store):
    from hal.demo_reset import reset_blank
    from hal.formation.loop import ProposalRepository
    from hal.signaler.store import TERRAIN_COLLECTION

    formation_before = store.count()
    done = reset_blank(rail_base)

    assert done["fiches"] == 3 and done["vecteurs"] == 3
    assert repository.list_sector(RELEVE, "2000-01-01T00:00:00+00:00") == []
    assert ProposalRepository(rail_base.sqlite_path).all() == []
    assert chroma.get_or_create_collection(TERRAIN_COLLECTION, embedding_function=None).count() == 0
    # Michel's video stays: the bridge still has its expert.
    assert formation_before > 0 and store.count() == formation_before


def test_blank_reset_refuses_a_missing_base(settings):
    from hal.demo_reset import ResetError, reset_blank

    with pytest.raises(ResetError):
        reset_blank(settings)


def test_blank_brief_shows_only_what_was_typed(rail_base, services, repository, terrain, embedder):
    """After --vierge: no inherited alert, no inherited count; a door note bridges to Michel, Slack does not."""

    from hal.demo_reset import reset_blank

    reset_blank(rail_base)
    empty = services.brief.brief(RELEVE, None)
    assert empty.problemes == [] and empty.resolus == []
    assert empty.metriques.alerte is None
    assert "aucun signalement" in empty.metriques.texte

    door = _fiche(
        "sig_porte", "Rame 63B", "Porte", "La porte de la rame 63B ne se verrouille plus.", "2026-12-05T12:00:00+01:00"
    )
    slack = _fiche("sig_slack", "Slack", "Non précisé", "Slack ne marche pas depuis ce matin.", "2026-12-05T12:05:00+01:00")
    for fiche in (door, slack):
        _insert(repository, terrain, embedder, fiche)

    brief = services.brief.brief(RELEVE, None)
    by_id = {p.fiche.id: p for p in brief.problemes}
    assert set(by_id) == {"sig_porte", "sig_slack"}
    assert by_id["sig_porte"].pont is not None and by_id["sig_porte"].pont.source.auteur == "Michel"
    assert by_id["sig_slack"].pont is None
    assert brief.metriques.alerte is None


def test_blank_sectors_file_is_neutral_and_matches_the_releve():
    sectors = load_sectors(BLANK_SECTORS)

    assert [s.id for s in sectors] == [RELEVE]
    assert not RAIL_WORDS.search(sectors[0].nom)


def test_mode_direct_script_has_the_blank_option_and_keeps_the_default():
    text = SCRIPT.read_text(encoding="utf-8")
    assert subprocess.run(["bash", "-n", str(SCRIPT)], check=False).returncode == 0
    assert "--vierge) VIERGE=1" in text
    assert 'hal-demo-reset" --vierge' in text
    assert 'HAL_SECTORS_PATH="$SECTORS"' in text
    # Default start unchanged: the « depart » scene and the full sector list.
    assert 'SECTORS="$BACKEND/config/secteurs.json"' in text
    assert re.search(r'else\n\s+HAL_DATA_DIR="\$DATA" "\$BACKEND/\.venv/bin/hal-demo-reset"\n', text)


def test_help_lists_the_blank_option():
    result = subprocess.run(["bash", str(SCRIPT), "--help"], capture_output=True, text=True, check=False)
    assert result.returncode == 0
    assert "--vierge" in result.stdout


def test_blank_sectors_file_is_valid_json_with_one_sector():
    import json

    data = json.loads(Path(BLANK_SECTORS).read_text(encoding="utf-8"))
    assert len(data["secteurs"]) == 1


@pytest.mark.parametrize(
    ("lieu", "note", "kept"),
    [
        ("gare de Lyon", "La porte de la rame 63B ne se verrouille plus", False),
        ("Gare de Lyon, voie 11", "Léna, gare de Lyon voie 11 : la porte de la 63B ne se verrouille plus", True),
        ("Gare de Lyon, voie 11", "La 63B sur la voie 11 ne ferme plus", False),
        ("salle de réveil", "En salle de reveil, le pousse-seringue s'arrête", True),
        ("2e étage", "L'imprimante du deuxième étage n'imprime plus", True),
        ("quai 14", "Le convoyeur de tri du quai 14 est bloqué", True),
        ("", "Slack ne marche pas depuis ce matin", True),
    ],
)
def test_a_place_must_be_said(lieu, note, kept):
    from hal.signaler.service import place_heard

    assert place_heard(lieu, note) is kept


def test_a_place_read_on_the_photo_is_kept():
    from hal.signaler.service import place_heard

    assert place_heard("Atelier B", "La presse fuit", visible="ATELIER B")


def test_a_report_of_the_current_minute_is_counted(rail_base, services, repository, terrain, embedder):
    """Validated at 12h20, read at 12h20 (server clock NOW): the week line and the Semaine view count it."""

    from hal.demo_reset import reset_blank

    reset_blank(rail_base)
    _insert(
        repository,
        terrain,
        embedder,
        _fiche("sig_maintenant", "Presse 2", "Vérin", "La presse 2 fuit au vérin.", "2026-12-05T12:20:00+01:00"),
    )

    assert services.metrics.metrics(RELEVE).total == 1
    assert services.brief.brief(RELEVE, None).metriques.texte == "Cette semaine sur ton secteur : 1 vérin."
    # An explicit end stays excluded: [depuis, jusqua).
    assert services.metrics.metrics(RELEVE, jusqua="2026-12-05T12:20:00+01:00").total == 0


def test_an_unnamed_part_joins_the_others_in_the_week_line(rail_base, services, repository, terrain, embedder):
    from hal.demo_reset import reset_blank

    reset_blank(rail_base)
    for report_id, materiel, organe, description in [
        ("sig_slack", "Slack", "Non précisé", "Slack ne marche pas depuis ce matin."),
        ("sig_presse", "Presse 2", "Vérin", "La presse 2 fuit au vérin."),
        ("sig_porte", "Rame 63B", "Porte", "La porte de la rame 63B ne se verrouille plus."),
    ]:
        _insert(repository, terrain, embedder, _fiche(report_id, materiel, organe, description, "2026-12-05T12:00:00+01:00"))

    texte = services.brief.brief(RELEVE, None).metriques.texte

    assert "précisé" not in texte
    assert texte.startswith("Cette semaine sur ton secteur : ")
    assert "1 porte" in texte and "1 vérin" in texte and texte.endswith("1 autre.")

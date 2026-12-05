"""Default thresholds against the bge-m3 distances measured on Giovanni's real
demo files (O06 part 2: Michel's door and brake videos, his written interview,
the voice notes of Léna, Sami, Inès, Léo and Marc's repair)."""

import pytest

from hal.config import Settings


def default(name: str) -> float:
    return Settings.model_fields[name].default


@pytest.mark.parametrize(
    ("name", "must_accept", "must_refuse"),
    [
        # Bridge: Léna and Sami 0.289 (door video 00:10), Inès 0.378 (00:18) ; Léo's printer 0.509.
        ("brief_bridge_max_distance", 0.378, 0.509),
        # O18, O14 demo base, nearest expert chunk: Léna 0.352, Sami 0.313, Inès 0.337
        # (door video 00:10) ; Léo's printer 0.519, « Slack ne fonctionne pas » 0.581.
        ("brief_bridge_max_distance", 0.352, 0.519),
        ("brief_bridge_max_distance", 0.352, 0.581),
        # O18 history: brake pressure 0.368, air conditioning 0.405 (interview page 2) ;
        # coupler cover 0.437 (door video), wiper 0.454, ceiling lights 0.460.
        ("brief_bridge_max_distance", 0.405, 0.437),
        # Free brief question on the doors: reports 0.517-0.547 ; Geneva weather 0.651.
        ("brief_terrain_max_distance", 0.547, 0.651),
        # Loop: the three door reports 0.173-0.231 from each other ; Léna to Léo 0.426.
        ("loop_max_distance", 0.231, 0.426),
        # Closing: Marc's repair to Léna 0.258 (nearest), Sami 0.379 ; Léo 0.489.
        ("closure_max_distance", 0.258, 0.489),
        # O13 (synthetic notes): Marc's repair to Léna 0.392, Inès 0.347 (same
        # problem, Léna is earlier) ; Sami, other train, 0.451.
        ("closure_max_distance", 0.392, 0.451),
        # Formation: doors 0.308, air conditioning (interview page 2) 0.351 ; pantograph 0.533.
        ("formation_max_distance", 0.351, 0.533),
    ],
)
def test_default_threshold_sits_between_the_real_measures(name, must_accept, must_refuse):
    assert must_accept <= default(name) < must_refuse


def test_field_notes_use_small_and_ingestion_uses_large_v3():
    # O13 (Oscar, 15h18): the 19.5 s noisy note takes 3.0 s with small, 16-18 s
    # with large-v3, same words. small heard « pépisseur » for « pupitre » in
    # Michel's video, ingested once before the demo.
    assert Settings.model_fields["whisper_notes_model"].default == "small"
    assert Settings.model_fields["whisper_ingest_model"].default == "large-v3"


def test_each_whisper_model_has_its_own_variable(monkeypatch):
    monkeypatch.setenv("HAL_WHISPER_NOTES_MODEL", "medium")
    monkeypatch.setenv("HAL_WHISPER_INGEST_MODEL", "large-v2")
    settings = Settings()
    assert (settings.whisper_notes_model, settings.whisper_ingest_model) == ("medium", "large-v2")


def test_field_notes_are_wired_to_the_notes_model(tmp_path):
    from hal.main import build_services

    services = build_services(Settings(data_dir=tmp_path, whisper_notes_model="small", whisper_ingest_model="large-v3"))
    assert services.signaler._transcriber._model_name == "small"


def test_bridge_margin_is_clear_on_both_sides_of_the_demo():
    # O18: at 0.47, Léo's printer was 0.049 above the threshold. Now at least
    # 0.06 on both sides of the demo reports (true 0.352 max, false 0.519 min).
    threshold = default("brief_bridge_max_distance")
    assert threshold - 0.352 >= 0.06
    assert 0.519 - threshold >= 0.06

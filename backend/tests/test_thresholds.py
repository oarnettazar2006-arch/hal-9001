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
        # Free brief question on the doors: reports 0.517-0.547 ; Geneva weather 0.651.
        ("brief_terrain_max_distance", 0.547, 0.651),
        # Loop: the three door reports 0.173-0.231 from each other ; Léna to Léo 0.426.
        ("loop_max_distance", 0.231, 0.426),
        # Closing: Marc's repair to Léna 0.258 (nearest), Sami 0.379 ; Léo 0.489.
        ("closure_max_distance", 0.258, 0.489),
        # Formation: doors 0.308, air conditioning (interview page 2) 0.351 ; pantograph 0.533.
        ("formation_max_distance", 0.351, 0.533),
    ],
)
def test_default_threshold_sits_between_the_real_measures(name, must_accept, must_refuse):
    assert must_accept <= default(name) < must_refuse

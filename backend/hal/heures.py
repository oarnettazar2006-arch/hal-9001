"""Times sent by a client (O29): ISO 8601, within a plausible window.

Python dates stop at years 1 and 9999. A valid ISO time such as
« 0001-01-01T00:00:00+14:00 » overflows when converted to Paris time, and the
route answered 500. No report, brief, feed or metric period falls outside
2000-2100: such a time is refused like an unreadable one (400 REQUETE_INVALIDE).
"""

from __future__ import annotations

from datetime import datetime

FIRST_YEAR = 2000
LAST_YEAR = 2100


def in_range(moment: datetime) -> bool:
    """True when the time, as written, falls between 2000 and 2100: safe to convert and shift by days."""

    return FIRST_YEAR <= moment.year <= LAST_YEAR

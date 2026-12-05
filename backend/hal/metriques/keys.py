"""Counting keys of a report, computed without AI (O14).

The same place or part is written many ways: « Gare de Lyon, voie 11 »,
« gare de Lyon voie 11 », « voie 11 », « Voie n°11 ». To count right, each
report gets three keys, stored next to it in SQLite (`organe_cle`,
`materiel_cle`, `lieu_cle`) and recomputed at every startup:

- lieu : a track (« voie 11 », « quai 3 ») when one is named, else the place
  in lower case. The track wins because it is what repeats on the field.
- materiel : « rame 63b » when a train set number is named (« Rame 63B »,
  « la 63B »), else the equipment in lower case.
- organe : lower case, singular (« Portes » -> « porte »).

Fixed rules only: a value the rules do not recognize is kept as written,
lower case, never guessed.
"""

from __future__ import annotations

import re
import unicodedata

# Start of the transcription of every simulated history report
# (hal-historique). Information only: the metrics count them in `simulees`.
SIMULATED_MARKER = "Historique simulé (O14)"


def fold(text: str) -> str:
    """Lower case, no accents, punctuation and apostrophes as spaces, single spaces."""

    decomposed = unicodedata.normalize("NFD", text)
    bare = "".join(char for char in decomposed if not unicodedata.combining(char)).lower()
    bare = bare.replace("°", " ")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9]+", " ", bare)).strip()


def _clean(text: str) -> str:
    """Lower case, accents kept, single spaces, no outer punctuation."""

    return re.sub(r"\s+", " ", text).strip(" \t\n,.;:!?-").lower()


# « voie 11 », « voie n 11 », « voie no 11 », « voie numero 11 », « quai 3b ».
_TRACK = re.compile(r"\b(voie|quai)\s*(?:(?:n|no|num|numero)\s*)?(\d{1,3}[a-z]?)\b")


def lieu_key(lieu: str) -> str:
    """« Gare de Lyon, voie 11 » -> « voie 11 » ; « Siège, 2e étage » -> « siège, 2e étage »."""

    match = _TRACK.search(fold(lieu))
    if match:
        return f"{match.group(1)} {match.group(2)}"
    return _clean(lieu)


# « rame 63b », « rame 63 b », and a bare set number « 63b », « 71a ».
_TRAIN_SET = re.compile(r"\brame\s+(\d{1,4})\s?([a-z]?)\b")
_BARE_SET = re.compile(r"\b(\d{2,4})([a-z])\b")


def materiel_key(materiel: str) -> str:
    """« Rame 63B », « la 63B », « rame 63 b » -> « rame 63b » ; « Imprimante » -> « imprimante »."""

    folded = fold(materiel)
    match = _TRAIN_SET.search(folded) or _BARE_SET.search(folded)
    if match:
        return f"rame {match.group(1)}{match.group(2)}"
    return _clean(materiel)


# Single words that end in s without being plurals.
_NOT_PLURAL = ("ss", "us", "is", "os")


def organe_key(organe: str) -> str:
    """« Portes » -> « porte », « Freins » -> « frein », « Climatisation » -> « climatisation »."""

    value = _clean(organe)
    if " " not in value and len(value) > 3 and value.endswith("s") and not value.endswith(_NOT_PLURAL):
        value = value[:-1]
    return value


def label(key: str) -> str:
    """Key as shown: « rame 63b » -> « Rame 63B », « porte » -> « Porte », « voie 11 » stays."""

    if not key:
        return ""
    train = re.fullmatch(r"rame (\d+)([a-z]?)", key)
    if train:
        return f"Rame {train.group(1)}{train.group(2).upper()}"
    track = re.fullmatch(r"(voie|quai) (\d+)([a-z]?)", key)
    if track:
        return f"{track.group(1)} {track.group(2)}{track.group(3).upper()}"
    return key[0].upper() + key[1:]


def plural(word: str, count: int) -> str:
    """« porte » -> « portes » when count > 1. Words ending in s, x or z stay."""

    if count <= 1 or word.endswith(("s", "x", "z")):
        return word
    if " " in word:  # « système de freinage » -> « systèmes de freinage »
        head, rest = word.split(" ", 1)
        return f"{plural(head, count)} {rest}"
    return f"{word}s"

"""Shapes of GET /brief and POST /brief/question (docs/API.md v1.3)."""

from __future__ import annotations

from pydantic import BaseModel

from hal.metriques.models import BriefMetriques
from hal.models import Source
from hal.signaler.models import Fiche


class Pont(BaseModel):
    """The bridge: the experts' usual procedure, then what was reported today."""

    texte: str
    source: Source  # the video, at the minute of the procedure


class Probleme(BaseModel):
    """An open report: a current problem. `source` says who reported it, when."""

    fiche: Fiche
    source: Source
    pont: Pont | None


class Resolu(BaseModel):
    """A report closed during the period. Never a current danger: no bridge."""

    fiche: Fiche  # fiche.resolution says who, when, how
    source: Source
    texte: str


class BriefResponse(BaseModel):
    secteur: str
    depuis: str
    problemes: list[Probleme]
    resolus: list[Resolu]
    # O14: « Cette semaine sur ton secteur : 7 portes, 2 freins. », last 7 days.
    metriques: BriefMetriques


class BriefQuestionIn(BaseModel):
    secteur: str | None = None
    depuis: str | None = None
    question: str | None = None

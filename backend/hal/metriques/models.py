"""Shapes of GET /metriques and of the `metriques` line of GET /brief (docs/API.md)."""

from __future__ import annotations

from pydantic import BaseModel


class Compte(BaseModel):
    """Reports of one part, one piece of equipment or one place."""

    cle: str  # counting key: « porte », « rame 63b », « voie 11 » (« » when the field was empty)
    libelle: str  # as shown: « Porte », « Rame 63B », « voie 11 »
    nombre: int  # reported during the period
    ouverts: int  # ... still open now
    regles: int  # ... resolved now
    precedent: int  # reported during the previous period of the same length
    ecart: int  # nombre - precedent


class ResolutionMoyenne(BaseModel):
    """Mean time from report to resolution, for the period's resolved reports."""

    nombre: int  # resolved reports measured
    minutes: int | None  # None when none is resolved
    texte: str  # « 5 h 12 min », or « aucun problème réglé »


class Recurrent(BaseModel):
    """A problem that comes back: the same part at the same place."""

    organe: str
    lieu: str
    nombre: int
    ouverts: int
    materiels: int  # distinct pieces of equipment
    dernier: str  # last report, ISO 8601 Europe/Paris
    texte: str


class Periode(BaseModel):
    depuis: str
    jusqua: str
    total: int
    ouverts: int
    regles: int
    resolution_moyenne: ResolutionMoyenne


class ThemeQuestions(BaseModel):
    """Questions of one theme over the period (O23)."""

    cle: str  # theme key: « porte », « pantographe », « autre »
    libelle: str  # as shown: « Porte », « Autre »
    nombre: int  # questions asked
    sans_reponse: int  # ... answered « Je ne sais pas » (sait = false)
    exemple: str  # latest question of the theme left without answer, else the latest one


class QuestionsMetriques(BaseModel):
    """Questions asked to HAL over [depuis, jusqua) (O23): the sector's and the Formation ones."""

    total: int
    sans_reponse: int
    simulees: int  # simulated history questions (hal-historique) among `total`
    par_theme: list[ThemeQuestions]  # 5 at most, most asked first


class MetriquesResponse(BaseModel):
    secteur: str
    depuis: str
    jusqua: str
    fuseau: str
    total: int
    ouverts: int
    regles: int
    simulees: int  # simulated history reports (hal-historique) among `total`
    ecart: int  # total - precedente.total
    resolution_moyenne: ResolutionMoyenne
    par_organe: list[Compte]
    par_materiel: list[Compte]
    par_lieu: list[Compte]
    recurrents: list[Recurrent]
    precedente: Periode
    questions: QuestionsMetriques | None = None  # O23: absent when the question log is off


class BriefMetriques(BaseModel):
    """The line of the brief, ready to show, with its detailed figures."""

    texte: str  # « Cette semaine sur ton secteur : 7 portes, 2 freins. »
    alerte: str | None  # « Problème qui revient : porte, voie 11, 7 fois. », or None
    detail: MetriquesResponse

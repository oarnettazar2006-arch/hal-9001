"""Report card (« fiche de signalement ») in the shape of docs/API.md.

Every field may be empty in a draft: an unknown value stays "" rather than
being invented. The agent fills the gaps before POST /signalements.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, field_validator

Gravite = Literal["haute", "moyenne", "basse", ""]
Statut = Literal["ouvert", "resolu"]
Nature = Literal["probleme", "reparation"]

# Fields the agent must fill before a report is stored. `lieu` may stay
# empty: the sector already says where the problem is.
REQUIRED_FIELDS = ("materiel", "organe", "heure", "secteur", "gravite", "description", "auteur")


class FicheBase(BaseModel):
    """A report without id: the draft from /transcrire, or the agent's input."""

    model_config = ConfigDict(extra="ignore")

    materiel: str = ""
    organe: str = ""
    heure: str = ""
    lieu: str = ""
    secteur: str = ""
    gravite: Gravite = ""
    description: str = ""
    statut: Statut = "ouvert"
    auteur: str = ""
    transcription: str = ""

    @field_validator("materiel", "organe", "heure", "lieu", "secteur", "description", "auteur", "transcription", mode="before")
    @classmethod
    def _strip(cls, value: object) -> object:
        if value is None:
            return ""
        return value.strip() if isinstance(value, str) else value

    def missing_fields(self) -> list[str]:
        return [name for name in REQUIRED_FIELDS if not getattr(self, name)]


class Resolution(BaseModel):
    """Who closed a report, at what server time, and how."""

    par: str
    le: str  # ISO 8601, Europe/Paris, set by the server
    note: str


class Fiche(FicheBase):
    """A stored report, with its id (sig_...). `resolution` is null while open."""

    id: str
    resolution: Resolution | None = None


class StatusUpdate(BaseModel):
    """Body of PATCH /signalements/<id>.

    Resolve: { "statut": "resolu", "par": "Quentin", "note": "Capteur remplacé." }
    Reopen:  { "statut": "ouvert" }
    """

    model_config = ConfigDict(extra="ignore")

    statut: Statut
    par: str = ""
    note: str = ""

    @field_validator("par", "note", mode="before")
    @classmethod
    def _strip(cls, value: object) -> object:
        if value is None:
            return ""
        return value.strip() if isinstance(value, str) else value


class Proposal(BaseModel):
    """What Ministral must answer: strict JSON, nothing else.

    The same class gives Ollama its JSON schema and validates the answer.
    """

    model_config = ConfigDict(extra="forbid")

    materiel: str
    organe: str
    heure: str
    lieu: str
    secteur: str
    gravite: Gravite
    description: str
    # O05, same call: does the note report a problem or a repair?
    nature: Nature


class CloturePossible(BaseModel):
    """An open report the dictated repair may close. Closing still needs a PATCH."""

    id: str
    texte: str  # « Ce message règle-t-il le problème de Léna de 9h04 ? »


class DraftResponse(BaseModel):
    transcription: str
    fiche: FicheBase
    # False when the local AI did not answer: only the description is filled.
    assistee: bool
    # "" when the AI did not answer.
    nature: Nature | Literal[""] = ""
    cloture_possible: CloturePossible | None = None


class FicheResponse(BaseModel):
    fiche: Fiche

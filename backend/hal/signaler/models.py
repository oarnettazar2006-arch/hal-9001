"""Report card (« fiche de signalement ») in the shape of docs/API.md.

Every field may be empty in a draft: an unknown value stays "" rather than
being invented. The agent fills the gaps before POST /signalements.
"""

from __future__ import annotations

from typing import Literal

from pydantic import UUID4, BaseModel, ConfigDict, Field, field_validator

from hal.calcul import Calcul

Gravite = Literal["haute", "moyenne", "basse", ""]
Statut = Literal["ouvert", "resolu"]
Nature = Literal["probleme", "reparation"]
# Draft fields whose value comes from the photo only (O11): the agent confirms them.
PhotoField = Literal["materiel", "lieu", "organe"]

# Front path of a stored photo: the Next.js relay serves it under /api.
PHOTO_URL = "/api/signalements/{id}/photo"

# Fields the agent must fill before a report is stored. `lieu` may stay
# empty: the sector already says where the problem is. `materiel` and
# `organe` are never empty: unsaid, they read NOT_GIVEN (T01).
REQUIRED_FIELDS = ("materiel", "organe", "heure", "secteur", "gravite", "description", "auteur")
NOT_GIVEN = "Non précisé"


class FicheBase(BaseModel):
    """A report without id: the draft from /transcrire, or the agent's input."""

    model_config = ConfigDict(extra="ignore")

    # Checked even when not given, so an empty draft also reads NOT_GIVEN (T01).
    materiel: str = Field("", validate_default=True)
    organe: str = Field("", validate_default=True)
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

    @field_validator("materiel", "organe")
    @classmethod
    def _not_given(cls, value: str) -> str:
        # T01: a free note from any trade may name no equipment or part. The
        # card still goes through, with a visible placeholder the agent can
        # correct, never an invented value.
        return value or NOT_GIVEN

    def missing_fields(self) -> list[str]:
        return [name for name in REQUIRED_FIELDS if not getattr(self, name)]


class Resolution(BaseModel):
    """Who closed a report, when, and how."""

    par: str
    # ISO 8601, Europe/Paris. O27: the time said in the repair note when it is
    # plausible (between the report and now), else the server time of the PATCH.
    le: str
    note: str


class DraftCard(FicheBase):
    """The same operation follows a draft from transcription through retries."""

    operation_id: UUID4 | None = None


class Fiche(FicheBase):
    """A stored report, with its id (sig_...). `resolution` is null while open.

    `photo_url` is set by the server when a photo was joined at validation
    (O11), else null. A value sent by the front is ignored (FicheBase).
    """

    id: str
    resolution: Resolution | None = None
    photo_url: str | None = None


class StatusUpdate(BaseModel):
    """Body of PATCH /signalements/<id>.

    Resolve: { "statut": "resolu", "par": "Quentin", "note": "Capteur remplacé." }
    Resolve from a repair note (O27): the same, plus "heure", the `fiche.heure`
    of the repair draft (« il est 14h10 » -> "2026-12-05T14:10:00+01:00").
    Reopen:  { "statut": "ouvert" }
    """

    model_config = ConfigDict(extra="ignore")

    statut: Statut
    par: str = ""
    note: str = ""
    # O27, optional: when the repair was done, as said in the note (ISO 8601).
    heure: str = ""

    @field_validator("par", "note", "heure", mode="before")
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


class PhotoProposal(Proposal):
    """The same proposal when a photo is joined (O11).

    `texte_visible`: the inscriptions the model reads on the equipment, copied
    as written. The server only accepts a number read on the photo if it is
    in this text, and flags it so the agent confirms it.
    """

    texte_visible: str


class CloturePossible(BaseModel):
    """An open report the dictated repair may close. Closing still needs a PATCH."""

    id: str
    texte: str  # « Ce message règle-t-il le problème de Léna de 9h04 ? »


class DraftResponse(BaseModel):
    transcription: str
    fiche: DraftCard
    # False when the local AI did not answer: only the description is filled.
    assistee: bool
    # "" when the AI did not answer.
    nature: Nature | Literal[""] = ""
    cloture_possible: CloturePossible | None = None
    # O11. Model-attributed image fields absent from the note. Confirm against the original.
    lu_sur_photo: list[PhotoField] = []
    # O11. Inscriptions read on the photo, "" without photo or without text.
    texte_photo: str = ""
    # O25. Local models really called (Whisper, Ministral, bge-m3) and server time.
    calcul: Calcul | None = None


class FicheResponse(BaseModel):
    fiche: Fiche

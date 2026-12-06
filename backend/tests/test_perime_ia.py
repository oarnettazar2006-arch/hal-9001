"""J23, version B: « Peut-être périmé » computed by the local model (hal/formation/perime.py).

Simulated adapters only: the index, the repository and the model are fakes.
"""

from __future__ import annotations

import json

from hal.formation.perime import StaleChecker
from hal.models import Answer, Source
from hal.signaler.models import Fiche, Resolution
from hal.signaler.store import TerrainHit

MICHEL = Source(
    type="document",
    id="doc_michel_interview",
    titre="Michel · interview écrite",
    auteur="Michel",
    page=2,
    url="/media/michel-interview.pdf#page=2",
)
ANSWER = Answer(
    reponse="Quand une voiture ne refroidit plus, on vérifie d'abord le disjoncteur du groupe de climatisation dans l'armoire électrique [1].",
    sources=[MICHEL],
    sait=True,
)
QUESTION = "Que faire quand la climatisation d'une voiture ne refroidit plus ?"
MARC_NOTE = (
    "Filtre du groupe de clim nettoyé. Sur la 62B, le disjoncteur du groupe de clim n'est plus dans "
    "l'armoire électrique : il a été déplacé en toiture."
)
MARC_SENTENCE = "Sur la 62B, le disjoncteur du groupe de clim n'est plus dans l'armoire électrique : il a été déplacé en toiture."


def fiche(report_id: str, note: str | None, par: str = "Marc", le: str = "2026-12-01T14:00:00+01:00") -> Fiche:
    return Fiche(
        id=report_id,
        materiel="Rame 62B",
        organe="Climatisation",
        heure="2026-12-01T10:45:00+01:00",
        lieu="Gare de Lyon, voie 11",
        secteur="gare-de-lyon-suisse",
        gravite="moyenne",
        description="La voiture 1 ne refroidit plus, le groupe de clim s'arrête seul.",
        statut="resolu" if note is not None else "ouvert",
        auteur="Paul",
        resolution=Resolution(par=par, le=le, note=note) if note is not None else None,
    )


class FakeEmbedder:
    def embed(self, texts: list[str]) -> list[list[float]]:
        return [[0.0] for _ in texts]

    def ping(self) -> bool:
        return True


class FakeIndex:
    def __init__(self, hits: list[tuple[str, float]]) -> None:
        self._hits = hits

    def search(self, vector, top_k, *, sector=None):
        return [TerrainHit(report_id=i, description="", distance=d, metadata={}) for i, d in self._hits][:top_k]


class FakeRepository:
    def __init__(self, fiches: list[Fiche]) -> None:
        self._fiches = {f.id: f for f in fiches}

    def get(self, report_id: str):
        return self._fiches.get(report_id)


class FakeChat:
    def __init__(self, reply: dict | str | Exception) -> None:
        self.reply = reply
        self.calls: list[str] = []

    def chat(self, system, user, *, json_schema=None, images=None) -> str:
        self.calls.append(user)
        assert json_schema is not None
        if isinstance(self.reply, Exception):
            raise self.reply
        return self.reply if isinstance(self.reply, str) else json.dumps(self.reply)


def checker(chat: FakeChat, fiches: list[Fiche], hits: list[tuple[str, float]]) -> StaleChecker:
    return StaleChecker(
        repository=FakeRepository(fiches),
        index=FakeIndex(hits),
        embedder=FakeEmbedder(),
        chat=chat,
        timezone="Europe/Paris",
        top_k=4,
        max_distance=0.58,
    )


def test_contradicting_note_gives_the_alert_with_the_note_as_source():
    chat = FakeChat({"contredit": True, "note": 1, "phrase": MARC_SENTENCE})
    alert = checker(chat, [fiche("sig_marc", MARC_NOTE)], [("sig_marc", 0.40)]).check(QUESTION, ANSWER)
    assert alert is not None
    assert alert.constat == MARC_SENTENCE
    assert alert.source.type == "signalement"
    assert alert.source.id == "sig_marc"
    assert alert.source.auteur == "Marc"
    assert alert.source.titre == "Marc, 14h00"
    assert alert.source.date == "2026-12-01T14:00:00+01:00"
    assert MARC_SENTENCE in (alert.source.extrait or "")
    assert len(chat.calls) == 1 and "[1] " + MARC_NOTE in chat.calls[0]


def test_confirming_note_gives_no_alert():
    chat = FakeChat({"contredit": False, "note": 0, "phrase": ""})
    alert = checker(chat, [fiche("sig_julie", "Disjoncteur du groupe de clim relancé.")], [("sig_julie", 0.35)]).check(
        QUESTION, ANSWER
    )
    assert alert is None


def test_invented_sentence_is_dropped():
    chat = FakeChat({"contredit": True, "note": 1, "phrase": "Le disjoncteur est sous le plancher."})
    assert checker(chat, [fiche("sig_marc", MARC_NOTE)], [("sig_marc", 0.40)]).check(QUESTION, ANSWER) is None


def test_note_number_out_of_range_is_dropped():
    chat = FakeChat({"contredit": True, "note": 3, "phrase": MARC_SENTENCE})
    assert checker(chat, [fiche("sig_marc", MARC_NOTE)], [("sig_marc", 0.40)]).check(QUESTION, ANSWER) is None


def test_no_close_resolved_note_means_no_model_call():
    chat = FakeChat({"contredit": True, "note": 1, "phrase": MARC_SENTENCE})
    far = checker(chat, [fiche("sig_marc", MARC_NOTE)], [("sig_marc", 0.70)])
    still_open = checker(chat, [fiche("sig_open", None)], [("sig_open", 0.30)])
    assert far.check(QUESTION, ANSWER) is None
    assert still_open.check(QUESTION, ANSWER) is None
    assert chat.calls == []


def test_unknown_answer_or_field_card_only_means_no_model_call():
    chat = FakeChat({"contredit": True, "note": 1, "phrase": MARC_SENTENCE})
    c = checker(chat, [fiche("sig_marc", MARC_NOTE)], [("sig_marc", 0.40)])
    assert c.check(QUESTION, Answer.unknown()) is None
    card = Source(type="document", id="carte", titre="Retour terrain · Clim", auteur="Retour terrain")
    assert c.check(QUESTION, Answer(reponse="Réponse [1].", sources=[card], sait=True)) is None
    assert chat.calls == []


def test_model_error_or_bad_json_never_breaks_the_answer():
    for reply in (RuntimeError("Ollama éteint"), "pas du json", json.dumps([1, 2])):
        chat = FakeChat(reply)
        assert checker(chat, [fiche("sig_marc", MARC_NOTE)], [("sig_marc", 0.40)]).check(QUESTION, ANSWER) is None


# Route POST /formation/question -------------------------------------------------


class FixedChecker:
    """Stands for StaleChecker in the route: returns a fixed alert, counts calls."""

    def __init__(self, alert) -> None:
        self.alert = alert
        self.calls = 0

    def check(self, question, answer):
        self.calls += 1
        return self.alert


def test_route_without_checker_has_no_field(client, ingested, chat):
    chat.answer = "On contrôle la pression du circuit avant chaque départ [1]."
    body = client.post("/formation/question", json={"question": "Comment contrôler la pression des freins ?"}).json()
    assert body["sait"] is True
    assert "peut_etre_perime" not in body


def test_route_with_checker_adds_the_alert(client, services, ingested, chat):
    alert = checker(FakeChat({"contredit": True, "note": 1, "phrase": MARC_SENTENCE}), [fiche("sig_marc", MARC_NOTE)], [("sig_marc", 0.4)]).check(
        QUESTION, ANSWER
    )
    services.stale = FixedChecker(alert)
    chat.answer = "On contrôle la pression du circuit avant chaque départ [1]."
    body = client.post("/formation/question", json={"question": "Comment contrôler la pression des freins ?"}).json()
    assert services.stale.calls == 1
    assert body["peut_etre_perime"]["constat"] == MARC_SENTENCE
    assert body["peut_etre_perime"]["source"]["id"] == "sig_marc"


def test_route_does_not_check_an_unknown_answer(client, services, ingested, chat):
    services.stale = FixedChecker(None)
    body = client.post("/formation/question", json={"question": "Quelle est la recette de la tarte aux pommes ?"}).json()
    assert body["sait"] is False
    assert services.stale.calls == 0
    assert "peut_etre_perime" not in body


def test_setting_is_off_by_default(settings):
    assert settings.formation_perime is False

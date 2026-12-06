"""J24: the optional `peut_etre_perime` field of a Formation answer.

No detection runs on the server yet: the field defaults to None and any answer
built without it stays valid. Only the demo replay sets it (docs/API.md).
"""

from hal.models import Answer, MaybeStale, Source


def test_answer_without_alert_stays_valid():
    answer = Answer(reponse="Réponse [1].", sources=[], sait=True)
    assert answer.peut_etre_perime is None
    # Left out of the JSON: the contract of every other answer does not change.
    assert "peut_etre_perime" not in answer.model_dump()
    assert "peut_etre_perime" not in answer.model_dump_json()


def test_unknown_answer_has_no_alert():
    assert Answer.unknown().peut_etre_perime is None


def test_alert_round_trip():
    note = Source(
        type="signalement",
        id="sig_3381216d5fd3",
        titre="Marc, 14h00",
        auteur="Marc",
        date="2026-12-01T14:00:00+01:00",
        extrait="Le disjoncteur a été déplacé en toiture.",
    )
    answer = Answer(
        reponse="Réponse [1].",
        sources=[],
        sait=True,
        peut_etre_perime=MaybeStale(source=note, constat="Le disjoncteur a été déplacé en toiture."),
    )
    again = Answer.model_validate(answer.model_dump())
    assert again.peut_etre_perime is not None
    assert again.peut_etre_perime.source.type == "signalement"
    assert again.peut_etre_perime.constat == "Le disjoncteur a été déplacé en toiture."

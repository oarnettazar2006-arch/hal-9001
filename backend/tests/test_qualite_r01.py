"""R01 · behaviour pinned before two clean-ups flagged by ruff (B023, PLW2901).

`keep_cited_sentences` (« aucune phrase sans citation ») and `chunk_document` (a
chunk never spans two pages) must give the same output before and after the
refactor. These tests passed on the code before it, unchanged.
"""

from __future__ import annotations

from hal.formation.answer import keep_cited_sentences
from hal.formation.documents import Page, chunk_document


def test_keep_cited_sentences_drops_uncited_and_hedged_sentences() -> None:
    text = "La porte se bloque [1]. Phrase sans source. Réarmer le disjoncteur [2]. Je ne sais pas [1]."

    assert keep_cited_sentences(text, valid=2) == "La porte se bloque [1]. Réarmer le disjoncteur [2]."


def test_keep_cited_sentences_ignores_out_of_range_markers() -> None:
    assert keep_cited_sentences("Une phrase [3]. Une autre [2].", valid=2) == "Une autre [2]."
    assert keep_cited_sentences("Rien de cité [0].", valid=2) == ""


def test_keep_cited_sentences_splits_groups_and_moves_markers_before_the_stop() -> None:
    assert keep_cited_sentences("Couper le courant. [1, 3]", valid=2) == "Couper le courant [1][3]."


def test_chunk_document_never_spans_two_pages() -> None:
    pages = [
        Page(1, "Premier paragraphe court.\n\nDeuxième paragraphe court."),
        Page(2, "Troisième paragraphe."),
    ]

    chunks = chunk_document(pages, max_characters=30, overlap_units=1)

    assert [(chunk.index, chunk.text, chunk.page) for chunk in chunks] == [
        (0, "Premier paragraphe court.", 1),
        (1, "Deuxième paragraphe court.", 1),
        (2, "Troisième paragraphe.", 2),
    ]


def test_chunk_document_repeats_the_last_unit_within_a_page_only() -> None:
    pages = [Page(4, "Un.\n\nDeux.\n\nTrois."), Page(5, "Quatre.")]

    chunks = chunk_document(pages, max_characters=9, overlap_units=1)

    assert [(chunk.text, chunk.page) for chunk in chunks] == [
        ("Un. Deux.", 4),
        ("Deux. Trois.", 4),  # « Deux. » repeated: 12 characters, within 1.5 x 9
        ("Quatre.", 5),  # never « Trois. Quatre. »: a chunk stays on its page
    ]

"""Written interviews (.txt, .md, .pdf) in the Formation base (task O08)."""

from __future__ import annotations

import re
from pathlib import Path

import pytest
from fakes import MICHEL_PDF_PAGES, answer_only, make_pdf

from hal.formation.answer import FormationService
from hal.formation.chunking import Chunk
from hal.formation.documents import DocumentError, Page, chunk_document, clean_markdown, read_document
from hal.formation.ingest import default_media_id, ingest_document
from hal.formation.store import Hit, MediaInfo

MICHEL_TXT = """Interview écrite simulée de Michel, expert fictif.

Question : une porte ne se verrouille plus, que faire ?

Réponse : on réarme la porte depuis le pupitre du conducteur. Si le réarmement ne suffit pas, on vérifie le capteur de fin de course.
"""

MICHEL_MD = """# Interview écrite simulée de Michel

> Expert fictif, contenu simulé.

## Les portes

- **Question** : une porte ne se verrouille plus, que faire ?
- **Réponse** : on réarme la porte depuis le [pupitre](https://exemple.invalid) du conducteur.
"""


def document(file_name: str, media_id: str) -> MediaInfo:
    return MediaInfo(
        media_id=media_id,
        file_name=file_name,
        title="Michel · interview écrite",
        author="Michel",
        media_type="document",
    )


@pytest.fixture
def michel_pdf(tmp_path: Path) -> Path:
    path = tmp_path / "michel-interview.pdf"
    path.write_bytes(make_pdf(MICHEL_PDF_PAGES))
    return path


@pytest.fixture
def pdf_ingested(michel_pdf, settings, store, embedder):
    return ingest_document(
        michel_pdf,
        document("michel-interview.pdf", "doc_michel_interview"),
        settings=settings,
        embedder=embedder,
        store=store,
    )


class CitingChat:
    """Cites the excerpt that contains `keyword`, as a careful model would."""

    def __init__(self, keyword: str) -> None:
        self.keyword = keyword
        self.calls: list[str] = []

    def chat(self, system: str, user: str, *, json_schema: dict | None = None) -> str:
        self.calls.append(user)
        for number, body in re.findall(r"\[(\d+)\] (.*?)(?=\n\n\[\d+\] |\Z)", user, flags=re.S):
            if self.keyword in body:
                return f"Réponse tirée de l'extrait [{number}]."
        return "Je ne sais pas."


def service(store, embedder, chat, settings) -> FormationService:
    return FormationService(
        store=store,
        embedder=embedder,
        chat=chat,
        top_k=settings.formation_top_k,
        max_distance=settings.formation_max_distance,
        context_distance=settings.formation_context_distance,
    )


# --- Reading -------------------------------------------------------------------


def test_read_txt_is_one_page_without_number(tmp_path):
    path = tmp_path / "michel.txt"
    path.write_text(MICHEL_TXT, encoding="utf-8")

    [page] = read_document(path)

    assert page.number is None
    assert "pupitre du conducteur" in page.text


def test_read_md_drops_markdown_marks(tmp_path):
    path = tmp_path / "michel.md"
    path.write_text(MICHEL_MD, encoding="utf-8")

    [page] = read_document(path)

    assert "on réarme la porte depuis le pupitre du conducteur" in page.text
    for mark in ("#", "**", "](", "> ", "- "):
        assert mark not in page.text


def test_read_pdf_keeps_page_numbers(michel_pdf):
    pages = read_document(michel_pdf)

    assert [page.number for page in pages] == [1, 2]
    assert "réarme la porte" in pages[0].text
    assert "freinage" in pages[1].text


def test_pdf_ligatures_become_letters(tmp_path):
    path = tmp_path / "ligature.pdf"
    path.write_bytes(make_pdf([["vérifier le joint"]]))
    from unittest.mock import patch

    with patch("pypdf.PageObject.extract_text", return_value="v\u00e9ri\ufb01er le joint"):
        [page] = read_document(path)

    assert page.text == "vérifier le joint"


def test_pdf_without_text_is_refused(tmp_path):
    from pypdf import PdfWriter

    writer = PdfWriter()
    writer.add_blank_page(width=595, height=842)
    path = tmp_path / "scan.pdf"
    with path.open("wb") as handle:
        writer.write(handle)

    with pytest.raises(DocumentError, match="Aucun texte"):
        read_document(path)


def test_unknown_or_missing_file_is_refused(tmp_path):
    other = tmp_path / "notes.docx"
    other.write_bytes(b"x")
    with pytest.raises(DocumentError, match="non pris en charge"):
        read_document(other)
    with pytest.raises(DocumentError, match="introuvable"):
        read_document(tmp_path / "absent.pdf")


def test_clean_markdown_keeps_link_text():
    assert clean_markdown("voir [le pupitre](http://x) **vite**") == "voir le pupitre vite"


# --- Chunking ------------------------------------------------------------------


def test_chunks_pack_paragraphs_with_overlap_and_never_cross_pages():
    paragraph = "Phrase de quatre-vingts caractères environ, pour remplir un morceau du document."
    pages = [Page(1, "\n\n".join([paragraph] * 5)), Page(2, "Une seule ligne sur la page deux.")]

    chunks = chunk_document(pages, max_characters=300, overlap_units=1)

    assert [chunk.page for chunk in chunks] == [1, 1, 2]
    assert all(len(chunk.text) <= 300 for chunk in chunks)
    # The last paragraph of a chunk opens the next one on the same page.
    assert chunks[1].text.startswith(paragraph)
    assert chunks[0].text.count(paragraph) == 3
    assert chunks[2].text == "Une seule ligne sur la page deux."
    assert [chunk.index for chunk in chunks] == [0, 1, 2]


def test_a_long_paragraph_is_cut_at_sentence_ends():
    long_paragraph = " ".join(f"Phrase numéro {n} du long paragraphe de Michel." for n in range(20))

    chunks = chunk_document([Page(None, long_paragraph)], max_characters=300)

    assert len(chunks) > 1
    assert all(len(chunk.text) <= 300 for chunk in chunks)
    assert all(chunk.text.endswith(".") for chunk in chunks)


# --- Ingestion -----------------------------------------------------------------


@pytest.mark.parametrize(
    ("name", "content"),
    [("michel.txt", MICHEL_TXT), ("michel.md", MICHEL_MD)],
)
def test_ingest_text_and_markdown(tmp_path, settings, store, embedder, name, content):
    path = tmp_path / name
    path.write_text(content, encoding="utf-8")

    result = ingest_document(path, document(name, default_media_id(path)), settings=settings, embedder=embedder, store=store)

    assert result.stored >= 1
    assert store.count() == result.stored
    [vector] = embedder.embed(["réarmer la porte depuis le pupitre"])
    hit = store.search(vector, top_k=1)[0]
    assert hit.media_type == "document"
    assert hit.page is None
    source = hit.to_source()
    assert source.type == "document"
    assert source.minute is None
    assert source.page is None
    assert source.url == f"/media/{name}"


def test_ingest_pdf_stores_pages_and_logs_four_steps(michel_pdf, settings, store, embedder):
    lines: list[str] = []
    result = ingest_document(
        michel_pdf,
        document("michel-interview.pdf", "doc_michel_interview"),
        settings=settings,
        embedder=embedder,
        store=store,
        log=lines.append,
    )

    assert result.pages == 2
    assert {chunk.page for chunk in result.chunks} == {1, 2}
    assert [line[:3] for line in lines if line[:1].isdigit()] == ["1/4", "2/4", "3/4", "4/4"]

    [vector] = embedder.embed(["pression du circuit de freinage"])
    hit = store.search(vector, top_k=1)[0]
    assert hit.page == 2
    assert hit.to_source().model_dump() == {
        "type": "document",
        "id": "doc_michel_interview",
        "titre": "Michel · interview écrite",
        "auteur": "Michel",
        "date": None,
        "minute": None,
        "page": 2,
        "url": "/media/michel-interview.pdf#page=2",
        # O25: the exact text of the cited chunk of page 2.
        "extrait": "Question : que vérifier sur les freins avant le départ ? Réponse : on contrôle la pression du circuit de freinage avant chaque départ.",
    }


def test_reingesting_a_document_replaces_its_chunks(pdf_ingested, michel_pdf, settings, store, embedder):
    again = ingest_document(
        michel_pdf,
        document("michel-interview.pdf", "doc_michel_interview"),
        settings=settings,
        embedder=embedder,
        store=store,
    )

    assert store.count() == again.stored == pdf_ingested.stored


def test_default_document_ids():
    assert default_media_id(Path("Michel Interview.pdf")) == "doc_michel_interview"
    assert default_media_id(Path("notes.md")) == "doc_notes"
    assert default_media_id(Path("notes.txt")) == "doc_notes"


# --- Answers -------------------------------------------------------------------


def test_answer_cites_the_right_pdf_page(pdf_ingested, settings, store, embedder):
    chat = CitingChat("freinage")

    answer = service(store, embedder, chat, settings).answer("Que vérifier sur le freinage avant le départ ?")

    assert answer.sait is True
    [source] = answer.sources
    assert source.type == "document"
    assert source.page == 2
    assert source.minute is None
    assert source.url == "/media/michel-interview.pdf#page=2"
    # The model is told the page of each excerpt.
    assert "document, page 2" in chat.calls[0]


def test_video_and_document_cited_in_the_same_answer(ingested, pdf_ingested, client, chat):
    chat.answer = "Un [1]. Deux [2]. Trois [3]. Quatre [4]."

    response = client.post("/formation/question", json={"question": "Comment réarmer une porte qui ne se verrouille plus ?"})

    body = response.json()
    assert response.status_code == 200
    assert body["sait"] is True
    types = {source["type"] for source in body["sources"]}
    assert types == {"video", "document"}
    for source in body["sources"]:
        if source["type"] == "document":
            assert source["minute"] is None
            assert source["url"] == f"/media/michel-interview.pdf#page={source['page']}"
        else:
            assert source["page"] is None
            assert "#t=" in source["url"]


def test_unknown_below_threshold_without_calling_the_model(pdf_ingested, client, chat):
    response = client.post("/formation/question", json={"question": "Comment remplacer un pantographe ?"})

    assert answer_only(response.json()) == {"reponse": "Je ne sais pas.", "sources": [], "sait": False}
    assert chat.calls == []


def test_hit_to_source_for_the_brief_bridge():
    """O04 builds its bridge with Hit.to_source(): a document must come out right."""

    hit = Hit(
        chunk_id="doc_michel_interview:0001",
        text="On réarme la porte depuis le pupitre.",
        distance=0.2,
        media_id="doc_michel_interview",
        file_name="michel interview.pdf",
        title="Michel · interview écrite",
        author="Michel",
        start=0.0,
        end=0.0,
        date=None,
        media_type="document",
        page=3,
    )

    source = hit.to_source()

    assert (source.type, source.page, source.minute) == ("document", 3, None)
    assert source.url == "/media/michel%20interview.pdf#page=3"


def test_chunk_page_defaults_to_none_for_media():
    assert Chunk(index=0, text="x", start=1.0, end=2.0).page is None


def test_excerpts_of_the_same_page_share_one_source():
    from hal.formation.answer import cite

    def page_hit(index: int, page: int) -> Hit:
        return Hit(
            chunk_id=f"doc_michel:{index:04d}",
            text="...",
            distance=0.2,
            media_id="doc_michel",
            file_name="michel.pdf",
            title="Michel",
            author="Michel",
            start=0.0,
            end=0.0,
            date=None,
            media_type="document",
            page=page,
        )

    hits = [page_hit(0, 1), page_hit(1, 1), page_hit(2, 2)]

    answer = cite("Un [1]. Deux [2][1]. Trois [3].", hits)

    assert answer.reponse == "Un [1]. Deux [1]. Trois [2]."
    assert [source.page for source in answer.sources] == [1, 2]

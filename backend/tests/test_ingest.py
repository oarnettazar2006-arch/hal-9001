import json
from pathlib import Path

from conftest import MICHEL
from fakes import MICHEL_SEGMENTS, FakeTranscriber, fake_extract

from hal.formation.ingest import default_media_id, ingest_media, slugify


def test_ingest_stores_dated_chunks_with_provenance(ingested, store, embedder):
    assert len(ingested.segments) == 5
    assert len(ingested.chunks) == 2
    assert ingested.stored == 2
    assert ingested.total_in_base == 2
    assert ingested.dimension == embedder.dimension

    [vector] = embedder.embed(["pression des freins"])
    hit = store.search(vector, top_k=1)[0]
    # What the brief bridge (O04) needs: file, start, end, author, title.
    assert hit.media_id == "vid_michel_portes"
    assert hit.file_name == "michel-portes.mp4"
    assert (hit.start, hit.end) == (40.0, 55.0)
    assert hit.author == "Michel"
    assert hit.title == "Michel · portes"
    assert hit.date is None


def test_ingest_writes_the_dated_transcript(ingested):
    saved = json.loads(ingested.transcript_path.read_text(encoding="utf-8"))

    assert saved["media_id"] == "vid_michel_portes"
    assert saved["segments"][1] == {
        "debut": 6.0,
        "fin": 14.0,
        "texte": MICHEL_SEGMENTS[1].text,
    }


def test_ingesting_the_same_media_twice_replaces_its_chunks(ingested, settings, store, embedder):
    again = ingest_media(
        Path("michel-portes.mp4"),
        MICHEL,
        settings=settings,
        transcriber=FakeTranscriber(MICHEL_SEGMENTS[:3]),
        embedder=embedder,
        store=store,
        extract=fake_extract,
    )

    assert again.stored == 1
    assert store.count() == 1


def test_ingest_logs_each_step(settings, store, embedder):
    lines: list[str] = []
    ingest_media(
        Path("michel-portes.mp4"),
        MICHEL,
        settings=settings,
        transcriber=FakeTranscriber(MICHEL_SEGMENTS),
        embedder=embedder,
        store=store,
        extract=fake_extract,
        log=lines.append,
    )

    steps = [line[:3] for line in lines if line[:1].isdigit()]
    assert steps == ["1/5", "2/5", "3/5", "4/5", "5/5"]


def test_default_ids(tmp_path):
    assert slugify("Michel Portes Été") == "michel_portes_ete"
    assert default_media_id(tmp_path / "Michel Portes.mp4") == "vid_michel_portes"
    assert default_media_id(Path("note.m4a")) == "aud_note"

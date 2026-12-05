from hal.ai.base import Segment
from hal.formation.chunking import chunk_segments


def seg(start, end, text):
    return Segment(start, end, text)


def test_groups_close_segments_and_keeps_times():
    chunks = chunk_segments(
        [seg(0, 4, "un"), seg(4, 8, "deux"), seg(8.5, 12, "trois")],
        max_characters=100,
        max_gap_seconds=4,
    )

    assert len(chunks) == 1
    assert chunks[0].text == "un deux trois"
    assert (chunks[0].start, chunks[0].end) == (0, 12)


def test_long_pause_starts_a_new_chunk_without_overlap():
    chunks = chunk_segments(
        [seg(0, 4, "avant"), seg(20, 24, "après")],
        max_characters=100,
        max_gap_seconds=4,
        overlap_segments=1,
    )

    assert [c.text for c in chunks] == ["avant", "après"]
    assert chunks[1].start == 20


def test_size_limit_splits_and_repeats_last_segment():
    chunks = chunk_segments(
        [seg(0, 5, "a" * 40), seg(5, 10, "b" * 40), seg(10, 15, "c" * 40)],
        max_characters=90,
        max_gap_seconds=4,
        overlap_segments=1,
    )

    assert len(chunks) == 2
    assert chunks[0].text == "a" * 40 + " " + "b" * 40
    # The second chunk starts with the overlapped segment, at its own time.
    assert chunks[1].text == "b" * 40 + " " + "c" * 40
    assert (chunks[1].start, chunks[1].end) == (5, 15)
    assert [c.index for c in chunks] == [0, 1]


def test_sorts_segments_and_skips_empty_text():
    chunks = chunk_segments(
        [seg(5, 8, "deux"), seg(0, 4, "un"), seg(8, 9, "  ")],
        max_characters=100,
        max_gap_seconds=4,
    )

    assert [c.text for c in chunks] == ["un deux"]


def test_no_segment_gives_no_chunk():
    assert chunk_segments([], max_characters=100, max_gap_seconds=4) == []

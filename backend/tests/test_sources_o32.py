"""O32: sources of Formation that expire, are reviewed, replaced or withdrawn; upload by the referent.

Server clock (conftest): Saturday 5 December 2026, 12:20 in Paris. The store's
day is fixed to the same date.
"""

from __future__ import annotations

from datetime import date
from pathlib import Path

import pytest
from fakes import make_pdf

from hal.auth.accounts import Account, AuthService
from hal.auth.passwords import hash_password
from hal.auth.sessions import SessionCodec
from hal.config import BACKEND_DIR, Settings
from hal.errors import AiUnavailableError
from hal.formation.sources import SOURCE_MAX_BYTES, one_year_later, sniff
from hal.formation.store import FormationStore, Lifecycle
from hal.models import Source, make_excerpt
from hal.record import Recorded, _step, index_entry, route_pattern

SUISSE = "gare-de-lyon-suisse"
MICHEL_ID = "vid_michel_portes"
DOOR_QUESTION = "Comment débloquer une porte qui ne se verrouille plus ?"
V2_FILE = BACKEND_DIR / "demo" / "procedure-porte-v2.md"
TODAY = date(2026, 12, 5)
SECRET = b"secret-de-test-o32-32-octets-min"
PASSWORDS = {"stagiaire": "mdp-stagiaire", "technicien": "mdp-technicien", "referent": "mdp-referent", "admin": "mdp-admin"}
LEVELS = {"stagiaire": 1, "technicien": 2, "referent": 3, "admin": 3}
# The relay always sends this header: without it, a loopback client is the local recorder.
THROUGH_RELAY = {"x-forwarded-proto": "http"}
DOORS = [
    ("Léna", "2026-12-05T09:04:00+01:00", "La porte de l'UM ne se verrouille plus. Le réarmement depuis le pupitre ne suffit pas."),
    ("Sami", "2026-12-05T10:15:00+01:00", "Porte de la rame qui ne se verrouille plus malgré le réarmement au pupitre."),
    ("Inès", "2026-12-05T11:30:00+01:00", "La porte ne se verrouille toujours pas, réarmement depuis le pupitre sans effet."),
]


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    # The fake embedder is coarser than bge-m3: wider thresholds, as in test_loop.
    return Settings(
        data_dir=tmp_path / "data",
        formation_max_distance=0.8,
        formation_context_distance=0.9,
        brief_bridge_max_distance=0.8,
        brief_terrain_max_distance=0.8,
        loop_max_distance=0.6,
    )


@pytest.fixture
def store(chroma) -> FormationStore:
    return FormationStore(chroma, today=lambda: TODAY)


@pytest.fixture
def services(services):
    accounts = {
        name: Account(identifiant=name, nom=name.title(), role=name, niveau=LEVELS[name], password_hash=hash_password(pw))
        for name, pw in PASSWORDS.items()
    }
    services.auth = AuthService(accounts, SessionCodec(SECRET, ttl_seconds=3600, clock=lambda: 1_800_000_000.0))
    return services


def login(client, who: str) -> None:
    response = client.post("/auth/connexion", json={"identifiant": who, "mot_de_passe": PASSWORDS[who]})
    assert response.status_code == 200, response.text


def sources(client) -> dict:
    response = client.get("/formation/sources")
    assert response.status_code == 200, response.text
    return response.json()


def by_id(listing: dict) -> dict[str, dict]:
    return {item["media_id"]: item for item in listing["sources"]}


def ask(client, question: str = DOOR_QUESTION) -> dict:
    response = client.post("/formation/question", json={"question": question})
    assert response.status_code == 200, response.text
    return response.json()


def deposit(client, content: bytes, name: str = "procedure.md", **fields) -> object:
    data = {"titre": "Procédure porte, version 2", "auteur": "Nadia (référente formation)", **fields}
    return client.post("/formation/sources", data=data, files={"fichier": (name, content, "application/octet-stream")})


def three_doors_validated(client) -> dict:
    for auteur, heure, description in DOORS:
        response = client.post(
            "/signalements",
            json={"materiel": "Rame 63B", "organe": "Porte", "heure": heure, "lieu": "Gare de Lyon, voie 11",
                  "secteur": SUISSE, "gravite": "haute", "description": description, "auteur": auteur},
        )
        assert response.status_code == 201, response.text
    [proposal] = client.get("/formation/propositions").json()["propositions"]
    response = client.post(f"/formation/propositions/{proposal['id']}/valider", json={"par": "Nadia"})
    assert response.status_code == 200, response.text
    return response.json()["proposition"]


# (1) Status kept in the chunks' metadata, never re-embedded; the search filter --


def test_status_change_rewrites_metadata_only(store, ingested, embedder):
    before = store._collection.get(where={"media_id": MICHEL_ID}, include=["embeddings", "metadatas"])
    calls = len(embedder.calls)

    assert store.set_lifecycle(MICHEL_ID, Lifecycle(statut="retiree", motif="Procédure abandonnée."))

    after = store._collection.get(where={"media_id": MICHEL_ID}, include=["embeddings", "metadatas"])
    assert len(embedder.calls) == calls  # no vector computed
    assert after["ids"] == before["ids"]
    assert [list(v) for v in after["embeddings"]] == [list(v) for v in before["embeddings"]]
    assert {meta["statut"] for meta in after["metadatas"]} == {"retiree"}
    assert {meta["motif"] for meta in after["metadatas"]} == {"Procédure abandonnée."}
    assert store.set_lifecycle("vid_inconnue", Lifecycle()) is False


@pytest.mark.parametrize("statut", ["remplacee", "retiree"])
def test_search_leaves_out_replaced_and_withdrawn_inside_the_query(store, ingested, embedder, statut):
    [vector] = embedder.embed([DOOR_QUESTION])
    assert {hit.media_id for hit in store.search(vector, 10)} == {MICHEL_ID}
    queries = []
    query = store._collection.query
    store._collection.query = lambda **kwargs: queries.append(kwargs) or query(**kwargs)

    store.set_lifecycle(MICHEL_ID, Lifecycle(statut=statut))

    assert store.search(vector, 10) == []
    assert store.search(vector, 10, max_level=1) == []
    # The filter is in the Chroma query itself, next to the level filter (O15).
    assert queries[0]["where"] == {"statut": {"$nin": ["remplacee", "retiree"]}}
    assert queries[1]["where"] == {"$and": [{"niveau": {"$lte": 1}}, {"statut": {"$nin": ["remplacee", "retiree"]}}]}


def test_a_source_to_review_is_still_found(store, ingested, embedder):
    store.set_lifecycle(MICHEL_ID, Lifecycle(statut="a_revoir", motif="Retour terrain validé le 05.12 : 3 signalements"))
    [vector] = embedder.embed([DOOR_QUESTION])

    hits = store.search(vector, 10)

    assert {hit.media_id for hit in hits} == {MICHEL_ID}
    assert {hit.statut for hit in hits} == {"a_revoir"}


# (2) « à revoir »: review date passed (read on the day), or a validated loop card --


def test_a_passed_review_date_reads_to_review(store, ingested, embedder):
    store.set_lifecycle(MICHEL_ID, Lifecycle(revoir_le="2026-12-01"))
    [vector] = embedder.embed([DOOR_QUESTION])

    hit = store.search(vector, 10)[0]

    assert hit.statut == "a_revoir"
    assert hit.avertissement == "À revoir : revue dépassée depuis le 01.12.2026"
    # Computed on reading: nothing written back, the stored status is still in force.
    assert store.lifecycle(MICHEL_ID).statut == "en_vigueur"
    # The review day itself is not passed yet.
    assert Lifecycle(revoir_le="2026-12-05").current(TODAY) == ("en_vigueur", "")
    assert Lifecycle(revoir_le="2026-12-04").current(TODAY) == ("a_revoir", "revue dépassée depuis le 04.12.2026")


def test_a_validated_loop_card_flags_the_bridge_source(client, ingested, store):
    proposal = three_doors_validated(client)

    listing = by_id(sources(client))

    michel = listing[MICHEL_ID]
    assert michel["statut"] == "a_revoir"
    assert michel["motif"] == "Retour terrain validé le 05.12 : 3 signalements"
    assert michel["avertissement"] == "À revoir : Retour terrain validé le 05.12 : 3 signalements"
    # The card itself enters Formation in force.
    card = listing[proposal["source"]["id"]]
    assert card["statut"] == "en_vigueur" and card["auteur"] == "Retour terrain"
    assert sources(client)["a_revoir"] == 1


def test_a_rejected_card_flags_nothing(client, ingested):
    for auteur, heure, description in DOORS:
        client.post("/signalements", json={"materiel": "Rame 63B", "organe": "Porte", "heure": heure, "lieu": "voie 11",
                                           "secteur": SUISSE, "gravite": "haute", "description": description, "auteur": auteur})
    [proposal] = client.get("/formation/propositions").json()["propositions"]
    client.post(f"/formation/propositions/{proposal['id']}/rejeter", json={"par": "Nadia"})

    assert by_id(sources(client))[MICHEL_ID]["statut"] == "en_vigueur"


# (3) Every cited source carries its status, its warning and what it replaced --


def test_a_source_in_force_keeps_the_former_shape():
    source = Source(type="video", id=MICHEL_ID, titre="Michel · portes", auteur="Michel")

    assert set(source.model_dump(mode="json")) == {"type", "id", "titre", "auteur", "date", "minute", "page", "url", "extrait"}


def test_formation_answer_pont_and_brief_question_carry_the_warning(client, ingested, store, chat):
    store.set_lifecycle(MICHEL_ID, Lifecycle(revoir_le="2026-12-01"))
    warning = "À revoir : revue dépassée depuis le 01.12.2026"

    [cited] = ask(client)["sources"]
    assert cited["statut"] == "a_revoir" and cited["avertissement"] == warning

    client.post("/signalements", json={"materiel": "Rame 63B", "organe": "Porte", "heure": DOORS[0][1], "lieu": "voie 11",
                                       "secteur": SUISSE, "gravite": "haute", "description": DOORS[0][2], "auteur": "Léna"})
    brief = client.get("/brief", params={"secteur": SUISSE, "depuis": "2026-12-05T07:00:00+01:00"}).json()
    pont = brief["problemes"][0]["pont"]["source"]
    assert pont["id"] == MICHEL_ID and pont["avertissement"] == warning
    assert "statut" not in brief["problemes"][0]["source"]  # a report has no status

    # Reports come first among the excerpts of the brief question: cite them all.
    chat.answer = "On réarme la porte depuis le pupitre [1][2][3]."
    answer = client.post("/brief/question", json={"secteur": SUISSE, "question": DOOR_QUESTION}).json()
    michel = [source for source in answer["sources"] if source["id"] == MICHEL_ID]
    assert michel and michel[0]["avertissement"] == warning


def test_the_new_version_is_cited_with_what_it_replaces(client, ingested, chat):
    response = deposit(client, V2_FILE.read_bytes(), "procedure-porte-v2.md", remplace=MICHEL_ID)
    assert response.status_code == 201, response.text
    v2 = response.json()["source"]

    [cited] = ask(client)["sources"]

    assert cited["id"] == v2["media_id"]
    assert cited["remplace"] == {"media_id": MICHEL_ID, "titre": "Michel · portes"}
    assert "statut" not in cited and "avertissement" not in cited  # in force
    assert MICHEL_ID not in chat.calls[-1][1]


# (4) Routes: level 3 only, upload checked on its content --------------------


def test_routes_need_a_session(client):
    for response in (
        client.get("/formation/sources", headers=THROUGH_RELAY),
        client.patch(f"/formation/sources/{MICHEL_ID}", json={"statut": "retiree"}, headers=THROUGH_RELAY),
        client.post("/formation/sources", files={"fichier": ("a.md", b"texte", "text/markdown")}, headers=THROUGH_RELAY),
    ):
        assert response.status_code == 401
        assert response.json()["error"]["code"] == "CONNEXION_REQUISE"


@pytest.mark.parametrize(("who", "allowed"), [("stagiaire", False), ("technicien", False), ("referent", True), ("admin", True)])
def test_routes_are_for_level_three(client, ingested, who, allowed):
    login(client, who)

    listing = client.get("/formation/sources", headers=THROUGH_RELAY)
    patch = client.patch(f"/formation/sources/{MICHEL_ID}", json={"statut": "a_revoir"}, headers=THROUGH_RELAY)
    upload = client.post("/formation/sources", data={"titre": "T", "auteur": "A"},
                         files={"fichier": ("a.md", b"Un texte.", "text/markdown")}, headers=THROUGH_RELAY)

    if allowed:
        assert (listing.status_code, patch.status_code, upload.status_code) == (200, 200, 201)
    else:
        assert (listing.status_code, patch.status_code, upload.status_code) == (403, 403, 403)
        assert listing.json()["error"]["code"] == "ACCES_REFUSE"


def test_list_gives_every_field_and_the_count_to_review(client, ingested, store):
    store.set_lifecycle(MICHEL_ID, Lifecycle(revoir_le="2026-12-01"))

    body = sources(client)

    assert body["a_revoir"] == 1
    assert body["sources"] == [{
        "media_id": MICHEL_ID, "titre": "Michel · portes", "auteur": "Michel", "type": "video", "date": None,
        "niveau": 1, "statut": "a_revoir", "revoir_le": "2026-12-01", "motif": "revue dépassée depuis le 01.12.2026",
        "remplace_par": None, "remplace": None, "avertissement": "À revoir : revue dépassée depuis le 01.12.2026",
    }]


def test_patch_sets_a_status_by_hand(client, ingested, chat):
    response = client.patch(f"/formation/sources/{MICHEL_ID}", json={"statut": "a_revoir", "motif": "Nouveau pupitre."})
    assert response.status_code == 200, response.text
    assert response.json()["source"]["avertissement"] == "À revoir : Nouveau pupitre."

    withdrawn = client.patch(f"/formation/sources/{MICHEL_ID}", json={"statut": "retiree"}).json()["source"]
    assert withdrawn["statut"] == "retiree" and withdrawn["avertissement"] == "Retirée."
    assert ask(client)["sait"] is False  # never cited again

    back = client.patch(f"/formation/sources/{MICHEL_ID}", json={"statut": "en_vigueur"}).json()["source"]
    # Back in force means reviewed today: next review one year later.
    assert back["statut"] == "en_vigueur" and back["revoir_le"] == "2027-12-05" and back["avertissement"] is None
    assert ask(client)["sait"] is True


@pytest.mark.parametrize(("body", "status", "code"), [
    ({}, 400, "CHAMP_MANQUANT"),
    ({"statut": "remplacee"}, 400, "REQUETE_INVALIDE"),
    ({"statut": "perimee"}, 400, "REQUETE_INVALIDE"),
    ({"statut": "a_revoir", "revoir_le": "demain"}, 400, "REQUETE_INVALIDE"),
    ({"statut": "a_revoir", "revoir_le": "2200-01-01"}, 400, "REQUETE_INVALIDE"),
    ({"statut": "a_revoir", "motif": "x" * 301}, 400, "REQUETE_INVALIDE"),
])
def test_patch_refuses_bad_values(client, ingested, body, status, code):
    response = client.patch(f"/formation/sources/{MICHEL_ID}", json=body)

    assert response.status_code == status
    assert response.json()["error"]["code"] == code


def test_patch_an_unknown_source(client):
    response = client.patch("/formation/sources/vid_inconnue", json={"statut": "retiree"})

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "SOURCE_INCONNUE"


def test_upload_indexes_and_replaces(client, ingested, settings):
    response = deposit(client, V2_FILE.read_bytes(), "procedure-porte-v2.md", remplace=MICHEL_ID, niveau="1",
                       date="2026-12-05")

    assert response.status_code == 201, response.text
    body = response.json()
    v2, old = body["source"], body["remplacee"]
    assert v2["media_id"].startswith("doc_") and v2["type"] == "document"
    assert v2["statut"] == "en_vigueur" and v2["revoir_le"] == "2027-12-05"  # default: 12 months
    assert v2["remplace"] == {"media_id": MICHEL_ID, "titre": "Michel · portes"}
    assert old["statut"] == "remplacee"
    assert old["remplace_par"] == {"media_id": v2["media_id"], "titre": "Procédure porte, version 2"}
    assert old["avertissement"] == "Remplacée par « Procédure porte, version 2 »."
    listing = by_id(sources(client))
    assert listing[MICHEL_ID]["statut"] == "remplacee" and listing[v2["media_id"]]["date"] == "2026-12-05"


def test_upload_type_is_read_in_the_content_and_the_name_is_random(client, settings):
    pdf = make_pdf([["Procédure frein : on contrôle la pression avant chaque départ."]])

    response = deposit(client, pdf, "../../etc/passwd.txt", titre="Procédure frein")

    assert response.status_code == 201, response.text
    saved = list((settings.data_dir / "sources").iterdir())
    assert len(saved) == 1 and saved[0].suffix == ".pdf"  # a PDF named .txt is a PDF
    assert len(saved[0].stem) == 32 and "passwd" not in saved[0].name
    assert not (settings.data_dir.parent / "etc").exists()


@pytest.mark.parametrize("head", [
    b"\x00\x00\x00\x20ftypisom",  # MP4, MOV, M4A
    b"\x1a\x45\xdf\xa3\x9f\x42\x86",  # WebM
    b"RIFF\x24\x00\x00\x00WAVEfmt ",  # WAV
    b"ID3\x04\x00\x00",  # MP3
    b"OggS\x00\x02",  # Ogg, Opus
])
def test_upload_refuses_video_and_audio(client, settings, head):
    response = deposit(client, head + b"\x00" * 64, "note.md")

    assert response.status_code == 415
    assert response.json()["error"]["code"] == "FORMAT_REFUSE"
    assert "hal-ingest" in response.json()["error"]["message"]
    assert not (settings.data_dir / "sources").exists() or not list((settings.data_dir / "sources").iterdir())


def test_upload_refuses_other_binaries(client):
    response = deposit(client, bytes(range(256)) * 4, "image.md")

    assert response.status_code == 415
    assert response.json()["error"]["code"] == "FORMAT_REFUSE"


def test_upload_over_four_mebibytes(client):
    response = deposit(client, b"a" * (SOURCE_MAX_BYTES + 1), "gros.txt")

    assert response.status_code == 413
    assert response.json()["error"]["code"] == "FICHIER_TROP_LOURD"


def test_request_over_the_upload_budget(client):
    response = deposit(client, b"a" * (5 * 1024 * 1024 + 10), "gros.txt")

    assert response.status_code == 413
    assert response.json()["error"]["code"] == "REQUETE_TROP_LOURDE"


@pytest.mark.parametrize(("fields", "code"), [
    ({"titre": ""}, "CHAMP_MANQUANT"),
    ({"auteur": " "}, "CHAMP_MANQUANT"),
    ({"niveau": "4"}, "REQUETE_INVALIDE"),
    ({"revoir_le": "31/12/2027"}, "REQUETE_INVALIDE"),
    ({"remplace": "vid_inconnue"}, "SOURCE_INCONNUE"),
])
def test_upload_refuses_bad_fields(client, fields, code):
    response = deposit(client, b"Un texte.", "a.md", **fields)

    assert response.json()["error"]["code"] == code


def test_upload_without_a_file(client):
    response = client.post("/formation/sources", data={"titre": "T", "auteur": "A"}, files={"autre": ("a.md", b"x")})

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "CHAMP_MANQUANT"


def test_upload_with_ollama_off_changes_nothing(client, ingested, settings, store):
    class Down:
        def embed(self, texts):
            raise AiUnavailableError("Ollama éteint")

    client.app.state.services.sources._embedder = Down()
    before = store.count()

    response = deposit(client, V2_FILE.read_bytes(), "v2.md", remplace=MICHEL_ID)

    assert response.status_code == 503
    assert store.count() == before
    assert store.lifecycle(MICHEL_ID).statut == "en_vigueur"
    assert list((settings.data_dir / "sources").iterdir()) == []


def test_sniff_and_default_review_date():
    assert sniff(b"%PDF-1.4\n...", "x.md") == ".pdf"
    assert sniff("# Titre\n\nTexte accentué.".encode(), "Notes.MD") == ".md"
    assert sniff(b"Texte simple.", "notes") == ".txt"
    assert one_year_later(date(2028, 2, 29)) == date(2029, 2, 28)


# Excerpt cut (Josué's point 25, added to O32): never in the middle of a sentence --

MICHEL_PASSAGE = (
    "Quand une porte ne se verrouille plus, on la réarme depuis le pupitre du conducteur. On appuie trois secondes "
    "sur le bouton de réarmement, puis on vérifie que le voyant vert s'allume. Si le voyant vert ne s'allume pas, "
    "le réarmement ne suffit pas. Dans ce cas, c'est souvent le capteur de fin de course qui est encrassé."
)


def test_an_excerpt_ends_with_the_last_whole_sentence_that_fits():
    excerpt = make_excerpt("Bonjour, je suis Michel. " + MICHEL_PASSAGE, start_at="Quand une porte")

    # Before: « … Dans ce cas, c'est souvent le… » (Relève, 06h52).
    assert excerpt == (
        "…Quand une porte ne se verrouille plus, on la réarme depuis le pupitre du conducteur. On appuie trois "
        "secondes sur le bouton de réarmement, puis on vérifie que le voyant vert s'allume. Si le voyant vert ne "
        "s'allume pas, le réarmement ne suffit pas."
    )
    assert len(excerpt) <= 280


def test_an_excerpt_without_a_whole_sentence_is_cut_after_a_whole_word():
    long_sentence = "On réarme " + "la porte du pupitre " * 30 + "fin."

    excerpt = make_excerpt(long_sentence)

    body = excerpt.removesuffix("…")
    assert excerpt.endswith("…") and len(excerpt) <= 280
    # A whole word: the text goes on with a space right after the cut.
    assert long_sentence.startswith(body) and long_sentence[len(body)] == " "
    assert make_excerpt("Court. Texte entier.") == "Court. Texte entier."


def test_the_hint_window_counts_only_the_words_shown():
    hint = "On nettoie le capteur de fin de course de la porte, puis on réarme la porte."

    excerpt = make_excerpt(V2_FILE.read_text(encoding="utf-8"), hint=hint)

    # The words of the cut excerpt decide: the procedure, not the « document fictif » notice.
    assert excerpt.startswith("…Si le réarmement depuis le pupitre ne suffit pas, on nettoie le capteur")
    assert "Ce n'est pas une vraie procédure" not in excerpt


# (5) The recorder sends a written source and indexes it like a voice note -----


def test_recorder_uploads_a_source_and_matches_source_ids():
    step = _step(1, {"nom": "source-depot", "methode": "POST", "route": "/formation/sources",
                     "fichier": "procedure-porte-v2.md", "champs": {"titre": "V2", "remplace": MICHEL_ID}}, set())
    entry = index_entry(Recorded(step=step, path="/formation/sources", query={}, status=201, body={},
                                 sent={"fichier": "procedure-porte-v2.md", "titre": "V2", "remplace": MICHEL_ID}))

    assert step.upload == ("fichier", "procedure-porte-v2.md")
    assert entry["audio"] is True and entry["corps"] is None
    assert entry["champs"] == {"titre": "v2", "remplace": MICHEL_ID}
    # Same rule as replay.ts: a source id in a path is « [id] ».
    assert route_pattern(f"/formation/sources/{MICHEL_ID}") == "/formation/sources/[id]"
    assert route_pattern("/formation/sources/doc_7d64ec355e92") == "/formation/sources/[id]"
    assert route_pattern("/formation/sources") == "/formation/sources"


# (6) A base made before O32 keeps working, without re-embedding ------------


def test_chunks_stored_before_o32_read_as_in_force(chroma, embedder):
    old = chroma.get_or_create_collection("formation", metadata={"hnsw:space": "cosine"}, embedding_function=None)
    [vector] = embedder.embed(["réarmer la porte depuis le pupitre"])
    old.upsert(
        ids=["vid_old:0000"],
        embeddings=[vector],
        documents=["réarmer la porte depuis le pupitre"],
        metadatas=[{"media_id": "vid_old", "fichier": "old.mp4", "titre": "Ancien", "auteur": "Michel",
                    "media_type": "video", "date": "", "debut": 0.0, "fin": 5.0, "index": 0, "page": 0, "niveau": 1}],
    )
    calls = len(embedder.calls)

    store = FormationStore(chroma, today=lambda: TODAY)

    [hit] = store.search(vector, 4, max_level=1)
    assert hit.media_id == "vid_old" and hit.statut == "en_vigueur"
    assert "statut" not in hit.to_source().model_dump(mode="json", exclude_none=False)
    assert len(embedder.calls) == calls

from fakes import answer_only
from hal.errors import AiUnavailableError
from hal.formation.answer import cite
from hal.formation.store import Hit

URL = "/formation/question"


def test_answer_cites_the_video_at_the_right_minute(client, ingested, chat):
    chat.answer = "On contrôle la pression du circuit avant chaque départ [1]."

    response = client.post(URL, json={"question": "Comment contrôler la pression des freins ?"})

    assert response.status_code == 200
    body = response.json()
    assert body["sait"] is True
    assert body["reponse"] == "On contrôle la pression du circuit avant chaque départ [1]."
    assert body["sources"] == [
        {
            "type": "video",
            "id": "vid_michel_portes",
            "titre": "Michel · portes",
            "auteur": "Michel",
            "date": None,
            "minute": "00:40",
            "page": None,
            "url": "/media/michel-portes.mp4#t=40",
            # O25: the transcript of the cited chunk, word for word.
            "extrait": "Pour les freins, on contrôle la pression du circuit de freinage avant chaque départ. "
            "Une pression trop basse sur le freinage interdit le départ du train.",
        }
    ]
    assert len(chat.calls) == 1
    system, user = chat.calls[0]
    assert "Réponds uniquement avec ce que disent les EXTRAITS" in system
    assert "[1] Michel · portes (Michel), de 00:40 à 00:55" in user


def test_no_reliable_source_says_i_do_not_know_without_the_model(client, ingested, chat):
    response = client.post(URL, json={"question": "Quelle est la recette de la tarte aux pommes ?"})

    assert response.status_code == 200
    assert answer_only(response.json()) == {"reponse": "Je ne sais pas.", "sources": [], "sait": False}
    assert chat.calls == []


def test_empty_base_says_i_do_not_know(client, chat):
    response = client.post(URL, json={"question": "Comment réarmer une porte ?"})

    assert response.json()["sait"] is False
    assert chat.calls == []


def test_model_that_does_not_know_gives_the_contract_answer(client, ingested, chat):
    chat.answer = "Je ne sais pas."

    body = client.post(URL, json={"question": "Comment réarmer une porte qui ne se verrouille plus ?"}).json()

    assert answer_only(body) == {"reponse": "Je ne sais pas.", "sources": [], "sait": False}


def test_answer_without_citation_is_refused(client, ingested, chat):
    chat.answer = "On réarme la porte depuis le pupitre."

    body = client.post(URL, json={"question": "Comment réarmer une porte qui ne se verrouille plus ?"}).json()

    assert body["sait"] is False
    assert body["reponse"] == "Je ne sais pas."


def test_empty_question_is_an_error(client):
    for payload in ({"question": "   "}, {}):
        response = client.post(URL, json=payload)
        assert response.status_code == 400
        assert response.json() == {"error": {"code": "QUESTION_VIDE", "message": "La question est vide."}}


def test_invalid_body_uses_the_error_shape(client):
    response = client.post(URL, json={"question": 12})

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "REQUETE_INVALIDE"


def test_model_down_gives_503(client, ingested, chat):
    def broken(system, user):
        raise AiUnavailableError("Ollama injoignable")

    chat.chat = broken

    response = client.post(URL, json={"question": "Comment contrôler la pression des freins ?"})

    assert response.status_code == 503
    assert response.json()["error"]["code"] == "MODELE_INDISPONIBLE"


def hit(media_id, start):
    return Hit(
        chunk_id=f"{media_id}:0",
        text="extrait",
        distance=0.2,
        media_id=media_id,
        file_name=f"{media_id}.mp4",
        title=media_id,
        author="Michel",
        start=start,
        end=start + 30,
        date=None,
    )


def test_cite_renumbers_sources_in_order_of_use_and_drops_unknown_markers():
    hits = [hit("a", 10), hit("b", 754), hit("c", 99)]

    answer = cite("Première idée [2]. Seconde idée [3] [1]. Hors liste [7].", hits)

    assert answer.sait is True
    # « Hors liste [7] » cites no real excerpt: the sentence goes, the rest stays.
    assert answer.reponse == "Première idée [1]. Seconde idée [2][3]."
    assert [s.id for s in answer.sources] == ["b", "c", "a"]
    assert answer.sources[0].minute == "12:34"
    assert answer.sources[0].url == "/media/b.mp4#t=754"


def test_cite_treats_a_hedged_answer_as_unknown():
    assert cite("Je ne sais pas, mais peut-être [1].", [hit("a", 0)]).sait is False
    assert cite("", [hit("a", 0)]).sait is False


class StubStore:
    def __init__(self, hits):
        self.hits = hits

    def search(self, vector, top_k, *, max_level=None):
        return [hit for hit in self.hits if max_level is None or hit.niveau <= max_level][:top_k]


def service_with(hits, chat):
    from fakes import FakeEmbedder

    from hal.formation.answer import FormationService

    return FormationService(
        store=StubStore(hits),
        embedder=FakeEmbedder(),
        chat=chat,
        top_k=4,
        max_distance=0.42,
        context_distance=0.55,
    )


def at(media_id, start, distance):
    return Hit(
        chunk_id=f"{media_id}:{start}",
        text="extrait",
        distance=distance,
        media_id=media_id,
        file_name=f"{media_id}.mp4",
        title=media_id,
        author="Michel",
        start=start,
        end=start + 20,
        date=None,
    )


def test_reliable_best_chunk_brings_its_context_in_video_order(chat):
    hits = [at("a", 30, 0.38), at("a", 10, 0.50), at("b", 0, 0.60)]

    kept = service_with(hits, chat).retrieve("question")

    # 0.60 is above the context distance; the two others are read in time order.
    assert [(h.media_id, h.start) for h in kept] == [("a", 10), ("a", 30)]


def test_no_chunk_under_the_threshold_means_no_source(chat):
    service = service_with([at("a", 10, 0.45), at("a", 30, 0.50)], chat)

    assert service.retrieve("question") == []
    assert service.answer("question").sait is False
    assert chat.calls == []


def test_cite_returns_plain_text():
    answer = cite("On appuie sur le **réarmement** [1].\nPuis on attend [1].", [hit("a", 0)])

    assert answer.reponse == "On appuie sur le réarmement [1]. Puis on attend [1]."


def test_prompt_forbids_any_sentence_without_citation():
    from hal.formation.answer import SYSTEM_PROMPT

    assert "N'écris aucune phrase sans citation" in SYSTEM_PROMPT
    assert "Si tu as cité au moins un extrait, n'ajoute jamais cette phrase." in SYSTEM_PROMPT


def test_cited_answer_never_ends_with_i_do_not_know(client, ingested, chat):
    # First real O05 run: Ministral ended a cited answer with « Je ne sais pas. ».
    chat.answer = "On contrôle la pression du circuit avant chaque départ [1]. Je ne sais pas."

    response = client.post(URL, json={"question": "Comment contrôler la pression des freins ?"})

    assert response.status_code == 200
    body = response.json()
    assert body["sait"] is True
    assert body["reponse"] == "On contrôle la pression du circuit avant chaque départ [1]."
    assert len(body["sources"]) == 1
    system, _ = chat.calls[0]
    assert "N'écris aucune phrase sans citation" in system


def test_cite_drops_an_uncited_i_do_not_know_sentence_but_keeps_the_rest():
    hits = [hit("a", 0), hit("b", 30)]

    answer = cite("On nettoie le capteur [1]. Je ne sais pas pour la suite. On réarme [2].", hits)

    assert answer.reponse == "On nettoie le capteur [1]. On réarme [2]."
    # Still unknown when the whole answer is « Je ne sais pas. ».
    assert cite("Je ne sais pas.", hits).sait is False


# O06 part 2: on the test media, the air-conditioning question found its source
# (page 2 of the interview, distance 0.364) and still came back « Je ne sais
# pas. ». A found source must keep its cited sentences; only uncited ones go.

CLIM = "Que faire quand la climatisation d'une voiture ne refroidit plus ?"


def page(number):
    return Hit(
        chunk_id=f"doc_michel_interview:{number}",
        text="extrait",
        distance=0.35,
        media_id="doc_michel_interview",
        file_name="michel-interview.pdf",
        title="Michel · interview écrite",
        author="Michel",
        start=0,
        end=0,
        date=None,
        media_type="document",
        page=number,
    )


def test_air_conditioning_answer_keeps_its_cited_sentences(chat):
    chat.answer = (
        "Je ne sais pas tout sur la climatisation. "
        "On regarde d'abord le disjoncteur du groupe de climatisation dans l'armoire électrique [1]. "
        "C'est souvent la chaleur en été. "
        "On le relance, puis on attend dix minutes [1]."
    )

    answer = service_with([page(2)], chat).answer(CLIM)

    assert answer.sait is True
    assert answer.reponse == (
        "On regarde d'abord le disjoncteur du groupe de climatisation dans l'armoire électrique [1]. "
        "On le relance, puis on attend dix minutes [1]."
    )
    assert [(s.type, s.page, s.url) for s in answer.sources] == [
        ("document", 2, "/media/michel-interview.pdf#page=2")
    ]


def test_grouped_or_trailing_markers_still_count_as_citations():
    hits = [page(1), page(2)]

    # Two pages, two sources.
    assert cite("On relance le disjoncteur [1, 2].", hits).reponse == "On relance le disjoncteur [1][2]."
    assert cite("On relance le disjoncteur. [2] On attend dix minutes. [2]", hits).reponse == (
        "On relance le disjoncteur [1]. On attend dix minutes [1]."
    )


def test_no_cited_sentence_left_is_still_i_do_not_know():
    hits = [page(2)]

    assert cite("On relance le disjoncteur. On attend.", hits).sait is False
    assert cite("Je ne sais pas. Peut-être le disjoncteur.", hits).reponse == "Je ne sais pas."
    assert cite("Hors liste [5].", hits).sait is False

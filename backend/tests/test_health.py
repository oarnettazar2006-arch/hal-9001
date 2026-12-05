def test_health_answers_ok(client):
    response = client.get("/health")

    assert response.status_code == 200
    body = response.json()
    assert body["statut"] == "ok"
    assert body["ollama"] is True
    assert body["formation"] == {"morceaux": 0}


def test_health_counts_formation_chunks(client, ingested):
    assert client.get("/health").json()["formation"] == {"morceaux": 2}

import json
import shutil
import subprocess

import httpx
import pytest

from hal.ai.ollama import OllamaChat, OllamaEmbedder
from hal.audio import AudioError, extract_audio, media_type
from hal.errors import AiUnavailableError


def fake_ollama(handler):
    return httpx.Client(base_url="http://ollama.test", transport=httpx.MockTransport(handler))


def test_embedder_sends_batches_with_keep_alive():
    seen = []

    def handler(request):
        payload = json.loads(request.content)
        seen.append(payload)
        return httpx.Response(200, json={"embeddings": [[0.1, 0.2] for _ in payload["input"]]})

    embedder = OllamaEmbedder(url="", model="bge-m3", keep_alive="5m", timeout=1, client=fake_ollama(handler))

    vectors = embedder.embed([f"texte {i}" for i in range(40)])

    assert len(vectors) == 40
    assert [len(p["input"]) for p in seen] == [32, 8]
    assert seen[0]["model"] == "bge-m3"
    assert seen[0]["keep_alive"] == "5m"


def test_chat_uses_low_temperature_short_keep_alive_and_strips_thinking():
    seen = {}

    def handler(request):
        seen.update(json.loads(request.content))
        return httpx.Response(200, json={"message": {"content": "<think>brouillon</think> Réponse [1]."}})

    chat = OllamaChat(
        url="",
        model="ministral-3:14b",
        temperature=0.1,
        max_tokens=350,
        context_tokens=4096,
        keep_alive="30s",
        timeout=1,
        client=fake_ollama(handler),
    )

    assert chat.chat("système", "question") == "Réponse [1]."
    assert seen["model"] == "ministral-3:14b"
    assert seen["stream"] is False
    assert seen["keep_alive"] == "30s"
    assert seen["options"]["temperature"] == 0.1
    assert [m["role"] for m in seen["messages"]] == ["system", "user"]


def test_missing_model_and_offline_ollama_raise_a_clear_error():
    missing = OllamaEmbedder(
        url="", model="bge-m3", keep_alive="5m", timeout=1,
        client=fake_ollama(lambda request: httpx.Response(404, json={"error": "not found"})),
    )
    with pytest.raises(AiUnavailableError, match="ollama pull bge-m3"):
        missing.embed(["texte"])

    def offline(request):
        raise httpx.ConnectError("refused")

    down = OllamaEmbedder(url="", model="bge-m3", keep_alive="5m", timeout=1, client=fake_ollama(offline))
    with pytest.raises(AiUnavailableError, match="ollama serve"):
        down.embed(["texte"])
    assert down.ping() is False


def test_media_type_from_extension(tmp_path):
    assert media_type(tmp_path / "a.MP4") == "video"
    assert media_type(tmp_path / "a.m4a") == "audio"


def test_extract_audio_rejects_a_missing_file(tmp_path):
    if shutil.which("ffmpeg") is None:
        pytest.skip("ffmpeg absent")
    with pytest.raises(AudioError, match="introuvable"):
        extract_audio(tmp_path / "absent.mp4", tmp_path / "out.wav")


@pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg absent")
@pytest.mark.parametrize("extension", ["mp3", "m4a"])
def test_extract_audio_writes_a_16k_mono_wav(tmp_path, extension):
    source = tmp_path / f"tone.{extension}"
    subprocess.run(
        [shutil.which("ffmpeg"), "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=1", str(source)],
        check=True,
    )

    wav = extract_audio(source, tmp_path / "out.wav")

    header = wav.read_bytes()[:44]
    assert header[:4] == b"RIFF"
    assert int.from_bytes(header[22:24], "little") == 1  # mono
    assert int.from_bytes(header[24:28], "little") == 16000  # 16 kHz

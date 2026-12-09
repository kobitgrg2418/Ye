import pytest

from planner import ollama, schemas


def test_sends_schema_stream_false_and_low_temperature(fake_ollama):
    fake_ollama.reply({"headline": "h", "wins": [], "slipped": [], "suggestions": ["a", "b", "c"]})
    out = ollama.chat_structured(system="s", user="u", schema=schemas.AI_REVIEW, model="m")
    assert out["headline"] == "h"
    req = fake_ollama.requests[0]
    assert req["stream"] is False and req["model"] == "m" and req["options"]["temperature"] == 0.2
    assert req["format"]["type"] == "object" and "$schema" not in req["format"]


def test_retries_once_with_the_validation_error(fake_ollama):
    fake_ollama.reply("not json", {"headline": "h", "wins": [], "slipped": [], "suggestions": ["a", "b", "c"]})
    assert ollama.chat_structured(system="s", user="u", schema=schemas.AI_REVIEW)["headline"] == "h"
    assert len(fake_ollama.requests) == 2
    assert "failed validation" in fake_ollama.requests[1]["messages"][-1]["content"]


def test_schema_violations_are_retried_then_reported(fake_ollama):
    fake_ollama.reply({"headline": "h"}, {"headline": "h"})
    with pytest.raises(ollama.OllamaError) as e:
        ollama.chat_structured(system="s", user="u", schema=schemas.AI_REVIEW)
    assert e.value.code == "bad_output" and len(fake_ollama.requests) == 2


def test_offline_maps_to_a_friendly_error(settings):
    settings.OLLAMA_BASE_URL = "http://127.0.0.1:9"
    with pytest.raises(ollama.OllamaError) as e:
        ollama.chat_structured(system="s", user="u", schema=schemas.AI_REVIEW)
    assert e.value.code == "offline" and e.value.status == 503 and "ollama serve" in str(e.value)


def test_missing_model(fake_ollama):
    fake_ollama.reply({"status": 404, "error": "model 'x' not found"})
    with pytest.raises(ollama.OllamaError) as e:
        ollama.chat_structured(system="s", user="u", schema=schemas.AI_REVIEW, model="x")
    assert e.value.code == "model_missing" and "ollama pull x" in str(e.value)


def test_streaming_chunks(fake_ollama):
    fake_ollama.reply(["Hel", "lo ", "there"])
    assert "".join(ollama.chat_stream([{"role": "user", "content": "hi"}])) == "Hello there"
    assert fake_ollama.requests[0]["stream"] is True


def test_health_states(fake_ollama, settings):
    assert ollama.check_health("llama3.1:8b")["status"] == "online"
    h = ollama.check_health("qwen2.5:7b")
    assert h["status"] == "model_missing" and h["fix"] == "ollama pull qwen2.5:7b"
    settings.OLLAMA_BASE_URL = "http://127.0.0.1:9"
    assert ollama.check_health()["status"] == "offline"


def test_latest_tag_matching():
    assert ollama.model_is_installed("llama3", ["llama3:latest"])
    assert not ollama.model_is_installed("llama3:8b", ["llama3:latest"])

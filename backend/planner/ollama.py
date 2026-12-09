"""Talks to the local Ollama server. Server-side only: the browser never reaches Ollama directly."""

from __future__ import annotations

import json
from typing import Iterator

import httpx
from django.conf import settings

from .validation import check_schema

DEFAULT_TIMEOUT = 120.0


class OllamaError(Exception):
    def __init__(self, code: str, message: str, status: int = 502):
        super().__init__(message)
        self.code = code
        self.status = status


def base_url() -> str:
    return settings.OLLAMA_BASE_URL


def default_model() -> str:
    return settings.OLLAMA_MODEL or "llama3.1:8b"


def _wrap_transport_errors(fn):
    try:
        return fn()
    except httpx.TimeoutException:
        raise OllamaError("timeout", "The model took too long to answer. Try a smaller model or a shorter request.", 504)
    except httpx.HTTPError:
        raise OllamaError("offline", "Can't reach Ollama. Start it with `ollama serve`, then try again.", 503)


def _fail_from_response(res: httpx.Response, model: str) -> None:
    detail = ""
    try:
        detail = res.json().get("error", "")
    except Exception:
        pass
    if res.status_code == 404 or "not found" in detail.lower():
        raise OllamaError("model_missing", f"Model “{model}” isn't installed. Run: ollama pull {model}", 424)
    raise OllamaError("http", detail or f"Ollama answered with HTTP {res.status_code}.", 502)


def chat_structured(*, system: str, user: str, schema: dict, model: str | None = None, temperature: float = 0.2, timeout: float = DEFAULT_TIMEOUT) -> dict:
    """One structured call: JSON Schema in `format`, stream false, low temperature.

    The reply is validated against the same schema. On failure we retry once with the problem appended.
    """
    model = model or default_model()
    messages = [{"role": "system", "content": system}, {"role": "user", "content": user}]
    last_problem = ""
    for _ in range(2):
        def call():
            return httpx.post(
                f"{base_url()}/api/chat",
                json={"model": model, "messages": messages, "stream": False, "format": schema, "options": {"temperature": temperature, "num_ctx": 8192}},
                timeout=timeout,
            )

        res = _wrap_transport_errors(call)
        if res.status_code >= 400:
            _fail_from_response(res, model)
        content = (res.json().get("message") or {}).get("content", "")
        try:
            parsed = json.loads(content)
            problems = check_schema(parsed, schema)
            if not problems:
                return parsed
            problem = "\n".join(problems)
        except json.JSONDecodeError:
            problem = "The reply was not valid JSON."
        last_problem = problem
        messages += [
            {"role": "assistant", "content": content},
            {"role": "user", "content": f"Your reply failed validation:\n{problem}\nReply again with corrected JSON only."},
        ]
    first = last_problem.split("\n")[0]
    raise OllamaError("bad_output", f"The model returned an unusable answer twice ({first}). Try again or switch models.", 502)


def chat_stream(messages: list[dict], *, model: str | None = None, temperature: float = 0.5, timeout: float = DEFAULT_TIMEOUT) -> Iterator[str]:
    """Yield text chunks as they arrive. Errors raise OllamaError, including before the first chunk."""
    model = model or default_model()
    try:
        client = httpx.Client(timeout=httpx.Timeout(timeout, connect=10.0))
        request = client.build_request(
            "POST", f"{base_url()}/api/chat",
            json={"model": model, "messages": messages, "stream": True, "options": {"temperature": temperature, "num_ctx": 8192}},
        )
        res = client.send(request, stream=True)
    except httpx.TimeoutException:
        raise OllamaError("timeout", "The model took too long to answer. Try a smaller model or a shorter request.", 504)
    except httpx.HTTPError:
        raise OllamaError("offline", "Can't reach Ollama. Start it with `ollama serve`, then try again.", 503)

    try:
        if res.status_code >= 400:
            res.read()
            _fail_from_response(res, model)
        for line in res.iter_lines():
            line = line.strip()
            if not line:
                continue
            try:
                obj = json.loads(line)
            except json.JSONDecodeError:
                continue
            if obj.get("error"):
                raise OllamaError("http", obj["error"])
            content = (obj.get("message") or {}).get("content")
            if content:
                yield content
    except httpx.TimeoutException:
        raise OllamaError("timeout", "The model took too long to answer. Try a smaller model or a shorter request.", 504)
    except httpx.HTTPError:
        raise OllamaError("offline", "Lost the connection to Ollama.", 503)
    finally:
        res.close()
        client.close()


def model_is_installed(model: str, installed: list[str]) -> bool:
    want = model if ":" in model else f"{model}:latest"
    return any(n == want or n == model for n in installed)


def check_health(model: str | None = None) -> dict:
    model = model or default_model()
    try:
        res = httpx.get(f"{base_url()}/api/tags", timeout=4.0)
    except httpx.HTTPError:
        return {"status": "offline", "model": model, "installed": [], "fix": "ollama serve", "message": "Can't reach Ollama. Is it running?"}
    if res.status_code >= 400:
        return {"status": "offline", "model": model, "installed": [], "message": f"Ollama answered with HTTP {res.status_code}."}
    installed = [m["name"] for m in res.json().get("models", [])]
    if not model_is_installed(model, installed):
        return {"status": "model_missing", "model": model, "installed": installed, "fix": f"ollama pull {model}", "message": f"Model “{model}” isn't installed yet."}
    return {"status": "online", "model": model, "installed": installed, "message": "Ollama is ready."}

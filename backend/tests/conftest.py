import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest


class FakeOllama:
    """A tiny local stand-in for Ollama so the whole AI pipeline runs without a model."""

    def __init__(self):
        self.chat_replies: list = []  # each: str (assistant content) | dict(status=, error=) | list[str] (stream chunks)
        self.requests: list[dict] = []
        self.installed = ["llama3.1:8b"]
        self.server: ThreadingHTTPServer | None = None

    @property
    def url(self) -> str:
        return f"http://127.0.0.1:{self.server.server_address[1]}"

    def reply(self, *items):
        self.chat_replies.extend(items)


@pytest.fixture
def fake_ollama(settings):
    fake = FakeOllama()

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *a):  # silence
            pass

        def _json(self, status, payload):
            raw = json.dumps(payload).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def do_GET(self):
            if self.path == "/api/tags":
                return self._json(200, {"models": [{"name": n} for n in fake.installed]})
            self._json(404, {"error": "nope"})

        def do_POST(self):
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
            fake.requests.append(body)
            item = fake.chat_replies.pop(0) if fake.chat_replies else "{}"
            if isinstance(item, dict) and "status" in item:
                return self._json(item["status"], {"error": item.get("error", "")})
            if body.get("stream"):
                chunks = item if isinstance(item, list) else [item]
                self.send_response(200)
                self.send_header("Content-Type", "application/x-ndjson")
                self.end_headers()
                for c in chunks:
                    self.wfile.write((json.dumps({"message": {"role": "assistant", "content": c}, "done": False}) + "\n").encode())
                    self.wfile.flush()
                self.wfile.write((json.dumps({"done": True}) + "\n").encode())
                return
            content = item if isinstance(item, str) else json.dumps(item)
            self._json(200, {"message": {"role": "assistant", "content": content}, "done": True})

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    fake.server = server
    threading.Thread(target=server.serve_forever, daemon=True).start()
    settings.OLLAMA_BASE_URL = fake.url
    yield fake
    server.shutdown()
    server.server_close()


@pytest.fixture
def seeded(db):
    from planner.seed import seed_database

    seed_database()


@pytest.fixture
def client():
    from django.test import Client

    return Client()


class Api:
    """Thin JSON helper around the Django test client."""

    def __init__(self, client):
        self.c = client

    def _do(self, method, path, body=None):
        kw = {"content_type": "application/json"}
        if body is not None:
            kw["data"] = json.dumps(body)
        res = getattr(self.c, method)(f"/api/{path}", **kw)
        try:
            payload = json.loads(res.content) if res.content else None
        except ValueError:
            payload = res.content.decode()
        return res.status_code, payload

    def get(self, path):
        return self._do("get", path)

    def post(self, path, body=None):
        return self._do("post", path, body if body is not None else {})

    def put(self, path, body):
        return self._do("put", path, body)

    def patch(self, path, body):
        return self._do("patch", path, body)

    def delete(self, path):
        return self._do("delete", path)


@pytest.fixture
def api(client):
    return Api(client)

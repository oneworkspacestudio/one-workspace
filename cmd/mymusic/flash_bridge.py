"""Expose the Vuno ACE-Step job protocol over the official ACE Music Flash service."""

import argparse
import json
import logging
import re
import shutil
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import URLError
from urllib.parse import parse_qs, urlsplit
from urllib.request import Request, urlopen


MAX_BODY = 64 << 10
SESSION_ID = re.compile(r"[0-9a-f]{32}")


class ClientError(ValueError):
    pass


def flash_inputs(body):
    caption = body.get("prompt", "")
    lyrics = body.get("lyrics", "")
    if not isinstance(caption, str) or not caption.strip() or not isinstance(lyrics, str):
        raise ClientError("A description and valid lyrics are required.")
    stripped_lyrics = lyrics.strip()
    if not stripped_lyrics or stripped_lyrics.lower() == "[instrumental]":
        lyrics = ""

    inputs = {
        "caption": caption,
        "lyrics": lyrics,
        "duration": body.get("audio_duration", 30),
        "abc": False,
    }
    if body.get("bpm"):
        inputs["bpm"] = body["bpm"]
    if inputs["lyrics"] and body.get("vocal_language"):
        inputs["language"] = body["vocal_language"]
    return inputs


def flash_result(session_id, song):
    if song["status"] == "complete":
        return {"status": 1, "result": json.dumps([{"file": f"/v1/audio?path={session_id}"}])}
    if song["status"] in {"failed", "stopped", "paused"}:
        return {"status": 2}
    return {"status": 0}


def session_path(session_id):
    if not isinstance(session_id, str) or not SESSION_ID.fullmatch(session_id):
        raise ClientError("Invalid Flash song ID.")
    return f"/api/sessions/{session_id}"


def flash_json(origin, path, body=None, timeout=20):
    data = json.dumps(body).encode() if body is not None else None
    request = Request(origin + path, data=data, headers={"Content-Type": "application/json"})
    with urlopen(request, timeout=timeout) as response:
        return json.load(response)


def flash_health(origin, engine_log):
    try:
        recovery = engine_log.with_name("flash-recovery.txt").read_text(encoding="utf-8")
    except OSError:
        recovery = ""
    if recovery:
        return {"status": "starting", "message": recovery}
    try:
        startup = flash_json(origin, "/api/startup", timeout=1.5)
    except (URLError, TimeoutError, json.JSONDecodeError):
        return {"status": "starting", "message": "Starting ACE Music Flash."}
    if startup.get("readiness") == "ready":
        return {"status": "ok"}
    if startup.get("readiness") == "failed":
        return {"status": "starting", "message": f"Flash reported a model startup failure. Restarting automatically. Engine log: {engine_log}"}
    for model in reversed(startup.get("models", [])):
        if model.get("status") == "loading":
            name = model.get("name", "model").removesuffix(" (including optional drafter)").lower()
            return {"status": "starting", "message": f"Loading the Flash {name}."}
    if (startup.get("warmup") or {}).get("lm"):
        return {"status": "starting", "message": "Checking the Flash language model."}
    return {"status": "starting", "message": "Preparing the Flash language model."}


class BridgeHandler(BaseHTTPRequestHandler):
    def reply(self, data=None, status=200, error=None):
        body = json.dumps({"code": status, "data": data, "error": error}).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def check_client(self):
        port = self.server.server_port
        hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}
        return self.headers.get("Host") in hosts and not self.headers.get("Origin")

    def flash(self, path, body=None):
        return flash_json(self.server.flash_origin, path, body)

    def do_GET(self):
        if not self.check_client():
            self.reply(status=403, error="Use the local Vuno engine connection.")
            return
        try:
            url = urlsplit(self.path)
            if url.path == "/health":
                self.reply(flash_health(self.server.flash_origin, self.server.engine_log))
            elif url.path == "/v1/audio":
                part = session_path(parse_qs(url.query).get("path", [None])[0])
                with urlopen(self.server.flash_origin + part + "/wav", timeout=120) as response:
                    self.send_response(200)
                    self.send_header("Content-Type", "audio/wav")
                    if response.headers.get("Content-Length"):
                        self.send_header("Content-Length", response.headers["Content-Length"])
                    self.end_headers()
                    try:
                        shutil.copyfileobj(response, self.wfile, length=256 << 10)
                    except OSError as error:
                        logging.warning("Flash WAV stream ended early: %s", error)
            else:
                self.reply(status=404, error="Unknown Vuno engine endpoint.")
        except ClientError as error:
            self.reply(status=400, error=str(error))
        except (URLError, TimeoutError, KeyError, json.JSONDecodeError) as error:
            logging.warning("Flash read failed on %s: %s", urlsplit(self.path).path, error)
            self.reply(status=502, error="The local Flash service could not complete the request.")

    def do_POST(self):
        if not self.check_client():
            self.reply(status=403, error="Use the local Vuno engine connection.")
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= MAX_BODY:
                raise ClientError("Invalid Vuno request size.")
            body = json.loads(self.rfile.read(size))
            if not isinstance(body, dict):
                raise ClientError("Expected a JSON object.")
            if self.path == "/release_task":
                song = self.flash("/api/sessions", flash_inputs(body))
                session_path(song["id"])
                self.reply({"task_id": song["id"]})
            elif self.path == "/query_result":
                ids = body.get("task_id_list")
                if not isinstance(ids, list) or not 1 <= len(ids) <= 8:
                    raise ClientError("Expected Flash song IDs.")
                self.reply([flash_result(value, self.flash(session_path(value))) for value in ids])
            else:
                self.reply(status=404, error="Unknown Vuno engine endpoint.")
        except (ValueError, TypeError) as error:
            logging.warning("Vuno request rejected: %s", error)
            self.reply(status=400, error=str(error))
        except (URLError, TimeoutError, KeyError) as error:
            logging.warning("Flash request failed on %s: %s", self.path, error)
            self.reply(status=502, error="The local Flash service could not complete the request.")

    def log_message(self, _format, *_args):
        pass


def serve(port, flash_port, engine_log):
    with ThreadingHTTPServer(("127.0.0.1", port), BridgeHandler) as server:
        server.flash_origin = f"http://127.0.0.1:{flash_port}"
        server.engine_log = engine_log
        logging.info("Vuno Flash bridge listening on 127.0.0.1:%s", port)
        server.serve_forever()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8001)
    parser.add_argument("--flash-port", type=int, default=23766)
    parser.add_argument("--engine-log", type=Path, default=Path(__file__).parent / "logs/flash-server-error.log")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    serve(args.port, args.flash_port, args.engine_log)

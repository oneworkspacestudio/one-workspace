"""Expose the Vuno ACE-Step job protocol over the official ACE Music Flash service."""

import argparse
import json
import logging
import re
import shutil
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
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
    if body.get("sample_query") and not lyrics.strip():
        raise ClientError("Flash needs lyrics for vocals. Add lyrics or choose Instrumental in Vuno.")

    inputs = {
        "caption": caption,
        "lyrics": "" if lyrics.strip().lower() == "[instrumental]" else lyrics,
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


def flash_json(origin, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    request = Request(origin + path, data=data, headers={"Content-Type": "application/json"})
    with urlopen(request, timeout=20) as response:
        return json.load(response)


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
                info = self.flash("/api/info")
                self.reply({"status": "ok" if info["readiness"] == "ready" else "starting"})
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


def serve(port, flash_port):
    origin = f"http://127.0.0.1:{flash_port}"
    deadline = time.monotonic() + 600
    while time.monotonic() < deadline:
        try:
            readiness = flash_json(origin, "/api/info")["readiness"]
            if readiness == "failed":
                raise RuntimeError("Flash reported a startup failure. Check its server log.")
            if readiness == "ready":
                with ThreadingHTTPServer(("127.0.0.1", port), BridgeHandler) as server:
                    server.flash_origin = origin
                    logging.info("Vuno Flash bridge ready on 127.0.0.1:%s", port)
                    server.serve_forever()
                return
        except (URLError, TimeoutError, KeyError, json.JSONDecodeError):
            pass
        time.sleep(2)
    raise RuntimeError("The local Flash service did not become ready within ten minutes.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8001)
    parser.add_argument("--flash-port", type=int, default=23766)
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    serve(args.port, args.flash_port)

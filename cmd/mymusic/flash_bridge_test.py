import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from unittest import TestCase, main
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from flash_bridge import BridgeHandler


SONG_ID = "1234567890abcdef1234567890abcdef"


class FakeFlash(BaseHTTPRequestHandler):
    def send(self, body, content_type="application/json"):
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/api/startup":
            self.send(json.dumps(self.server.startup).encode())
        elif self.path == f"/api/sessions/{SONG_ID}":
            self.send(json.dumps({"status": self.server.song_status}).encode())
        elif self.path == f"/api/sessions/{SONG_ID}/wav":
            self.send(b"fixture WAV bytes", "audio/wav")
        elif self.path == f"/api/sessions/{SONG_ID}/events?since=10":
            self.send(json.dumps({"events": [
                {"event": "metadata", "seq": 11, "metadata": {"duration": 20}},
                {"event": "lm_progress", "seq": 12, "stage": "music", "tokens": 250},
                {"event": "audio", "seq": 13, "start": 0, "end": 48000},
            ]}).encode())
        elif self.path == f"/api/sessions/{SONG_ID}/pcm?start=10&end=12&mix=preview":
            self.send(bytes(range(16)), "application/octet-stream")
        else:
            self.send_error(404)

    def do_POST(self):
        if self.path != "/api/sessions":
            self.send_error(404)
            return
        self.server.inputs = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        self.send(json.dumps({"id": SONG_ID}).encode())

    def log_message(self, _format, *_args):
        pass


class FlashBridgeTest(TestCase):
    def server(self, handler):
        server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        return server

    def setUp(self):
        self.flash = self.server(FakeFlash)
        self.flash.startup = {"readiness": "ready"}
        self.bridge = self.server(BridgeHandler)
        self.bridge.flash_origin = f"http://127.0.0.1:{self.flash.server_port}"
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.bridge.engine_log = Path(temp.name) / "flash-server-error.log"
        self.origin = f"http://127.0.0.1:{self.bridge.server_port}"

    def request(self, route, body=None):
        data = json.dumps(body).encode() if body is not None else None
        with urlopen(Request(self.origin + route, data=data), timeout=3) as response:
            return json.load(response)["data"]

    def test_vuno_lifecycle(self):
        self.assertEqual(self.request("/health"), {"status": "ok"})
        started = self.request("/release_task", {
            "prompt": "Instrumental request", "lyrics": "[Instrumental]", "audio_duration": 20, "bpm": 95,
        })
        self.assertEqual(started["task_id"], SONG_ID)
        self.assertTrue(started["live_updates"])
        self.assertEqual(self.flash.inputs, {
            "caption": "Instrumental request", "lyrics": "", "duration": 20, "bpm": 95, "abc": False,
        })
        for status, expected in (("queued", 0), ("failed", 2), ("complete", 1)):
            self.flash.song_status = status
            result = self.request("/query_result", {"task_id_list": [SONG_ID]})[0]
            self.assertEqual(result["status"], expected)
        route = json.loads(result["result"])[0]["file"]
        with urlopen(self.origin + route, timeout=3) as response:
            self.assertEqual(response.headers["Content-Type"], "audio/wav")
            self.assertEqual(response.read(), b"fixture WAV bytes")

    def test_live_updates_and_bounded_pcm(self):
        self.flash.song_status = "running"
        job = self.request("/query_result", {"task_id_list": [SONG_ID], "events_since": 10})[0]
        self.assertEqual(job, {"status": 0, "updates": {
            "cursor": 13, "target_tokens": 500, "music_tokens": 250, "frames": 48000,
        }})
        route = self.origin + f"/v1/preview?path={SONG_ID}&start=10&end=12"
        with urlopen(route, timeout=3) as response:
            self.assertEqual(response.headers["Content-Type"], "application/octet-stream")
            self.assertEqual(response.read(), bytes(range(16)))
        with self.assertRaises(HTTPError) as caught:
            urlopen(route.replace("end=12", "end=300000"), timeout=3)
        with caught.exception as response:
            self.assertEqual(response.code, 400)
        self.assertEqual(self.request("/query_result", {
            "task_id_list": [SONG_ID], "events_since": 13,
        }), [{"status": 0}])

    def test_health_reports_loading_and_recovery(self):
        self.flash.startup = {"readiness": "warming", "models": [
            {"name": "Language model (including optional drafter)", "status": "loading"},
        ]}
        self.assertEqual(self.request("/health"), {"status": "starting", "message": "Loading the Flash language model."})
        recovery = self.bridge.engine_log.with_name("flash-recovery.txt")
        recovery.write_text("Restarting Flash automatically.", encoding="utf-8")
        self.assertEqual(self.request("/health"), {"status": "starting", "message": "Restarting Flash automatically."})
        recovery.write_text("", encoding="utf-8")
        self.flash.startup = {"readiness": "ready"}
        self.assertEqual(self.request("/health"), {"status": "ok"})

    def test_vocals_preserve_supplied_lyrics(self):
        self.request("/release_task", {"prompt": "Vocal request", "lyrics": "[Verse]\nSupplied text", "vocal_language": "en"})
        self.assertEqual(self.flash.inputs["lyrics"], "[Verse]\nSupplied text")
        self.assertEqual(self.flash.inputs["language"], "en")

    def test_description_only_submits_an_instrumental(self):
        for lyrics in ("", " \n "):
            with self.subTest(lyrics=lyrics):
                started = self.request("/release_task", {
                    "prompt": "A short musical brief", "sample_query": "A short musical brief",
                    "lyrics": lyrics, "vocal_language": "en", "thinking": True, "audio_duration": 30,
                })
                self.assertEqual(started["task_id"], SONG_ID)
                self.assertEqual(self.flash.inputs, {
                    "caption": "A short musical brief", "lyrics": "", "duration": 30, "abc": False,
                })

    def test_missing_description_is_rejected(self):
        with self.assertRaises(HTTPError) as caught:
            self.request("/release_task", {"prompt": " ", "lyrics": ""})
        with caught.exception as response:
            self.assertEqual(response.code, 400)
            self.assertIn("A description", json.load(response)["error"])
        self.assertFalse(hasattr(self.flash, "inputs"))


if __name__ == "__main__":
    main()

import hashlib
import http.client
import json
import io
from unittest.mock import MagicMock
import threading
import unittest
from http.server import HTTPServer

from service import handler, MAX_AUDIO, token_authorizer, supabase_authorizer

TOKEN = "not-a-real-secret-" + "t" * 32


class FakeEngine:
    def synthesize(self, voice, text):
        if text == "error":
            raise RuntimeError("private text")
        if text == "too big":
            return b"x" * (MAX_AUDIO + 1)
        return b"ID3" + voice.encode() + text.encode()


class SynthesisHTTPTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = HTTPServer(("127.0.0.1", 0), handler(FakeEngine(), token_authorizer(TOKEN)))
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.thread.join()
        cls.server.server_close()

    def post(self, data, token=TOKEN, media="application/json"):
        conn = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=5)
        try:
            conn.request("POST", "/v1/synthesize", (
                data if isinstance(data, bytes) else json.dumps(data, ensure_ascii=False).encode()
            ), {"Authorization": "Bearer " + token, "Content-Type": media})
            res = conn.getresponse()
            return res.status, dict(res.getheaders()), res.read()
        finally:
            conn.close()

    def test_both_voices_use_the_dynamic_bangla_question(self):
        for voice in ("meenu", "nila"):
            text = "আজ কী শিখেছেন?"
            status, hdr, content = self.post({"voice": voice, "text": text})
            self.assertEqual(status, 200)
            self.assertEqual(hdr["Content-Type"], "audio/mpeg")
            self.assertEqual(hdr["Cache-Control"], "no-store")
            self.assertEqual(content, b"ID3" + voice.encode() + text.encode())

    def test_auth_required(self):
        self.assertEqual(self.post(b"not JSON", "")[0], 401)

    def test_bad_payload_and_voice(self):
        for data in (b"bad JSON", {"voice": "preview", "text": "Hi"},
                     {"voice": [], "text": "x"}, {"voice": "nila", "text": ""},
                     {"voice": "nila", "text": "ক" * 601},
                     {"voice": "nila", "text": "\x00"}):
            self.assertEqual(self.post(data)[0], 400)
        self.assertEqual(self.post(b"x" * 8193)[0], 413)
        self.assertEqual(self.post(b"letter", media="text/plain")[0], 415)

    def test_provider_failure_is_generic(self):
        for msg in ("error", "too big"):
            status, _, body = self.post({"voice": "nila", "text": msg})
            self.assertEqual(status, 503)
            self.assertEqual(json.loads(body), {"error": "synthesis_unavailable"})


class SupabaseAuthTest(unittest.TestCase):
    def test_only_verified_test_uuid(self):
        target = "8a535fd2-3803-442c-804e-36924a66dd4c"
        opener = MagicMock()
        authorize = supabase_authorizer("abcdefghijklmnopqrst", "public-test-key", target, opener)
        for user, access in [
            ({"id": target, "email_confirmed_at": "2026-01-01"}, True),
            ({"id": target, "email_confirmed_at": None}, False),
            ({"id": "81000000-0000-0000-0000-000000000000", "email_confirmed_at": "2026-01-01"}, False),
        ]:
            opener.open.return_value = io.BytesIO(json.dumps(user).encode())
            self.assertEqual(authorize(b"Bearer abc.def.ghi"), access)
        request = opener.open.call_args.args[0]
        self.assertEqual(request.get_full_url(), "https://abcdefghijklmnopqrst.supabase.co/auth/v1/user")
        self.assertFalse(authorize(b"Bearer malformed"))
        opener.open.side_effect = TimeoutError()
        self.assertFalse(authorize(b"Bearer abc.def.ghi"))

    def test_email_fingerprint_is_normalized_and_must_be_confirmed(self):
        opener = MagicMock()
        fingerprint = hashlib.sha256(b"test@example.com").hexdigest()
        authorize = supabase_authorizer(
            "abcdefghijklmnopqrst", "public-test-key", opener=opener, test_email_sha256=fingerprint)
        for user, expected in [
            ({"email": "  TEST@EXAMPLE.COM  ", "email_confirmed_at": "2026-01-01"}, True),
            ({"email": "other@example.com", "email_confirmed_at": "2026-01-01"}, False),
            ({"email": "TEST@example.com", "email_confirmed_at": None}, False),
        ]:
            opener.open.return_value = io.BytesIO(json.dumps(user).encode())
            self.assertEqual(authorize(b"Bearer abc.def.ghi"), expected)


if __name__ == "__main__":
    unittest.main()

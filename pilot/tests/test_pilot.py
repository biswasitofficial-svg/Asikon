from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from fastapi.testclient import TestClient

from pilot import server


class PilotTest(TestCase):
    def setUp(self):
        self.previous = server.DB
        self.temp = TemporaryDirectory()
        server.DB = Path(self.temp.name) / "pilot.sqlite3"
        self.client = TestClient(server.app)
        self.teacher = "teacher-test-key-long-enough-012345678901"
        self.teacher_header = {"Authorization": "Bearer " + self.teacher}
        self.invite = server.provision("P-test", self.teacher)

    def tearDown(self):
        server.DB = self.previous
        self.temp.cleanup()

    def enroll(self):
        result = self.client.post("/api/enroll", json={"code": self.invite, "adult_consent": True})
        self.assertEqual(result.status_code, 200)
        return {"Authorization": "Bearer " + result.json()["token"]}

    def test_two_day_follow_up_and_teacher_consent(self):
        self.assertEqual(self.client.get("/api/profile").status_code, 401)
        headers = self.enroll()
        self.assertEqual(self.client.post("/api/enroll", json={
            "code": self.invite, "adult_consent": True}).status_code, 403)
        topic = "Fraction addition"
        first = {"topic": topic, "answer": "1/2", "request_id": "day-1-id-0000000"}
        for _ in range(2):
            answer = self.client.post("/api/answer", headers=headers, json=first).json()
            self.assertFalse(answer["correct"])
            self.assertEqual(answer["topics"][0]["attempts"], 1)
        followup = self.client.get("/api/questions", headers=headers).json()[0]
        self.assertTrue(followup["follow_up"])
        self.assertEqual(followup["topic"], topic)
        self.assertEqual(self.client.get("/api/teacher", headers=self.teacher_header).json(), [])
        self.client.post("/api/sharing", headers=headers, json={"enabled": True})
        self.assertEqual(self.client.get("/api/teacher", headers=self.teacher_header)
                         .json()[0]["shortlist"][0]["topic"], topic)
        second = {"topic": topic, "answer": "5/6", "request_id": "day-2-id-0000000"}
        answer = self.client.post("/api/answer", headers=headers, json=second).json()
        self.assertTrue(answer["correct"])
        self.assertFalse(answer["topics"][0]["needs_practice"])
        self.client.post("/api/sharing", headers=headers, json={"enabled": False})
        self.assertEqual(self.client.get("/api/teacher", headers=self.teacher_header).json(), [])
        self.assertTrue(self.client.delete("/api/profile", headers=headers).json()["deleted"])
        self.assertEqual(self.client.get("/api/profile", headers=headers).status_code, 401)

    def test_trained_inference_and_cutoff_validation(self):
        headers = self.enroll()
        inputs = {"window": 14, "clicks": 48, "active_days": 6, "sites": 8,
                  "submitted": 1, "last_submission_day": 12}
        for window in (14, 28):
            prediction = self.client.post("/api/risk", headers=headers,
                                          json=inputs | {"window": window})
            self.assertEqual(prediction.status_code, 200)
            scores = prediction.json()["probabilities"]
            self.assertEqual(set(scores), {"logistic", "forest", "boost"})
            self.assertTrue(all(0 <= score <= 1 for score in scores.values()))
        self.assertEqual(self.client.post("/api/risk", headers=headers,
                         json=inputs | {"last_submission_day": 14}).status_code, 422)

    def test_summary_and_voice_availability(self):
        import os
        from unittest.mock import patch

        headers = self.enroll()
        self.client.post("/api/summary", headers=headers, json={"summary": "Review fractions."})
        self.assertEqual(self.client.get("/api/profile", headers=headers)
                         .json()["summaries"][0]["summary"], "Review fractions.")
        with patch.dict(os.environ, {"OPENAI_API_KEY": ""}):
            self.assertFalse(self.client.get("/api/health").json()["voice_configured"])
            self.assertEqual(self.client.post("/api/voice", headers=headers,
                             json={"sdp": "v=0\r\n" + "a" * 50}).status_code, 503)

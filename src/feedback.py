"""Deterministic check-in and local audit repository for the synthetic demo."""
from datetime import datetime, timezone
import hashlib
import json
import sqlite3

MATERIALS = {
    "Fraction addition": {
        "question": "What is 1/2 + 1/3? Enter your answer as a reduced fraction.",
        "accepted": "5/6",
        "practice": "Rewrite both fractions in sixths, then add the numerators.",
        "source": "https://www.khanacademy.org/math/arithmetic/fraction-arithmetic",
    },
    "Decimal multiplication": {
        "question": "What is 0.3 × 0.2? Enter your answer as a decimal.",
        "accepted": "0.06",
        "practice": "Multiply 3 by 2, then place two decimal digits in the product.",
        "source": "https://www.khanacademy.org/math/arithmetic/arith-decimals",
    },
}
RUBRIC = ("Accuracy", "Relevance", "Actionability", "Grounding", "Language")


def supported_weak_topic(concept, mastery):
    if mastery >= 0.5:
        return None
    label = concept.casefold()
    if "fraction" in label and ("add" in label or "subtract" in label):
        return "Fraction addition"
    if "decimal" in label and "multipl" in label:
        return "Decimal multiplication"
    return None


def answer_topic(shortlist, topic, response):
    material = MATERIALS[topic]
    correct = response.strip().replace(" ", "") == material["accepted"]
    updated = set(shortlist)
    if correct:
        updated.discard(topic)
    else:
        updated.add(topic)
    return sorted(updated), correct


def report(shortlist, risk_context=None):
    items = [{"topic": topic, **{key: MATERIALS[topic][key] for key in ("practice", "source")}}
             for topic in shortlist]
    action = "Offer a study-planning check-in." if risk_context and risk_context["probability"] >= 0.5 else ""
    payload = {"profile": "Synthetic demo", "items": items, "risk_context": risk_context, "action": action}
    payload["id"] = hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()[:16]
    return payload


def reviews(path, record=None):
    with sqlite3.connect(path) as database:
        database.execute("""CREATE TABLE IF NOT EXISTS reviews (
            id INTEGER PRIMARY KEY, report_id TEXT, reviewer TEXT,
            scores TEXT, comment TEXT, created_at TEXT, report TEXT
        )""")
        if record:
            report_data, reviewer, scores, comment = record
            if not reviewer.strip() or set(scores) != set(RUBRIC) or any(
                type(score) is not int or score not in range(3) for score in scores.values()
            ):
                raise ValueError("Enter a reviewer ID and a score from 0 to 2 for each criterion.")
            database.execute("INSERT INTO reviews VALUES (NULL, ?, ?, ?, ?, ?, ?)", (
                report_data["id"], reviewer.strip(), json.dumps(scores), comment,
                datetime.now(timezone.utc).isoformat(), json.dumps(report_data),
            ))
        return database.execute(
            "SELECT report_id, reviewer, scores, comment, created_at FROM reviews ORDER BY id DESC"
        ).fetchall()

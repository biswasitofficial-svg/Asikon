"""Controlled short-answer CS evidence and fixed BKT research prototype.

Only explicit authored answer variants produce an automated correctness label.
Unknown responses require clarification or review. No raw response is stored.
"""
from dataclasses import dataclass
import re
import unicodedata
from math import isfinite


@dataclass(frozen=True)
class Item:
    concept: str
    prompt: str
    correct: tuple[str, ...]
    incorrect: tuple[str, ...]
    reference: str
    practice: str


ITEMS = {
    "stack-1": Item("Stack", "Which removal order does a stack use? (LIFO / FIFO)",
                    ("lifo", "last in first out", "শেষে ঢুকে আগে বের হয়", "শেষে ঢুকে আগে বের হয়"),
                    ("fifo", "first in first out"), "A stack removes the most recently pushed item first.",
                    "Trace push(1), push(2), pop()."),
    "stack-2": Item("Stack", "Push 1, then 2 onto an empty stack. What value does pop return?",
                    ("2", "two", "দুই"), ("1", "one", "এক"),
                    "pop returns 2 because it is the latest item.", "Trace a second push/pop sequence."),
    "queue-1": Item("Queue", "Which removal order does a standard queue use? (FIFO / LIFO)",
                    ("fifo", "first in first out", "আগে ঢুকে আগে বের হয়", "আগে ঢুকে আগে বের হয়"),
                    ("lifo", "last in first out"), "A standard queue removes the oldest item first.",
                    "Trace enqueue(1), enqueue(2), dequeue()."),
    "queue-2": Item("Queue", "Enqueue 1, then 2. What value does dequeue return?",
                    ("1", "one", "এক"), ("2", "two", "দুই"),
                    "dequeue returns 1, the first item inserted.", "Trace a second enqueue/dequeue sequence."),
    "python-1": Item("Python integer operations", "In Python, what is the value of 7 // 2?",
                    ("3", "three", "তিন"), ("3.5", "4", "2"),
                    "// performs floor division; 7 // 2 is 3.", "Compare /, // and % with positive integers."),
    "python-2": Item("Python integer operations", "In Python, what is the value of 7 % 2?",
                    ("1", "one", "এক"), ("3", "3.5", "0", "2"),
                    "% returns the remainder; 7 % 2 is 1.", "Practice quotient and remainder."),
    "oop-1": Item("OOP concepts", "Which OOP concept bundles data and methods and controls access? (encapsulation / inheritance)",
                 ("encapsulation", "এনক্যাপসুলেশন"), ("inheritance", "ইনহেরিট্যান্স"),
                 "Encapsulation bundles state and behavior and can control access.", "Compare encapsulation with inheritance."),
    "oop-2": Item("OOP concepts", "Which concept allows a subclass to inherit behavior from a parent class?",
                 ("inheritance", "ইনহেরিট্যান্স"), ("encapsulation", "এনক্যাপসুলেশন"),
                 "Inheritance lets a subclass derive behavior from a parent class.", "Practice distinguishing the two concepts."),
    "sql-1": Item("SQL retrieval", "Which SQL keyword starts a query that retrieves rows? (SELECT / DELETE)",
                 ("select",), ("delete", "insert", "update"),
                 "SELECT retrieves data; DELETE removes rows.", "Write a SELECT query on a sample table."),
    "sql-2": Item("SQL retrieval", "Which clause filters individual rows before grouping? (WHERE / HAVING)",
                 ("where",), ("having", "order by", "group by"),
                 "WHERE filters rows before grouping; HAVING filters groups.", "Compare WHERE and HAVING."),
    "db-1": Item("Database keys", "Which key uniquely identifies each row in a table? (primary key / foreign key)",
                ("primary key", "প্রাইমারি কি", "প্রাইমারি কী"), ("foreign key", "ফরেন কি", "ফরেন কী"),
                "A primary key uniquely identifies a row.", "Identify primary and foreign keys in two related tables."),
    "db-2": Item("Database keys", "Which key references a candidate key in another or the same table?",
                ("foreign key", "ফরেন কি", "ফরেন কী"), ("primary key", "প্রাইমারি কি", "প্রাইমারি কী"),
                "A foreign key references a key in a related table (possibly the same table).",
                "Draw a simple relationship using a foreign key."),
}

# Same pre-specified values as the historical fixed BKT code. Unfitted here as well.
PRIOR, LEARN, GUESS, SLIP = .30, .10, .20, .10


def normalize(value):
    value = unicodedata.normalize("NFKC", value).casefold()
    value = value.translate(str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789"))
    return re.sub(r"\s+", " ", value).strip().rstrip(".!?।").strip()


def evaluate(item_id, answer):
    if item_id not in ITEMS:
        raise ValueError("Unknown item")
    if not isinstance(answer, str) or len(answer) > 500:
        raise ValueError("Answer must be text of at most 500 characters")
    item = ITEMS[item_id]
    value = normalize(answer)
    if value and value in {normalize(s) for s in item.correct}:
        verdict = "correct"
    elif value and value in {normalize(s) for s in item.incorrect}:
        verdict = "incorrect"
    else:
        verdict = "unscored"
    return {"item": item_id, "concept": item.concept, "verdict": verdict}


def probability(mastery):
    return mastery * (1 - SLIP) + (1 - mastery) * GUESS


def update(mastery, correct):
    if type(correct) is not bool or not isfinite(mastery) or not 0 <= mastery <= 1:
        raise ValueError("Invalid evidence")
    p = probability(mastery)
    posterior = mastery * (1 - SLIP) / p if correct else mastery * SLIP / (1 - p)
    return posterior + (1 - posterior) * LEARN


class Session:
    """Ephemeral, in-memory demo state. One scored observation per authored item."""

    def __init__(self):
        self.mastery = {}
        self.scored = set()
        self.events = {}

    def submit(self, attempt_id, item_id, answer):
        if not isinstance(attempt_id, str) or not attempt_id or len(attempt_id) > 100:
            raise ValueError("Invalid attempt ID")
        if attempt_id in self.events:
            event = self.events[attempt_id]
            if event["item"] != item_id:
                raise ValueError("Attempt ID is already bound to another item")
            return dict(event)
        evidence = evaluate(item_id, answer)
        item = ITEMS[item_id]
        concept = item.concept
        prior = self.mastery.get(concept, PRIOR)
        if item_id in self.scored:
            evidence["verdict"] = "already_scored"
        scored = evidence["verdict"] in {"correct", "incorrect"}
        if scored:
            self.mastery[concept] = update(prior, evidence["verdict"] == "correct")
            self.scored.add(item_id)
        after = self.mastery.get(concept)
        if evidence["verdict"] == "unscored":
            feedback = "Unscored: use the requested short answer format or ask a teacher to review."
        elif evidence["verdict"] == "already_scored":
            feedback = "This item has already contributed evidence. Choose a different item."
        elif evidence["verdict"] == "incorrect":
            feedback = item.reference + " " + item.practice
        else:
            feedback = item.reference
        result = dict(evidence, scored=scored,
                      predicted_correct_before=probability(prior) if scored else None,
                      estimated_mastery_after=after,
                      evidence_count=sum(ITEMS[i].concept == concept for i in self.scored),
                      feedback=feedback,
                      recommended_item=next((i for i, q in ITEMS.items()
                                             if q.concept == concept and i not in self.scored), None))
        self.events[attempt_id] = result
        return dict(result)


def main():
    import json
    session = Session()
    print("ASIKON controlled CS practice (research prototype; type quit to stop)")
    for item_id, item in ITEMS.items():
        while item_id not in session.scored:
            try:
                answer = input(f"{item_id} — {item.prompt}\n> ")
            except (EOFError, KeyboardInterrupt):
                return
            if answer.strip().casefold() == "quit":
                return
            try:
                result = session.submit(str(len(session.events) + 1), item_id, answer)
            except ValueError as error:
                print(error)
                continue
            print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()

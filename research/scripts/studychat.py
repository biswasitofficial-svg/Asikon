"""Run python studychat.py StudyChat.zip to emit aggregate statistics only."""
import csv
import hashlib
import io
import json
import sys
from collections import Counter, defaultdict
from zipfile import ZipFile

SOURCE = "https://huggingface.co/datasets/wmcnicho/StudyChat"
CREDIT = "McNichols, Ikram and Lan, StudyChat, LAK 2026, pp. 53–63"
TERMS = "https://creativecommons.org/licenses/by/4.0/"


def audit(path):
    with open(path, 'rb') as stream:
        digest = hashlib.file_digest(stream, 'sha256').hexdigest()
    report = dict(source=SOURCE, citation=CREDIT, license=TERMS, zip_sha256=digest)
    with ZipFile(path) as z:
        if z.testzip() or len(set(z.namelist())) != len(z.namelist()):
            raise ValueError("Corrupt or ambiguous archive")
        files = [f for f in z.infolist() if not f.is_dir() and not f.filename.startswith('.cache/')]
        report.update(files=len(files), bytes=sum(f.file_size for f in files))
        with ZipFile(io.BytesIO(z.read(next(f for f in files if f.filename.endswith('.zip'))))) as sub:
            if sub.testzip():
                raise ValueError("Submission CRC failure")
        turns = defaultdict(list)
        for line in z.open('data.jsonl'):
            r = json.loads(line)
            key = r['semester'], r['userId']
            if key[0] not in ('f24', 's25') or not key[1] or not r['chatId']:
                raise ValueError("Invalid dialogue key")
            turns[key].append((int(r['timestamp']), r['chatId'], int(r['interactionCount'])))
        grades = {}
        for s in ('f24', 's25'):
            stream = z.open(f'scores/{s}_grades_released_normalized.csv')
            rows = list(csv.DictReader(io.TextIOWrapper(stream, encoding='utf-8-sig')))
            ids = [r['userId'] for r in rows]
            if not all(ids) or len(set(ids)) != len(ids):
                raise ValueError("Invalid grade key")
            grades[s] = set(ids)
            users = {u for sem, u in turns if sem == s}
            linked = users & grades[s]
            events = [e for u in users for e in turns[s,u]]
            counts = Counter((chat, index) for _, chat, index in events)
            report[s] = dict(users=len(users), chats=len({e[1] for e in events}),
                             interactions=len(events), grade_rows=len(rows), matched=len(linked),
                             grade_only=len(ids)-len(linked), chat_only=len(users)-len(linked),
                             repeated_turn_keys=len(events)-len(counts),
                             matched_interactions=sum(len(turns[s,u]) for u in linked),
                             missing_scores=sum(r[k].strip().lower() in ('','nan','na','null')
                                                for r in rows for k in ('a1','a2','a3','a4','a5','a6','a7','e1','e2','e3')))
        report['shared_grade_ids'] = len(grades['f24'] & grades['s25'])
        linked = sorted({u for s,u in turns if u in grades[s]},
                        key=lambda u: hashlib.sha256(('ASIKON-v1:'+u).encode()).digest())
        n = len(linked)
        bounds = [0,round(.5*n),round(.65*n),round(.8*n),n]
        parts = [set(linked[a:b]) for a,b in zip(bounds,bounds[1:])]
        if sum(map(len,parts)) != len(set.union(*parts)) or set.union(*parts) != set(linked):
            raise ValueError("Split failure")
        report['student_split'] = dict(zip(('train','validation','calibration','reserved'),map(len,parts)))
        # Retain chronological histories only in memory, never in the public report.
        for history in turns.values():
            history.sort()
        report['timestamp_reversals_by_turn'] = sum(
            t < prev for history in turns.values()
            for (_,i,prev),(c,j,t) in zip(sorted((c,i,t) for t,c,i in history),
                                            sorted((c,i,t) for t,c,i in history)[1:])
            if _ == c and i < j)
    return report


if __name__ == '__main__':
    print(json.dumps(audit(sys.argv[1]), indent=2))

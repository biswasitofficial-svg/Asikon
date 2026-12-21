"""Describe only eligible, verified genuine review rows. No sample data is generated."""
import argparse
import csv
from datetime import datetime
import json
from statistics import mean, median
from collections import defaultdict

CATEGORIES = ("weak_topic_identification", "feedback_relevance", "recommendation_accuracy",
              "personalization_to_evidence", "safety_and_appropriateness")

def analyze(path):
    included, exclusions = [], []
    seen = set()
    with open(path, encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        required = {"report_id", "reviewer_id", "reviewed_utc", "consent_confirmed", "verified_genuine", *CATEGORIES}
        if not required.issubset(reader.fieldnames or []):
            raise ValueError("Missing required review columns.")
        for line, row in enumerate(reader, start=2):
            try:
                if row["consent_confirmed"].strip().lower() not in ("true", "yes", "1") or row["verified_genuine"].strip().lower() not in ("true", "yes", "1"):
                    raise ValueError("not consented and verified")
                pair = (row["report_id"].strip(), row["reviewer_id"].strip())
                if not all(pair) or pair in seen:
                    raise ValueError("missing ID or duplicate report/reviewer pair")
                stamp = datetime.fromisoformat(row["reviewed_utc"].replace("Z", "+00:00"))
                if stamp.tzinfo is None:
                    raise ValueError("timestamp must contain timezone")
                scores = {key:int(row[key]) for key in CATEGORIES}
                if any(v not in (0, 1, 2) for v in scores.values()):
                    raise ValueError("scores must be 0, 1 or 2")
                seen.add(pair)
                included.append((pair[0], scores))
            except (TypeError, ValueError, AttributeError) as exc:
                exclusions.append({"row":line,"reason":str(exc)})
    if not included:
        return {"status":"PENDING — no eligible genuine reviews in supplied file","verified_review_count":0,"exclusions":exclusions}
    totals = [sum(scores.values()) for _, scores in included]
    per_report = defaultdict(list)
    for report,scores in included:
        per_report[report].append(sum(scores.values()))
    return {"status":"Descriptive summary of supplied verified entries",
            "verified_review_count":len(included),"distinct_reports":len(per_report),
            "mean_total":mean(totals), "median_total":median(totals),
            "category_distributions":{key:{str(score):sum(v[key]==score for _,v in included) for score in range(3)} for key in CATEGORIES},
            "reports_with_multiple_reviewers":sum(len(x)>1 for x in per_report.values()),
            "score_range_for_multiple_reviewers":[max(x)-min(x) for x in per_report.values() if len(x)>1],
            "exclusions":exclusions}

if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv_path")
    print(json.dumps(analyze(parser.parse_args().csv_path),indent=2))

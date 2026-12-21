# StudyChat v1.1

McNichols, Ikram and Lan, StudyChat, LAK 2026, 53–63. [Dataset](https://huggingface.co/datasets/wmcnicho/StudyChat) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Aggregate analysis only.

Keep the authorized ZIP outside the repository. With Python 3.11+ run `python research/scripts/studychat.py /private/StudyChat.zip` from the project root. ZIP digest identifies the supplied package. Repacking can change it.

Use data.jsonl once, without appending semester copies. Join grades on semester and userId. Preserve unmatched records separately from supervised work. Rank linked IDs by SHA-256 of UTF-8 ASIKON-v1: followed by the exact userId and cut at rounded 50%, 65%, 80%. Keep these assignments fixed. Reserve the last 35 for final evaluation. Only integrity and linkage checks have been run.

Do not use whole-chat counts, aggregate grades, later assessments or post-cutoff events as predictors. Exam dates and score availability need confirmation before prospective prediction. Dialogue intent is not correctness. No training or final evaluation yet.

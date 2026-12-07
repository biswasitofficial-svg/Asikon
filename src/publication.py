"""Generate editable documents and corresponding PDF exports from run outputs."""
import json
from html import escape

import pandas as pd
from docx import Document
from docx.shared import Inches
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.util import Inches as SlideInches, Pt
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.utils import ImageReader, simpleSplit
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from src.common import ROOT

TITLE = ("Early Academic Risk Prediction and Personalized Proactive Feedback through "
         "Conversational Knowledge Tracing: A Responsible AI Framework for Higher Education")
AUTHORS = "Md Asikur Rahaman and Sanjida Akther"
REFERENCES = [
    "Scarlatos, Baker, and Lan (2025). Exploring Knowledge Tracing in Tutor-Student Dialogues Using LLMs. https://doi.org/10.1145/3706468.3706501",
    "Kuzilek, Hlosta, and Zdrahal (2017). Open University Learning Analytics Dataset. https://doi.org/10.1038/sdata.2017.171",
    "Corbett and Anderson (1994). Knowledge tracing: Modeling the acquisition of procedural knowledge. https://doi.org/10.1007/BF01099821",
    "Piech et al. (2015). Deep Knowledge Tracing. https://arxiv.org/abs/1506.05908",
    "Ghosh, Heffernan, and Lan (2020). Context-Aware Attentive Knowledge Tracing. https://doi.org/10.1145/3394486.3403282",
    "Chen and Guestrin (2016). XGBoost: A Scalable Tree Boosting System. https://doi.org/10.1145/2939672.2939785",
]


def figures(document, story, markdown, names):
    for name in names:
        path = ROOT / f"figures/{name}.png"
        if path.exists():
            document.add_picture(str(path), width=Inches(5.8))
            image = Image(str(path), width=415, height=245, kind="proportional")
            story.extend([image, Spacer(1, 10)])
            markdown.append(f"![{name.replace('_', ' ').title()}](../figures/{name}.png)")


def thesis(kt, risk, counts):
    kt_best = kt.sort_values("roc_auc", ascending=False).iloc[0]
    risk_best = risk.sort_values("roc_auc", ascending=False).iloc[0]
    setup, sample = counts
    sections = [
        ("Abstract", [
            "This study evaluates a fixed knowledge-tracing baseline and independently trained risk classifiers for proactive academic support and demonstrates their outputs in a research prototype.",
            f"The CoMTA experiment evaluated {setup['usable_turns']} annotated turns. The OULAD experiment used a common cohort of {sample['enrollments']:,} enrollments and compared the first 14 and 28 course days.",
            f"Fixed BKT achieved a CoMTA ROC-AUC of {kt_best.roc_auc:.3f}. The strongest OULAD ROC-AUC was {risk_best.roc_auc:.3f}, obtained by {risk_best.model} at day {risk_best.window}.",
            "Keywords: academic risk prediction, knowledge tracing, proactive feedback, learning analytics, responsible AI, higher education.",
        ], []),
        ("Acknowledgement", ["[NEEDS AUTHOR INPUT]"], []),
        ("Contents", ["1. Introduction • 2. Literature Review • 3. Research Methodology • 4. System Design and Implementation • 5. Results and Discussion • 6. Conclusion and Future Work",
                      "Figures: system architecture, prototype, ROC curves, precision-recall curves, and OULAD confusion matrices. Tables: CoMTA and OULAD model comparisons."], []),
        ("1. Introduction", [
            "Early warning systems use course activity to flag academic risk. Concept-level tutoring evidence can inform a different decision, namely which skills to revisit.",
            "RQ1 evaluates next-turn correctness prediction from concept annotations. RQ2 compares the 14-day and 28-day OULAD windows. RQ3 concerns the quality and usefulness of targeted feedback.",
            "The contribution is two reproducible experiments and an interface demonstrating how their separate outputs could inform follow-up.",
        ], []),
        ("2. Literature Review", [
            "Bayesian Knowledge Tracing models latent mastery and updates it after each observation [3]. DKT uses a recurrent representation of interaction history [4]. AKT uses attention informed by context and temporal distance [5].",
            "Scarlatos et al. evaluate conversational knowledge tracing on tutor–student dialogues using annotated concepts and response correctness [1]. OULAD provides activity and assessment evidence for enrollment-level prediction [2]. XGBoost provides a boosted tree baseline [6].",
            "The research prototype adds a daily follow-up workflow and a teacher rubric for reviewing generated practice recommendations. Those evaluations require different evidence from model discrimination.",
        ], []),
        ("3. Research Methodology", [
            f"CoMTA starts with {setup['dialogues_loaded']} dialogues. The parser retains {setup['usable_dialogues']} dialogues containing {setup['usable_turns']} eligible turns spanning {setup['concepts']} concepts. It excludes {setup['excluded_turns']} turns without a usable correctness label or concept annotation.",
            "Five folds organize scoring by dialogue. The folds do not fit or select parameters. At each held-out turn, the model receives the current concept tags and prior labeled turns, predicts correctness, and only then observes the current correctness label. Knowledge component tags come from existing annotations. This experiment does not validate automatic real-time annotation.",
            "The CoMTA license permits internal non-commercial evaluation and prohibits model training. This run uses pre-specified BKT parameters (prior 0.30, learning 0.10, guess 0.20, slip 0.10) with a separate mastery state per concept. It averages multi-concept response probabilities. DKT and compact attention training code require a separately authorized dataset. Full AKT and LLMKT were not evaluated.",
            f"OULAD includes {sample['enrollments']:,} common-cohort enrollments from {sample['students']:,} students. The cohort registered by course start and remained eligible through the start of day 28. The student-group split yields {sample['train_enrollments']:,} training and {sample['test_enrollments']:,} test enrollments.",
            "Track B uses exclusive cutoffs [0,14) and [0,28). Its features are clicks, active days, distinct sites, number of unbanked assessments submitted, and last submission day. Grade release timestamps are unavailable, so scores are omitted. Final outcomes define the binary target only. Models use fixed settings, a fixed split seed, and a 0.5 reporting threshold.",
            "Metrics quantify ranking, classification at the chosen threshold, and probability error. Precision-recall AUC is reported as average precision. No confidence intervals or fairness subgroup estimates were calculated for this draft.",
        ], []),
        ("4. System Design and Implementation", [
            "The public datasets describe separate populations. The Streamlit prototype keeps each output's provenance and labels the combined example as synthetic.",
            "The daily text simulation asks a follow-up question, carries forward incorrect concepts, and removes a concept after a correct response. Its two demonstration topics use curated practice references and deterministic feedback.",
            "A local SQLite log records teacher rubric submissions. It is intended for an isolated research demo using synthetic profiles and reviewer aliases. A study involving identifiable records would require consent, access controls, and a retention policy.",
        ], ["architecture", "dashboard", "check_in"]),
        ("5. Results and Discussion", [
            "Tables report pooled out-of-fold CoMTA and fixed held-out OULAD estimates. These are predictive accuracy results on benchmark data.",
            f"The fixed CoMTA BKT baseline achieved ROC-AUC {kt_best.roc_auc:.3f}. The small corpus, sparse concepts, and annotation process limit interpretation.",
            f"The strongest OULAD ROC-AUC was {risk_best.roc_auc:.3f} for {risk_best.model} at day {risk_best.window}. Every classifier improved in ROC-AUC with the longer window. The condition of enrollment through the second cutoff limits generalization to students who withdraw earlier.",
            "Teacher validation is pending. There are no completed teacher audits or observed learning gains to report.",
        ], ["kt_roc", "kt_pr", "risk_roc", "risk_pr", "risk_confusion"]),
        ("6. Conclusion and Future Work", [
            "The experiments establish benchmark performance for concept-aware next-response prediction and early academic risk classification. The prototype demonstrates a repeatable daily workflow.",
            "Next research steps include authentic teacher rubric evaluation, estimating uncertainty and subgroup performance, evaluating a full AKT implementation and LLMKT, and testing integration with consented matched records. Real scheduled calls and learning-outcomes evaluation require a separate deployment study.",
        ], []),
        ("References", REFERENCES, []),
        ("Appendix · Reproduction", [
            "See README.md for setup and run commands. Evaluation manifests record dataset provenance and sample counts. Prediction files, split manifests, figures and model files document the completed runs.",
            "[NEEDS AUTHOR INPUT] Confirm university thesis template, author identifiers, ethics statement, and acknowledgement wording.",
        ], []),
    ]
    document = Document()
    document.add_heading(TITLE, 0)
    document.add_paragraph(f"{AUTHORS} | Supervisor: Ikbal Ahmed | CCN University of Science & Technology | Thesis draft")
    styles = getSampleStyleSheet()
    story = [Paragraph(escape(TITLE), styles["Title"]),
             Paragraph(escape(f"{AUTHORS} | Supervisor: Ikbal Ahmed | Thesis draft"), styles["Normal"])]
    markdown = [f"# {TITLE}", AUTHORS, "Supervisor: Ikbal Ahmed · Thesis draft"]
    for heading, paragraphs, assets in sections:
        document.add_heading(heading, level=1)
        story.append(Paragraph(escape(heading), styles["Heading1"]))
        markdown.append(f"## {heading}")
        for paragraph in paragraphs:
            document.add_paragraph(paragraph)
            story.extend([Paragraph(escape(paragraph), styles["BodyText"]), Spacer(1, 5)])
            markdown.append(paragraph)
        if heading.startswith("5."):
            for label, frame in (("CoMTA", kt), ("OULAD", risk)):
                cols = ["model"] + (["window"] if label == "OULAD" else []) + ["n", "roc_auc", "f1", "brier"]
                rows = [cols] + [[f"{v:.3f}" if isinstance(v, float) else str(v) for v in row]
                                 for row in frame[cols].itertuples(index=False, name=None)]
                document.add_paragraph(label)
                table = document.add_table(rows=0, cols=len(cols))
                table.style = "Light Shading Accent 1"
                for row in rows:
                    for cell, value in zip(table.add_row().cells, row):
                        cell.text = str(value)
                pdf_table = Table(rows, repeatRows=1)
                pdf_table.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#dcefe9")),
                                               ("BOTTOMPADDING", (0, 0), (-1, -1), 6)]))
                story.extend([Paragraph(label, styles["Heading2"]), pdf_table])
                markdown.extend([f"### {label}", "\n".join(
                    ["| " + " | ".join(cols) + " |", "| " + " | ".join(["---"] * len(cols)) + " |"]
                    + ["| " + " | ".join(row) + " |" for row in rows[1:]])])
        figures(document, story, markdown, assets)
    destination = ROOT / "thesis"
    document.save(destination / "Thesis_Draft.docx")
    (destination / "Thesis_Draft.md").write_text("\n\n".join(markdown) + "\n")
    SimpleDocTemplate(str(destination / "Thesis_Draft.pdf"), title=TITLE).build(story)


def slides(kt, risk):
    data = [
        ("Proactive academic support", [TITLE, AUTHORS, "Supervisor: Ikbal Ahmed"], None),
        ("Research background", ["Tutoring interactions contain evidence about specific concepts.",
                                 "LMS activity gives early behavioral indicators."], None),
        ("Problem", ["Identify students who may need support before final outcomes.",
                     "Give actionable follow-up tied to a specific skill."], None),
        ("Research gap", ["Risk prediction and conversational tracing answer different questions.",
                           "The prototype demonstrates their use within one support workflow."], None),
        ("Research questions", ["RQ1 · Can annotated conversations support next-response prediction?",
                                 "RQ2 · How does risk prediction change from 14 to 28 days?",
                                 "RQ3 · How useful and accurate is the feedback on teacher review?"], None),
        ("Related work", ["Corbett and Anderson · BKT", "Piech et al. · DKT",
                          "Ghosh et al. · attentive knowledge tracing",
                          "Scarlatos et al. · tracing in tutor–student dialogues"], None),
        ("Dataset design", ["CoMTA · annotated tutor–student dialogue",
                            "OULAD · activity, assessment submissions, and outcomes",
                            "Independent populations with distinct research tasks"], None),
        ("Evaluation methodology", ["CoMTA · fixed BKT, scores grouped by dialogue",
                                     "OULAD · common eligible cohort, student-grouped holdout",
                                     "Forecast features use events strictly before cutoff."], None),
        ("System architecture", [], "architecture"),
        ("CoMTA results", [f"{x.model} · ROC-AUC {x.roc_auc:.3f} · F1 {x.f1:.3f}" for x in kt.itertuples()], "kt_roc"),
        ("OULAD results", [f"Day {x.window} · {x.model} · AUC {x.roc_auc:.3f}" for x in risk.itertuples()], "risk_roc"),
        ("Prototype demonstration", ["Start a check-in, answer incorrectly, then retry the weak concept the next day."], "check_in"),
        ("Teacher review", ["Five rubric criteria with a total of ten points.",
                            "Real reviews are pending. The SQLite audit log stores actual submissions."], None),
        ("Limitations and future work", ["No matched cohort for measuring joint prediction.",
                                         "Small CoMTA benchmark and selected OULAD cohort.",
                                         "Authorized KT model training, matched-data testing and learner outcomes remain open."], None),
        ("Conclusion", ["Trained OULAD classifiers and evaluated fixed BKT on CoMTA.",
                         "Reproducible benchmark evidence and a simulated follow-up workflow."], None),
    ]
    deck = Presentation()
    deck.slide_width, deck.slide_height = SlideInches(13.33), SlideInches(7.5)
    directory = ROOT / "presentation"
    pdf = Canvas(str(directory / "Defense.pdf"), pagesize=(960, 540))
    for index, (heading, lines, asset) in enumerate(data, 1):
        slide = deck.slides.add_slide(deck.slide_layouts[6])
        slide.background.fill.solid()
        slide.background.fill.fore_color.rgb = RGBColor.from_string("F1F6F5")
        pdf.setFillColor(colors.HexColor("#f1f6f5"))
        pdf.rect(0, 0, 960, 540, fill=1, stroke=0)
        path = ROOT / f"figures/{asset}.png"
        has_image = asset and path.is_file()

        def ppt_text(content, x, y, width, height, size, color):
            text = slide.shapes.add_textbox(SlideInches(x), SlideInches(y),
                                            SlideInches(width), SlideInches(height)).text_frame
            text.word_wrap = True
            run = text.paragraphs[0].add_run()
            run.text = content
            run.font.name, run.font.size = "Aptos", Pt(size)
            run.font.color.rgb = RGBColor.from_string(color)

        ppt_text(heading, 0.6, 0.45, 12, 0.85, 36, "143B36")
        pdf.setFillColor(colors.HexColor("#143b36"))
        pdf.setFont("Helvetica-Bold", 36)
        pdf.drawString(51, 468, heading)
        if has_image:
            reader = ImageReader(str(path))
            width, height = reader.getSize()
            slot_x, slot_w = (6, 6.6) if lines else (0.65, 12)
            scale = min(slot_w / width, 5.35 / height)
            x = slot_x + (slot_w - width * scale) / 2
            slide.shapes.add_picture(str(path), SlideInches(x), SlideInches(1.58),
                                     width=SlideInches(width * scale))
            pdf.drawImage(reader, x * 72, (7.5 - 1.58 - height * scale) * 72,
                          width * scale * 72, height * scale * 72)
        y = 1.78
        size = 20 if has_image else 26
        for line in lines:
            width = 5.2 if has_image else 11.65
            wrapped = simpleSplit(line, "Helvetica", size, width * 72 - 16)
            height = len(wrapped) * (size + 6) / 72
            ppt_text(line, 0.65, y, width, height + 0.2, size, "25433E")
            pdf.setFont("Helvetica", size)
            for row, chunk in enumerate(wrapped):
                pdf.drawString(53, 540 - (y * 72 + size) - row * (size + 6), chunk)
            y += height + 0.22
        ppt_text(str(index), 12.2, 6.94, 0.5, 0.35, 11, "42665F")
        pdf.setFont("Helvetica", 11)
        pdf.drawString(895, 30, str(index))
        pdf.showPage()
    pdf.save()
    deck.save(directory / "Defense.pptx")


if __name__ == "__main__":
    kt = pd.read_csv(ROOT / "evaluation/kt_metrics.csv").query("fold == 'pooled'")
    risk = pd.read_csv(ROOT / "evaluation/risk_metrics.csv")
    counts = [json.loads((ROOT / f"evaluation/{track}_run.json").read_text()) for track in ("kt", "risk")]
    thesis(kt, risk, counts)
    slides(kt, risk)

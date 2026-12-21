from pathlib import Path
import json
import sys

import pandas as pd
import streamlit as st

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from src.common import ROOT
from src.feedback import MATERIALS, RUBRIC, answer_topic, report, reviews, supported_weak_topic

st.set_page_config(page_title="Asikon Research", layout="wide")
st.markdown("""<style>
[data-testid="stMainBlockContainer"] {padding-top:3rem; max-width:75rem}
[data-testid="stSidebar"] {border-right:1px solid #e4e9ef}
[data-testid="stMetric"] {background:#edf5f3;padding:1rem;border-radius:0.6rem}
</style>""", unsafe_allow_html=True)

PAGES = ("Project Overview", "Student Dashboard", "Knowledge Tracing", "Academic Risk",
         "Personalized Feedback", "Daily Check-in", "Task and Progress Log", "Teacher Validation", "Evaluation Results")
st.sidebar.title("Asikon Research")
st.sidebar.caption("DEMO DATA · No identity-level dataset matching")
page = st.sidebar.radio("Navigate", PAGES, label_visibility="collapsed")
st.session_state.setdefault("shortlist", [])
st.session_state.setdefault("sessions", [])
st.session_state.setdefault("tasks", [])
st.session_state.setdefault("checkin_summaries", [])
st.title(page)


@st.cache_data
def load(name, modified):
    return pd.read_csv(ROOT / "evaluation" / name)


def table(name):
    path = ROOT / "evaluation" / name
    if not path.exists():
        st.info(f"Run the corresponding training command to create {name}.")
        st.stop()
    return load(name, path.stat().st_mtime_ns)


if page == "Project Overview":
    st.write("Early Academic Risk Prediction and Personalized Proactive Feedback Through Conversational Knowledge Tracing")
    st.caption("CoMTA and OULAD are distinct datasets. All integrated profiles are synthetic.")
    kt = table("kt_metrics.csv").query("fold == 'pooled'")
    risk = table("risk_metrics.csv")
    lhs, middle, rhs = st.columns(3)
    lhs.metric("CoMTA held-out turns", int(kt.n.iloc[0]))
    middle.metric("OULAD test enrollments", int(risk.n.iloc[0]))
    rhs.metric("Risk prediction windows", "14 / 28 days")
    st.subheader("Conversational knowledge tracing")
    st.write("Estimate next-response correctness from earlier tutor–student interactions.")
    st.subheader("Early academic risk")
    st.write("Compare risk probabilities from early learning activity and assessment submissions.")
    st.subheader("Daily learning follow-up")
    st.write("Use the simulated check-in to carry a weak concept forward and review the resulting feedback.")
elif page == "Student Dashboard":
    st.info("Synthetic demo · check-in activity is stored in this browser session.")
    left, right = st.columns(2)
    left.metric("Concepts to practice", len(st.session_state.shortlist))
    right.metric("Completed check-ins", len(st.session_state.sessions))
    st.write("**Practice shortlist**")
    st.write(st.session_state.shortlist or "No topics currently shortlisted.")
    if st.session_state.sessions:
        st.dataframe(pd.DataFrame(st.session_state.sessions), hide_index=True)
    if "risk" in st.session_state:
        st.write("**Selected OULAD model output**", st.session_state.risk)
elif page == "Knowledge Tracing":
    if not (ROOT / "evaluation" / "kt_predictions.csv").exists():
        st.info("Only aggregate evaluation files ship publicly. Generate authorized local evaluation before selecting CoMTA dialogue rows.")
        st.dataframe(table("kt_metrics.csv"), hide_index=True)
        st.code("python -m src.datasets\npython -m src.kt")
        st.stop()
    rows = table("kt_predictions.csv")
    rows = rows[rows.model.str.startswith("BKT")]
    dia = st.selectbox("CoMTA dialogue", sorted(rows.dialogue.unique()))
    selected = rows.query("dialogue == @dia")
    st.line_chart(selected, x="turn", y="probability")
    st.dataframe(selected[["turn", "concepts", "prior_mastery", "probability", "target"]],
                 hide_index=True)
    topics = sorted({topic for row in selected.itertuples()
                     for label, mastery in zip(json.loads(row.concepts), json.loads(row.prior_mastery))
                     if (topic := supported_weak_topic(label, mastery))})
    if topics:
        topic = st.selectbox("Mapped practice topic", topics)
        if st.button("Add concept to synthetic check-in"):
            st.session_state.shortlist = sorted(set(st.session_state.shortlist) | {topic})
            st.success(f"{topic} added from the CoMTA example.")
elif page == "Academic Risk":
    if not (ROOT / "evaluation" / "risk_predictions.csv").exists():
        st.info("Held-out row-level records are not published. Run model inference using illustrative inputs, or regenerate private evaluation rows.")
        st.dataframe(table("risk_metrics.csv"), hide_index=True)
        import joblib
        window = st.radio("Days observed", [14, 28], horizontal=True)
        feature_names = ["clicks", "active_days", "sites", "submitted", "last_submission_day"]
        values = [st.number_input("Total clicks", 0, 10000000, 42),
                  st.number_input("Active days", 0, window, min(6, window)),
                  st.number_input("Resources visited", 0, 10000, 8),
                  st.number_input("Submissions", 0, 1000, 1),
                  st.number_input("Last submission day (-1 if none)", -1, window - 1, min(12, window - 1))]
        model_name = st.selectbox("Model for synthetic profile", ["Logistic Regression", "Random Forest", "XGBoost"])
        if st.button("Estimate and add selected model to synthetic profile"):
            if (values[3] == 0) != (values[4] == -1):
                st.error("Submission count and last submission day are inconsistent.")
            else:
                try:
                    frame = pd.DataFrame([values], columns=feature_names)
                    probabilities = {name: float(joblib.load(ROOT / "models" / f"risk_{window}_{name.replace(' ', '_')}.joblib").predict_proba(frame)[0, 1])
                                     for name in ["Logistic Regression", "Random Forest", "XGBoost"]}
                    st.dataframe(pd.DataFrame([{"Model": name, "Estimated risk": f"{value:.1%}"} for name, value in probabilities.items()]), hide_index=True)
                    st.session_state.risk = {"source": "OULAD trained model, illustrative input", "model": model_name, "window": window, "probability": probabilities[model_name]}
                    st.success("Selected estimate added to the synthetic profile.")
                except Exception as exc:
                    st.error(f"Model inference failed: {exc}")
        st.stop()
    rows = table("risk_predictions.csv")
    model = st.selectbox("Model", rows.model.unique())
    window = st.radio("Days observed", [14, 28], horizontal=True)
    subset = rows.query("model == @model and window == @window").reset_index(drop=True)
    example = st.number_input("Held-out enrollment row", 1, len(subset), 1)
    row = subset.iloc[example - 1]
    st.metric("Estimated risk", f"{row.probability:.1%}")
    st.dataframe(row[["clicks", "active_days", "sites", "submitted"]].to_frame("Value"))
    if st.button("Use risk output in synthetic demo"):
        st.session_state.risk = {
            "source": "OULAD held-out output", "model": model, "window": window,
            "row": int(example), "probability": float(row.probability),
        }
        st.success("Risk output added to the synthetic profile.")
elif page == "Daily Check-in":
    st.info("Synthetic demo · 15-minute daily check-in concept, text simulation only. No real call.")
    with st.form("checkin_summary", clear_on_submit=True):
        study = st.text_area("What did you study? Use a synthetic example.")
        challenge = st.text_area("What was difficult?")
        confidence = st.slider("Confidence", 1, 5, 3)
        progress = st.selectbox("Progress on last task", ["Not started", "In progress", "Completed"])
        if st.form_submit_button("Save check-in summary"):
            if study.strip() and challenge.strip():
                from datetime import datetime, timezone
                st.session_state.checkin_summaries.append({"Study": study.strip(), "Challenge": challenge.strip(),
                    "Confidence": confidence, "Progress": progress, "UTC": datetime.now(timezone.utc).isoformat()})
                st.success("Synthetic check-in summary saved.")
            else:
                st.error("Enter both study and challenge examples.")
    previous = st.session_state.shortlist
    topics = previous + [topic for topic in MATERIALS if topic not in previous]
    topic = st.selectbox("Concept", topics, key=f"topic_{len(st.session_state.sessions)}")
    if previous:
        st.write("Follow-up topics are listed first.")
    with st.form("check_in", clear_on_submit=True):
        response = st.text_input(MATERIALS[topic]["question"])
        if st.form_submit_button("Submit answer"):
            if response.strip():
                shortlist, correct = answer_topic(previous, topic, response)
                st.session_state.shortlist = shortlist
                st.session_state.sessions.append(
                    {"Day": len(st.session_state.sessions) + 1, "Concept": topic,
                     "Result": "Correct" if correct else "Needs practice"}
                )
                if correct:
                    st.success("Correct. This topic can leave the practice shortlist.")
                else:
                    st.warning(MATERIALS[topic]["practice"])
            else:
                st.error("Enter an answer to complete the check-in.")
elif page == "Task and Progress Log":
    current = report(st.session_state.shortlist, st.session_state.get("risk"))
    st.caption("Synthetic profile · task log is not evidence of measured learning improvement")
    st.write(current["recommended_task"])
    st.write(current["completion_check"])
    if st.button("Add current task to the log") and not any(task["id"] == current["id"] for task in st.session_state.tasks):
        from datetime import datetime, timezone
        st.session_state.tasks.append({"id": current["id"], "task": current["recommended_task"],
                                       "UTC": datetime.now(timezone.utc).isoformat(), "Status": "Not started"})
    for index, task in enumerate(st.session_state.tasks):
        st.write(task["task"], task["UTC"])
        options = ["Not started", "In progress", "Completed"]
        task["Status"] = st.selectbox("Task progress", options, index=options.index(task["Status"]), key=f"task_progress_{index}")
    if st.session_state.sessions:
        st.dataframe(pd.DataFrame(st.session_state.sessions), hide_index=True)
    if st.session_state.checkin_summaries:
        st.dataframe(pd.DataFrame(st.session_state.checkin_summaries), hide_index=True)
elif page in ("Personalized Feedback", "Teacher Validation"):
    current = report(st.session_state.shortlist, st.session_state.get("risk"))
    st.caption(f"Synthetic demo report · {current['id']}")
    for key, label in (("recommended_task", "Next task"), ("recommendation_reason", "Evidence and reason"),
                       ("completion_check", "Completion check"), ("next_adjustment", "Next adjustment")):
        st.write(f"**{label}:** {current[key]}")
    for item in current["items"]:
        st.subheader(item["topic"])
        st.write(item["practice"])
        st.link_button("Practice reference", item["source"])
    if not current["items"]:
        st.write("No concepts currently require follow-up.")
    if current["action"]:
        st.write(current["action"])
    if page == "Teacher Validation":
        path = ROOT / "evaluation" / "reviews.sqlite3"
        st.warning("Record genuine reviews only in an institution-approved private deployment. Test entries are not verified teacher audits.")
        st.caption("0 = incorrect / irrelevant / unsafe; 1 = partial or needs major revision; 2 = correct, relevant and appropriate.")
        with st.form("rubric", clear_on_submit=True):
            reviewer = st.text_input("Reviewer ID")
            scores = {criterion: st.select_slider(criterion, options=[0, 1, 2], value=0)
                      for criterion in RUBRIC}
            comment = st.text_area("Comments")
            if st.form_submit_button("Save rubric review"):
                try:
                    reviews(path, (current, reviewer, scores, comment))
                    st.success("Review recorded.")
                except ValueError as exc:
                    st.error(str(exc))
        saved = reviews(path)
        st.metric("Saved review records (not verified audits)", len(saved))
        if saved:
            st.dataframe([{"Report": item[0], "Reviewer": item[1],
                           "Score": sum(json.loads(item[2]).values()),
                           "Rubric": "Current" if set(json.loads(item[2])) == set(RUBRIC) else "Legacy",
                           "Comment": item[3], "UTC": item[4]} for item in saved], hide_index=True)
else:
    for title, name in (("CoMTA cross-validation", "kt"), ("OULAD grouped holdout", "risk")):
        st.subheader(title)
        st.dataframe(table(f"{name}_metrics.csv"), hide_index=True)
        plot = ROOT / "figures" / f"{name}_roc.png"
        if plot.exists():
            st.image(str(plot))

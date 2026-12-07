from pathlib import Path
import json
import sys

import pandas as pd
import streamlit as st

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from src.common import ROOT
from src.feedback import MATERIALS, RUBRIC, answer_topic, report, reviews, supported_weak_topic

st.set_page_config(page_title="Early Academic Support", layout="wide")
st.markdown("""<style>
[data-testid="stMainBlockContainer"] {padding-top:3rem; max-width:75rem}
[data-testid="stSidebar"] {border-right:1px solid #e4e9ef}
[data-testid="stMetric"] {background:#edf5f3;padding:1rem;border-radius:0.6rem}
</style>""", unsafe_allow_html=True)

PAGES = ("Project Overview", "Student Dashboard", "Knowledge Tracing", "Academic Risk",
         "Personalized Feedback", "Daily Check-in", "Teacher Validation", "Evaluation Results")
st.sidebar.title("Early Academic Support")
page = st.sidebar.radio("Navigate", PAGES, label_visibility="collapsed")
st.session_state.setdefault("shortlist", [])
st.session_state.setdefault("sessions", [])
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
    st.info("Synthetic demo · text simulation")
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
elif page in ("Personalized Feedback", "Teacher Validation"):
    current = report(st.session_state.shortlist, st.session_state.get("risk"))
    st.caption(f"Synthetic demo report · {current['id']}")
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
        st.metric("Recorded reviews", len(saved))
        if saved:
            st.dataframe([{"Report": item[0], "Reviewer": item[1],
                           "Score": sum(json.loads(item[2]).values()),
                           "Comment": item[3], "UTC": item[4]} for item in saved], hide_index=True)
else:
    for title, name in (("CoMTA cross-validation", "kt"), ("OULAD grouped holdout", "risk")):
        st.subheader(title)
        st.dataframe(table(f"{name}_metrics.csv"), hide_index=True)
        plot = ROOT / "figures" / f"{name}_roc.png"
        if plot.exists():
            st.image(str(plot))

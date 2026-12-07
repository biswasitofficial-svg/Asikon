"use strict";

const element = id => document.getElementById(id);
const pages = ["home", "chat", "dashboard"];
const demoToken = "study-token";
const reminderKey = "study-browser-reminder";
const seenReminder = "study-browser-reminder-day";
const conversationKey = "asikon-chat-history";
let token = localStorage.getItem(demoToken);
let conversation = JSON.parse(localStorage.getItem(conversationKey) || "{}");
let questions = [];

const api = (path, method = "GET", data) => browserDemoApi(path, method, data, token);

function status(message) {
    element("status").textContent = message;
    element("status").hidden = !message;
}

function route() {
    const requested = location.hash.slice(1);
    const selected = pages.includes(requested) ? requested : "home";
    for (const page of pages) {
        element(page).hidden = page !== selected;
        const link = element("nav-" + page);
        if (page === selected) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
    }
    status("");
    window.scrollTo(0, 0);
    if (selected === "chat") renderChat();
}

function addText(container, tag, text, className) {
    const item = document.createElement(tag);
    if (className) item.className = className;
    item.textContent = text;
    container.append(item);
}

function showList(id, labels, empty) {
    const target = element(id);
    target.replaceChildren();
    for (const label of labels.length ? labels : [empty]) addText(target, "li", label);
}

function renderChat() {
    const target = element("conversation");
    target.replaceChildren();
    const topic = element("topic").value;
    const question = questions.find(item => item.topic === topic);
    if (question) addText(target, "p", question.question, "bubble");
    for (const message of conversation[topic] || []) {
        addText(target, "p", message.text, message.mine ? "bubble mine" : "bubble");
    }
    target.scrollTop = target.scrollHeight;
}

async function refresh() {
    const profile = await api("profile");
    questions = await api("questions");
    const current = element("topic").value;
    element("topic").replaceChildren(...questions.map(item => new Option(
        item.follow_up ? "Follow-up · " + item.topic : item.topic, item.topic)));
    if (questions.some(item => item.topic === current)) element("topic").value = current;
    const due = profile.topics.filter(item => item.needs_practice);
    element("attempt-count").textContent = profile.topics.reduce((sum, topic) => sum + topic.attempts, 0);
    element("due-count").textContent = due.length;
    element("next-topic").textContent = due[0]?.topic || "Practice a concept";
    element("next-detail").textContent = due.length ? "Continue a topic from your follow-up list." : "Choose a topic in Chat.";
    element("home-summary").textContent = profile.summaries[0]?.summary ||
        "Start with a short practice question and build on what you know.";
    showList("followup", due.map(item => item.topic), "No topics to revisit yet.");
    showList("history", profile.summaries.map(item => item.summary), "No notes yet.");
    element("risk-result").replaceChildren();
    for (const [window, result] of Object.entries(profile.risks)) {
        addText(element("risk-result"), "p", "Day " + window + " · " + (result.logistic * 100).toFixed(1) + "% estimated risk");
    }
    renderChat();
}

function form(id, submit) {
    element(id).addEventListener("submit", async event => {
        event.preventDefault();
        const button = event.currentTarget.querySelector('button:not([type="button"])');
        button.disabled = true;
        status("");
        try { await submit(); }
        catch (error) { status(error.message); }
        finally { button.disabled = false; }
    });
}

document.querySelectorAll("[data-go]").forEach(button => {
    button.onclick = () => {
        if (button.dataset.go === "chat" && questions[0]) element("topic").value = questions[0].topic;
        location.hash = button.dataset.go;
    };
});

form("answer-form", async () => {
    const answer = element("answer").value.trim();
    if (!answer) return;
    const topic = element("topic").value;
    const result = await api("answer", "POST", {topic, answer});
    const messages = conversation[topic] || [];
    messages.push({mine: true, text: answer}, {mine: false,
        text: result.correct ? "Correct. This topic is clear for now." : result.guidance + " Try answering again."});
    conversation[topic] = messages.slice(-20);
    localStorage.setItem(conversationKey, JSON.stringify(conversation));
    element("answer").value = "";
    await refresh();
    element("conversation").lastElementChild?.classList.add("new-reply");
});
form("notes-form", async () => {
    await api("summary", "POST", {summary: element("notes").value});
    element("notes").value = "";
    await refresh();
    status("Study note saved.");
});
form("risk-form", async () => {
    const fields = Object.fromEntries([...new FormData(element("risk-form"))].map(([name, value]) => [name, Number(value)]));
    await api("risk", "POST", fields);
    await refresh();
});
element("sample").onclick = () => {
    const sample = {clicks: 42, active_days: 6, sites: 8, submitted: 1, last_submission_day: 12};
    for (const [name, value] of Object.entries(sample)) element("risk-form").elements[name].value = value;
};
element("topic").onchange = renderChat;

function showReminder() {
    const time = localStorage.getItem(reminderKey);
    if (!time) return;
    const now = new Date();
    const today = now.toDateString();
    const clock = [now.getHours(), now.getMinutes()].map(part => String(part).padStart(2, "0")).join(":");
    if (clock >= time && localStorage.getItem(seenReminder) !== today) {
        localStorage.setItem(seenReminder, today);
        status("Your study check-in is due.");
    }
}

form("reminder-form", () => {
    const time = element("time").value;
    localStorage.setItem(reminderKey, time);
    element("reminder-status").textContent = "Daily reminder set for " + time + ".";
    showReminder();
});
element("pause").onclick = () => {
    localStorage.removeItem(reminderKey);
    localStorage.removeItem(seenReminder);
    element("reminder-status").textContent = "Reminder paused.";
    status("");
};
element("reset").onclick = async () => {
    if (!confirm("Clear the demo history saved in this browser?")) return;
    await api("profile", "DELETE");
    for (const key of [demoToken, conversationKey, reminderKey, seenReminder]) localStorage.removeItem(key);
    location.hash = "home";
    location.reload();
};

async function initialize() {
    if (token) {
        try { await api("profile"); }
        catch (_) { token = null; }
    }
    if (!token) {
        const result = await api("browser-demo", "POST");
        token = result.token;
        localStorage.setItem(demoToken, token);
    }
    element("today").textContent = new Intl.DateTimeFormat("en", {weekday: "long", month: "long", day: "numeric"}).format(new Date());
    const reminder = localStorage.getItem(reminderKey);
    if (reminder) {
        element("time").value = reminder;
        element("reminder-status").textContent = "Daily reminder set for " + reminder + ".";
    }
    await refresh();
    route();
    window.addEventListener("hashchange", route);
    setInterval(showReminder, 15000);
    showReminder();
}

initialize().catch(error => status(error.message));

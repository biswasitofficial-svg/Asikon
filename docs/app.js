"use strict";

const element = id => document.getElementById(id);
const pages = ["home", "learning", "chat", "dashboard", "profile"];
const demoToken = "study-token";
const reminderKey = "study-browser-reminder";
const seenReminder = "study-browser-reminder-day";
const conversationKey = "asikon-chat-history";
let token = localStorage.getItem(demoToken);
let conversation = JSON.parse(localStorage.getItem(conversationKey) || "{}");
let questions = [];
let activePage = "home";
const aiHistory = [];

const api = (path, method = "GET", data) => browserDemoApi(path, method, data, token);

function status(message) {
    element("status").textContent = message;
    element("status").hidden = !message;
}

function route() {
    const requested = location.hash.slice(1) === "ai-chat" ? "chat" : location.hash.slice(1);
    const selected = pages.includes(requested) ? requested : "home";
    const direction = pages.indexOf(selected) >= pages.indexOf(activePage) ? 1 : -1;
    element(selected).style.setProperty("--entry-x", direction * 12 + "px");
    activePage = selected;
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

function updateProgress(topics) {
    const total = questions.length;
    const attempts = new Map(topics.map(topic => [topic.topic, topic.attempts]));
    const visited = questions.filter(item => attempts.get(item.topic) > 0).length;
    const percent = total ? Math.round(100 * visited / total) : 0;
    element("coverage-percent").textContent = percent + "%";
    element("coverage-detail").textContent = visited + " of " + total + " topics attempted";
    const track = document.querySelector(".progress-track");
    track.setAttribute("aria-valuenow", percent);
    track.style.setProperty("--fill", percent / 100);

    const chart = element("activity-bars");
    const maximum = Math.max(1, ...attempts.values());
    const bars = questions.map(({topic}) => {
        const count = attempts.get(topic) || 0;
        const row = document.createElement("div");
        row.className = "activity-row";
        addText(row, "span", topic);
        addText(row, "strong", count + (count === 1 ? " answer" : " answers"));
        const bar = document.createElement("div");
        bar.className = "activity-track";
        bar.style.setProperty("--fill", count / maximum);
        row.append(bar);
        return row;
    });
    chart.replaceChildren(...bars);
}

async function refresh() {
    const profile = await api("profile");
    questions = await api("questions");
    updateProgress(profile.topics);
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

document.querySelectorAll("[data-panel]").forEach(button => {
    button.addEventListener("click", () => {
        const selected = button.dataset.panel;
        document.querySelectorAll("[data-panel]").forEach(tab => {
            tab.classList.toggle("active", tab === button);
            tab.setAttribute("aria-selected", tab === button ? "true" : "false");
        });
        for (const panel of ["plan", "progress", "notes"]) {
            element("learn-" + panel).hidden = panel !== selected;
        }
    });
});

document.querySelectorAll("[data-chat-mode]").forEach(button => {
    button.addEventListener("click", () => {
        const selected = button.dataset.chatMode;
        document.querySelectorAll("[data-chat-mode]").forEach(tab => {
            tab.classList.toggle("active", tab === button);
            tab.setAttribute("aria-selected", tab === button ? "true" : "false");
        });
        element("practice-chat").hidden = selected !== "practice";
        element("guide-chat").hidden = selected !== "guide";
    });
});

form("ai-form", async () => {
    const input = element("ai-input");
    const message = input.value.trim();
    if (!message) return;
    const room = element("ai-conversation");
    addText(room, "p", message, "bubble mine sent-answer");
    aiHistory.push({role: "user", content: message});
    let reply;
    try {
        const response = await fetch("/api/ai-chat", {
            method: "POST",
            headers: {"Content-Type": "application/json", "Accept": "application/json"},
            body: JSON.stringify({messages: aiHistory.slice(-12)})
        });
        if (response.status === 404 || response.status === 503) {
            const named = questions.find(item => message.toLowerCase().includes(item.topic.toLowerCase()));
            const suggestion = named || questions[0];
            reply = suggestion
                ? "Study guide suggestion: let's work on " + suggestion.topic + ". " + suggestion.question + " Open Practice chat to answer and get feedback."
                : "Study guide suggestion: start a practice check-in to build a plan from your answers.";
        } else {
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || "The AI tutor could not answer right now.");
            reply = result.reply;
        }
    } catch (error) {
        reply = "The AI tutor could not answer right now. " + error.message;
    }
    aiHistory.push({role: "assistant", content: reply});
    aiHistory.splice(0, Math.max(0, aiHistory.length - 20));
    addText(room, "p", reply, "bubble new-reply");
    input.value = "";
    room.scrollTop = room.scrollHeight;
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
    const reply = element("conversation").lastElementChild;
    reply?.previousElementSibling?.classList.add("sent-answer");
    reply?.classList.add("new-reply");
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
    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
        navigator.serviceWorker.register("/sw.js", {updateViaCache: "none"})
            .then(registration => registration.update())
            .catch(() => {});
    }
}

initialize().catch(error => status(error.message));

"use strict";

const el = id => document.getElementById(id);
const status = message => { el("status").textContent = message; };
let token = localStorage.getItem("study-token");
let questions = [];
let call;

async function api(path, method = "GET", data) {
    const headers = {"Content-Type": "application/json"};
    if (token) headers.Authorization = "Bearer " + token;
    const response = await fetch("/api/" + path, {method, headers, body: data === undefined ? undefined : JSON.stringify(data)});
    const result = await response.json();
    if (!response.ok) throw new Error(typeof result.detail === "string" ? result.detail : "তথ্যগুলো আবার যাচাই করুন।");
    return result;
}

function line(container, text, tag = "p") {
    const item = document.createElement(tag);
    item.textContent = text;
    container.append(item);
}

function showTab(id) {
    document.querySelectorAll(".tab").forEach(tab => { tab.hidden = tab.id !== id; });
    document.querySelectorAll("[data-tab]").forEach(button => {
        if (button.dataset.tab === id) button.setAttribute("aria-current", "page");
        else button.removeAttribute("aria-current");
    });
}

async function refresh() {
    const profile = await api("profile");
    el("enrollment").hidden = true;
    el("student").hidden = false;
    el("alias").textContent = profile.alias;
    el("sharing").checked = profile.sharing;
    el("sharing").disabled = !profile.teacher_assigned;
    el("shortlist").replaceChildren();
    const weak = profile.topics.filter(topic => topic.needs_practice);
    if (!weak.length) line(el("shortlist"), "এই মুহূর্তে কোনো বিষয় ফলো-আপ তালিকায় নেই।");
    weak.forEach(topic => line(el("shortlist"), topic.topic + " · " + topic.attempts + " attempt(s)"));
    el("history").replaceChildren();
    profile.summaries.forEach(item => line(el("history"), item.summary, "li"));
    showRisk(profile.risks);
    const selected = el("topic").value;
    questions = await api("questions");
    el("topic").replaceChildren(...questions.map(({topic, follow_up}) =>
        new Option(follow_up ? "ফলো-আপ · " + topic : topic, topic)));
    if (selected && !questions[0]?.follow_up) el("topic").value = selected;
    showQuestion();
}

function showQuestion() {
    el("prompt").textContent = questions.find(item => item.topic === el("topic").value)?.question || "";
}

function showRisk(risks) {
    el("risk-result").replaceChildren();
    for (const [window, probabilities] of Object.entries(risks)) {
        for (const [name, score] of Object.entries(probabilities)) {
            const label = {logistic: "Logistic Regression", forest: "Random Forest", boost: "XGBoost"}[name];
            line(el("risk-result"), `Day ${window} · ${label} · ${(100 * score).toFixed(1)}%`);
        }
    }
}

function form(id, submit) {
    el(id).addEventListener("submit", async event => {
        event.preventDefault();
        const button = event.currentTarget.querySelector("button");
        button.disabled = true;
        status("");
        try { await submit(); } catch (error) { status(error.message); }
        finally { button.disabled = false; }
    });
}

function closeVoice() {
    if (!call) return;
    clearInterval(call.clock);
    clearTimeout(call.closing);
    call.pc.close();
    call.stream?.getTracks().forEach(track => track.stop());
    call.audio.srcObject = null;
    call = undefined;
    el("voice-panel").hidden = true;
    el("join").disabled = false;
}

function send(event) {
    if (call?.channel.readyState === "open") call.channel.send(JSON.stringify(event));
}

function voiceEvent(message) {
    const event = JSON.parse(message.data);
    if (event.type === "response.function_call_arguments.done" && event.name === "draft_study_summary") {
        try {
            const draft = JSON.parse(event.arguments).summary;
            if (typeof draft === "string") {
                el("summary").value = draft.slice(0, 600);
                showTab("progress");
                status("AI-এর সারাংশ তৈরি হয়েছে। দেখে তারপর সংরক্ষণ করুন।");
            }
        } catch (_) { status("সারাংশটি নিজে লিখে সংরক্ষণ করতে পারেন।"); }
        send({type: "conversation.item.create", item: {
            type: "function_call_output", call_id: event.call_id, output: '{"result":"draft shown to learner"}'
        }});
        send({type: "response.create"});
    }
}

async function startVoice() {
    if (call) return;
    el("join").disabled = true;
    try {
        if (!(await api("health")).voice_configured) throw new Error("ভয়েস প্রদানকারী সেট করা নেই। অনুশীলন ব্যবহার করুন।");
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("ভয়েসের জন্য HTTPS ও মাইক্রোফোন দরকার।");
        const pc = new RTCPeerConnection();
        const audio = new Audio();
        audio.autoplay = true;
        const channel = pc.createDataChannel("oai-events");
        const session = {pc, audio, channel, stream: null, clock: null, closing: null};
        call = session;
        el("voice-panel").hidden = false;
        el("voice-state").textContent = "সংযোগ করা হচ্ছে…";
        pc.ontrack = event => { audio.srcObject = event.streams[0]; audio.play().catch(() => {}); };
        pc.addEventListener("connectionstatechange", () => {
            if (call === session && ["failed", "disconnected"].includes(pc.connectionState)) {
                closeVoice();
                status("ভয়েস সংযোগ বিচ্ছিন্ন হয়েছে। আবার যোগ দিতে পারেন।");
            }
        });
        channel.addEventListener("message", voiceEvent);
        channel.addEventListener("open", () => {
            if (call !== session) return;
            send({type: "response.create"});
            el("voice-state").textContent = "কথোপকথন চলছে";
            const started = Date.now();
            session.clock = setInterval(() => {
                const elapsed = Math.floor((Date.now() - started) / 1000);
                el("elapsed").textContent = [Math.floor(elapsed / 60), elapsed % 60].map(value => String(value).padStart(2, "0")).join(":");
                if (elapsed >= 900) { closeVoice(); status("১৫ মিনিটের চেক-ইন শেষ।"); }
                else if (elapsed >= 840 && !session.summaryRequested) {
                    session.summaryRequested = true;
                    send({type:"conversation.item.create", item:{type:"message", role:"user", content:[
                        {type:"input_text", text:"Please summarize the study session now using draft_study_summary."}
                    ]}});
                    send({type:"response.create"});
                }
            }, 500);
        });
        const stream = await navigator.mediaDevices.getUserMedia({audio: true});
        if (call !== session) { stream.getTracks().forEach(track => track.stop()); return; }
        session.stream = stream;
        stream.getTracks().forEach(track => pc.addTrack(track, stream));
        await pc.setLocalDescription(await pc.createOffer());
        const remote = await api("voice", "POST", {sdp: pc.localDescription.sdp, language: el("language").value});
        if (call === session) {
            await pc.setRemoteDescription({type: "answer", sdp: remote.sdp});
            session.closing = setTimeout(() => { if (call === session && pc.connectionState !== "connected") closeVoice(); }, 30000);
        }
    } catch (error) { closeVoice(); el("join").disabled = false; status(error.message); }
}

window.showIncomingCheckIn = () => {
    if (!token) return;
    status("আপনার নির্ধারিত চেক-ইন শুরু হচ্ছে।");
    startVoice();
};

form("enroll", async () => {
    const result = await api("enroll", "POST", {code: el("invite").value, adult_consent: el("consent").checked});
    token = result.token;
    localStorage.setItem("study-token", token);
    await refresh();
});
form("practice", async () => {
    const result = await api("answer", "POST", {topic: el("topic").value, answer: el("answer").value.trim(), request_id: crypto.randomUUID()});
    el("practice-result").textContent = result.correct ? "সঠিক উত্তর।" : result.guidance;
    el("answer").value = "";
    await refresh();
});
form("save-summary", async () => {
    await api("summary", "POST", {summary: el("summary").value});
    el("summary").value = "";
    await refresh();
    status("সারাংশ সংরক্ষিত হয়েছে।");
});
form("predict", async () => {
    const fields = Object.fromEntries([...new FormData(el("predict"))].map(([key, value]) => [key, Number(value)]));
    await api("risk", "POST", fields);
    await refresh();
});
document.querySelectorAll("[data-tab]").forEach(button => button.onclick = () => showTab(button.dataset.tab));
el("topic").onchange = showQuestion;
el("practice-link").onclick = () => showTab("questions");
el("join").onclick = startVoice;
el("hangup").onclick = () => {
    if (!call || call.channel.readyState !== "open" || call.summaryRequested) { closeVoice(); return; }
    call.summaryRequested = true;
    send({type:"conversation.item.create", item:{type:"message", role:"user", content:[
        {type:"input_text", text:"Please use draft_study_summary before we hang up."}
    ]}});
    send({type:"response.create"});
    setTimeout(closeVoice, 5000);
};
el("sharing").onchange = async () => {
    try { await api("sharing", "POST", {enabled: el("sharing").checked}); await refresh(); }
    catch (error) { status(error.message); }
};
el("save-schedule").onclick = () => {
    if (!window.StudyAndroid) { status("নির্ধারিত ইনকামিং চেক-ইনের জন্য Android অ্যাপ ব্যবহার করুন।"); return; }
    el("schedule-state").textContent = StudyAndroid.schedule(el("schedule").value);
};
el("pause").onclick = () => {
    window.StudyAndroid?.pause();
    el("schedule-state").textContent = "দৈনিক চেক-ইন বন্ধ।";
};
el("withdraw").onclick = async () => {
    if (!confirm("আপনার পাইলট রেকর্ড স্থায়ীভাবে মুছতে চান?")) return;
    try {
        await api("profile", "DELETE");
        window.StudyAndroid?.pause();
        localStorage.removeItem("study-token");
        location.reload();
    } catch (error) { status(error.message); }
};
if (window.StudyAndroid) {
    const time = StudyAndroid.scheduledTime();
    if (time) { el("schedule").value = time; el("schedule-state").textContent = time + " · দৈনিক চেক-ইন"; }
    el("connection").hidden = false;
    el("connection").onclick = () => StudyAndroid.settings();
}
if (token) refresh().catch(error => {
    if (/expired|enrollment/i.test(error.message)) { localStorage.removeItem("study-token"); token = null; }
    status(error.message);
});
api("health").then(result => {
    el("voice-status").textContent = result.voice_configured ? "সর্বোচ্চ ১৫ মিনিট" : "ভয়েস সেটআপ বাকি · প্রশ্ন অনুশীলন চালু";
}).catch(error => status(error.message));

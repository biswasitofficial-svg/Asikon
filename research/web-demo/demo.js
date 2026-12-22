"use strict";

const demoKey = "asikon-browser-profile";
const featureOrder = ["clicks", "active_days", "sites", "submitted", "last_submission_day"];

function predictRisk(data) {
    const model = riskModels[data.window];
    const values = featureOrder.map(name => data[name]);
    if (!model || values.some(value => !Number.isSafeInteger(value)) ||
        values.slice(0, 4).some(value => value < 0) || data.active_days > data.window ||
        data.last_submission_day < -1 || data.last_submission_day >= data.window ||
        (data.submitted === 0) !== (data.last_submission_day === -1)) {
        throw new Error("Check that your activity fits the selected observation window.");
    }
    const logit = values.reduce((sum, value, index) =>
        sum + (value - model.means[index]) / model.scales[index] * model.weights[index], model.bias);
    return 1 / (1 + Math.exp(-logit));
}

async function browserDemoApi(path, method, data, token) {
    if (path === "health") return {browser_demo: true, voice_configured: false};
    if (path === "browser-demo") {
        const profile = {token: crypto.randomUUID(), alias: "Demo-Asikon", topics: [], risks: {}, summaries: []};
        localStorage.setItem(demoKey, JSON.stringify(profile));
        return {token: profile.token};
    }
    const profile = JSON.parse(localStorage.getItem(demoKey) || "null");
    if (!profile || profile.token !== token) throw new Error("Demo enrollment expired.");
    if (method === "DELETE" && path === "profile") {
        localStorage.removeItem(demoKey);
        return {deleted: true};
    }
    if (path === "profile") return profile;
    if (path === "questions") {
        const due = profile.topics.filter(item => item.needs_practice).map(item => item.topic);
        const ordered = due.concat(Object.keys(materials).filter(topic => !due.includes(topic)));
        return ordered.map(topic => ({topic, follow_up: due.includes(topic), question: materials[topic].question}));
    }
    let result;
    if (path === "answer") {
        const exercise = materials[data.topic];
        if (!exercise) throw new Error("This practice question is unavailable.");
        const correct = data.answer.trim().replace(/\s/g, "") === exercise.accepted;
        const matching = profile.topics.find(item => item.topic === data.topic);
        if (matching) {
            matching.attempts += 1;
            matching.needs_practice = !correct;
        } else {
            profile.topics.push({topic: data.topic, attempts: 1, needs_practice: !correct});
        }
        result = {correct, guidance: exercise.practice};
    } else if (path === "risk") {
        const {clicks, active_days, sites} = data;
        const consistent = clicks === 0 ? active_days === 0 && sites === 0 :
            active_days > 0 && sites > 0 && active_days <= clicks && sites <= clicks;
        if (!consistent) throw new Error("Click count, active days and sites must describe the same activity.");
        profile.risks[data.window] = {logistic: predictRisk(data)};
        result = {saved: true};
    } else if (path === "summary") {
        const summary = data.summary.trim();
        if (summary.length < 3 || summary.length > 600) throw new Error("Enter a short study note of 3 to 600 characters.");
        profile.summaries.unshift({summary});
        profile.summaries = profile.summaries.slice(0,10);
        result = {saved: true};
    } else {
        throw new Error("This action is unavailable in the public demo.");
    }
    localStorage.setItem(demoKey, JSON.stringify(profile));
    return result;
}

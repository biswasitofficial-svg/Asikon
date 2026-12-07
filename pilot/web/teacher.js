"use strict";
document.getElementById("teacher").onsubmit = async event => {
    event.preventDefault();
    const roster = document.getElementById("roster");
    const key = document.getElementById("key");
    roster.replaceChildren();
    try {
        const response = await fetch("/api/teacher", {headers: {Authorization: "Bearer " + key.value.trim()}});
        const data = await response.json();
        if (!response.ok) throw new Error(data.detail);
        roster.textContent = data.length ? "" : "No students are currently sharing.";
        for (const student of data) {
            const row = document.createElement("p");
            row.textContent = student.alias + " · " + (student.shortlist.map(item => item.topic).join(", ") || "No follow-up topics");
            roster.append(row);
        }
    } catch (error) { roster.textContent = error.message; }
    finally { key.value = ""; }
};

import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const page=readFileSync(new URL("../docs/about.html",import.meta.url),"utf8");
const style=page.match(/<style\b[^>]*>([\s\S]*?)<\/style>/i)?.[1]||"";
const component=page.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/i)?.[1]||"";
test("both language heroes keep the thesis title compact and author names on one line",()=>{
 assert.equal((page.match(/class="rv hero-title"/g)||[]).length,2);
 assert.equal((page.match(/class="mobile-title-break"/g)||[]).length,4);
 assert.equal((page.match(/class="rv hero-framework"/g)||[]).length,2);
 assert.equal((page.match(/class="hero-authors strip"/g)||[]).length,2);
 assert.ok(page.includes("Early Academic Risk Prediction"));assert.ok(page.includes("A Responsible AI Framework for Higher Education"));
 assert.ok(page.includes("Md Asikur Rahaman · Sanjida Akther · Ikbal Ahmed"));assert.ok(!/corresponding author|যোগাযোগকারী লেখক/i.test(page));
 assert.ok(style.includes(".hero-authors p{white-space:nowrap!important"));assert.ok(style.includes("font-size:clamp(16px,4.9vw,20px)!important"));
});
test("the hands-on BKT demo remains interactive and transparent",()=>{
 assert.equal((page.match(/id="demo"/g)||[]).length,2);assert.ok(component.includes("answerRight:"));assert.ok(component.includes("answerWrong:"));assert.ok(component.includes("answerReset:"));
 assert.match(page,/Correct<\/button>/);assert.match(page,/Wrong<\/button>/);assert.match(page,/Reset<\/button>/);
 assert.ok(page.includes("not a live prediction from a real student record"));assert.ok(page.includes("কোনো বাস্তব শিক্ষার্থীর রেকর্ড থেকে লাইভ পূর্বাভাস নয়"));
});
test("both languages restore the process and separate data-flow diagrams",()=>{
 assert.equal((page.match(/class="process-steps"/g)||[]).length,2);assert.equal((page.match(/class="research-flow-stack rv"/g)||[]).length,2);
 assert.equal((page.match(/class="research-flow-track"/g)||[]).length,4);assert.equal((page.match(/class="flow-node"/g)||[]).length,16);
 assert.ok(page.includes("27,322 enrolments"));assert.ok(page.includes("5,457 held-out enrolments"));assert.ok(page.includes("৬২৪টি সংলাপের পালা"));
 assert.ok(style.includes(".research-flow-row{display:flex"));assert.ok(style.includes(".flow-arrow{flex:0 0 18px"));assert.ok(style.includes("border-top:1px solid var(--line)!important"));
});
test("progress, sources, prototype, consent and footer are present in both languages",()=>{
 for(const id of ["next-study","references","prototype","consent"])assert.equal((page.match(new RegExp('id="'+id+'"','g'))||[]).length,2,id);
 assert.ok(page.includes("Thesis draft"));assert.ok(page.includes("Experiment records"));assert.ok(page.includes("Review protocol"));
 assert.ok(page.includes('src="/about-static/assets/check-in.webp"'));assert.ok(page.includes('src="/about-static/assets/learning.webp"'));assert.ok(page.includes('src="/about-static/assets/study-plan.webp"'));
 assert.equal((page.match(/<footer class="landing-footer"/g)||[]).length,2);assert.ok(page.includes(">Website</a>"));assert.ok(page.includes(">Open app</a>"));assert.ok(page.includes(">ওয়েবসাইট</a>"));assert.ok(page.includes(">অ্যাপ খুলুন</a>"));assert.ok(page.includes('class="only-dark"'));
});

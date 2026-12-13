import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const page=readFileSync(new URL("../docs/about.html",import.meta.url),"utf8");
const style=page.match(/<style\b[^>]*>([\s\S]*?)<\/style>/i)?.[1]||"";
const component=page.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/i)?.[1]||"";
test("the original bilingual hero remains, with a compact title and one-line authors",()=>{
 assert.equal((page.match(/class="rv landing-title"/g)||[]).length,2);
 assert.equal((page.match(/class="hero-authors strip"/g)||[]).length,2);
 assert.ok(page.includes("Academic risk prediction"));
 assert.ok(page.includes("Asikur Rahaman · Sanjida Akther · Ikbal Ahmed"));
 assert.ok(page.includes("আসিকুর রহমান · সানজিদা আক্তার · ইকবাল আহমেদ"));
 assert.ok(!/corresponding author|যোগাযোগকারী লেখক/i.test(page));
 assert.ok(style.includes(".hero-authors p{white-space:nowrap!important"));
 assert.ok(style.includes("font-size:clamp(22px,5.5vw,31px)!important"));
});
test("the five-step original process and hands-on BKT demo are preserved",()=>{
 assert.equal((page.match(/id="how"/g)||[]).length,2);
 assert.equal((page.match(/class="flow"/g)||[]).length,8);
 assert.equal((page.match(/id="demo"/g)||[]).length,2);
 assert.ok(component.includes("answerRight:"));assert.ok(component.includes("answerWrong:"));assert.ok(component.includes("answerReset:"));
 assert.match(page,/Correct<\/button>/);assert.match(page,/Wrong<\/button>/);assert.match(page,/Reset<\/button>/);
 assert.ok(page.includes("interactive illustration of the research model"));assert.ok(page.includes("ইন্টারঅ্যাকটিভ উদাহরণ"));
});
test("both research tracks have readable box-and-arrow data flows and next-study anchors",()=>{
 assert.equal((page.match(/class="research-flow-stack rv"/g)||[]).length,2);
 assert.equal((page.match(/class="research-flow-track"/g)||[]).length,4);
 assert.equal((page.match(/class="flow-node"/g)||[]).length,14);
 assert.equal((page.match(/id="next-study"/g)||[]).length,2);
 assert.ok(page.includes("624 annotated dialogue turns"));assert.ok(page.includes("27,322 course enrolments"));
 assert.ok(page.includes("১৪ ও ২৮ দিনের কার্যক্রম"));assert.ok(page.includes("Teacher review of at least 50 feedback reports"));
});
test("prototype, consent, app links and branded footers are present in both languages",()=>{
 for(const id of ["prototype","consent"])assert.equal((page.match(new RegExp('id="'+id+'"','g'))||[]).length,2,id);
 assert.ok(page.includes('src="/about-static/assets/check-in.webp"'));assert.ok(page.includes('src="/about-static/assets/learning.webp"'));assert.ok(page.includes('src="/about-static/assets/study-plan.webp"'));
 assert.equal((page.match(/<footer class="landing-footer"/g)||[]).length,2);
 assert.ok(page.includes("Facebook"));assert.ok(page.includes("ফেসবুক"));
 assert.ok(page.includes("Download latest APK"));assert.ok(page.includes("সর্বশেষ APK"));
 assert.ok(page.includes('href="__ASIKON_APP_ORIGIN__/"'));assert.ok(page.includes('href="/download/android"'));
});

test("the video placeholder is removed in both languages and hero navigation still works",()=>{
 assert.equal((page.match(/id="video"/g)||[]).length,0);
 assert.doesNotMatch(page,/Video coming soon|ভিডিও শিগগিরই আসছে|href="#video"/i);
 assert.equal((page.match(/href="#problem"/g)||[]).length,2);
});

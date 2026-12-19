import {loadingStatus, loadingWave} from "./loading-wave.js";
import { listOfflineFiles, saveOfflineFile, getOfflineFile, removeOfflineFile } from "./offline-files.mjs";
import {mayShowVoicePreview} from "./voice-preview-access.mjs";
import {pilotDialog,pilotSettings,bindPilot,bindPrefs,stopPilot,consumeTest,flushPilot} from "./pilot-call.js";
import { knowledgeGrowth, earlyRiskSignal, supportCheckin } from "./profile-learning-signals.mjs";
import { profileAccounts, profileLink } from "./profile-links.mjs";
import { createRouteCache } from "./route-cache.js";
import { renderCatalogPage, renderCatalogCourseDetail, renderLibraryCourses, renderLibraryCourseDetail } from "./course-catalog.js";
import { VoiceCheckin } from "./voice.js";
import {
  connect,
  client,
  checked,
  snapshot,
  rpc,
  server,
  insert,
  allRows,
  legacyNotes,
} from "./cloud.js";
import {
  CHECKIN_QUESTIONS,
  ROUTES,
  routeName,
  localDate,
  topicEvidence,
  checkinSummary,
  escapeText as esc,
  reminderDue,
  withTimeout,
} from "./core.js";
import {
  browserDemoBackup, clearStudyState, demoNotes, finishFocus, readDemoBackup,
  reflectionPrefix, remainingSeconds, saveStudyState, studyState, toggleFocus,
} from "./continuity.js";

const root = document.getElementById("app-root");
const notification = document.getElementById("notification");
let user = null,
  data = null,
  adminCheckUser = "",
  adminCheckPromise = null,
  loading = false,
  cloudError = false,
  recovery = false,
  authMode = "login";
let learnTab = "courses",
  libraryCourse = "",
  catalogCategory = "",
  catalogCourse = "",
  catalogLocale = "en",
  catalogSearch = "",
  catalogLevel = "all",
  catalogLanguage = "all",
  dashboardTab = "overview",
  voiceReturnHome = false,
  profileTab = "overview",
  chatMode = "tutor",
  aiStatus = "checking",
  chatRemaining = null,
  chatQuotaResetAt = null,
  chatModelOwner = "",
  chatModelOptions = [{id:"auto",label:"Auto"}],
  callModelAvailable = false,
  aiStatusUser = "",
  selectedTopic = "",
  selectedSession = "",
  messages = [],
  chatFailure = null,
  searchQuery = "",
  settingsQuery = "",
  settingsView = "home",
  settingsReturnView = "home",
  securityFactors = [],
  securityLoadError = "",
  securityLoading = false,
  pendingMfaEnrollment = null,
  pendingMfaRemoval = null,
  pendingLoginMfa = null,
  authSignInFlow = false,
  authBootstrapPending = false,
  menuReturnRoute = "home";
const routeCache = createRouteCache(options => withTimeout(snapshot(options), "Could not load your learning records. Please retry."));
let detailLimit = 200, routeLoading = "", voiceModalOpen = false, voiceDraft = "", focusTimer = null;
const voice = new VoiceCheckin({request:server,
 onState(state,message) {
   const label=document.getElementById("voice-state"); if(label) label.textContent=message;
   const dialog=document.getElementById("voice-checkin-dialog");
   if(dialog) {
     dialog.dataset.callState=state;
     const caption=document.getElementById("call-status-caption");
     if(caption) caption.textContent=state==="active"?"LIVE SESSION":state==="connecting"?"CONNECTING":state==="ended"?"SESSION ENDED":"READY WHEN YOU ARE";
     const consent=document.getElementById("call-consent");
     if(consent) consent.hidden=["connecting","active"].includes(state);
     const start=document.getElementById("call-start");
     if(start) {start.disabled=["connecting","active"].includes(state);start.hidden=state==="active";start.innerHTML=state==="connecting"?loadingWave+"<span>Connecting…</span>":"<span>Start voice call</span>";}
     const activeControls=dialog.querySelector(".call-active-controls");
     if(activeControls) activeControls.hidden=state!=="active";
     const preCall=dialog.querySelector(".call-precall-controls");
     if(preCall) preCall.hidden=["connecting","active"].includes(state);
     const timer=document.getElementById("call-timer");
     if(timer) timer.textContent=formatCallDuration(voice.elapsedSeconds);
     const summary=document.getElementById("call-summary-panel");
     if(summary) summary.hidden=!(state==="ended" || Boolean(voiceDraft));
   }
   document.querySelectorAll('[data-action="start-realtime"]').forEach(b=>b.disabled=["connecting","active"].includes(state));
   document.querySelectorAll('[data-action="end-voice"],[data-action="mute-voice"]').forEach(b=>b.disabled=state!=="active");
 },
 onDraft(summary) {
   voiceDraft=summary;
   const field=document.getElementById("voice-summary"); if(field) field.value=summary;
   const panel=document.getElementById("call-summary-panel"); if(panel) panel.hidden=false;
 }
});
function syncNativeSchedule() {
 const bridge=window.AsikonAndroid;
 if(!bridge) return;
 if(!user || !data?.profile) {bridge.pause();return;}
 if(data._route==="home") return;
 const enabled=data.call_preferences?.find(p=>p.user_id===user.id)?.enabled;
 if(enabled) bridge.schedule(data.profile.checkin_time.slice(0,5), data.profile.timezone, user.id);
 else bridge.pause();
}
window.showIncomingCheckIn=()=>{voiceModalOpen=true;chatMode="tutor";navigate("chat");};
function openPilotDialog() {
 const dialog=document.getElementById("voice-checkin-dialog");
 if (!dialog || !user || dialog.open) return;
 bindPilot(dialog,{id:user.id,zone:data.profile.timezone,topic:currentTopic()?.title || data.courses?.[0]?.title || "today’s topic",topicId:currentTopic()?.id,questions:(data.practice_questions || []).filter(q=>q.practice_key===currentTopic()?.practice_key),attempts:data.attempts || [],notes:data.notes,client,askTutor:body=>server("voice-turn",body),canPreview:()=>mayShowVoicePreview(user,{getRemote:()=>server("voice-preview",undefined,"GET")}),canSpeak:()=>server("question-speech",undefined,"GET"),askSpeech:(body,signal)=>server("question-speech",body,"POST",signal),onClose:()=>{voiceModalOpen=false;const returnHome=voiceReturnHome;voiceReturnHome=false;if(returnHome && user){routeCache.clear();navigate("home");}else if(user)reload().then(render).catch(notify);}});
 dialog.showModal();
}
window.addEventListener("online",()=>{if(user) flushPilot(client,user.id).catch(()=>{});});
let questionId = "",
  practiceResult = null,
  busy = false,
  revision = 0;
let activeCheckin = null,
  checkinStep = 0,
  reminderTimer;
const icons = {
  home: "house",
  learn: "notebook",
  chat: "chat-centered-text",
  dashboard: "chart-bar",
  more: "squares-four",
  profile: "user-circle",
};
const title = {
  home: "Home",
  calls: "Call history",
  learn: "Learning",
  course: "Course details",
  library: "Library",
  chat: "Chat",
  dashboard: "Dashboard",
  more: "More",
  profile: "Profile",
  search: "Search",
  settings: "Settings",
};
const iconShapes = {
  // Additional glyphs from Lucide 0.468.0 (assets/lucide-LICENSE.txt).
  "pencil-line": '<path d="M12 20h9" /><path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z" /><path d="m15 5 3 3" />',
  "note-pencil": '<path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4" /><path d="M2 6h4" /><path d="M2 10h4" /><path d="M2 14h4" /><path d="M2 18h4" /><path d="M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z" />',
  "graduation-cap": '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z" /><path d="M22 10v6" /><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5" />',
  "calendar-check": '<path d="M8 2v4" /><path d="M16 2v4" /><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M3 10h18" /><path d="m9 16 2 2 4-4" />',
  "calendar-days": '<path d="M8 2v4" /><path d="M16 2v4" /><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M3 10h18" /><path d="M8 14h.01" /><path d="M12 14h.01" /><path d="M16 14h.01" /><path d="M8 18h.01" /><path d="M12 18h.01" /><path d="M16 18h.01" />',
  "microphone": '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><line x1="12" x2="12" y1="19" y2="22" />',
  "timer": '<line x1="10" x2="14" y1="2" y2="2" /><line x1="12" x2="15" y1="14" y2="11" /><circle cx="12" cy="14" r="8" />',
  "list-checks": '<path d="m3 17 2 2 4-4" /><path d="m3 7 2 2 4-4" /><path d="M13 6h8" /><path d="M13 12h8" /><path d="M13 18h8" />',
  "users": '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />',
  "squares-four": '<rect width="7" height="7" x="3" y="3" rx="1" /><rect width="7" height="7" x="14" y="3" rx="1" /><rect width="7" height="7" x="14" y="14" rx="1" /><rect width="7" height="7" x="3" y="14" rx="1" />',
  "flask": '<path d="M14 2v6a2 2 0 0 0 .245.96l5.51 10.08A2 2 0 0 1 18 22H6a2 2 0 0 1-1.755-2.96l5.51-10.08A2 2 0 0 0 10 8V2" /><path d="M6.453 15h11.094" /><path d="M8.5 2h7" />',
  "clock-counter-clockwise": '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l4 2" />',
  "info": '<circle cx="12" cy="12" r="10" /><path d="M12 16v-4" /><path d="M12 8h.01" />',
  "download-simple": '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" x2="12" y1="15" y2="3" />',
  "lifebuoy": '<circle cx="12" cy="12" r="10" /><path d="m4.93 4.93 4.24 4.24" /><path d="m14.83 9.17 4.24-4.24" /><path d="m14.83 14.83 4.24 4.24" /><path d="m9.17 14.83-4.24 4.24" /><circle cx="12" cy="12" r="4" />',
  "sign-out": '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" x2="9" y1="12" y2="12" />',
  "gear-six": '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /><circle cx="12" cy="12" r="3" />',
  "bell": '<path d="M10.268 21a2 2 0 0 0 3.464 0" /><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326" />',
  "search": '<circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />',
  "shield-check": '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /><path d="m9 12 2 2 4-4" />',
  "book-open": '<path d="M12 7v14" /><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" />',
  "play-circle": '<circle cx="12" cy="12" r="10" /><polygon points="10 8 16 12 10 16 10 8" />',
  "alarm": '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 1.5M5 3 3 5m16-2 2 2M12 2v2"/>',
  "arrow-counter-clockwise": '<path d="M3 11a9 9 0 1 1 2.6 6.4M3 4v7h7"/>',
  "caret-down": '<path d="m6 9 6 6 6-6"/>',
  "chart-bar": '<path d="M4 20V10m5 10V4m5 16v-7m5 7V7M2 20h20"/>',
  "chart-line": '<path d="M3 19V5m0 14h18M5 15l4-4 3 2 6-7 2 2"/>',
  "chat-centered-text": '<path d="M20 11.5a8 8 0 0 1-8 8 8.8 8.8 0 0 1-3.1-.6L4 20l1.2-4A8 8 0 1 1 20 11.5Z"/><path d="M8 10h8M8 14h5"/>',
  "chats-circle": '<path d="M20.5 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-3.1-.6L4 21l1.4-4.1A8.5 8.5 0 1 1 20.5 11.5Z"/><path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01"/>',
  "check-circle": '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16.5 9"/>',
  "database": '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7"/>',
  "file-text": '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>',
  "house": '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  "list": '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
  "notebook": '<path d="M6 3h13v18H6zM3 7h3m-3 5h3m-3 5h3M10 8h5m-5 4h5"/>',
  "paper-plane-tilt": '<path d="m22 2-7 20-4-9-9-4 20-7Z"/><path d="M22 2 11 13"/>',
  "pencil-simple": '<path d="m4 16.5 11.8-11.8a2.1 2.1 0 0 1 3 3L7 19.5 3 21zM14 6l4 4"/>',
  "phone": '<path d="M7 3h3l2 5-2 2a15 15 0 0 0 4 4l2-2 5 2v3a2 2 0 0 1-2 2C10 19 5 14 5 5a2 2 0 0 1 2-2Z"/>',
  "play": '<path d="m8 5 12 7-12 7z"/>',
  "user-circle": '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="9" r="3"/><path d="M6.5 19a6 6 0 0 1 11 0"/>',
  "sparkles": '<path d="m12 3 1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>'
};
const icon = (name) => {
  const key = String(name || "sparkles").toLowerCase();
  const paths = iconShapes[key] || iconShapes.sparkles;
  return '<svg class="icon icon-svg i-' + key.replace(/[^a-z0-9-]/g, '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + paths + '</svg>';
};
const chatIcon = (name) => {
  const shapes = {
    menu: '<path d="M4 7h16M4 12h12M4 17h16"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    microphone: '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3m-4 0h8"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
    search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/>',
    settings: iconShapes["gear-six"],
    expand: '<path d="M8 3H3v5M3 3l7 7M16 21h5v-5m0 5-7-7M21 8V3h-5m5 0-7 7M3 16v5h5m-5 0 7-7"/>',
    speaker: '<path d="M4 10v4h3l5 4V6l-5 4H4Z"/><path d="M16 9a4 4 0 0 1 0 6m2.5-9a8 8 0 0 1 0 12"/>',
    end: '<path d="M3 15.5c4.8-4.2 13.2-4.2 18 0l-1.6 4.1-5-1.2-.4-3.2a9.8 9.8 0 0 0-4 0l-.4 3.2-5 1.2L3 15.5Z"/>',
    mute: '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3m-4 0h8M4 4l16 16"/>',
    phone: '<path d="M7 3h3l2 5-2 2a15 15 0 0 0 4 4l2-2 5 2v3a2 2 0 0 1-2 2C10 19 5 14 5 5a2 2 0 0 1 2-2Z"/>',
    more: '<circle cx="12" cy="5" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.7" fill="currentColor" stroke="none"/>',
    back: '<path d="M19 12H5m7 7-7-7 7-7"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  };
  return '<svg class="chat-svg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (shapes[name] || "") + '</svg>';
};
const dotMark = () => '<svg class="dot-mark-svg" viewBox="0 0 64 64" aria-hidden="true"><path d="M49.8 26.3c1.2-8.4-5.1-15.5-13.3-15.5-4 0-7.4 1.6-9.8 4.4-2.4-2-5.4-3.1-8.7-3.1-7.5 0-13.5 6.1-13.5 13.6 0 1.2.2 2.3.5 3.4C2.8 31.2 1.5 35 2.5 39c1.2 5.3 5.8 9 11.2 9h28.7c8 0 14.5-6.5 14.5-14.5 0-3-1-5.4-2.9-7.2Z" fill="#fff"/><ellipse cx="24" cy="31" rx="2.8" ry="5.2" fill="#191919"/><ellipse cx="39" cy="31" rx="2.8" ry="5.2" fill="#191919"/></svg>';
// Anchor to the visible viewport, measuring the fixed-position bottom in the
// same containing block as the composer. Android browsers and WebViews can
// resize different viewports; subtracting the full IME height can lift it twice.
let chatViewportBaseline = 0, chatViewportWidth = 0, chatKeyboardOpen = false;
function syncChatKeyboard() {
  const html = document.documentElement;
  const anchor = document.querySelector(".chat-keyboard-anchor");
  const viewport = window.visualViewport;
  const height = viewport?.height ?? window.innerHeight;
  const width = html.clientWidth || window.innerWidth;
  const mobile = window.matchMedia?.("(max-width: 760px), (pointer: coarse)").matches;
  const input = document.getElementById("ai-message");
  const focused = Boolean(input && document.activeElement === input);
  if (width !== chatViewportWidth) {
    chatViewportWidth = width;
    chatViewportBaseline = height;
    chatKeyboardOpen = false;
  }
  if (!anchor || !focused && !chatKeyboardOpen || height > chatViewportBaseline) {
    chatViewportBaseline = height;
  }
  const visualBottom = height + (viewport?.offsetTop ?? 0);
  const fixedBottom = anchor?.getBoundingClientRect().bottom ?? height;
  const occluded = Math.max(0, fixedBottom - visualBottom);
  const shrink = Math.max(occluded, chatViewportBaseline - height);
  chatKeyboardOpen = Boolean(anchor && mobile && (viewport?.scale ?? 1) <= 1.05 &&
    (focused || chatKeyboardOpen) && shrink >= 100);
  html.classList.toggle("chat-keyboard-open", chatKeyboardOpen);
  if (chatKeyboardOpen) {
    html.style.setProperty("--chat-keyboard-offset", occluded + "px");
  } else {
    html.style.removeProperty("--chat-keyboard-offset");
  }
}
window.addEventListener("resize", syncChatKeyboard, {passive:true});
window.visualViewport?.addEventListener("resize", syncChatKeyboard, {passive:true});
window.visualViewport?.addEventListener("scroll", syncChatKeyboard, {passive:true});
document.addEventListener("focusin", syncChatKeyboard);
document.addEventListener("focusout", () => setTimeout(syncChatKeyboard, 0));

function syncThemeColor() {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = "#191919";
}
const formatCallDuration = (seconds) => {
  const value=Math.max(0,Math.floor(Number(seconds)||0));
  return String(Math.floor(value/60)).padStart(2,"0")+":"+String(value%60).padStart(2,"0");
};
const navIcon = (route) => {
  if (route === "home") {
    return '<span class="home-svg-icons" aria-hidden="true"><span class="home-svg-icon home-svg-outline"></span><span class="home-svg-icon home-svg-filled"></span></span>';
  }
  if (route === "learn") {
    return '<span class="learning-medal-icons" aria-hidden="true"><span class="learning-medal-icon learning-medal-outline"></span><span class="learning-medal-icon learning-medal-filled"></span></span>';
  }
  const shapes = {
    chat: '<path class="icon-fill" d="M20.45 11.45a8.45 8.45 0 0 1-8.45 8.45c-1.1 0-2.15-.2-3.1-.58L4 20.5l1.35-4.05A8.45 8.45 0 1 1 20.45 11.45Z"/><circle class="icon-dot" cx="8.5" cy="11.5" r=".85"/><circle class="icon-dot" cx="12" cy="11.5" r=".85"/><circle class="icon-dot" cx="15.5" cy="11.5" r=".85"/>',
    dashboard: '<rect class="icon-fill" x="3.5" y="3.5" width="7" height="7" rx="2"/><rect class="icon-fill" x="13.5" y="3.5" width="7" height="7" rx="2"/><rect class="icon-fill" x="3.5" y="13.5" width="7" height="7" rx="2"/><rect class="icon-fill" x="13.5" y="13.5" width="7" height="7" rx="2"/>',
    more: '<circle class="icon-fill" cx="7" cy="7" r="3.6"/><circle class="icon-fill" cx="17" cy="7" r="3.6"/><circle class="icon-fill" cx="7" cy="17" r="3.6"/><circle class="icon-fill" cx="17" cy="17" r="3.6"/>',
    profile: '<circle class="icon-fill" cx="12" cy="8" r="3.6"/><path class="icon-fill" d="M4 20.5c.45-3.8 3.35-6 8-6s7.55 2.2 8 6z"/>',
  };
  return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (shapes[route] || shapes.home) + '</svg>';
};
const button = (label, action, extra = "", kind = "quiet") =>
  `<button type="button" class="${kind}" data-action="${action}" ${extra}>${label}</button>`;
const field = (label, name, value = "", type = "text", extra = "") =>
  `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
const empty = (text) => `<p class="empty-state">${esc(text)}</p>`;
const card = (heading, body) =>
  `<article class="card"><h2>${heading}</h2>${body}</article>`;
const topicOptions = () =>
  data.topics
    .map((t) => `<option value="${t.id}">${esc(t.title)}</option>`)
    .join("");
const courseOptions = () =>
  data.courses
    .map((c) => `<option value="${c.id}">${esc(c.title)}</option>`)
    .join("");
function notify(message) {
  if (!notification) return;
  notification.textContent = message;
  notification.hidden = !message;
}
async function hasTrustedAdminClaim() {
  if (!user?.id || !client?.auth?.getUser) return false;
  const owner = user.id;
  if (adminCheckUser !== owner || !adminCheckPromise) {
    adminCheckUser = owner;
    adminCheckPromise = client.auth.getUser().then(({ data, error }) => {
      if (error) throw error;
      const verifiedUser = data?.user;
      if (verifiedUser?.id !== owner) return false;
      const metadata = verifiedUser.app_metadata || {};
      return metadata.asikon_admin === true || metadata.role === "admin"
        || (Array.isArray(metadata.roles) && metadata.roles.includes("admin"));
    }).catch(() => false);
  }
  return adminCheckPromise;
}
function showAdminDiagnostic(record) {
  let dialog = document.getElementById("asikon-admin-diagnostics");
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = "asikon-admin-diagnostics";
    dialog.className = "admin-diagnostics-dialog";
    dialog.innerHTML = '<section class="admin-diagnostics-panel"><header><div><p class="eyebrow">ASIKON ADMIN</p><h2>Technical diagnostics</h2></div><button type="button" data-admin-close aria-label="Close diagnostics">×</button></header><p class="admin-diagnostics-note">This diagnostic is visible only to an account with the trusted Supabase admin claim.</p><pre aria-live="polite"></pre><footer><button type="button" data-admin-copy>Copy details</button><button type="button" data-admin-close>Close</button></footer></section>';
    document.body.append(dialog);
    dialog.querySelectorAll("[data-admin-close]").forEach(button => button.addEventListener("click", () => dialog.close?.()));
    dialog.querySelector("[data-admin-copy]")?.addEventListener("click", async () => {
      const details = dialog.querySelector("pre")?.textContent || "";
      try { await navigator.clipboard.writeText(details); } catch {}
    });
  }
  const output = dialog.querySelector("pre");
  const entry = [
    "[" + new Date().toISOString() + "] " + (record.context || "Application"),
    record.message || "Unknown error",
    record.stack || ""
  ].filter(Boolean).join("\n");
  output.textContent = [output.textContent, entry].filter(Boolean).slice(-10).join("\n\n---\n\n");
  if (!dialog.open) {
    try { dialog.showModal(); } catch { dialog.setAttribute("open", ""); }
  }
}
async function reportAdminDiagnostic(error, context = "Application") {
  const record = {
    context,
    message: error?.message || String(error || "Unknown error"),
    stack: error?.stack || "",
  };
  if (!user) {
    const pending = window.__ASIKON_PENDING_ERRORS || (window.__ASIKON_PENDING_ERRORS = []);
    pending.push(record);
    if (pending.length > 20) pending.shift();
    return;
  }
  const owner = user.id;
  if (!await hasTrustedAdminClaim() || user?.id !== owner) return;
  showAdminDiagnostic(record);
}
function flushPendingDiagnostics() {
  if (!user) return;
  const pending = window.__ASIKON_PENDING_ERRORS || [];
  window.__ASIKON_PENDING_ERRORS = [];
  pending.forEach(record => reportAdminDiagnostic(record, record.context || "Browser startup"));
}
const homeDetails = ["overview", "planning", "progress", "teacher"];
function navigate(route) {
  const current = routeName(location.hash);
  if (["settings","search"].includes(route) && !["settings","search"].includes(current)) menuReturnRoute = current;
  const hash = route === "dashboard" ? "home/" + dashboardTab : route;
  if (location.hash === "#" + hash) { render(); return; }
  location.hash = hash;
}
function dateLabel(value) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: data?.profile?.timezone || "UTC",
  }).format(new Date(value));
}
function currentTopic() {
  return data.topics.find((t) => t.id === selectedTopic) || data.topics[0];
}
function selectedQuestion() {
  const topic = currentTopic();
  const questions = data.practice_questions.filter(
    (q) => q.practice_key === topic?.practice_key,
  );
  return questions.find((q) => q.id === questionId) || questions[0];
}
function shell(content, ready = true) {
  const route = routeName(location.hash);
  const savedMotion = user ? localStorage.getItem("asikon-motion:" + user.id) : null;
  const reducedMotion = savedMotion === "reduce" || (savedMotion === null && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches));
  const isAiChat = user && data?.profile && route === "chat" && ["tutor", "academic"].includes(chatMode);
  const activeNav = ["dashboard","calls"].includes(route) ? "home" : ["library", "course"].includes(route) ? "learn" : ["profile", "more", "search", "settings"].includes(route)
    ? "more"
    : ["home", "learn", "chat"].includes(route) ? route : "home";
  const mainNavigation = '<nav class="bottom-nav" aria-label="Main navigation">' +
    '<a id="nav-home" href="#home" aria-label="Home" ' + (activeNav === "home" ? 'aria-current="page"' : '') + '><span class="nav-icon">' + navIcon("home") + '</span><span class="nav-label">Home</span></a>' +
    '<a id="nav-learn" href="#learn" aria-label="Learning" ' + (activeNav === "learn" ? 'aria-current="page"' : '') + '><span class="nav-icon">' + navIcon("learn") + '</span><span class="nav-label">Learning</span></a>' +
    '<a id="nav-chat" href="#chat" aria-label="Chat" ' + (activeNav === "chat" ? 'aria-current="page"' : '') + '><span class="nav-icon">' + navIcon("chat") + '</span><span class="nav-label">Chat</span></a>' +
    '<a id="nav-more" href="#more" aria-label="More" ' + (activeNav === "more" ? 'aria-current="page"' : '') + '><span class="nav-icon">' + navIcon("more") + '</span><span class="nav-label">More</span></a>' +
    '</nav>';
  const modelOptions = chatModelOwner === user?.id ? chatModelOptions : [{id:"auto",label:"Auto"}];
  let storedModel = "auto";
  try { if (user) storedModel = localStorage.getItem("asikon-chat-model:"+user.id) || "auto"; } catch {}
  if (!modelOptions.some(item=>item.id===storedModel)) storedModel="auto";
  const chatComposer = '<span class="chat-keyboard-anchor" aria-hidden="true"></span><nav class="bottom-nav chat-composer-nav" aria-label="Message Asikon AI">' +
    '<form class="composer bottom-chat-composer" data-form="ai">' +
    '<label class="sr-only" for="ai-message">Message Asikon AI</label>' +
    '<p id="chat-answer-note" class="sr-only">AI responses may be inaccurate. Check important study information.</p>' +
    '<div class="chat-composer-input-row">' +
      '<details class="chat-composer-plus chat-plus-menu">' +
        '<summary class="chat-composer-icon chat-plus-trigger" aria-label="Chat options">' + chatIcon("plus") + '</summary>' +
    '<div class="chat-plus-panel" aria-label="Chat options">' +
      '<button type="button" class="quiet chat-plus-new" data-action="new-session">' + chatIcon("plus") + ' New chat</button>' +
      '<label class="chat-composer-model" for="chat-model-picker"><span>Model</span><select id="chat-model-picker" name="model_preference" data-change="chat-model" aria-label="Chat model"' +
      (modelOptions.length<2 ? ' disabled title="Only Auto is available right now"' : '') + '>' +
      modelOptions.map(item=>'<option value="'+esc(item.id)+'"'+(storedModel===item.id?' selected':'')+'>'+esc(item.label)+'</option>').join("") +
      '</select></label>' +
    '</div>' +
      '</details>' +
      '<textarea id="ai-message" name="content" rows="1" maxlength="1500" required autocomplete="off" enterkeyhint="send" placeholder="Message Asikon" aria-label="Message Asikon" aria-describedby="chat-answer-note"></textarea>' +
      '<button type="button" class="chat-composer-icon chat-composer-mic" data-action="voice-input" aria-label="Use voice input">' + chatIcon("microphone") + '</button>' +
      '<button class="chat-composer-icon chat-composer-send" type="submit" aria-label="Send message" hidden>' + icon("paper-plane-tilt") + '</button>' +
    '</div>' +
    '</form></nav>';
  const hideNavigation = ["search", "settings"].includes(route);
  const navigation = user && data?.profile && !hideNavigation ? mainNavigation : "";
  const chatComposerSlot = user && data?.profile && isAiChat ? chatComposer : "";
  const profileButton = user && data?.profile && route !== "profile"
    ? button('<span class="custom-svg-icon profile-svg-icon" aria-hidden="true"></span>', "go", 'data-route="profile" aria-label="Open profile"', "profile-icon")
    : "";
  const libraryButton = user && data?.profile && route === "learn"
    ? button(icon("notebook"), "go", 'data-route="library" aria-label="Open Library"', "profile-icon")
    : "";
  const moreSettingsButton = user && data?.profile && route === "more"
    ? button(chatIcon("settings"), "go", 'data-route="settings" aria-label="Open settings"', "profile-icon")
    : "";
  const showHeader = ready && user && data?.profile && !["chat", "search", "settings", "profile"].includes(route);
  const pageTitle = ["home", "dashboard"].includes(route)
    ? '<a class="brand" href="#home" aria-label="Asikon home"><img class="asikon-logo asikon-logo-transparent" src="/assets/asikon-header.png" width="30" height="24" alt="">Asikon</a>'
    : title[route];
  const header = showHeader
    ? route === "more"
      ? '<header class="topbar more-topbar"><div class="topbar-leading">' + profileButton + '</div><h1 class="route-title">' + pageTitle + '</h1><div class="topbar-actions">' + moreSettingsButton + '</div></header>'
      : '<header class="topbar"><h1 class="route-title">' + pageTitle + '</h1><div class="topbar-actions">' + libraryButton + profileButton + '</div></header>'
    : "";
  root.innerHTML = '<div class="shell' + (isAiChat ? ' simple-chat-shell' : '') + (reducedMotion ? ' asikon-reduced-motion' : '') + '">' +
    header + chatComposerSlot + navigation + '<main id="main">' + content + '</main>' + (user && data?.profile && route === "chat" ? menuDialog() : "") + '</div>';
  syncThemeColor();
  syncChatKeyboard();
  if (ready) document.dispatchEvent(new Event("asikon:ready"));
}
function authScreen() {
  if (authMode === "mfa") {
    shell('<section class="page auth-page auth-mfa-page"><div class="auth-intro"><img class="asikon-logo" src="/icon.svg?v=blue1" width="30" height="30" alt="Asikon"><p class="eyebrow">ACCOUNT SECURITY</p><h1>Verify it’s you.</h1><p class="subtitle">Enter the 6-digit code from your authenticator app to finish signing in.</p></div><div class="auth-panel"><form class="card stack" data-form="auth-mfa">' + field("Authenticator code", "code", "", "text", 'required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code"') + '<button class="primary auth-submit">Verify and continue</button></form><div class="auth-links">' + button("Cancel sign-in", "auth-cancel-mfa") + '</div><p class="subtitle small auth-footnote">Your account data stays protected until this check is complete.</p></div></section>');
    return;
  }
  const signup = authMode === "signup";
  const reset = authMode === "reset";
  const heading = recovery ? "Set a new password" : reset ? "Reset your password" : signup ? "Create an account" : "Welcome back.";
  const subtitle = recovery ? "Choose a new password for your account." : reset ? "We will email you a password reset link." : "Sign in to continue.";
  const intro =
    '<div class="auth-intro"><img class="asikon-logo" src="/icon.svg?v=blue1" width="30" height="30" alt="Asikon">' +
    '<h1>' + heading + '</h1>' +
    '<p class="subtitle">' + subtitle + '</p>' +
    '</div>';
  const form =
    '<div class="auth-panel"><form class="card stack" data-form="auth">' +
    (!recovery ? field("Email", "email", "", "email", 'required autocomplete="email" maxlength="254"') : "") +
    ((!reset || recovery) ? field("Password", "password", "", "password", 'required minlength="10" maxlength="128" autocomplete="' + (signup || recovery ? "new-password" : "current-password") + '"') : "") +
    '<button class="primary auth-submit">' + (recovery ? "Save password" : reset ? "Send reset link" : signup ? "Create account" : "Sign in") + '</button></form>' +
    '<div class="auth-links">' +
    (!recovery ? button(signup ? "Already have an account? Sign in" : "Create an account", "auth-mode", 'data-mode="' + (signup ? "login" : "signup") + '"') : "") +
    (!reset && !signup && !recovery ? button("Forgot password?", "auth-mode", 'data-mode="reset"') : "") +
    (reset ? button("Back to sign in", "auth-mode", 'data-mode="login"') : "") +
    '</div><p class="subtitle small auth-footnote">Accounts use verified email. Research participation is a separate, optional choice.</p></div>';
  shell('<section class="page auth-page">' + intro + form + '</section>');
}
function onboarding() {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Dhaka";
  const steps = [
    ["What department are you in?", '<label><span class="sr-only">Department</span><input name="department" maxlength="120" placeholder="e.g. Computer Science"></label>', "Optional. Leave it blank if it doesn’t apply."],
    ["How far along are you?", '<label><span class="sr-only">Current study progress</span><textarea name="study_progress" rows="3" maxlength="360" placeholder="e.g. In my second semester; I understand the basics"></textarea></label>', "Optional. A short sentence is enough."],
    ["Why do you want to use Asikon?", '<label><span class="sr-only">Your goal</span><textarea name="study_goal" rows="3" maxlength="360" placeholder="e.g. Build a study routine and prepare for exams"></textarea></label>', "Optional. Tell us what you want to get better at."],
    ["How long can you study each day?", field("Minutes per day", "daily_minutes", 30, "number", 'required min="10" max="180" step="1" inputmode="numeric"'), "Choose between 10 and 180 minutes."],
    ["When are you usually free?", field("Local time", "checkin_time", "19:00", "time", 'required aria-describedby="onboarding-timezone"'), "Local time: "+timezone+". You can change this later in Settings."],
    ["Review and save",'<dl class="onboarding-review" data-onboarding-review></dl><label class="check-label"><input name="consent" type="checkbox" required> I agree to save my profile, study activity and conversations in Asikon. AI messages are sent to the configured AI provider.</label>', "No course is chosen during setup. You can explore courses afterward."],
  ];
  shell(
    '<section class="page onboarding-page" aria-labelledby="onboarding-title">' +
    '<header class="onboarding-top"><p class="eyebrow">GET STARTED</p><h1 id="onboarding-title">Your study routine</h1>' +
    '<p class="small" data-onboarding-position role="status"></p><progress data-onboarding-progress value="1" max="'+steps.length+'" aria-label="Setup progress"></progress></header>' +
    '<form class="stack onboarding-form" data-form="onboard" novalidate>' +
    steps.map(([question,body,hint],i)=>'<section class="onboarding-step" data-onboarding-step'+(i?' hidden':'')+'>' +
      '<div class="card onboarding-prompt"><h2 tabindex="-1">'+esc(question)+'</h2><p class="small"'+(i===4?' id="onboarding-timezone"':'')+'>'+esc(hint)+'</p></div>'+
      '<div class="onboarding-response'+(i===steps.length-1?' onboarding-review-response':' onboarding-input-bar')+'">'+body+'</div></section>').join("") +
    '<p data-onboarding-error class="small" role="alert" hidden></p><div class="onboarding-actions"><button type="button" class="quiet" data-onboarding-back hidden>Back</button>' +
    '<button class="primary" type="submit" data-onboarding-next>Continue</button></div></form></section>'
  );
  const form = root.querySelector('[data-form="onboard"]');
  const panels = [...form.querySelectorAll("[data-onboarding-step]")];
  const next = form.querySelector("[data-onboarding-next]"), back = form.querySelector("[data-onboarding-back]");
  const reviewRows = [
    ["Department","department"], ["Study progress","study_progress"], ["Goal","study_goal"],
    ["Daily study time","daily_minutes"], ["Usually free at","checkin_time"],
  ];
  let index = 0;
  function showStep(shift, focus = true) {
    index = Math.max(0, Math.min(steps.length-1,index+shift));
    panels.forEach((panel,i)=>{panel.hidden=i!==index;});
    root.querySelector("[data-onboarding-position]").textContent = "Step "+(index+1)+" of "+steps.length;
    root.querySelector("[data-onboarding-progress]").value = index+1;
    back.hidden = index===0;
    next.textContent = index===steps.length-1 ? "Save and continue" : "Continue";
    if (index===steps.length-1) {
      form.querySelector("[data-onboarding-review]").innerHTML = reviewRows.map(([label,key])=>{
        const value = form.elements[key].value.trim();
        return "<div><dt>"+label+"</dt><dd>"+esc(value ? value+(key==="daily_minutes"?" min":"") : "Not provided")+"</dd></div>";
      }).join("");
    }
    if (focus) panels[index].querySelector("h2").focus({preventScroll:true});
  }
  back.onclick=()=>showStep(-1);
  form.addEventListener("submit", event => {
    const invalid=[...panels[index].querySelectorAll("input,textarea")].find(field=>!field.checkValidity());
    if (invalid || index!==steps.length-1) {
      event.preventDefault();event.stopPropagation();
      if (invalid) invalid.reportValidity(); else showStep(1);
    }
  });
  showStep(0,false);
}
function practiceOptions() {
  return [
    ["fractions", "Fraction addition"],
    ["decimals", "Decimal multiplication"],
    ["percentages", "Percentages"],
    ["linear-equations", "Linear equations"],
    ["ratios", "Ratios"],
  ]
    .map(([key, label]) => `<option value="${key}">${label}</option>`)
    .join("");
}
function taskMarkup(task) {
  return `<article class="card task-item"><div class="section-head"><h3>${esc(task.title)}</h3><span class="tag">${task.minutes} min</span></div><p>${esc(task.reason)}</p><p class="small">Aim · ${esc(task.expected_outcome)}</p><p class="small">${task.due_date} · ${esc(task.status)}</p><div class="task-actions">${task.status !== "completed" ? `${button("Start", "task", `data-id="${task.id}" data-status="started"`)}${button("Done", "task", `data-id="${task.id}" data-status="completed"`, "primary")}<label class="sr-only" for="due-${task.id}">Reschedule date</label><input id="due-${task.id}" type="date" value="${task.due_date}" aria-label="Reschedule ${esc(task.title)}">${button("Reschedule", "reschedule", `data-id="${task.id}"`)}` : '<span class="tag">Completed</span>'}</div></article>`;
}
function compactHomeTask(task) {
  const id=esc(task.id), name=esc(task.title), complete=task.status==="completed";
  const calendar='home-calendar-'+id, due='home-due-'+id;
  const actions=complete ? '<span class="home-task-state">Completed</span>' :
    '<div class="home-task-quick-actions" role="group" aria-label="Task actions for '+name+'">'+
      (task.status==="started" ? '' : button('<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 6 9 6-9 6z"/></svg>',"task",'data-id="'+id+'" data-status="started" aria-label="Start '+name+'" title="Start"',"quiet home-task-icon")) +
      button('<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m5 12 4 4 10-10"/></svg><span>Done</span>',"task",'data-id="'+id+'" data-status="completed" aria-label="Mark '+name+' done"',"primary home-task-done") +
      button(icon("calendar-days"),"home-task-calendar",'data-id="'+id+'" aria-expanded="false" aria-controls="'+calendar+'" aria-label="Reschedule '+name+'" title="Reschedule"',"quiet home-task-icon")+
    '</div>';
  return '<article class="card home-task-card"><div class="home-task-row"><div class="home-task-copy"><h3>'+name+'</h3><p class="small">'+
      esc(task.minutes)+' min'+(task.status==="started"?' · In progress':'')+'</p></div>'+actions+'</div>'+
    (task.reason ? '<p class="home-task-reason">'+esc(task.reason)+'</p>' : '')+
    (complete ? '' : '<div class="home-task-schedule" id="'+calendar+'" hidden><label for="'+due+'">New date</label><input id="'+due+'" type="date" value="'+esc(task.due_date)+'">'+
      button("Save date","reschedule",'data-id="'+id+'"',"quiet")+'</div>')+'</article>';
}
function approvedCallReports() {
  return (data.home_call_reports ?? data.notes ?? []).filter(note => /^guided-\d{4}-\d{2}-\d{2}(?::|$)/.test(note.source_key || ""));
}
function reportsMarkup(reports) {
  return reports.map(note => '<details class="home-report"><summary><span>Call report · ' +
    esc(note.source_key.slice(7,17)) + '</span><span class="small">' +
    (note.created_at ? esc(dateLabel(note.created_at)) : "") + '</span></summary><p>' + esc(note.content) + '</p></details>').join("");
}
function calls() {
  const reports = approvedCallReports(), p = data.profile;
  const missing = data._route && data._route !== "calls";
  const reportContent = missing ? (routeLoading === "calls"
    ? loadingStatus("Loading call reports…")
    : empty("Call reports could not load.") + button("Retry","reload")) :
    data.home_reports_unavailable ? empty("Call reports could not load.") + button("Retry","reload") :
      reportsMarkup(reports) || empty("No saved call reports yet. Approved reports appear here after a call.");
  return '<section class="page call-history-page"><a class="quiet call-history-back" href="#home">← Back to Home</a>' +
    '<section class="card call-history-list" aria-labelledby="call-reports-heading"><div class="section-head"><h2 id="call-reports-heading">Call reports</h2></div>' + reportContent +
      (data._route === "calls" && data._hasMore ? button("Load older call reports","load-history") : '') + '</section>' +
    '<section class="card page-call-settings" aria-labelledby="call-settings-title"><h2 id="call-settings-title">Call settings</h2>' +
    '<p class="small">' + (p.reminder_enabled ? 'Daily reminder · ' + esc(p.checkin_time.slice(0,5)) + ' · ' + esc(p.timezone) : 'Daily reminders are paused.') + '</p>' +
    '<div class="page-call-settings-controls">' + pilotSettings(user.id) + '</div>' +
    '<form class="stack call-reminder-form" data-form="call-reminder">' + field("Reminder time · " + esc(p.timezone), "checkin_time", p.checkin_time.slice(0,5), "time", "required") +
    '<label class="check-label"><input type="checkbox" name="reminder_enabled" ' + (p.reminder_enabled ? "checked" : "") +
    '> Show daily reminders</label><button class="primary" type="submit">Save reminder</button></form></section></section>';
}
function home(showDetails = false) {
  const p = data.profile, today = localDate(p.timezone);
  const summary = data.home_summary || {};
  const todayTasks = data.home_today_tasks ?? data.tasks.filter(task => task.due_date === today);
  const done = summary.today_completed ?? todayTasks.filter(task => task.status === "completed").length;
  const total = summary.today_total ?? todayTasks.length;
  const percentage = total ? Math.min(100,Math.max(0,Math.round(100*done/total))) : 0;
  const reports = approvedCallReports();
  const approvedToday = reports.some(note => note.source_key.slice(7,17) === today);
  const due = !approvedToday && reminderDue(p, null, 0);
  const upcoming = summary.upcoming || data.tasks.filter(task => task.status !== "completed" && task.due_date > today).slice(0,3);
  const feedback = data.teacher_reviews?.[0];
  const visibleUpdates = (data.announcements || []).filter(n => {
    try { return !localStorage.getItem("asikon.update." + user.id + "." + n.id); } catch { return true; }
  });
  return '<section class="page home-overview home-daily">' +
    '<article class="card home-checkin home-call-hero" aria-labelledby="home-call-title"><div class="section-head"><p class="eyebrow"><span class="custom-svg-icon bell-svg-icon" aria-hidden="true"></span>Study routine</p><span class="home-call-status">' + (approvedToday ? 'Report saved today' : due ? 'Ready now' : 'Up to 15 min') + '</span></div><h2 id="home-call-title">Daily Call</h2><p>' + (approvedToday ? 'Your approved report is ready in Call history.' : 'Talk through what you understood and what to practise next.') + '</p><p class="home-call-schedule">' + (p.reminder_enabled ? 'Scheduled for ' + esc(p.checkin_time.slice(0,5)) + ' · ' + esc(p.timezone) : 'Reminders paused · you can still start a call') + '</p><div class="task-actions">' +
    (approvedToday ? '' : button(chatIcon("phone") + ' Start Call',"open-voice","","primary home-call-primary")) +
    '<a class="home-call-history-link' + (approvedToday ? ' is-primary' : '') + '" href="#calls">View all call reports <span aria-hidden="true">→</span></a></div></article>' +
    '<section class="card home-progress home-progress-highlight" aria-labelledby="home-progress-title"><div class="section-head"><div><p class="eyebrow">YOUR STUDY TODAY</p><h2 id="home-progress-title">Today’s progress</h2></div><strong class="home-progress-value">' + percentage + '%</strong></div><div class="home-progress-body"><p>' + (total ? done + ' of ' + total + ' tasks complete' : 'No tasks planned today') + '</p><progress value="' + percentage + '" max="100" aria-label="Today’s task progress"></progress><p class="small">' + (summary.weekly_active_days ?? activeDays()) + ' active days this week · ' + (summary.today_focus_minutes ?? 0) + ' focus minutes today</p></div>' +
    '<div class="home-progress-footer">' + button('See learning progress <span aria-hidden="true">→</span>',"open-dashboard",'data-tab="progress"',"quiet home-progress-link") + '</div></section>' +
    '<section class="home-section" id="home-tasks" aria-labelledby="home-tasks-title"><div class="section-head"><h2 id="home-tasks-title">Today’s tasks</h2><span class="tag">' + done + '/' + total + ' done</span></div>' +
      (todayTasks.length ? todayTasks.map(compactHomeTask).join("") : empty(total ? 'Today’s tasks are currently unavailable.' : 'No tasks scheduled for today. Build a plan to get started.')) +
      (todayTasks.length < total ? button("See full study plan","open-dashboard",'data-tab="planning"') : button("Build today’s plan","plan")) + '</section>' +
    '<section class="card" aria-label="Upcoming tasks"><div class="section-head"><h2>Upcoming tasks</h2>' + button("Study plan","open-dashboard",'data-tab="planning"') + '</div>' + (upcoming.length ? upcoming.map(task => '<div class="home-upcoming"><div><strong>' + esc(task.title) + '</strong><p class="small">' + esc(task.due_date) + ' · ' + task.minutes + ' min</p></div></div>').join("") : empty('No upcoming tasks yet.')) + '</section>' +
    '<section class="card home-teacher" id="teacher-feedback" tabindex="-1"><div class="section-head"><h2><span class="custom-svg-icon like-svg-icon" aria-hidden="true"></span>Teacher feedback</h2>' + button("Manage sharing","open-dashboard",'data-tab="teacher"') + '</div>' + (feedback ? '<p>' + esc(feedback.feedback) + '</p>' : '<p class="small">No teacher review yet.</p>') + '</section>' +
    (showDetails ? '<section id="home-study-details" tabindex="-1" aria-label="Study details">' + dashboard() + '</section>' : '') +
    (visibleUpdates.length ? '<section class="home-updates" aria-label="Asikon updates">' + visibleUpdates.slice(0,2).map(n=>'<article class="card home-update"><div><h2>'+esc(n.title)+'</h2><p>'+esc(n.body)+'</p></div>'+button("Dismiss","dismiss-update",'data-id="'+esc(n.id)+'" aria-label="Dismiss '+esc(n.title)+'"')+'</article>').join("")+'</section>' : '') + '</section>';
}
function activeDays() {
  const week = Date.now() - 7 * 86400000;
  return new Set(
    data.activity_events
      .filter(
        (e) => e.kind !== "legacy_import" && Date.parse(e.created_at) >= week,
      )
      .map((e) => localDate(data.profile.timezone, new Date(e.created_at))),
  ).size;
}
function tabMarkup(items, selected, action) {
  return `<div class="top-tabs" role="tablist">${items.map(([value, label]) => `<button type="button" class="top-tab ${selected === value ? "active" : ""}" role="tab" aria-selected="${selected === value}" data-action="${action}" data-value="${value}">${label}</button>`).join("")}</div>`;
}
const OPEN_RESOURCES = [
 {key:"openstax",title:"OpenStax",description:"Free, peer-reviewed textbooks for science, mathematics and more.",category:"Textbooks",url:"https://openstax.org/",license:"CC BY 4.0"},
 {key:"mit-ocw",title:"MIT OpenCourseWare",description:"Lecture notes, assignments and open course materials.",category:"Courses",url:"https://ocw.mit.edu/",license:"Open educational use"},
 {key:"oer-commons",title:"OER Commons",description:"Discover openly licensed teaching and learning materials.",category:"OER",url:"https://www.oercommons.org/",license:"Varies by item"},
 {key:"doaj",title:"DOAJ",description:"Discover peer-reviewed open-access journals and articles.",category:"Research",url:"https://doaj.org/",license:"Varies by article"},
 {key:"pmc",title:"PubMed Central",description:"Free full-text biomedical and life sciences literature.",category:"Research",url:"https://pmc.ncbi.nlm.nih.gov/",license:"Varies by article"},
 {key:"khan",title:"Khan Academy",description:"Free lessons and practice in maths, science and more.",category:"Practice",url:"https://www.khanacademy.org/",license:"Platform terms"}
];
function learnResourceCard(r,saved=false){
 const safeUrl=esc(r.source_url||r.url||"");
 return '<article class="learn-resource-card glass-card"><div class="learn-resource-icon">'+icon(r.category==="Research"?"database":r.category==="Practice"?"check-circle":"notebook")+'</div><span class="learn-resource-type">'+esc(r.category||"Resource")+'</span><h3>'+esc(r.title)+'</h3><p>'+esc(r.description||"Saved resource")+'</p><div class="learn-resource-actions">'+(saved?button("Remove","unsave-resource",'data-key="'+esc(r.resource_key)+'"'):button("Save","save-open-resource",'data-key="'+esc(r.key)+'"'))+'<a href="'+safeUrl+'" target="_blank" rel="noopener noreferrer">Open ↗</a></div></article>';
}
async function animateCourseToLibrary(source, destination) {
  if (!source?.animate || !destination || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || reducedMotionPreference()) return;
  const a=source.getBoundingClientRect(), b=destination.getBoundingClientRect();
  if (!a.width || !b.width) return;
  const flyer=document.createElement("span");
  flyer.className="course-enroll-fly";
  flyer.setAttribute("aria-hidden","true");
  flyer.innerHTML=icon("notebook");
  const x=Math.min(Math.max(a.left+a.width/2,24),window.innerWidth-24), y=Math.min(Math.max(a.top+a.height/2,24),window.innerHeight-24);
  Object.assign(flyer.style,{left:x+"px",top:y+"px"});
  document.body.append(flyer);
  try {
    const end = "translate("+(b.left+b.width/2-x)+"px,"+(b.top+b.height/2-y)+"px) scale(.3)";
    const movement=flyer.animate([{transform:"translate(-50%,-50%) scale(1)",opacity:1},{transform:end,opacity:.15}],{duration:440,easing:"cubic-bezier(.16,.74,.21,1)"});
    await Promise.race([movement.finished,new Promise(resolve=>setTimeout(resolve,520))]);
  } catch {} finally {flyer.remove();}
}

function courseExperience() {
  return renderCatalogPage(data, {
    locale: catalogLocale,
    categoryId: catalogCategory,
    courseId: catalogCourse,
    search: catalogSearch,
    level: catalogLevel,
    language: catalogLanguage,
  }, esc);
}
function learn(){
 const tabs=[["courses","Explore"],["for-you","For You"],["explore","Resources"],["ebooks","eBooks"],["videos","Videos"]];
 const saved=data.saved_resources||[],resources=data.resources||[];
 let content="";
 if(learnTab==="for-you"){
  content='<section class="learn-promo glass-card"><div class="learn-promo-copy"><span class="learn-kicker">YOUR LEARNING JOURNEY</span><h2>Learn smarter.<br><em>Grow every day.</em></h2><p>Your courses, practice and research resources — all in one calm space.</p><div class="learn-promo-actions">'+button("Continue learning","learn-tab",'data-value="courses"',"primary")+button("Ask AI tutor","learn-ai")+'</div></div><div class="learn-promo-art" aria-hidden="true"><span class="learn-orbit orbit-one"></span><span class="learn-orbit orbit-two"></span><span class="learn-orbit orbit-three"></span><span class="learn-art-core"><img class="asikon-logo" src="/icon.svg?v=blue1" width="30" height="30" alt=""></span></div></section>'+

  '<div class="learn-heading"><div><h2>Pick up where you left off</h2><p>Your courses and current topics</p></div>'+button("See all","learn-tab",'data-value="courses"')+'</div>'+
  (data.courses.length?'<div class="learn-course-rail">'+data.courses.map(c=>'<article class="learn-course-card glass-card"><span class="learn-course-label">YOUR COURSE</span><h3>'+esc(c.title)+'</h3><p>'+data.topics.filter(t=>t.course_id===c.id).length+' learning topics</p>'+data.topics.filter(t=>t.course_id===c.id).slice(0,2).map(t=>'<div class="learn-topic-row"><span>'+esc(t.title)+'</span>'+button("Open","topic",'data-id="'+t.id+'"')+'</div>').join("")+'</article>').join("")+'</div>':empty("Add a course to build your personal learning path."))+
  '<div class="learn-heading"><div><h2>Discover something new</h2><p>Open resources selected for independent learning</p></div>'+button("Explore","learn-tab",'data-value="explore"')+'</div><div class="learn-resource-rail">'+OPEN_RESOURCES.slice(0,4).map(r=>learnResourceCard(r,saved.some(s=>s.resource_key===r.key))).join("")+'</div>';
 }
 if(learnTab==="explore")content='<div class="learn-search glass-card"><label for="learn-search">Find a learning resource</label><input id="learn-search" type="search" placeholder="Search textbooks, research, courses..." autocomplete="off"></div><div class="learn-heading"><div><h2>Explore open resources</h2><p>External learning destinations · licenses vary by resource</p></div></div><div class="learn-resource-grid" id="learn-resource-grid">'+OPEN_RESOURCES.map(r=>learnResourceCard(r,saved.some(s=>s.resource_key===r.key))).join("")+'</div>';
 if(learnTab==="ebooks") {
  const books=[
   {title:"Automate the Boring Stuff with Python",author:"Al Sweigart",url:"https://automatetheboringstuff.com/",language:"English",level:"Beginner",access:"Free online edition",description:"Practical Python projects and fundamentals."},
   {title:"Think Python",author:"Allen B. Downey",url:"https://allendowney.github.io/ThinkPython/",language:"English",level:"Beginner",access:"Free",description:"A clear introduction to computational thinking and Python."},
   {title:"Pro Git",author:"Scott Chacon & Ben Straub",url:"https://git-scm.com/book/en/v2",language:"English",level:"Beginner–Advanced",access:"Free",description:"Version control concepts, Git workflows and collaboration."},
   {title:"OpenStax Computer Science",author:"OpenStax",url:"https://openstax.org/subjects/computer-science",language:"English",level:"Beginner–Intermediate",access:"Free where available",description:"Open textbook catalogue; check each title's licence."}
  ];
  content='<div class="learn-heading"><div><h2>eBooks & digital books</h2><p>Curated reading for your next learning step.</p></div></div><div class="learn-resource-grid">'+books.map(b=>'<article class="learn-resource-card glass-card"><div class="learn-resource-icon">'+icon("book-open")+'</div><span class="learn-resource-type">EBOOK · '+esc(b.language)+'</span><h3>'+esc(b.title)+'</h3><p>'+esc(b.description)+'</p><p class="small">'+esc(b.author)+' · '+esc(b.level)+' · '+esc(b.access)+'</p><div class="learn-resource-actions"><a href="'+esc(b.url)+'" target="_blank" rel="noopener noreferrer">Read ↗</a></div></article>').join("")+'</div>';
 }
 if(learnTab==="videos") {
  const videos=[
   {title:"CS50x — Introduction to Computer Science",source:"Harvard CS50",url:"https://cs50.harvard.edu/x/",language:"English",level:"Beginner–Intermediate",description:"University course lectures, problem sets and guided practice."},
   {title:"freeCodeCamp — Programming & Computer Science",source:"freeCodeCamp",url:"https://www.youtube.com/@freecodecamp",language:"English",level:"Beginner–Advanced",description:"Long-form tutorials and complete programming courses."},
   {title:"Anisul Islam — Programming Tutorials",source:"Anisul Islam",url:"https://www.youtube.com/@anisulislamrubel",language:"Bangla",level:"Beginner–Intermediate",description:"Bangla programming tutorials; choose the playlist matching your course."},
   {title:"Stack Learner — Programming & Web Development",source:"Stack Learner",url:"https://www.youtube.com/@StackLearner",language:"Bangla",level:"Beginner–Intermediate",description:"Bangla tutorials and topic-based playlists."}
  ];
  content='<div class="learn-heading"><div><h2>Video learning</h2><p>Watch curated lessons and course playlists.</p></div></div><div class="learn-resource-grid">'+videos.map(v=>'<article class="learn-resource-card glass-card"><div class="learn-resource-icon">'+icon("play-circle")+'</div><span class="learn-resource-type">VIDEO · '+esc(v.language)+'</span><h3>'+esc(v.title)+'</h3><p>'+esc(v.description)+'</p><p class="small">'+esc(v.source)+' · '+esc(v.level)+'</p><div class="learn-resource-actions"><a href="'+esc(v.url)+'" target="_blank" rel="noopener noreferrer">Watch ↗</a></div></article>').join("")+'</div>';
 }
 const shelfCovers = {
   explore:["Open resources","Find textbooks, research and independent-learning links.","03"],
   ebooks:["eBooks","Read practical books and reference guides.","04"],
   videos:["Video lessons","Explore lectures and hand-picked playlists.","05"],
 };
 if (shelfCovers[learnTab]) {
   const [heading,description,mark]=shelfCovers[learnTab];
   content='<header class="marketplace-shelf-cover"><div><span class="course-catalog-eyebrow">ASIKON EXPLORE</span><h2>'+heading+'</h2><p>'+description+'</p></div><span aria-hidden="true" class="marketplace-shelf-mark">'+mark+'</span></header>'+content;
 }
 if(learnTab==="courses")content=courseExperience();
 if(learnTab==="practice")content=practicePanel();
 if(learnTab==="revision")content=revisionPanel();
 if(learnTab==="notes")content='<form class="card stack glass-card" data-form="note"><label>Related topic<select name="topic_id"><option value="">General</option>'+topicOptions()+'</select></label><label>Your note<textarea name="content" required maxlength="4000"></textarea></label><button class="primary">Save note</button></form>'+(data.notes.map(n=>card(n.origin==="legacy_demo"?"Imported demo note":"Study note",'<p class="preserve">'+esc(n.content)+'</p><p class="small">'+dateLabel(n.created_at)+'</p>')).join("")||empty("Your notes will appear here."));

 return '<section class="page learning-page">'+'<div class="learning-primary-tabs">'+tabMarkup(tabs,learnTab,"learn-tab")+'</div><div class="learn-panel">'+content+'</div></section>';
}
function course() {
  const courseId = decodeURIComponent((location.hash.startsWith("#course/") ? location.hash.slice(8) : "").split("?")[0]);
  const localeSwitch = '<div class="course-detail-page-tools"><span class="course-catalog-eyebrow">COURSE OVERVIEW</span><div class="course-locale-switch" role="group" aria-label="Course language"><button type="button" data-action="catalog-locale" data-value="en" class="' + (catalogLocale === "en" ? "active" : "") + '" aria-pressed="' + (catalogLocale === "en") + '">EN</button><button type="button" data-action="catalog-locale" data-value="bn" class="' + (catalogLocale === "bn" ? "active" : "") + '" aria-pressed="' + (catalogLocale === "bn") + '">বাংলা</button></div></div>';
  return '<section class="page course-detail-page">' + localeSwitch +
    renderCatalogCourseDetail(data, { locale: catalogLocale, courseId }, esc) +
    '</section>';
}
function library() {
  const resources = data.resources || [];
  const saved = data.saved_resources || [];
  const personalCourses = (data.courses || []).map((course) => {
    const topics = (data.topics || []).filter((topic) => topic.course_id === course.id);
    return '<article class="library-personal-course"><div><span class="course-catalog-eyebrow">PERSONAL LEARNING PATH</span><h3>' + esc(course.title) + '</h3><p>' + topics.length + ' topics · Priority ' + course.priority + '</p></div>' +
      (topics.map((topic) => '<div class="course-personal-topic"><div><strong>' + esc(topic.title) + '</strong><small>' + esc(topicEvidence(topic, data.attempts || []).label) + '</small></div>' + button(topic.practice_key ? "Practice" : "Discuss", "topic", 'data-id="' + esc(topic.id) + '"') + '</div>').join("") || '<p class="course-empty-note">No topics yet. Add a topic to build your roadmap.</p>') + '</article>';
  }).join("");
  if (libraryCourse) {
    return '<section class="page library-page"><div class="library-page-heading"><div><span class="course-catalog-eyebrow">YOUR LEARNING SPACE</span><h2>Course details</h2></div>' + button("Back to Library", "library-back") + '</div>' +
      renderLibraryCourseDetail(data, { locale: catalogLocale, courseId: libraryCourse }, esc) + '</section>';
  }
  return '<section class="page library-page">' +
    '<section class="library-hero"><div><span class="course-catalog-eyebrow">YOUR PERSONAL LEARNING SPACE</span><h2>My Library</h2><p>Your enrolled courses, personal study paths, saved resources and private documents — all together.</p></div><div class="library-hero-mark" aria-hidden="true"><img class="asikon-logo" src="/icon.svg?v=blue1" width="30" height="30" alt=""></div></section>' +
    '<nav class="library-tabs more-tabs" role="tablist" aria-label="Library sections">' +
      [['courses','Courses'],['practice','Practice'],['revision','Revision'],['notes','Notes'],['paths','Study paths'],['documents','Documents'],['saved','Saved resources']].map(([value,label]) => '<button type="button" class="library-tab more-tab ' + (value === "courses" ? "active" : "") + '" role="tab" aria-selected="' + (value === "courses") + '" data-action="library-tab" data-value="' + value + '">' + label + '</button>').join("") +
    '</nav>' +
    '<section id="library-courses" class="library-section"><div class="library-section-heading"><div><span class="course-catalog-eyebrow">COURSE COLLECTION</span><h2>Enrolled courses</h2><p>Open a course to view its details and curriculum.</p></div>' + button("Explore courses", "go", 'data-route="learn"') + '</div>' +
      renderLibraryCourses(data, { locale: catalogLocale }, esc) + '</section>' +
    '<section id="library-practice" class="library-section"><div class="library-section-heading"><div><span class="course-catalog-eyebrow">ACTIVE LEARNING</span><h2>Practice</h2><p>Test your understanding with topic-based questions.</p></div></div>' + practicePanel() + '</section>' +
    '<section id="library-revision" class="library-section"><div class="library-section-heading"><div><span class="course-catalog-eyebrow">REVISIT & IMPROVE</span><h2>Revision</h2><p>Review questions and topics that need another look.</p></div></div>' + revisionPanel() + '</section>' +
    '<section id="library-notes" class="library-section"><div class="library-section-heading"><div><span class="course-catalog-eyebrow">YOUR STUDY NOTES</span><h2>Notes</h2><p>Write and revisit your personal learning notes.</p></div></div>' +
      '<form class="card stack glass-card" data-form="note"><label>Related topic<select name="topic_id"><option value="">General</option>' + topicOptions() + '</select></label><label>Your note<textarea name="content" required maxlength="4000"></textarea></label><button class="primary">Save note</button></form>' +
      (data.notes.map(n => card(n.origin === "legacy_demo" ? "Imported demo note" : "Study note", '<p class="preserve">' + esc(n.content) + '</p><p class="small">' + dateLabel(n.created_at) + '</p>')).join("") || empty("Your notes will appear here.")) + '</section>' +
    '<section id="library-paths" class="library-section"><div class="library-section-heading"><div><span class="course-catalog-eyebrow">YOUR OWN STUDY PATHS</span><h2>Personal learning paths</h2><p>Custom courses and topics you have created for yourself.</p></div></div>' +
      (personalCourses || '<div class="library-empty-state"><strong>No personal learning paths yet</strong><p>Create a private course to organize your own subjects and topics.</p></div>') +
      '<div class="library-builder-grid"><details class="card glass-card course-builder"><summary><span class="course-builder-plus">＋</span><span><strong>Add a course</strong><small>Create a private custom learning path</small></span></summary><form class="stack" data-form="course">' + field("Course title", "title", "", "text", 'required maxlength="120"') + '<label>Priority<select name="priority"><option value="1">Normal</option><option value="2">Important</option><option value="3">Exam focus</option></select></label><button class="primary">Create course</button></form></details>' +
      '<details class="card glass-card course-builder"><summary><span class="course-builder-plus">＋</span><span><strong>Add a topic</strong><small>Add a subject inside one of your courses</small></span></summary><form class="stack" data-form="topic"><label>Course<select name="course_id" required>' + courseOptions() + '</select></label>' + field("Topic title", "title", "", "text", 'required maxlength="120"') + '<label>Available practice<select name="practice_key"><option value="">Custom topic — discuss and take notes</option>' + practiceOptions() + '</select></label><button class="primary" ' + ((data.courses || []).length ? "" : "disabled") + '>Save topic</button></form></details></div></section>' +
    '<section id="library-documents" class="library-section"><div class="library-section-heading"><div><span class="course-catalog-eyebrow">PRIVATE FILES</span><h2>My documents</h2><p>' + resources.length + ' private files</p></div></div>' +
      '<form class="card stack glass-card library-upload-form" data-form="resource-upload"><h3>Add a document</h3><label>Document title<input name="title" required maxlength="180" placeholder="e.g. Chapter 4 — Study Notes"></label><label>Description<textarea name="description" maxlength="1200" rows="2"></textarea></label><label>Choose a file<input name="file" type="file" required accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.jpg,.jpeg,.png"></label><p class="small">Private upload · Maximum 20 MB</p><button class="primary">Upload document</button></form>' +
      '<div class="learn-resource-grid">' + (resources.map((item) => '<article class="learn-resource-card glass-card"><div class="learn-resource-icon">' + icon("file-text") + '</div><h3>' + esc(item.title) + '</h3><p>' + esc(item.description || item.file_name || "Private document") + '</p><div class="learn-resource-actions">' + button("Open", "open-library-file", 'data-id="' + item.id + '"') + button("Delete", "delete-library-file", 'data-id="' + item.id + '"') + '</div></article>').join("") || empty("Your uploaded documents will appear here.")) + '</div></section>' +
    '<section id="library-saved" class="library-section"><div class="library-section-heading"><div><span class="course-catalog-eyebrow">BOOKMARKS</span><h2>Saved resources</h2><p>Useful links saved from Explore.</p></div></div>' +
      '<div class="learn-resource-grid">' + (saved.map((item) => '<article class="learn-resource-card glass-card"><h3>' + esc(item.title) + '</h3><p>' + esc(item.source_url) + '</p><div class="learn-resource-actions">' + button("Remove", "unsave-resource", 'data-key="' + esc(item.resource_key) + '"') + '<a href="' + esc(item.source_url) + '" target="_blank" rel="noopener noreferrer">Open ↗</a></div></article>').join("") || empty("Save useful resources from Explore to see them here.")) + '</div></section>' +
    '</section>';
}

function practicePanel(guided = false) {
    const q = selectedQuestion();
    return `<article class="card stack ${guided ? "guided-practice" : ""}"><label>Topic<select id="practice-topic" data-change="practice-topic">${topicOptions()}</select></label>${q ? `<p class="small">Practice content · ${esc(currentTopic().title)}</p><h2 class="${guided ? "bubble" : ""}">${esc(q.prompt)}</h2><details><summary>Show hint</summary><p>${esc(q.hint)}</p></details><form class="stack" data-form="practice"><label>Your answer<input name="answer" required maxlength="300" autocomplete="off"></label><button class="primary">Check answer</button></form>${practiceResult ? `<div class="feedback" role="status"><strong>${practiceResult.correct ? "Correct answer" : "Let’s revisit this"}</strong><p>${esc(q.explanation)}</p></div>` : ""}${button("Another question", "next-question")}` : empty("Custom topics support notes and discussion. Select a topic with authored questions to practise here.")}</article>`;
}
function checkinView() {
  if (!data.topics.length)
    return card(
      "Start with a topic",
      `<p>Add a topic to your course to begin a check-in.</p>${button("Open Learn", "go", 'data-route="learn"')}`,
    );
  const c = activeCheckin;
  if (!c)
    return `${card("Daily check-in", "<p>Reflect, explain a difficult topic, and choose one achievable next step.</p>" + button("Start check-in", "begin-checkin", "", "primary"))}${checkinHistory()}`;
  if (c.status === "completed")
    return `${card("Check-in complete", `<p class="preserve">${esc(c.summary)}</p><p class="small">Saved ${dateLabel(c.completed_at)}</p><p>Next task · ${esc(c.next_task)}</p>`)}${checkinHistory()}`;
  if (checkinStep < 7) {
    const topic = data.topics.find((t) => t.id === c.topic_id);
    const q = data.practice_questions.find(
      (q) => q.practice_key === topic?.practice_key,
    );
    return `<article class="card stack"><p class="small">Question ${checkinStep + 1} of 7 · Answers save after each step</p><form class="stack" data-form="checkin-answer">${checkinStep === 0 ? `<label>Topic<select name="topic_id" id="checkin-topic">${topicOptions()}</select></label>` : ""}<h2>${CHECKIN_QUESTIONS[checkinStep]}</h2>${checkinStep === 4 && q ? `<p>${esc(q.prompt)}</p><p class="small">This is your explanation evidence. Use Learn → Practice for scored answers.</p>` : ""}${checkinStep === 5 ? field("Your confidence", "answer", c.responses[5] || 3, "number", 'required min="1" max="5"') : `<label>Your response<textarea name="answer" maxlength="1500" required>${esc(c.responses[checkinStep] || "")}</textarea></label>`}<div class="task-actions">${checkinStep ? button("Back", "checkin-back") : ""}<button class="primary">Save & continue</button></div></form></article>`;
  }
  return `<form class="card stack" data-form="checkin-complete"><h2>Review your summary</h2><p class="small">Edit anything that does not reflect your understanding.</p><label>Session summary<textarea name="summary" maxlength="12000" required rows="12">${esc(c.summary || checkinSummary(c.responses))}</textarea></label>${field("Your next task", "next_task", c.next_task || c.responses[6], "text", 'required maxlength="240"')}<p class="small">Confirming saves your check-in and creates this task for tomorrow.</p><div class="task-actions">${button("Review answers", "checkin-review")}<button class="primary">Confirm & save</button></div></form>`;
}
function checkinHistory() {
  return `<details class="card"><summary>Previous check-ins</summary>${
    data.checkins
      .filter((c) => c.status === "completed")
      .map(
        (c) =>
          `<div class="group-row"><strong>${c.local_date}</strong>${button("Review", "review-checkin", `data-id="${c.id}"`)}</div>`,
      )
      .join("") || empty("No completed check-ins yet.")
  }</details>`;
}
function chat() {
  const isCheckin = chatMode === "checkin";
  const isGuided = chatMode === "guided";
  const isAi = !isCheckin && !isGuided;
  const content = isCheckin
    ? '<div class="checkin-layout">' +
      '<div class="checkin-side"><div class="checkin-side-icon">' + icon("chat-centered-text") + '</div><h2>Make learning visible.</h2><p>Small, honest reflections help you decide what to focus on next.</p><div class="checkin-side-note"><strong>7 thoughtful prompts</strong><span>Your progress is saved to your account after each step.</span></div></div>' +
      '<div class="checkin-main">' + checkinView() + '</div>' +
      '</div>'
    : isGuided ? practicePanel(true) : aiChatPanel();
  return '<section class="page chat-page ' + (isAi ? "ai-chat-page" : "") + '">' +
    '<header class="simple-chat-header">' +
    button(chatIcon("menu"), "chat-menu", 'aria-label="Open navigation menu" aria-haspopup="dialog" aria-expanded="false"', "chat-round-button") +
    '<div class="chat-header-title"><h1 class="route-title"><img class="asikon-logo asikon-logo-transparent" src="/assets/asikon-header.png" width="30" height="24" alt="Asikon"></h1></div>' +
    '<div class="chat-header-actions">' +
    (isAi ? button(chatIcon("phone"), "voice-checkin", 'aria-label="Start voice check-in"', "chat-round-button") : '<a href="#profile" class="chat-round-button" aria-label="Open profile"><span class="custom-svg-icon profile-svg-icon" aria-hidden="true"></span></a>') +
    '</div></header>' +
    pilotDialog() +
    content +
    '</section>';
}
function safeChatImageUrl(source) {
  try {
    const url = new URL(source, location.origin);
    if (url.protocol !== "https:" && url.origin !== location.origin) return "";
    return url.href;
  } catch { return ""; }
}
function renderChatText(text) {
  const pattern = /!\[([^\]]*)\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)/g;
  let output = "", cursor = 0;
  for (const match of text.matchAll(pattern)) {
    output += esc(text.slice(cursor, match.index)).replace(/\n/g, "<br>");
    const src = safeChatImageUrl(match[2]);
    output += src ? '<figure class="chat-image"><img src="' + esc(src) + '" alt="' + esc(match[1] || "Image shared in chat") + '" loading="lazy"></figure>' : esc(match[0]);
    cursor = match.index + match[0].length;
  }
  output += esc(text.slice(cursor)).replace(/\n/g, "<br>");
  return output ? '<div class="chat-text">' + output + '</div>' : "";
}
function renderChatContent(content) {
  const source = String(content || "");
  const fence = /```([a-zA-Z0-9_+.-]*)[ \t]*\n([\s\S]*?)```/g;
  let output = "", cursor = 0;
  for (const match of source.matchAll(fence)) {
    output += renderChatText(source.slice(cursor, match.index));
    const language = match[1] || "Plain text";
    const code = match[2].replace(/\n$/, "");
    output += '<section class="chat-code-card"><header><span class="chat-code-mark" aria-hidden="true">&lt;/&gt;</span><span class="chat-code-language">' + esc(language) + '</span>' +
      button(chatIcon("copy"), "copy-code", 'aria-label="Copy code" title="Copy code"', "chat-copy-button") +
      '</header><pre><code>' + esc(code) + '</code></pre></section>';
    cursor = match.index + match[0].length;
  }
  output += renderChatText(source.slice(cursor));
  return output;
}
function renderChatMessage(message) {
  const mine = message.role === "user";
  const failure = mine && chatFailure?.requestId === message.id
    ? '<div class="chat-message-error" role="alert"><span>The tutor could not save its reply</span> — ' +
      button("Retry", "retry-ai-message", 'data-request-id="' + esc(message.id) + '"', "quiet") +
      '</div>'
    : "";
  return '<article class="message-row ' + (mine ? "user-message" : "assistant-message") + '"><div class="message-content">' + renderChatContent(message.content) + failure + '</div></article>';
}
const DAILY_CHAT_LIMIT = 20;
function chatAllowance() {
  if (!Number.isInteger(chatRemaining)) return null;
  const remaining = Math.min(DAILY_CHAT_LIMIT,Math.max(0,chatRemaining));
  return {remaining,used:DAILY_CHAT_LIMIT-remaining,percent:Math.round(100*remaining/DAILY_CHAT_LIMIT)};
}
function chatUsageDetails() {
  const quota=chatAllowance();
  if (!quota) return '<p class="small">Usage is not available right now.</p>';
  const reset = chatQuotaResetAt ? dateLabel(chatQuotaResetAt) : "00:00 UTC daily";
  return '<p><strong>'+quota.percent+'% remaining</strong></p>' +
    '<p class="small">'+quota.used+' used · '+quota.remaining+' left · '+DAILY_CHAT_LIMIT+' daily limit</p>' +
    '<p class="small">Resets: '+esc(reset)+'</p>';
}
function aiChatPanel() {
  if (user && aiStatusUser !== user.id) refreshAiStatus();
  const conversation = messages.length
    ? messages.map(renderChatMessage).join("")
    : '<div class="conversation-empty"><strong>What are we learning today?</strong></div>';
  const practiceLink = aiStatus !== "ready" && aiStatus !== "checking" || chatRemaining === 0
    ? button("Open guided practice","chat-mode",'data-value="guided"') : "";
  const statusText = {
    checking: "Checking AI availability…",
    ready: "Asikon AI is ready",
    "guided-only": "Guided practice mode (AI not configured)",
    "verify-email": "Verify your email",
    "sign-in": "Please sign in again",
    "server-error": "Server error — retry",
  }[aiStatus] || "Server error — retry";
  const quota = chatAllowance();
  const statusMarkup = aiStatus === "checking" ? loadingStatus(statusText, "chat-service-status") : aiStatus === "ready"
    ? (quota && quota.percent <= 20
      ? '<p class="chat-quota-warning" role="status">'+quota.percent+'% of today’s chat allowance left</p>'
      : '<p class="sr-only" role="status">Asikon AI is ready</p>')
    : '<p class="chat-service-status" role="status">' + esc(statusText) + '</p>' +
      (["verify-email","sign-in","server-error"].includes(aiStatus)
        ? button("Retry","retry-ai-status",'aria-label="Retry AI status check"',"quiet")
        : "");
  return '<div class="ai-tutor-panel"><article class="chat-room ai-chat-room">' +
    '<div class="conversation" id="conversation" role="log" aria-live="polite">' + conversation + '</div>' +
    statusMarkup + '</article>' +
    practiceLink + '</div>';
}
function focusClock(seconds) {
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
function focusCard(state, savedSeconds = 0) {
  const left = remainingSeconds(state.timer);
  const running = state.timer?.endsAt != null && left > 0;
  return card("Focus timer", '<p class="small">25 minutes. Completed sessions sync across your signed-in devices. Saved focus time · ' + Math.floor(savedSeconds / 60) + ' min.</p>' +
    '<p class="focus-clock" data-focus-clock role="timer">' + focusClock(left) + '</p><div class="task-actions">' +
    button(running ? "Pause focus" : state.timer ? "Resume focus" : "Start focus", "focus-toggle", left === 0 ? "disabled" : "", "primary") +
    button("Save session", "focus-save", !state.timer ? "disabled" : "") + '</div>');
}
function personalTasksCard(tasks) {
  const rows = tasks.map((task) => '<div class="group-row"><span>' + esc(task.title) +
    (task.due_date ? ' <small>' + esc(task.due_date) + '</small>' : '') + '</span>' +
    button(task.status === "completed" ? "Reopen" : "Mark done", "personal-task-toggle", 'data-id="' + esc(task.id) + '" data-status="' + (task.status === "completed" ? "planned" : "completed") + '"') +
    button("Remove", "personal-task-remove", 'data-id="' + esc(task.id) + '"') + '</div>').join("");
  return card("Personal tasks", '<p class="small">Your tasks are saved to your Asikon account and sync across devices.</p>' +
    '<form class="stack" data-form="personal-task">' +
    field("Task title", "title", "", "text", 'required minlength="3" maxlength="240"') +
    field("Due date (optional)", "due_date", "", "date") + '<button class="primary">Add task</button></form>' + rows);
}
function reflectionCard() {
  const recent = data.notes.filter((note) => note.content.startsWith(reflectionPrefix)).slice(0, 5);
  return card("Study reflection", '<form class="stack" data-form="reflection"><label>What did you learn?<textarea name="learned" maxlength="400"></textarea></label><label>What was challenging?<textarea name="challenge" maxlength="400"></textarea></label><button class="primary">Save reflection</button></form>' +
    recent.map((r) => '<p class="preserve">' + esc(r.content.slice(reflectionPrefix.length)) + ' <small>' + dateLabel(r.created_at) + '</small></p>').join(""));
}
function teacherPanel() {
 const teachers=data.teachers||[], links=data.teacher_links||[], reports=data.shared_reports||[], reviews=data.teacher_reviews||[];
 const mine=links.filter(l=>l.user_id===user.id);
 const teacher=teachers.some(t=>t.user_id===user.id&&t.verified);
 const teacherName=id=>teachers.find(t=>t.user_id===id)?.display_name||"Teacher";
 const linkForm=teachers.filter(t=>t.user_id!==user.id&&!mine.some(l=>l.teacher_id===t.user_id));
 return '<section class="teacher-workspace"><h2>Teacher support</h2><p class="small">Share only the report you choose. Your private conversations and full learning record stay private. Account verification is managed by the study administrator.</p>' +
 (linkForm.length ? '<form data-form="teacher-link" class="card stack"><label>Choose a verified teacher<select name="teacher_id" required>'+linkForm.map(t=>'<option value="'+esc(t.user_id)+'">'+esc(t.display_name)+'</option>').join("")+'</select></label><label class="check-label"><input type="checkbox" name="consent" required> I agree to share reports I explicitly submit with this teacher.</label><button class="primary">Connect teacher</button></form>' : (!mine.length?empty("No verified teacher is available yet. Your learning records have not been shared."):"")) +
 mine.map(l=>'<article class="card stack"><div class="section-head"><h3>'+esc(teacherName(l.teacher_id))+'</h3>'+button("Revoke sharing","revoke-teacher",'data-id="'+esc(l.id)+'"')+'</div><p class="small">Revoking removes shared reports and reviews from this link.</p><form data-form="share-report" class="stack"><input type="hidden" name="link_id" value="'+esc(l.id)+'"><label>Report to share<textarea name="content" minlength="10" maxlength="4000" required rows="4" placeholder="Describe the problem, learning evidence and proposed next task."></textarea></label><button>Share this report</button></form></article>').join("") +
 card("Your feedback",reviews.filter(r=>r.user_id===user.id).map(r=>'<article class="group-row"><div><strong>'+esc(teacherName(r.teacher_id))+' · '+r.total_score+'/10</strong><p>'+esc(r.feedback)+'</p><p class="small">'+dateLabel(r.created_at)+'</p></div></article>').join("")||empty("No teacher review yet.")) +
 (teacher ? card("Reports awaiting your review",reports.filter(r=>r.user_id!==user.id&&!reviews.some(v=>v.report_id===r.id)).map(r=>'<article class="teacher-report"><p class="preserve">'+esc(r.content)+'</p><form data-form="teacher-review" class="stack"><input type="hidden" name="report_id" value="'+esc(r.id)+'"><input type="hidden" name="student_id" value="'+esc(r.user_id)+'">'+[["identification","Weak-topic identification"],["relevance","Feedback relevance"],["accuracy","Recommendation accuracy"],["personalization","Personalization"],["safety","Safety and appropriateness"]].map(([key,label])=>'<label>'+label+'<select name="'+key+'" required><option value="">Choose score</option><option value="0">0 · Needs correction</option><option value="1">1 · Partly suitable</option><option value="2">2 · Suitable</option></select></label>').join("")+'<label>Feedback<textarea name="feedback" required minlength="3" maxlength="2000"></textarea></label><button class="primary">Save independent review</button></form></article>').join("")||empty("No shared reports are awaiting review.")) : '') + '</section>';
}
function revisionPanel() {
 const latest=new Map();
 [...data.attempts].sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at)).forEach(a=>latest.set(a.topic_id+":"+a.question_id,a));
 const unresolved=[...latest.values()].filter(a=>!a.correct);
 return '<p class="small">Your latest incorrect answers, with the original explanation. A correct retry clears that question from this list. These are practice signals, not a mastery diagnosis.</p>' + (unresolved.map(a=>{
 const topic=data.topics.find(t=>t.id===a.topic_id),q=data.practice_questions.find(q=>q.id===a.question_id);
 return card(topic?.title||"Practice topic",'<p>'+esc(q?.prompt||"Review your saved answer")+'</p><p class="small">Your answer: '+esc(a.answer||"")+'</p><p>'+esc(q?.explanation||"Ask your tutor to help review this answer.")+'</p><p class="small">Suggested review: '+dateLabel(new Date(Date.parse(a.created_at)+86400000).toISOString())+'</p>'+button("Try again","topic",'data-id="'+esc(a.topic_id)+'"'));
 }).join("")||empty("No unresolved practice answers. Keep checking your understanding over time."));
}
function dashboard() {
  const focus = studyState(localStorage, user.id);
  const focusSeconds = (data.focus_sessions || []).reduce((sum, item) => sum + item.duration_seconds, 0);
  const completed = data.home_summary?.completed_tasks ?? data.tasks.filter((task) => task.status === "completed").length;
  const openTasks = data.tasks.filter((task) => task.status !== "completed");
  const orderedTasks = [...data.tasks].sort((a, b) => a.due_date.localeCompare(b.due_date));
  const completedCheckins = data.checkins.filter((checkin) => checkin.status === "completed").length;
  let content = "";
  if (dashboardTab === "teacher") {content=teacherPanel();}
  else if (dashboardTab === "planning") {
    content =
      '<div class="dashboard-panel-head"><div><p class="eyebrow">Your plan</p><h2>Planning</h2><p class="small">Tasks and focus sessions.</p></div>' +
      button("Build today’s plan", "plan", "", "primary") + '</div>' +
      focusCard(focus, focusSeconds) + personalTasksCard(data.tasks.filter((task) => task.source_key?.startsWith("personal:"))) + reflectionCard() +
      (orderedTasks.length ? orderedTasks.map(taskMarkup).join("") : empty("No tasks yet. Build your first daily plan from your courses and topics.")) +
      card("A gentle reminder", '<p>' + (data.profile.reminder_enabled ? "Your check-in reminder is set for " + esc(data.profile.checkin_time.slice(0, 5)) : "Your daily reminder is currently paused.") + '.</p><p class="small">You can change the time and timezone in Profile.</p>' + button("Open profile settings", "go", 'data-route="profile"')) ;
  } else if (dashboardTab === "progress") {
    const knowledge = data.topics.map((topic) => {
      const state = topicEvidence(topic, data.attempts);
      return '<details class="evidence-row"><summary><span>' + esc(topic.title) + '</span><span class="tag">' + state.label + '</span></summary>' +
        (state.evidence.length ? state.evidence.slice(0, 5).map((attempt) =>
          '<p>' + (attempt.correct ? "Correct" : "Needs another look") + ' · ' + dateLabel(attempt.created_at) + '<br><span class="small">Your answer · ' + esc(attempt.answer) + '</span></p>'
        ).join("") : empty("No scored evidence yet.")) +
        '<p class="small">Repeated practice on different days provides stronger evidence.</p></details>';
    }).join("");
    const history = data.activity_events.filter((event) => event.kind !== "legacy_import").slice(0, 20).map((event) =>
      '<div class="group-row"><span>' + esc(event.kind.replaceAll("_", " ")) + '</span><span class="small">' + dateLabel(event.created_at) + '</span></div>'
    ).join("");
    content =
      '<div class="metric-grid dashboard-metrics">' +
        '<article class="card metric"><strong>' + data.attempts.length + '</strong><span>Practice answers</span></article>' +
        '<article class="card metric"><strong>' + completed + '</strong><span>Tasks completed</span></article>' +
        '<article class="card metric"><strong>' + completedCheckins + '</strong><span>Check-ins completed</span></article>' +
        '<article class="card metric"><strong>' + activeDays() + '</strong><span>Active days this week</span></article>' +
      '</div>' +
      card("Study time and accuracy",
        '<p>Saved focus time: ' + Math.floor(focusSeconds / 60) + ' min</p><p>Practice accuracy: ' +
        (data.attempts.length ? Math.round(100 * data.attempts.filter((a) => a.correct).length / data.attempts.length) + "%" : "Not enough practice yet") + '</p>') +
      card("Your weekly report", '<p>In the last seven days: ' + data.attempts.filter(a=>Date.parse(a.created_at)>=Date.now()-7*86400000).length + ' practice answers, ' + data.checkins.filter(c=>c.status==="completed"&&Date.parse(c.completed_at)>=Date.now()-7*86400000).length + ' completed check-ins, and ' + Math.floor((data.focus_sessions || []).filter(f=>Date.parse(f.completed_at)>=Date.now()-7*86400000).reduce((sum,f)=>sum+f.duration_seconds,0)/60) + ' saved focus minutes.</p><p class="small">Activity describes participation. It does not by itself establish learning gains.</p>') +
      card("Experimental academic risk", '<p class="small">Insufficient evidence for a validated personal risk estimate. OULAD benchmark inputs and your live app activity have not been validated as equivalent.</p><a href="/research.html">View the separate research experiments</a>') +
      card("Your knowledge map", '<p class="small">Labels summarize recorded practice. They are provisional and do not measure mastery.</p>' + (knowledge || empty("Add a topic in Learning to start your map."))) +
      card("Recent activity", history || empty("Practice, task completions and check-ins will appear here.")) +
      '<p class="small subtitle">Research-model experiments remain separate in the <a href="/research.html">research workspace</a>.</p>';
  } else {
    const nextTask = openTasks.slice().sort((a, b) => a.due_date.localeCompare(b.due_date))[0];
    content =
      '' +
      '<div class="metric-grid dashboard-metrics">' +
        '<article class="card metric"><strong>' + completed + '</strong><span>Tasks completed</span></article>' +
        '<article class="card metric"><strong>' + activeDays() + '</strong><span>Active days this week</span></article>' +
        '<article class="card metric"><strong>' + data.attempts.length + '</strong><span>Practice answers</span></article>' +
        '<article class="card metric"><strong>' + completedCheckins + '</strong><span>Completed check-ins</span></article>' +
      '</div>' +
      card("Your next step", (nextTask ? '<p class="next-task-title">' + esc(nextTask.title) + '</p><p class="small">' + esc(nextTask.reason) + '</p>' : '<p>Your plan is clear. Add a course or topic when you are ready.</p>') + button("Open planning", "dashboard-tab", 'data-value="planning"')) +
      card("Study activity", '<p>' + activeDays() + ' active study days in the last seven days. Keep your next session achievable.</p>' + button("See learning progress", "dashboard-tab", 'data-value="progress"'));
  }
  return '<section class="dashboard-page">' +
    tabMarkup([["overview", "Overview"], ["planning", "Planning"], ["progress", "Progress"], ["teacher", "Teacher"]], dashboardTab, "dashboard-tab") +
    '<div class="dashboard-content">' + content + '</div></section>';
}

function moreTileContent(label, description, glyph) {
  return '<span class="more-tile-copy"><strong>' + esc(label) + '</strong>' +
    '<span class="more-tile-description">' + esc(description) + '</span></span>' +
    '<span class="more-tile-icon" aria-hidden="true">' + icon(glyph) + '</span>';
}
function moreTile(label, description, glyph, route, tab = "", voice = false) {
  const attrs = 'data-route="' + route + '" data-tab="' + tab + '"' +
    (voice ? ' data-voice="true"' : '') + ' aria-label="' + esc(label + '. ' + description) + '"';
  return button(moreTileContent(label, description, glyph), "more-open", attrs, "more-tile");
}
function moreLinkTile(label, description, glyph, href) {
  return '<a class="more-tile more-tile-link" href="' + href + '" aria-label="' + esc(label + '. ' + description) + '">' +
    moreTileContent(label, description, glyph) + '</a>';
}
function moreSection(heading, description, items) {
  return '<section class="more-section"><div class="more-section-heading"><div><h2>' + esc(heading) +
    '</h2><p>' + esc(description) + '</p></div></div><div class="more-grid">' + items.join("") +
    '</div></section>';
}
root.addEventListener("keydown", event => {
  if (!event.target.matches('[role="tab"]')) return;
  const tabs = [...event.target.parentElement.children];
  const index = tabs.indexOf(event.target);
  const next = { ArrowRight:(index+1)%tabs.length, ArrowLeft:(index+tabs.length-1)%tabs.length, Home:0, End:tabs.length-1 }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  const target = tabs[next];
  target.click();
  const selected = target.isConnected ? target : [...root.querySelectorAll('[role="tab"][aria-selected="true"]')].find(
    tab => tab.dataset.action === target.dataset.action
  );
  selected?.focus({preventScroll:true});
  selected?.scrollIntoView?.({block:"nearest", inline:"nearest"});
});
function more() {
  return '<section class="page more-page"><div class="more-content" id="more-panel">' +
    moreSection("Study tools", "Shortcuts that aren’t in your main tabs.", [
      moreTile("Guided practice", "Work through a practice question", "graduation-cap", "chat", "guided"),
      moreTile("Focus & study plan", "Timer, tasks and reflections", "timer", "dashboard", "planning"),
      moreTile("Teacher support", "Share reports for feedback", "users", "dashboard", "teacher")
    ]) +
    moreSection("Help & research", "Get help or explore the project.", [
      moreLinkTile("Report a problem", "Open the project feedback page", "lifebuoy", "https://github.com/biswasitofficial-svg/Asikon/issues/new"),
      moreLinkTile("About Asikon", "Explore the project", "info", "/about"),
      moreLinkTile("Research workspace", "Open the research tools", "flask", "/research.html")
    ]) + '</div></section>';
}

function menuHistoryItems() {
  const sessions = [...(data?.conversation_sessions || [])]
    .sort((a, b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0));
  if (!sessions.length) return '<p class="chat-history-empty">Your conversations will appear here.</p>';
  return sessions.map(session => {
    const modeLabel = session.mode === "checkin" ? "Daily check-in" : session.mode === "guided" ? "Guided practice" : "AI Tutor";
    return '<button type="button" class="chat-history-item" data-action="open-session" data-id="' + esc(session.id) + '" data-mode="' + esc(session.mode || "tutor") + '" data-search="' + esc(String(session.title || "").toLocaleLowerCase()) + '" ' + (selectedSession === session.id ? 'aria-current="true"' : '') + '><span class="chat-history-title">' + esc(session.title || "New conversation") + '</span><span class="chat-history-meta">' + modeLabel + '</span></button>';
  }).join("");
}
function menuDialog() {
  const sessions = data?.conversation_sessions || [];
  const modes = [["tutor", "AI Tutor"], ["checkin", "Daily Check-in"], ["guided", "Guided Practice"]]
    .map(([value, label]) => button(label, "chat-mode", 'data-value="' + value + '" aria-pressed="' + (chatMode === value) + '"', "chat-sidebar-item")).join("");
  const options = sessions.filter(session => session.mode === chatMode)
    .map(session => '<option value="' + esc(session.id) + '">' + esc(session.title || "New conversation") + '</option>').join("");
  return '<dialog class="app-menu-dialog" id="asikon-menu" aria-labelledby="app-menu-title">' +
    '<section class="chat-drawer app-menu-panel">' +
      '<header class="chat-drawer-header"><div class="chat-drawer-brand"><strong id="app-menu-title"><img class="asikon-logo asikon-logo-transparent" src="/assets/asikon-header.png" width="30" height="24" alt="">Asikon</strong><span>Chat menu</span></div>' + button("×", "close-menu", 'aria-label="Close menu"', "chat-drawer-close") + '</header>' +
      '<div class="chat-drawer-scroll" id="chat-drawer-scroll" role="region" aria-label="Chat modes and conversation history" tabindex="0">' +
      '<div class="chat-drawer-modes"><p class="chat-drawer-section-label">Chat modes</p>' + modes + '</div>' +
      '<section class="chat-history" aria-label="Recent conversations"><div class="chat-history-heading"><strong>Chats</strong><span id="app-menu-chat-count">' + sessions.length + (sessions.length === 1 ? ' conversation' : ' conversations') + '</span></div>' +
        '<div class="chat-history-list app-menu-history-list">' + menuHistoryItems() + '</div>' +
        '<label class="sr-only" for="session-select">Saved conversations</label><select id="session-select" data-change="session" aria-label="Saved conversations" class="sr-only"><option value="">New conversation</option>' + options + '</select>' +
      '</section></div>' +
      '<footer class="chat-drawer-footer">' +
        button(chatIcon("plus") + '<span>New</span>', "new-session", 'aria-label="Start a new chat"', "chat-drawer-new") +
        '<div class="chat-drawer-tools">' +
          button(chatIcon("search"), "menu-search", 'aria-label="Search"', "chat-drawer-tool") +
          button(chatIcon("settings"), "menu-settings", 'aria-label="Open settings"', "chat-drawer-tool") +
        '</div>' +
      '</footer>' +
    '</section></dialog>';
}
function setChatMenuExpanded(expanded) {
  document.querySelectorAll('.simple-chat-header [data-action="chat-menu"]').forEach(node => node.setAttribute("aria-expanded", String(expanded)));
}
function openMenu() {
  menuReturnRoute = routeName(location.hash);
  const dialog = document.getElementById("asikon-menu");
  if (!dialog) return;
  if (!dialog.open) dialog.showModal();
  setChatMenuExpanded(true);
  if (["chat", "search"].includes(data?._route)) return;
  const owner = user?.id;
  routeCache.get("chat", detailLimit).then(next => {
    if (user?.id !== owner || !document.getElementById("asikon-menu")?.open) return;
    data = { ...data, conversation_sessions: next.conversation_sessions || [] };
    const list = document.querySelector(".app-menu-history-list");
    if (list) list.innerHTML = menuHistoryItems();
    const count = document.getElementById("app-menu-chat-count");
    if (count) {
      const total = (data.conversation_sessions || []).length;
      count.textContent = total + (total === 1 ? " conversation" : " conversations");
    }
    const select = document.getElementById("session-select");
    if (select) select.innerHTML = '<option value="">New conversation</option>' + (data.conversation_sessions || []).filter(session => session.mode === chatMode).map(session => '<option value="' + esc(session.id) + '">' + esc(session.title || "New conversation") + '</option>').join("");
  }).catch(() => {});
}
function recentSearchKey() { return "asikon.search.recent." + (user?.id || "guest"); }
function recentSearches() {
  try {
    const value = JSON.parse(localStorage.getItem(recentSearchKey()) || "[]");
    return Array.isArray(value) ? value.filter(item => typeof item === "string").slice(0, 8) : [];
  } catch { return []; }
}
function saveRecentSearch(value) {
  const query = String(value || "").trim().slice(0, 120);
  if (!query) return;
  const next = [query, ...recentSearches().filter(item => item.toLocaleLowerCase() !== query.toLocaleLowerCase())].slice(0, 8);
  try { localStorage.setItem(recentSearchKey(), JSON.stringify(next)); } catch {}
}
function searchMatches(query) {
  const q = String(query || "").trim().toLocaleLowerCase();
  if (!q) return [];
  const results = [];
  const add = (kind, id, titleText, detail, mode = "") => {
    if (results.length >= 30 || (!String(titleText || "").toLocaleLowerCase().includes(q) && !String(detail || "").toLocaleLowerCase().includes(q))) return;
    results.push({ kind, id: String(id || ""), title: String(titleText || "Untitled"), detail: String(detail || ""), mode });
  };
  (data.resources || []).forEach(item => add("resource", item.id, item.title || item.file_name, item.description || item.file_name));
  (data.saved_resources || []).forEach(item => add("saved", item.resource_key, item.title, item.source_url));
  (data.courses || []).forEach(item => add("course", item.id, item.title, "Course"));
  (data.topics || []).forEach(item => {
    const course = (data.courses || []).find(course => course.id === item.course_id);
    add("topic", item.id, item.title, course?.title || "Learning topic");
  });
  (data.tasks || []).forEach(item => add("task", item.id, item.title, item.due_date ? "Due " + item.due_date : "Study task"));
  (data.notes || []).forEach(item => add("note", item.id, (item.content || "Study note").slice(0, 90), "Study note"));
  (data.conversation_sessions || []).forEach(item => add("session", item.id, item.title || "New conversation", item.mode === "checkin" ? "Daily check-in" : item.mode === "guided" ? "Guided practice" : "AI Tutor", item.mode || "tutor"));
  return results;
}
function searchContentMarkup(query = "") {
  const q = String(query || "").trim();
  if (q) {
    const results = searchMatches(q);
    return '<section class="search-section"><div class="search-section-heading"><h2>Search results</h2><span>' + results.length + '</span></div>' +
      (results.length ? '<div class="search-result-list">' + results.map(item => {
        const content = '<span class="search-result-icon">' + icon(item.kind === "resource" || item.kind === "saved" ? "file-text" : item.kind === "session" ? "chat-centered-text" : item.kind === "task" ? "alarm" : "notebook") + '</span><span class="search-result-copy"><strong>' + esc(item.title) + '</strong><small>' + esc(item.detail) + '</small></span><span class="search-result-arrow">›</span>';
        if (item.kind === "resource") return button(content, "open-library-file", 'data-id="' + esc(item.id) + '"', "search-result-row");
        if (item.kind === "saved") {
          const saved = (data.saved_resources || []).find(row => row.resource_key === item.id);
          const url = /^https:\/\//i.test(saved?.source_url || "") ? saved.source_url : "#";
          return '<a class="search-result-row" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + content + '</a>';
        }
        return button(content, "open-search-result", 'data-kind="' + esc(item.kind) + '" data-id="' + esc(item.id) + '" data-mode="' + esc(item.mode) + '"', "search-result-row");
      }).join("") + '</div>' : '<p class="search-empty">No matching Asikon records.</p>') + '</section>';
  }
  const recent = recentSearches();
  const resources = [...(data.resources || [])].sort((a, b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0)).slice(0, 8);
  const saved = [...(data.saved_resources || [])].slice(0, Math.max(0, 8 - resources.length));
  return '<section class="search-section"><h2>Recent searches</h2>' +
    (recent.length ? '<div class="recent-search-list">' + recent.map(term => button('<span class="recent-search-clock">↺</span><span>' + esc(term) + '</span>', "use-search", 'data-query="' + esc(term) + '"', "recent-search-item")).join("") + '</div>' : '<p class="search-empty">Your recent searches will appear here.</p>') +
    '</section><section class="search-section"><h2>Recent files</h2>' +
    ((resources.length || saved.length) ? '<div class="search-result-list">' +
      resources.map(item => button('<span class="search-result-icon">' + icon("file-text") + '</span><span class="search-result-copy"><strong>' + esc(item.title || item.file_name || "Study file") + '</strong><small>' + esc(item.description || item.file_name || "Private document") + '</small></span><span class="search-result-arrow">›</span>', "open-library-file", 'data-id="' + esc(item.id) + '"', "search-result-row")).join("") +
      saved.map(item => '<a class="search-result-row" href="' + esc(/^https:\/\//i.test(item.source_url || "") ? item.source_url : "#") + '" target="_blank" rel="noopener noreferrer"><span class="search-result-icon">' + icon("notebook") + '</span><span class="search-result-copy"><strong>' + esc(item.title || "Saved resource") + '</strong><small>' + esc(item.source_url || "Saved learning resource") + '</small></span><span class="search-result-arrow">↗</span></a>').join("") +
    '</div>' : '<p class="search-empty">Your uploaded study files will appear here.</p>') +
    '</section>';
}
function search() {
  return '<section class="page search-page">' +
    '<header class="search-page-heading"><h1>Recent searches</h1></header>' +
    '<div class="search-content" id="search-content">' + searchContentMarkup(searchQuery) + '</div>' +
    '<footer class="search-footer"><label class="search-input-shell" for="global-search-input"><span>' + chatIcon("search") + '</span><input id="global-search-input" type="search" value="' + esc(searchQuery) + '" placeholder="Search" autocomplete="off" enterkeyhint="search"></label>' +
    button("×", "close-search", 'aria-label="Close search"', "search-close-button") + '</footer>' +
    '</section>';
}
function settingsRow(label, description, glyph, target, action = "settings-open") {
  return button('<span class="settings-row-icon">' + icon(glyph) + '</span><span class="settings-row-copy"><strong>' + esc(label) + '</strong><small>' + esc(description) + '</small></span><span class="settings-row-arrow">›</span>', action, 'data-target="' + esc(target) + '" data-settings-item="true" data-search="' + esc((label + " " + description).toLocaleLowerCase()) + '" aria-label="' + esc(label + ". " + description) + '"', "settings-row");
}
function reducedMotionPreference() {
  const saved = user ? localStorage.getItem("asikon-motion:" + user.id) : null;
  return saved === "reduce" || (saved === null && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches));
}
async function loadSecurityFactors() {
  securityLoading = true;
  securityLoadError = "";
  try {
    const result = checked(await client.auth.mfa.listFactors());
    securityFactors = [...(result.totp || []), ...(result.phone || [])];
  } catch (error) {
    securityLoadError = error?.message || "Security methods could not be loaded.";
  } finally {
    securityLoading = false;
  }
}
async function gateMfaSession(session) {
  if (!session?.access_token) return false;
  const assurance = checked(await client.auth.mfa.getAuthenticatorAssuranceLevel());
  if (assurance.nextLevel !== "aal2" || assurance.currentLevel === "aal2") return false;
  const factors = checked(await client.auth.mfa.listFactors());
  const factor = (factors.totp || []).find(item => item.status === "verified");
  if (!factor) {
    try { await client.auth.signOut({ scope: "local" }); } catch {}
    throw new Error("This account requires two-step verification, but no verified authenticator is available. Contact support before continuing.");
  }
  const challenge = checked(await client.auth.mfa.challenge({ factorId: factor.id }));
  pendingLoginMfa = { factorId: factor.id, challengeId: challenge.id };
  authSignInFlow = true;
  authMode = "mfa";
  user = null;
  data = null;
  render();
  return true;
}
function securitySettings() {
  const verified = securityFactors.filter(factor => factor.status === "verified");
  const confirmed = Boolean(user.email_confirmed_at || user.confirmed_at);
  const pending = pendingMfaEnrollment;
  const removal = pendingMfaRemoval;
  const qr = pending?.qrCode && /^data:image\/(svg\+xml|png);/i.test(pending.qrCode)
    ? '<img class="security-qr" src="' + esc(pending.qrCode) + '" alt="Authenticator setup QR code">'
    : "";
  const factorMarkup = verified.length
    ? '<div class="security-factor-list">' + verified.map(factor => '<article class="security-factor"><span class="security-factor-icon">' + icon("shield-check") + '</span><span class="security-factor-copy"><strong>' + esc(factor.friendly_name || "Authenticator app") + '</strong><small>Authenticator · Verified</small></span>' + button("Remove", "security-remove-factor", 'data-id="' + esc(factor.id) + '" data-name="' + esc(factor.friendly_name || "Authenticator") + '"', "quiet") + '</article>').join("") + '</div>'
    : '<div class="security-status-row"><span class="security-status-dot is-muted"></span><span><strong>Two-step verification is off</strong><small>Add an authenticator app for an extra sign-in check.</small></span></div>';
  const mfaSetup = pending
    ? '<div class="security-setup-card"><p class="eyebrow">CONNECT AUTHENTICATOR</p><h3>Scan this QR code</h3><p class="small">Open Google Authenticator, Microsoft Authenticator, 1Password or another TOTP app. Scan the code, then enter the 6-digit code it generates.</p>' + qr + '<div class="security-secret"><span><small>Setup key</small><code>' + esc(pending.secret || "Not provided") + '</code></span>' + button("Copy key", "security-copy-secret", 'data-secret="' + esc(pending.secret || "") + '"', "quiet") + '</div>' + (pending.uri ? '<details><summary>Manual setup</summary><p class="small preserve">' + esc(pending.uri) + '</p></details>' : "") + '<form class="stack" data-form="mfa-enroll">' + field("6-digit authenticator code", "code", "", "text", 'required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code"') + '<button class="primary">Verify and enable</button>' + button("Cancel setup", "security-cancel-enroll", "", "quiet") + '</form><p class="security-warning">Keep a backup authenticator on a separate device. Asikon does not issue recovery codes for this TOTP setup.</p></div>'
    : '<div class="security-mfa-summary">' + factorMarkup + (securityLoadError ? '<p class="security-error">' + esc(securityLoadError) + '</p>' : "") + (securityLoading ? '<p class="small">Checking security methods…</p>' : "") + (verified.length < 10 ? button(verified.length ? "Add another authenticator" : "Enable authenticator", "security-enroll", "", "primary") : '<p class="small">You have reached the authenticator limit.</p>') + '</div>';
  const removeChallenge = removal
    ? '<div class="security-setup-card"><p class="eyebrow">CONFIRM REMOVAL</p><h3>Verify your authenticator</h3><p class="small">Enter a current code from ' + esc(removal.name || "your authenticator") + ' to remove it from this account.</p><form class="stack" data-form="mfa-remove">' + field("6-digit authenticator code", "code", "", "text", 'required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code"') + '<button class="danger">Verify and remove</button>' + button("Cancel", "security-cancel-removal", "", "quiet") + '</form></div>'
    : "";
  return '<section class="page settings-page settings-security-page">' +
    '<header class="settings-topbar">' + button(chatIcon("back"), "settings-back", 'aria-label="Back to settings"', "settings-round-button") + '<h1>Account security</h1>' + button("↻", "security-refresh", 'aria-label="Refresh security status"', "settings-round-button") + '</header>' +
    '<article class="security-account-card"><span class="security-account-icon">' + icon("user-circle") + '</span><div><p class="eyebrow">SIGNED-IN ACCOUNT</p><strong>' + esc(user.email || "Account") + '</strong><small>' + (confirmed ? "Email verified" : "Email verification pending") + '</small></div><span class="security-account-badge ' + (confirmed ? "is-secure" : "is-pending") + '">' + (confirmed ? "Verified" : "Pending") + '</span></article>' +
    '<section class="settings-security-section"><div class="settings-security-heading"><div><p class="eyebrow">TWO-STEP VERIFICATION</p><h2>Authenticator app</h2><p>Require a time-based code after your password when signing in.</p></div><span class="security-pill ' + (verified.length ? "is-secure" : "is-muted") + '">' + (verified.length ? "Enabled" : "Off") + '</span></div>' + mfaSetup + removeChallenge + '</section>' +
    '<details class="settings-security-section security-disclosure" data-security-disclosure="security-email"><summary class="settings-row"><span class="settings-row-copy"><strong>Change email address</strong></span><span class="settings-row-arrow">›</span></summary><div class="settings-security-heading"><div><p class="eyebrow">SIGN-IN DETAILS</p><p>A confirmation email will be sent before the new address becomes active.</p></div></div><form class="security-form" data-form="security-email">' + field("New email address", "email", "", "email", 'required maxlength="254" autocomplete="email"') + '<button class="quiet">Request email change</button></form></details>' +
    '<details class="settings-security-section security-disclosure" data-security-disclosure="security-password"><summary class="settings-row"><span class="settings-row-copy"><strong>Change password</strong></span><span class="settings-row-arrow">›</span></summary><div class="settings-security-heading"><div><p class="eyebrow">PASSWORD</p><p>Use a unique password of at least 10 characters. A current password may be required by your account policy.</p></div></div><form class="security-form" data-form="security-password">' + field("Current password (if required)", "current_password", "", "password", 'autocomplete="current-password"') + field("New password", "password", "", "password", 'required minlength="10" maxlength="128" autocomplete="new-password"') + field("Confirm new password", "confirm_password", "", "password", 'required minlength="10" maxlength="128" autocomplete="new-password"') + '<button class="primary">Update password</button></form></details>' +
    '<details class="settings-security-section security-disclosure" data-security-disclosure="security-sessions"><summary class="settings-row"><span class="settings-row-copy"><strong>Other signed-in sessions</strong></span><span class="settings-row-arrow">›</span></summary><div class="settings-security-heading"><div><p class="eyebrow">ACTIVE ACCESS</p><p>Keep this device signed in and revoke other browser or device sessions.</p></div></div>' + button("Sign out other sessions", "security-signout-others", "", "quiet") + '<p class="small">Asikon does not display a device list from the current sign-in provider. This action revokes other sessions without signing out this one.</p></details>' +
    '<section class="settings-security-section security-account-meta"><p><strong>Account created</strong><span>' + (user.created_at ? dateLabel(user.created_at) : "Not available") + '</span></p><p><strong>Last sign-in</strong><span>' + (user.last_sign_in_at ? dateLabel(user.last_sign_in_at) : "Not available") + '</span></p></section>' +
    '<p class="security-footer-note">Security is provided by Supabase Auth. Email changes require confirmation. Enabling an authenticator can sign out your other sessions.</p>' +
    '</section>';
}
const settingsEditors = {
  personal:"Personal details", photo:"Profile picture", cover:"Cover photo", links:"Social links",
  call:"Daily call", data:"Your data & account", usage:"Chat usage"
};
function settingsEditor(key) {
  const content = key === "usage"
    ? '<div class="chat-usage-card"><div id="settings-chat-usage">'+chatUsageDetails()+'</div>' +
      button("Refresh usage","retry-ai-status",'aria-label="Refresh chat usage"',"quiet")+'</div>'
    : settingsPersonalControls(key);
  return '<section class="page settings-page settings-editor-page"><header class="settings-topbar">' +
    button(chatIcon("back"),"settings-back",'aria-label="Back to settings"',"settings-round-button") +
    '<h1 tabindex="-1">'+esc(settingsEditors[key])+'</h1><span></span></header>' +
    '<div class="settings-editor-content">'+content+'</div></section>';
}
function settingsGroup(label, rows) {
  return '<section class="settings-group" data-settings-group aria-label="'+esc(label)+'"><div class="settings-list">' + rows.join("") + '</div></section>';
}
function settingsAccount() {
  const p=data.profile;
  return '<section class="page settings-page settings-reference-page settings-account-page">' +
    '<header class="settings-topbar">'+button(chatIcon("back"),"settings-back",'aria-label="Back to settings"',"settings-round-button")+
    '<h1 class="sr-only" tabindex="-1">Account</h1><span aria-hidden="true"></span></header>'+
    '<div class="settings-account-identity"><div class="settings-avatar-edit">'+profileAvatarMarkup(p,"settings-account-photo")+
    button(icon("pencil-simple"),"settings-open",'data-target="photo" aria-label="Edit profile picture"',"settings-photo-edit")+'</div>'+
    '<strong>'+esc(p.name || "Account")+'</strong></div>'+
    settingsGroup("Account details",[
      '<div class="settings-row settings-account-email"><span class="settings-row-icon">'+icon("user-circle")+
      '</span><span class="settings-row-copy"><strong>Email</strong><small>'+esc(user.email || "Not available")+'</small></span></div>',
      settingsRow("Personal details","Full name, institution and study routine","pencil-simple","personal"),
      settingsRow("Profile picture","Upload or remove your photo","user-circle","photo"),
      settingsRow("Cover photo","Upload or remove your cover image","file-text","cover"),
      settingsRow("Social links","Manage the links shown on your profile","paper-plane-tilt","links"),
      settingsRow("View profile","See your Asikon learning profile","user-circle","profile")
    ])+
    settingsGroup("Sign out",[
      button('<span class="settings-row-icon">'+icon("sign-out")+'</span><span class="settings-row-copy"><strong>Sign out</strong></span>',"signout",'aria-label="Sign out"',"settings-row settings-signout-row")
    ])+'</section>';
}
function settings() {
  if (settingsView === "security") return securitySettings();
  if (settingsView === "account") return settingsAccount();
  if (Object.hasOwn(settingsEditors, settingsView)) return settingsEditor(settingsView);
  const p = data.profile;
  const initials = String(p.name || "").trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "A";
  const motion = reducedMotionPreference();
  return '<section class="page settings-page settings-reference-page settings-hub-page">' +
    '<header class="settings-topbar">' + button(chatIcon("back"), "close-settings", 'aria-label="Back"', "settings-round-button") + '<h1 tabindex="-1">Settings</h1>' + button(chatIcon("info"), "settings-info", 'aria-label="About Asikon"', "settings-round-button") + '</header>' +
    settingsGroup("Account", [
      '<button type="button" class="settings-row settings-account-row" data-action="settings-open" data-target="account" data-settings-item="true" data-search="account profile personal details name institution email picture avatar cover photo social links"><span class="settings-account-avatar" aria-hidden="true">'+esc(initials)+'</span><span class="settings-row-copy"><strong>Account</strong></span><span class="settings-account-value">'+esc(p.name || "")+'</span><span class="settings-row-arrow" aria-hidden="true">›</span></button>',
      settingsRow("Account security", "Email, password, authenticator and signed-in sessions", "shield-check", "security")
    ]) +
    settingsGroup("Preferences and activity", [
      settingsRow("Chat usage", "Allowance, daily limit and reset time", "chart-bar", "usage"),
      settingsRow("Study reminders", p.reminder_enabled ? "Daily in-app reminders are enabled" : "Daily in-app reminders are paused", "bell", "personal"),
      settingsRow("Daily call", "Check-in voice, language and time", "phone", "call"),
      settingsRow("Voice invitations", "Manage optional voice check-in invitations", "microphone", "personal"),
      '<label class="settings-preference-row" data-settings-item="true" data-search="accessibility reduce motion animations"><span class="settings-row-icon">'+icon("sparkles")+'</span><span class="settings-preference-copy"><strong>Reduce motion</strong><small>Limit interface animations on this device.</small></span><input type="checkbox" data-change="settings-motion" ' + (motion ? "checked" : "") + ' aria-label="Reduce motion"></label>'
    ]) +
    settingsGroup("Privacy, records and help", [
      settingsRow("Research privacy", "Review or change optional research contact preferences and consent", "shield-check", "personal"),
      settingsRow("Your data & account", "Export or delete learning records and sign out", "file-text", "data"),
      settingsRow("Backup & restore", "Open an older Asikon browser backup", "database", "data"),
      settingsRow("Report a problem", "Open the Asikon project feedback page", "lifebuoy", "support")
    ]) +
    '<footer class="settings-search-footer"><label class="settings-search-shell" for="settings-search"><span>' + chatIcon("search") + '</span><input id="settings-search" type="search" value="' + esc(settingsQuery) + '" placeholder="Search settings" autocomplete="off"></label></footer>' +
    '<p class="settings-search-empty" hidden>No matching settings.</p>' +
    '</section>';
}
function backToSettings() {
  settingsView=settingsReturnView;
  settingsReturnView="home";settingsQuery="";securityLoadError="";
  render();window.scrollTo(0,0);
  root.querySelector(".settings-topbar h1")?.focus({preventScroll:true});
}

function profileActivityEntries() {
  const labels = {
    practice: ["Practice completed", "A practice answer was saved.", "notebook"],
    checkin: ["Daily check-in completed", "Your reflection and next step were saved.", "check-circle"],
    task_completed: ["Task completed", "You completed a planned learning task.", "check-circle"],
  };
  const events = (data.activity_events || [])
    .filter((event) => event.kind !== "legacy_import")
    .map((event) => {
      const item = labels[event.kind] || ["Learning activity", "Saved to your account.", "chart-line"];
      return { title: item[0], detail: item[1], icon: item[2], created_at: event.created_at };
    });
  const focus = (data.focus_sessions || []).map((session) => ({
    title: "Focus session saved",
    detail: Math.max(1, Math.round((session.duration_seconds || 0) / 60)) + " minutes of focused study.",
    icon: "alarm",
    created_at: session.completed_at || session.created_at || session.started_at,
  }));
  return [...events, ...focus]
    .filter((item) => item.created_at)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}
function profileActivityMarkup(items) {
  if (!items.length) return empty("No activity yet.");
  return '<div class="profile-activity-list">' + items.map((item) =>
    '<article class="profile-activity-item"><span class="profile-activity-icon">' + icon(item.icon) + '</span><div class="profile-activity-copy"><strong>' + esc(item.title) + '</strong><p>' + esc(item.detail) + '</p><time>' + dateLabel(item.created_at) + '</time></div></article>'
  ).join("") + '</div>';
}
function profileInfoRow(label, value) {
  return '<div class="profile-info-row"><span>' + esc(label) + '</span><strong>' + esc(value || "Not added yet") + '</strong></div>';
}
function profileAvatarMarkup(profile, sizeClass = "profile-avatar-large") {
  const initials = String(profile?.name || "Asikon").trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "A";
  const image = profile?.avatar_url
    ? '<img class="profile-avatar-image" src="' + esc(profile.avatar_url) + '" alt="" draggable="false" decoding="async">'
    : "";
  return '<div class="profile-avatar ' + sizeClass + '" role="img" aria-label="Profile picture for ' + esc(profile?.name || "student") + '"><span class="profile-avatar-fallback">' + esc(initials) + '</span>' + image + '</div>';
}
function settingsPersonalControls(section) {
  const p = data.profile;
  const imported = data.activity_events.some((event) => event.source_key === "legacy-import-v1");
  const study = studyState(localStorage, user.id);
  const photoCard = '<section class="card profile-photo-card" data-settings-item data-search="profile picture photo avatar upload remove"><div class="profile-photo-preview">' + profileAvatarMarkup(p, "profile-avatar-settings") + '</div><div class="profile-photo-copy"><p class="eyebrow">ACCOUNT PHOTO</p><h3>Profile picture</h3><p>Choose a clear JPG or PNG image. Maximum 2 MB. Your photo stays private to your account.</p><div class="profile-photo-actions"><label class="profile-photo-upload"><span>' + (p.avatar_path ? "Change photo" : "Upload photo") + '</span><input type="file" data-change="profile-avatar" accept="image/jpeg,image/png" aria-label="Upload profile picture"></label>' + (p.avatar_path ? button("Remove photo", "remove-profile-avatar", "", "quiet") : "") + '</div></div></section>';
  const coverCard = '<section class="card stack" data-settings-item data-search="cover photo upload"><h3>Cover photo</h3>' +
    (p.cover_url ? '<img class="settings-cover-preview" src="' + esc(p.cover_url) + '" alt="Current cover">' : '') +
    '<label>Upload cover photo<input type="file" data-change="profile-cover" accept="image/jpeg,image/png"></label>' +
    '<p class="small">JPG or PNG, up to 2 MB.</p>' +
    (p.cover_path ? button("Remove cover", "remove-profile-cover") : '') + '</section>';
  const socialCard = '<form class="card stack" data-settings-item data-search="social links instagram tiktok youtube pinterest email" data-form="profile-links"><h3>Social links</h3>' +
    profileAccounts.map(([key,label]) => field(label, key, p.social_links?.[key] || "", key === "email" ? "email" : "url", 'maxlength="700"')).join("") +
    '<button class="primary">Save social links</button></form>';
  if (section === "call") return '<section class="card stack">'+pilotSettings(user.id)+'</section>';
  if (section === "photo") return photoCard;
  if (section === "cover") return coverCard;
  if (section === "links") return socialCard;
  if (section === "personal") return '<form id="profile-personal-form" class="card stack profile-form" data-settings-item data-search="personal details full name institution department programme semester study routine daily minutes timezone check-in reminders voice invitation research consent" data-form="profile"><div class="section-head"><div><p class="eyebrow">Personal details</p><h2>Personal details</h2></div><span class="tag">Private to your account</span></div>' +
    '<div class="form-grid">' + field("Full name", "name", p.name, "text", 'required maxlength="80" autocomplete="name"') +
    ["institution", "department", "programme", "semester"].map((key) => field(key[0].toUpperCase() + key.slice(1), key, p[key], "text", 'maxlength="120"')).join("") + '</div>' +
    '<div class="form-divider"></div><div><p class="eyebrow">Study routine</p><h2>Study routine</h2></div>' +
    '<div class="form-grid">' + field("Daily study minutes", "daily_minutes", p.daily_minutes, "number", 'required min="10" max="180"') +
    field("Timezone", "timezone", p.timezone, "text", "required") + field("Check-in time", "checkin_time", p.checkin_time.slice(0, 5), "time", "required") + '</div>' +
    '<label class="check-label"><input name="reminder_enabled" type="checkbox" ' + (p.reminder_enabled ? "checked" : "") + '> Show in-app reminders</label>' +
    '<p class="small">Reminders appear while the app is open. Snooze pauses them for 30 minutes on this device.</p>' +
    '<label class="check-label"><input name="voice_invitations" type="checkbox" ' + (data.call_preferences?.[0]?.enabled ? "checked" : "") + '> Allow optional voice check-in invitations</label>' +
    '<label class="check-label"><input name="research_consent" type="checkbox" ' + (p.research_consent ? "checked" : "") + '> Contact me about research participation</label>' +
    '<p class="small settings-member-since">Member since · ' + esc(p.created_at || p.consent_at ? dateLabel(p.created_at || p.consent_at) : "Not available") + '</p>' +
    '<button class="primary">Save profile changes</button></form>';
  if (section === "data") return '<article id="profile-account-controls" class="card stack account-card" data-settings-item data-search="account controls export delete backup restore old data sign out import previous records privacy"> <div><p class="eyebrow">ACCOUNT CONTROLS</p><h2>Your data & account</h2></div>' +
    '<p>Profile, tasks, practice and conversations are saved to your account. AI questions go to the configured AI provider.</p>' +
    '<p class="small">App data consent · ' + dateLabel(p.consent_at) + '</p>' +
    button("Export my records", "export", "", "quiet") +
    (!imported && legacyNotes().length ? button("Import previous demo records as notes", "import", "", "quiet") : "") +
    '<details><summary>Open an old Asikon backup</summary><p class="small">View old records in this browser without replacing your current account. You can choose to copy older activity into Learning as notes.</p>' +
    '<label>Old Asikon backup (.json)<input type="file" data-change="restore-demo" accept=".json,application/json"></label>' +
    (browserDemoBackup(localStorage) ? button("Open this browser’s old records", "read-demo", "", "quiet") : "") +
    (study.archive ? '<p>' + study.archive.tasks.length + ' tasks · ' + study.archive.attempts.length + ' practice answers · ' + study.archive.sessions.length + ' focus sessions · ' + study.archive.reflections.length + ' reflections</p><p class="small">Use Export my records to download this archive with your current records.</p>' +
      '<details><summary>View old activity</summary><ul>' + demoNotes(study.archive).map((note) => '<li class="preserve">' + esc(note) + '</li>').join("") + '</ul></details>' +
      (!imported && demoNotes(study.archive).length ? button("Copy old activity to Learning notes", "copy-demo", "", "quiet") : "") : "") + '</details>' +
    button("Sign out", "signout", "", "quiet") +
    '<details class="danger-zone"><summary>Delete Asikon data</summary><p>This permanently deletes your Asikon learning records. Your shared login account and other apps’ records remain available.</p><form class="stack" data-form="delete">' +
    field("Type DELETE to confirm", "confirmation", "", "text", 'required pattern="DELETE"') +
    '<button class="danger">Delete Asikon records</button></form></details></article>' +
    '';
  return '';
}
function profileResultEntries() {
  return [...(data.attempts || [])].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}
function profileResultMarkup(items, limit = 4) {
  if (!items.length) return empty("Your saved practice results will appear here after you complete practice.");
  return '<div class="profile-result-list">' + items.slice(0, limit).map((attempt) => {
    const topic = (data.topics || []).find((item) => item.id === attempt.topic_id);
    const question = (data.practice_questions || []).find((item) => item.id === attempt.question_id);
    const correct = attempt.correct === true;
    return '<article class="profile-result-item"><span class="profile-result-mark ' + (correct ? 'is-correct' : 'needs-review') + '">' + icon(correct ? "check-circle" : "arrow-counter-clockwise") + '</span><div class="profile-result-copy"><strong>' + esc(topic?.title || "Practice result") + '</strong><p>' + esc(question?.prompt || "Saved practice answer") + '</p><small>Your answer: ' + esc(attempt.answer || "Not recorded") + '</small><time>' + (attempt.created_at ? dateLabel(attempt.created_at) : "") + '</time></div><span class="profile-result-status ' + (correct ? 'is-correct' : 'needs-review') + '">' + (correct ? "Correct" : "Review") + '</span></article>';
  }).join("") + '</div>';
}
function profileUpcomingTasks(limit = 4) {
  const today = localDate(data.profile.timezone);
  const upcoming = [...(data.tasks || [])]
    .filter((task) => task.status !== "completed")
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .slice(0, limit);
  if (!upcoming.length) return empty("Your upcoming learning tasks will appear here when you create a study plan.");
  return '<div class="profile-upcoming-list">' + upcoming.map((task) => {
    const overdue = task.due_date < today;
    return '<div class="profile-upcoming-row"><div><strong>' + esc(task.title) + '</strong><p>' + esc(task.due_date) + ' · ' + (task.minutes || 0) + ' min</p></div><span class="tag ' + (overdue ? "profile-overdue" : "") + '">' + (overdue ? "Overdue" : task.status === "started" ? "In progress" : "Upcoming") + '</span></div>';
  }).join("") + '</div>';
}
function profileOverview() {
  const p = data.profile;
  const attempts = profileResultEntries();
  const completed = (data.tasks || []).filter((task) => task.status === "completed").length;
  const totalTasks = (data.tasks || []).length;
  const completedCheckins = (data.checkins || []).filter((checkin) => checkin.status === "completed").length;
  const accuracy = attempts.length ? Math.round(100 * attempts.filter((attempt) => attempt.correct === true).length / attempts.length) : null;
  const progress = totalTasks ? Math.round(100 * completed / totalTasks) : 0;
  const recent = profileActivityEntries().slice(0, 4);
  const today = localDate(p.timezone);
  const daily = attempts.filter(a=>typeof a.correct === 'boolean' && localDate(p.timezone,new Date(a.created_at))===today);
  const growth = knowledgeGrowth(attempts);
  const risk = earlyRiskSignal(p.support_checkin);
  const change = growth ? (growth.change > 0 ? "+" : "") + growth.change + " pp" : "—";
  const checkin = p.support_checkin || {};
  const scores = [
    [change, "Knowledge growth", growth?.accuracy ?? 0,
      growth ? growth.count + " repeated questions · " + growth.accuracy + "% recent accuracy" :
        "Repeat at least 3 questions across two weekly windows."],
    [risk === null ? "—" : risk + "/100", "Early risk signal", risk ?? 0,
      risk === null ? "Add a weekly check-in to see your support signal." : "Weekly self-report · Higher means more support may help."],
  ];
  return '<div class="profile-content">' +
    '<p class="small">Today’s checked answers · '+daily.filter(a=>a.correct).length+' correct of '+daily.length+'</p>' +
    '<div class="profile-study-rings profile-learning-rings">' + scores.map(([value, label, percent, note]) =>
      '<div class="profile-ring-item"><div class="profile-ring" style="--percent:' + percent +
      '%"><strong>' + value + '</strong></div><strong>' + label + '</strong><small>' + note + '</small></div>'
    ).join("") + '</div>' +
    '<details class="card profile-panel profile-risk-checkin"><summary>' + (risk === null ? "Add weekly check-in" : "Update weekly check-in") + '</summary>' +
    '<form class="stack" data-form="profile-support-checkin"><p>Think about the last seven days. This experimental score helps identify when you may benefit from study support.</p>' +
    field("Planned study days", "expected", checkin.expected ?? "", "number", 'min="0" max="7" required') +
    field("Missed planned days", "missed", checkin.missed ?? "", "number", 'min="0" max="7" required') +
    field("Difficulty (1 easy, 5 very difficult)", "difficulty", checkin.difficulty ?? "", "number", 'min="1" max="5" required') +
    field("Confidence (1 low, 5 high)", "confidence", checkin.confidence ?? "", "number", 'min="1" max="5" required') +
    '<button class="primary">Save check-in</button></form></details>' +
    '<div class="profile-overview-grid">' +
      '<article class="card profile-panel"><div class="profile-section-head"><div><p class="eyebrow">NEXT STEPS</p><h2>Upcoming learning</h2></div><span class="tag">' + (data.tasks || []).filter((task) => task.status !== "completed").length + ' open</span></div>' + profileUpcomingTasks(4) + '<div class="profile-reminder"><span class="profile-reminder-icon">' + icon("alarm") + '</span><div><strong>' + (p.reminder_enabled ? "Daily check-in · " + esc(p.checkin_time.slice(0, 5)) : "Daily check-in reminder paused") + '</strong><p>' + esc(p.timezone) + ' · ' + p.daily_minutes + ' min daily goal</p></div></div></article>' +
      '<article class="card profile-panel profile-progress-panel"><div class="profile-section-head"><div><p class="eyebrow">YOUR PROGRESS</p><h2>Learning progress</h2></div><span class="tag">' + progress + '%</span></div><div class="profile-progress-track"><span style="width:' + progress + '%"></span></div><p class="profile-progress-caption">' + completed + ' of ' + totalTasks + ' planned tasks completed</p><div class="profile-progress-facts"><div><strong>' + (accuracy === null ? "—" : accuracy + "%") + '</strong><span>Practice accuracy</span></div><div><strong>' + completedCheckins + '</strong><span>Check-ins completed</span></div></div></article>' +
    '</div>' +
    '<div class="profile-overview-grid">' +
      '<article class="card profile-panel"><div class="profile-section-head"><div><p class="eyebrow">YOUR RECENT SCORES</p><h2>Practice results</h2></div>' + button("View all", "profile-tab", 'data-value="results"', "quiet") + '</div>' + profileResultMarkup(attempts, 4) + '</article>' +
      '<article class="card profile-panel"><div class="profile-section-head"><div><p class="eyebrow">YOUR JOURNEY</p><h2>Recent activity</h2></div>' + button("View all", "profile-tab", 'data-value="activity"', "quiet") + '</div>' + profileActivityMarkup(recent) + '</article>' +
    '</div></div>';
}
function profileLearning() {
  const focusSeconds = (data.focus_sessions || []).reduce((sum, session) => sum + (session.duration_seconds || 0), 0);
  const courses = (data.courses || []).map((course) => {
    const topics = (data.topics || []).filter((topic) => topic.course_id === course.id);
    const topicRows = topics.map((topic) => {
      const evidence = topicEvidence(topic, data.attempts || []);
      return '<div class="profile-topic-row"><div><strong>' + esc(topic.title) + '</strong><small>' + evidence.evidence.length + ' saved practice ' + (evidence.evidence.length === 1 ? "answer" : "answers") + '</small></div><span class="profile-topic-status">' + esc(evidence.label) + '</span></div>';
    }).join("");
    return '<article class="card profile-learning-course"><div class="profile-learning-course-head"><div><p class="eyebrow">COURSE</p><h3>' + esc(course.title) + '</h3></div><span class="tag">' + topics.length + ' topics</span></div>' + (topicRows ? '<div class="profile-topic-list">' + topicRows + '</div>' : empty("No topics added to this course yet.")) + '</article>';
  }).join("");
  const enrolledCount = (data.course_enrollments || []).filter((item) => item.status !== "cancelled").length;
  const enrolledCourses = renderLibraryCourses(data, { locale: catalogLocale, compact: true, action: "open-library-course" }, esc);
  return '<div class="profile-content">' +
    '<section class="profile-section profile-enrolled-section"><div class="profile-section-head"><div><p class="eyebrow">YOUR COURSE LIBRARY</p><h2>Enrolled courses</h2><p class="small">' + enrolledCount + ' courses in your Library.</p></div>' + button("Open Library", "go", 'data-route="library"') + '</div>' + enrolledCourses + '</section>' +
    '<div class="profile-learning-summary"><article class="profile-learning-stat"><strong>' + data.courses.length + '</strong><span>Courses</span></article><article class="profile-learning-stat"><strong>' + data.topics.length + '</strong><span>Topics</span></article><article class="profile-learning-stat"><strong>' + Math.floor(focusSeconds / 60) + 'm</strong><span>Focused learning</span></article></div>' +
    '<section class="profile-section"><div class="profile-section-head"><div><p class="eyebrow">Your study space</p><h2>Courses & topics</h2><p class="small">Your saved courses and recorded practice evidence.</p></div></div>' + (courses || empty("Add a course in Learning to build your study space.")) + '</section>' +
    '<section class="card profile-panel"><div class="profile-section-head"><div><p class="eyebrow">Next steps</p><h2>Upcoming learning</h2></div></div>' + profileUpcomingTasks(8) + '</section>' +
    '</div>';
}
function profileResults() {
  const attempts = profileResultEntries();
  const correct = attempts.filter((attempt) => attempt.correct === true).length;
  const reviewed = attempts.length - correct;
  const accuracy = attempts.length ? Math.round((correct / attempts.length) * 100) : null;
  return '<div class="profile-content">' +
    '<div class="profile-results-summary"><article class="profile-result-stat"><strong>' + attempts.length + '</strong><span>Total practice answers</span></article><article class="profile-result-stat"><strong>' + correct + '</strong><span>Correct answers</span></article><article class="profile-result-stat"><strong>' + (accuracy === null ? "—" : accuracy + "%") + '</strong><span>Practice accuracy</span></article></div>' +
    '<article class="card profile-panel"><div class="profile-section-head"><div><p class="eyebrow">Your saved record</p><h2>Previous practice results</h2><p class="small">Each entry reflects a saved practice answer, not a formal exam grade.</p></div><span class="tag">' + reviewed + ' to review</span></div>' + profileResultMarkup(attempts, 40) + '</article>' +
    '</div>';
}
function profileActivity() {
  const items = profileActivityEntries();
  return '<div class="profile-content"><article class="card profile-panel"><div class="profile-section-head"><div><p class="eyebrow">Your learning history</p><h2>Activity timeline</h2><p class="small">Private to you.</p></div><span class="tag">' + items.length + ' records</span></div>' + profileActivityMarkup(items.slice(0, 30)) + '</article></div>';
}
let offlineRows = [], offlineOwner = "", offlineError = "", offlinePreview = "";
function clearOfflinePreview() {
  if (offlinePreview) URL.revokeObjectURL(offlinePreview);
  offlinePreview = "";
}
async function loadProfileDownloads() {
  const owner = user?.id;
  if (!owner) return;
  offlineOwner = owner; offlineRows = []; offlineError = "";
  try {
    const files = await listOfflineFiles(window.indexedDB, owner);
    if (user?.id !== owner) return;
    offlineRows = files.sort((a,b) => b.added - a.added);
  } catch(e) {
    if (user?.id !== owner) return;
    offlineError = "On-device downloads are unavailable here.";
  }
  if (routeName(location.hash)==="profile" && profileTab==="downloads") render();
}
function profileLibrary() {
  const owned = data.resources || [], saved = data.saved_resources || [];
  return '<div class="profile-content profile-library"><section class="card profile-panel"><div class="section-head"><h2>My documents</h2>' + button("Open Library","go",'data-route="library"') + '</div>' +
    (owned.map(file => '<div class="profile-file-row"><span>' + esc(file.title || file.file_name) + '</span>' + button("Open","open-library-file",'data-id="' + esc(file.id) + '"') + '</div>').join("") || empty("Your private documents will appear here.")) +
    '</section><section class="card profile-panel"><h2>Saved links</h2>' +
    (saved.filter(item => /^https:\/\//i.test(item.source_url || "")).map(item => '<a class="profile-file-row" target="_blank" rel="noopener noreferrer" href="' + esc(item.source_url) + '">' + esc(item.title) + ' ↗</a>').join("") || empty("Saved links from Explore will appear here.")) + '</section></div>';
}
function profileDownloads() {
  const rows = offlineOwner === user?.id ? offlineRows : [];
  return '<section class="card profile-panel profile-downloads"><h2>Downloads</h2><p class="small">Add a PDF or video you downloaded. Files stay on this device. Asikon cannot see other files unless you choose them.</p>' +
    '<label class="profile-download-picker">Add a downloaded PDF or video<input type="file" data-change="profile-download" accept=".pdf,.mp4,.webm,application/pdf,video/mp4,video/webm"></label><p class="small">PDF, MP4 or WebM · Up to 40 MB per file</p>' +
    (offlineError && offlineOwner===user?.id ? empty(offlineError) : rows.length ? rows.map(file =>
      '<div class="profile-file-row"><div><strong>' + esc(file.name) + '</strong><p class="small">' + (file.type === "application/pdf" ? "PDF" : "Video") + ' · ' + (file.size/1048576).toFixed(1) + ' MB</p></div><div>' +
      button("Open","open-offline-file",'data-id="'+esc(file.id)+'"') + button("Remove copy","remove-offline-file",'data-id="'+esc(file.id)+'"') + '</div></div>').join("") : empty("No files added on this device.")) +
    '<dialog id="offline-preview" aria-label="Downloaded file preview"><div data-offline-preview></div>' + button("Close","close-offline-file") + '</dialog></section>';
}
function profile() {
  const p = data.profile;
  const summary = [p.institution, p.department, p.programme].filter(Boolean).map(esc).join(" · ");
  const tabs = [["overview", "Overview"], ["learning", "Enrolled courses"], ["library", "Library"], ["downloads", "Downloads"], ["results", "Results"], ["activity", "History"]];
  const tabMarkup = '<nav class="profile-tabs" role="tablist" aria-label="Profile sections">' + tabs.map(([value, label]) =>
    '<button type="button" class="profile-tab ' + (profileTab === value ? "active" : "") + '" role="tab" aria-selected="' + (profileTab === value) + '" data-action="profile-tab" data-value="' + value + '">' + label + '</button>'
  ).join("") + '</nav>';
  const content = profileTab === "learning" ? profileLearning()
    : profileTab === "library" ? profileLibrary()
    : profileTab === "downloads" ? profileDownloads()
    : profileTab === "results" ? profileResults()
    : profileTab === "activity" ? profileActivity()
    : profileOverview();
  const joined = p.created_at || p.consent_at;
  const memberSince = joined && Number.isFinite(Date.parse(joined))
    ? new Intl.DateTimeFormat("en", { month:"short", year:"numeric", timeZone:p.timezone }).format(new Date(joined))
    : "";
  const links = profileAccounts.map(([key,label]) => {
    const href = profileLink(key, p.social_links?.[key]);
    const mark = key === "email"
      ? '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></svg>'
      : '<img width="22" height="22" alt="" src="/assets/profile-' + key + '.svg">';
    return href ? '<a class="profile-cover-action" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer" aria-label="' + label + '">' + mark + '</a>' : '';
  }).join("");
  const actions = '<header class="profile-cover-actions"><div>' + button(chatIcon("settings"), "go", 'data-route="settings" aria-label="Open settings"', "profile-cover-action") + '</div></header>';
  return '<section class="page profile-page profile-reference">' +
    '<article class="card profile-social-card"><div class="profile-backdrop">' +
      (p.cover_url ? '<img src="' + esc(p.cover_url) + '" alt="">' : '') + actions + '</div>' +
    '<div class="profile-social-main">' + profileAvatarMarkup(p) +
      '<div class="profile-social-identity"><h2>' + esc(p.name) + '</h2><p class="profile-email">' + esc(user.email) + '</p>' +
      (summary ? '<p class="profile-summary">' + summary + '</p>' : '') +
      (memberSince ? '<p class="profile-member-date">Joined ' + esc(memberSince) + '</p>' : '') + '</div></div>' +
    '<div class="profile-social-actions">' + (links || button("Add social links", "go", 'data-route="settings"')) + '</div></article>' +
    tabMarkup + content + '</section>';
}
function stopFocusTimer() {
  if (focusTimer !== null) clearInterval(focusTimer);
  focusTimer = null;
}
function syncFocusTimer() {
  const clock = root.querySelector("[data-focus-clock]");
  if (!user || !clock) { stopFocusTimer(); return; }
  const timer = studyState(localStorage, user.id).timer;
  clock.textContent = focusClock(remainingSeconds(timer));
  if (!timer?.endsAt || remainingSeconds(timer) === 0) { stopFocusTimer(); return; }
  if (focusTimer !== null) return;
  focusTimer = setInterval(() => {
    const currentClock = root.querySelector("[data-focus-clock]");
    if (!user || !currentClock) { stopFocusTimer(); return; }
    const currentTimer = studyState(localStorage, user.id).timer;
    const left = remainingSeconds(currentTimer);
    currentClock.textContent = focusClock(left);
    if (!left) {
      const toggle = root.querySelector('[data-action="focus-toggle"]');
      if (toggle) { toggle.disabled = true; toggle.textContent = "Focus complete"; }
      stopFocusTimer();
    }
  }, 1000);
}
function render() {
  if (loading) return;
  if (!user || recovery) { stopFocusTimer(); return authScreen(); }
  if (cloudError && !data) {
    stopFocusTimer();
    shell('<section class="page" aria-busy="true"></section>');
    return;
  }
  if (!data?.profile) { stopFocusTimer(); return onboarding(); }
  const route = routeName(location.hash);
  if (route === "dashboard") {
    const [name, section] = location.hash.slice(1).split("/");
    dashboardTab = homeDetails.includes(section) ? section : "overview";
    if (name !== "home") history.replaceState(null, "", "#home/" + dashboardTab);
  }
  if(route==="chat" && voiceModalOpen && document.getElementById("voice-checkin-dialog")?.open) return;
  if (routeLoading && routeLoading !== route) { ++revision;routeLoading=""; }
  if (route !== "more" && data._route && data._route !== route) {
    const cached = routeCache.peek(route, detailLimit);
    if (cached) {
      commitSnapshot(cached);
    } else if (routeLoading !== route) {
      routeLoading = route;
      const version = ++revision;
      const owner = user.id;
      // Render the destination immediately with the most recent in-memory
      // records. Refresh route-specific data without blocking navigation.
      routeCache.get(route, detailLimit).then(next => {
        if (version !== revision || user?.id !== owner || routeName(location.hash) !== route) return;
        routeLoading = "";
        commitSnapshot(next);
        render();
      }).catch(error => {
        if (version !== revision || user?.id !== owner) return;
        routeLoading = "";
        root.querySelector("main")?.removeAttribute("aria-busy");
        root.querySelector(".asikon-route-loading")?.remove();
        if (route === "calls" && routeName(location.hash) === "calls") {
          root.querySelector(".call-history-list .asikon-loading-status")?.remove();
          root.querySelector(".call-history-list")?.insertAdjacentHTML("beforeend",
            empty("Call reports could not load.") + button("Retry","reload"));
        }
        reportAdminDiagnostic(error, "Loading " + (title[route] || route) + " data");
      });
    }
  }
  const previousView = root.dataset.viewRoute;
  const previousSection = root.dataset.homeSection;
  shell({ home, learn, course, library, chat, calls, dashboard: () => home(true), more, profile, search, settings }[route]() + (data._hasMore && !["search", "settings", "calls"].includes(route) ? '<div class="history-more"><p class="small">Showing recent records. Load more to include older activity, or export your complete records from Profile.</p>' + button("Load older records","load-history") + '</div>' : ""));
  root.dataset.viewRoute = route;
  root.dataset.homeSection = route === "dashboard" ? dashboardTab : "";
  if (routeLoading === route) {
    const main = root.querySelector("main");
    main?.setAttribute("aria-busy", "true");
    // Call History already shows an inline loader by its report list.
    if (route !== "calls") main?.insertAdjacentHTML("beforebegin",
      loadingStatus("Loading "+(title[route] || "page")+"…", "asikon-route-loading"));
  }
  if (route === "dashboard" && (previousView !== route || previousSection !== dashboardTab)) {
    const details = document.getElementById("home-study-details");
    details?.scrollIntoView?.({block:"start"});
    details?.focus({preventScroll:true});
  } else if (previousView !== route) window.scrollTo(0, 0);
  syncFocusTimer();
  if (document.getElementById("practice-topic"))
    document.getElementById("practice-topic").value = currentTopic()?.id || "";
  if (document.getElementById("session-select"))
    document.getElementById("session-select").value = selectedSession;
  if (document.getElementById("checkin-topic"))
    document.getElementById("checkin-topic").value =
      activeCheckin?.topic_id || data.topics[0]?.id || "";
  if(user) bindPrefs(root,user.id,notify);
  if (voiceModalOpen) openPilotDialog();
  const voiceModal = document.getElementById("voice-checkin-dialog");
  if (voiceModal) voiceModal.addEventListener("cancel", () => { voiceModalOpen = false; voice.end(); syncThemeColor(); });
  const log = document.getElementById("conversation");
  if (log) log.scrollTop = log.scrollHeight;
}
function commitSnapshot(next) {
  data=next;cloudError=false;
  if(data.profile) {
    syncNativeSchedule();
    const today=localDate(data.profile.timezone);
    if(!activeCheckin||activeCheckin.status==="draft")activeCheckin=data.checkins.find(c=>c.status==="draft")||data.checkins.find(c=>c.local_date===today)||null;
  }
}
async function reload() {
  routeCache.clear();routeLoading="";
  const version=++revision;let next;
  try {next=await routeCache.get(routeName(location.hash),detailLimit);}
  catch(error){if(!data)cloudError=true;throw error;}
  if(version!==revision)return;
  commitSnapshot(next);
}
async function sessionMessages() {
  messages = selectedSession
    ? checked(
        await client
          .from("asikon_messages")
          .select("*")
          .eq("session_id", selectedSession)
          .order("created_at")
          .limit(200),
      )
    : [];
}
async function refreshAiStatus({force = false} = {}) {
  if (!user || (!force && aiStatusUser === user.id)) return;
  const requestedUser = user.id;
  aiStatusUser = requestedUser;
  aiStatus = "checking";
  callModelAvailable = false;
  chatRemaining = null;
  chatQuotaResetAt = null;
  if (chatModelOwner !== requestedUser) {
    chatModelOwner = requestedUser;
    chatModelOptions = [{id:"auto",label:"Auto"}];
  }
  let session = null;
  try {
    session = checked(await client.auth.getSession()).session;
  } catch {
    session = null;
  }
  if (!session) {
    aiStatus = "sign-in";
  } else {
    try {
      const response = await fetch("/api/ai-chat", {
        method: "GET",
        headers: { Authorization: "Bearer " + session.access_token },
        cache: "no-store",
      });
      const result = await response.json().catch(() => ({}));
      if (user?.id !== requestedUser) return;
      chatRemaining = Number.isInteger(result.remaining) ? result.remaining : null;
      chatQuotaResetAt = typeof result.reset_at==="string" && Number.isFinite(Date.parse(result.reset_at)) ? result.reset_at : null;
      const allowedModels = response.ok && result.configured===true && Array.isArray(result.model_options) ? result.model_options : [];
      chatModelOptions = [{id:"auto",label:"Auto"}, ...allowedModels
        .filter(item=>["gemini","groq","workers-ai"].includes(item?.id) && typeof item.label==="string")
        .map(item=>({id:item.id,label:item.label.slice(0,64)}))];

      if (!response.ok) {
        if (result.reason === "verify-email" || response.status === 403) aiStatus = "verify-email";
        else if (result.reason === "sign-in" || response.status === 401) aiStatus = "sign-in";
        else aiStatus = "server-error";
      } else if (result.configured === true && result.mode === "ai") {
        aiStatus = "ready";
      } else if (result.configured === false && result.mode === "guided-only") {
        aiStatus = "guided-only";
      } else {
        aiStatus = "server-error";
      }
    } catch (error) {
      aiStatus = "server-error";
      reportAdminDiagnostic(error, "Checking AI tutor availability");
    }
  }
  callModelAvailable = aiStatus === "ready";
  if (user?.id === requestedUser && routeName(location.hash) === "chat") render();
  else if (user?.id === requestedUser && routeName(location.hash) === "settings") {
    const usage = root.querySelector("#settings-chat-usage");
    if (usage) usage.innerHTML = chatUsageDetails();
  }
}

async function changeUser(session) {
  if (busy) return;
  const id = session?.user?.id;
  if (id && user?.id === id && (data || loading)) return;
  stopFocusTimer();
  routeCache.clear();routeLoading="";
  stopPilot();await voice.end();voiceModalOpen=false;voiceDraft="";
  if(user && user.id!==id) window.AsikonAndroid?.pause();
  const previousUserId = user?.id;
  user = session?.user || null;
  if (previousUserId !== user?.id) {
    settingsView = "home"; settingsReturnView = "home"; securityFactors = []; securityLoadError = ""; securityLoading = false;
    pendingMfaEnrollment = null; pendingMfaRemoval = null; pendingLoginMfa = null;
    adminCheckUser = "";
    adminCheckPromise = null;
    document.getElementById("asikon-admin-diagnostics")?.remove();
  }
  if (user) {
    flushPilot(client,user.id).catch(()=>{});
    catalogLocale = localStorage.getItem("asikon-course-locale:" + user.id) || "en";
    catalogCategory = ""; catalogCourse = ""; libraryCourse = ""; catalogSearch = ""; catalogLevel = "all"; catalogLanguage = "all";
  }
  aiStatusUser = "";
  aiStatus = "checking";
  data = null;
  detailLimit = 200;
  cloudError = false;
  messages = [];
  selectedSession = "";
  activeCheckin = null;
  revision++;
  flushPendingDiagnostics();
  if (user) {
    loading = true;
    try {
      await reload();
    } catch (error) {
      reportAdminDiagnostic(error, "Loading account data");
    } finally {
      loading = false;
    }
  }
  render();
  if (user) refreshAiStatus();
}

async function perform(action, pendingChatReply = false) {
  if (busy) return;
  busy = true;
  const controls = [...root.querySelectorAll("button")];
  controls.forEach((node) => (node.disabled = true));
  try {
    notify("");
    if (pendingChatReply) {
      const conversation = root.querySelector("#conversation");
      conversation?.insertAdjacentHTML("afterend", loadingStatus("Asikon is thinking…", "asikon-chat-thinking"));
    }
    await action();
  } catch (error) {
    reportAdminDiagnostic(error, "Application action");
    if (cloudError && user) render();
  } finally {
    busy = false;
    if (pendingChatReply) root.querySelector(".asikon-chat-thinking")?.remove();
    controls.forEach((node) => (node.disabled = false));
  }
}

let menuTouchStart = null;
root.addEventListener("touchstart", (event) => {
  const touch = event.touches?.[0];
  if (!touch) return;
  const dialog = document.getElementById("asikon-menu");
  if (dialog?.open) {
    const drawer = dialog.querySelector(".chat-drawer");
    menuTouchStart = drawer?.contains(event.target)
      ? { x: touch.clientX, y: touch.clientY, inDrawer: true }
      : null;
    return;
  }
  menuTouchStart = null;
}, { passive: true });
root.addEventListener("touchend", (event) => {
  if (!menuTouchStart) return;
  const touch = event.changedTouches?.[0];
  const start = menuTouchStart;
  menuTouchStart = null;
  if (!touch) return;
  const dx = touch.clientX - start.x;
  const dy = touch.clientY - start.y;
  if (Math.abs(dx) < 76 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
  if (start.inDrawer && dx < -76) {
    document.getElementById("asikon-menu")?.close();
    setChatMenuExpanded(false);
  }
}, { passive: true });
root.addEventListener("touchcancel", () => { menuTouchStart = null; }, { passive: true });
root.addEventListener("close", (event) => {
  if (event.target?.id === "asikon-menu") setChatMenuExpanded(false);
}, true);


/* Keep navigation and local view changes responsive while background actions are running. */
function handleFastNavigationAction(node) {
  const action = node?.dataset?.action || "";
  const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (action === "open-dashboard") { dashboardTab = node.dataset.tab; navigate("dashboard"); return true; }
  if (action === "open-menu" || action === "chat-menu") {
    const dialog = document.getElementById("asikon-menu");
    if (dialog?.open) { dialog.close(); setChatMenuExpanded(false); }
    else openMenu();
    return true;
  }
  if (action === "close-menu") { document.getElementById("asikon-menu")?.close(); setChatMenuExpanded(false); return true; }
  if (action === "menu-search") { document.getElementById("asikon-menu")?.close(); setChatMenuExpanded(false); searchQuery = ""; navigate("search"); return true; }
  if (action === "menu-settings") { document.getElementById("asikon-menu")?.close(); setChatMenuExpanded(false); settingsQuery = ""; settingsView = "home"; settingsReturnView = "home"; navigate("settings"); return true; }
  if (action === "close-search" || action === "close-settings") { settingsView = "home"; navigate(menuReturnRoute || "home"); return true; }
  if (action === "settings-back") { backToSettings(); return true; }
  if (action === "settings-section") {
    const target = document.getElementById(node.dataset.target || "");
    if (target && root.contains(target)) target.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
    return true;
  }
  if (action === "more-open") {
    const target = node.dataset.route, tab = node.dataset.tab || "";
    if (target === "dashboard") dashboardTab = tab || "overview";
    if (target === "learn") { learnTab = tab || "courses"; practiceResult = null; }
    if (target === "chat") { chatMode = tab || "tutor"; if (node.dataset.voice === "true") voiceModalOpen = true; }
    if (target === "profile") profileTab = tab || "overview";
    navigate(target);
    return true;
  }
  if (action === "open-voice") {
    voiceReturnHome = ["home","dashboard"].includes(routeName(location.hash));
    voiceModalOpen = true; chatMode = "tutor"; navigate("chat"); return true;
  }
  if (action === "home-task-calendar") {
    const panel=document.getElementById(node.getAttribute("aria-controls"));
    if (panel) {panel.hidden=!panel.hidden;node.setAttribute("aria-expanded",String(!panel.hidden));if(!panel.hidden)panel.querySelector("input")?.focus();}
    return true;
  }
  if (action === "home-shortcut") {
    const target = node.dataset.target;
    if (["planning", "progress", "teacher"].includes(target)) { dashboardTab = target; navigate("dashboard"); }
    else navigate(target);
    return true;
  }
  if (action === "go") { navigate(node.dataset.route); return true; }
  if (action === "open-library-section") {
    const value = node.dataset.value;
    navigate("library");
    requestAnimationFrame(() => {
      const target = document.getElementById("library-" + value);
      target?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
      root.querySelectorAll(".library-tab").forEach(tab => {
        const active = tab.dataset.value === value;
        tab.classList.toggle("active", active);
        tab.setAttribute("aria-selected", String(active));
      });
    });
    return true;
  }
  if (action === "open-library-course") { libraryCourse = node.dataset.id; navigate("library"); return true; }
  if (action === "open-search-result") {
    const kind = node.dataset.kind;
    if (kind === "session") {
      chatMode = node.dataset.mode || "tutor"; selectedSession = node.dataset.id; messages = [];
      navigate("chat");
      const selected = selectedSession;
      sessionMessages().then(() => { if (selectedSession === selected && routeName(location.hash) === "chat") render(); })
        .catch(error => reportAdminDiagnostic(error, "Loading chat history"));
    } else if (kind === "course") { learnTab = "courses"; selectedTopic = ""; navigate("learn"); }
    else if (kind === "topic") { learnTab = "courses"; selectedTopic = node.dataset.id; navigate("learn"); }
    else if (kind === "task") { dashboardTab = "planning"; navigate("dashboard"); }
    else if (kind === "note") navigate("library");
    return true;
  }
  if (action === "use-search") {
    searchQuery = node.dataset.query || "";
    const input = document.getElementById("global-search-input");
    if (input) { input.value = searchQuery; input.focus(); }
    const content = document.getElementById("search-content");
    if (content) content.innerHTML = searchContentMarkup(searchQuery);
    return true;
  }
  if (action === "library-tab") {
    const value = node.dataset.value, target = document.getElementById("library-" + node.dataset.value);
    if (target) target.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
    root.querySelectorAll(".library-tab").forEach(tab => {
      const active = tab.dataset.value === value;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    return true;
  }
  if (action === "dashboard-tab") { dashboardTab = node.dataset.value; navigate("dashboard"); return true; }
  if (action === "profile-tab") { clearOfflinePreview();profileTab = node.dataset.value; render(); if(profileTab==="downloads") void loadProfileDownloads(); return true; }
  if (action === "learn-tab") { learnTab = node.dataset.value; practiceResult = null; render(); return true; }
  if (action === "learn-ai") { chatMode = "tutor"; navigate("chat"); return true; }
  if (action === "library-back") { libraryCourse = ""; render(); return true; }
  if (action === "catalog-back") { catalogCourse = ""; learnTab = "courses"; navigate("learn"); return true; }
  return false;
}

document.addEventListener("pointerdown", event => {
  const menu = root.querySelector(".chat-plus-menu[open]");
  if (menu && !menu.contains(event.target)) menu.open=false;
});
root.addEventListener("keydown", event => {
  const menu = root.querySelector(".chat-plus-menu[open]");
  if (event.key==="Escape" && menu) {menu.open=false;menu.querySelector("summary")?.focus();}
});
root.addEventListener("click", (event) => {
  if (event.target.matches("dialog[open]")) {
    const panel = event.target.querySelector(".chat-drawer") || event.target;
    const bounds = panel.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) {
      event.target.close();
      if (event.target.id === "asikon-menu") setChatMenuExpanded(false);
      return;
    }
  }
  const node = event.target.closest("[data-action]");
  if (!node) return;
  if (handleFastNavigationAction(node)) return;
  if(node.dataset.action==="start-realtime") {
    voiceDraft="";const field=document.getElementById("voice-summary");if(field)field.value="";
    voice.start(document.getElementById("voice-consent").checked).catch(error=>reportAdminDiagnostic(error, "Starting voice call"));return;
  }
  if (node.dataset.action === "retry-ai-status") {
    aiStatus = "checking";
    render();
    refreshAiStatus({force:true});
    return;
  }
  if (node.dataset.action === "retry-ai-message") {
    const failedMessage = messages.find(message =>
      message.role === "user" && message.id === node.dataset.requestId
    );
    const form = root.querySelector('[data-form="ai"]');
    if (!failedMessage || !form) return;
    chatFailure = null;
    form.elements.content.value = failedMessage.content;
    form.dataset.request = failedMessage.id;
    form.requestSubmit();
    return;
  }
  perform(async () => {
    const action = node.dataset.action;
    if (action === "open-dashboard") { dashboardTab = node.dataset.tab; navigate("dashboard"); return; }
    if (action === "open-menu" || action === "chat-menu") {
      const dialog = document.getElementById("asikon-menu");
      if (dialog?.open) { dialog.close(); setChatMenuExpanded(false); }
      else openMenu();
      return;
    }
    if (action === "close-menu") { document.getElementById("asikon-menu")?.close(); setChatMenuExpanded(false); return; }
    if (action === "menu-search") { document.getElementById("asikon-menu")?.close(); setChatMenuExpanded(false); searchQuery = ""; navigate("search"); return; }
    if (action === "menu-settings") { document.getElementById("asikon-menu")?.close(); setChatMenuExpanded(false); settingsQuery = ""; settingsView = "home"; settingsReturnView = "home"; navigate("settings"); return; }
    if (action === "close-search" || action === "close-settings") { settingsView = "home"; navigate(menuReturnRoute || "home"); return; }
    if (action === "settings-back") { backToSettings(); return; }
    if (action === "settings-info" || action === "settings-about") { window.location.assign("/about"); return; }
    if (action === "settings-section") {
      const target = document.getElementById(node.dataset.target || "");
      if (target && root.contains(target)) target.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      return;
    }
    if (action === "settings-open") {
      const target = node.dataset.target;
      if (target === "security") { settingsReturnView = settingsView === "account" ? "account" : "home"; settingsView = "security"; pendingMfaEnrollment = null; pendingMfaRemoval = null; await loadSecurityFactors(); render(); window.scrollTo(0,0); }
      else if (target === "account" || Object.hasOwn(settingsEditors, target)) {
        settingsReturnView = settingsView === "account" ? "account" : "home";
        settingsView = target; render(); window.scrollTo(0,0);
        if (target === "usage" && chatRemaining === null) void refreshAiStatus();
        root.querySelector(".settings-page h1")?.focus({preventScroll:true});
      }
      else if (target === "profile") { settingsView="home"; settingsReturnView="home"; profileTab = "overview"; navigate("profile"); }
      else if (target === "voice") { chatMode = "tutor"; voiceModalOpen = true; navigate("chat"); }
      else if (target === "about") { window.location.assign("/about"); }
      else if (target === "support") { window.open("https://github.com/biswasitofficial-svg/Asikon/issues/new", "_blank", "noopener,noreferrer"); }
      else if (target.startsWith("route:")) {
        const [route, tab] = target.slice(6).split(":");
        if (route === "dashboard") dashboardTab = tab || "overview";
        if (route === "chat") { chatMode = tab || "tutor"; selectedSession = ""; messages = []; }
        if (route === "learn") learnTab = tab || "courses";
        if (route === "profile") profileTab = tab || "overview";
        settingsView = "home";
        navigate(route);
      }
      return;
    }
    if (action === "security-refresh") { await loadSecurityFactors(); render(); return; }
    if (action === "security-enroll") {
      const result = checked(await client.auth.mfa.enroll({ factorType: "totp", friendlyName: "Asikon authenticator" }));
      pendingMfaEnrollment = { id: result.id, qrCode: result.totp?.qr_code || "", secret: result.totp?.secret || "", uri: result.totp?.uri || "" };
      render(); return;
    }
    if (action === "security-cancel-enroll") {
      if (pendingMfaEnrollment?.id) checked(await client.auth.mfa.unenroll({ factorId: pendingMfaEnrollment.id }));
      pendingMfaEnrollment = null; await loadSecurityFactors(); render(); return;
    }
    if (action === "security-remove-factor") {
      if (!window.confirm("Remove this authenticator? Your account will have less protection if no other verified authenticator remains.")) return;
      const factorId = node.dataset.id;
      const challenge = checked(await client.auth.mfa.challenge({ factorId }));
      pendingMfaRemoval = { factorId, challengeId: challenge.id, name: node.dataset.name || "Authenticator" };
      render(); return;
    }
    if (action === "security-cancel-removal") { pendingMfaRemoval = null; render(); return; }
    if (action === "security-signout-others") {
      if (!window.confirm("Sign out this account from all other devices and browsers? This device will stay signed in.")) return;
      checked(await client.auth.signOut({ scope: "others" }));
      notify("Other sessions have been signed out."); return;
    }
    if (action === "security-copy-secret") {
      const secret = node.dataset.secret || pendingMfaEnrollment?.secret || "";
      if (!secret) throw new Error("No authenticator setup key is available.");
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard access is unavailable in this browser.");
      await navigator.clipboard.writeText(secret); notify("Authenticator setup key copied."); return;
    }
    if (action === "auth-cancel-mfa") {
      authSignInFlow = false; pendingLoginMfa = null; authMode = "login";
      checked(await client.auth.signOut({ scope: "local" }));
      user = null; data = null; render(); return;
    }
    if (action === "use-search") {
      searchQuery = node.dataset.query || "";
      const input = document.getElementById("global-search-input");
      if (input) { input.value = searchQuery; input.focus(); }
      const content = document.getElementById("search-content");
      if (content) content.innerHTML = searchContentMarkup(searchQuery);
      return;
    }
    if (action === "open-search-result") {
      const kind = node.dataset.kind;
      if (kind === "session") {
        chatMode = node.dataset.mode || "tutor";
        selectedSession = node.dataset.id;
        messages = [];
        navigate("chat");
        sessionMessages().then(() => { if (selectedSession === node.dataset.id && routeName(location.hash) === "chat") render(); })
          .catch(error => reportAdminDiagnostic(error, "Loading chat history"));
      }
      else if (kind === "course") { learnTab = "courses"; selectedTopic = ""; navigate("learn"); }
      else if (kind === "topic") { learnTab = "courses"; selectedTopic = node.dataset.id; navigate("learn"); }
      else if (kind === "task") { dashboardTab = "planning"; navigate("dashboard"); }
      else if (kind === "note") { navigate("library"); }
      return;
    }
    if (action === "open-library-section") {
      const value = node.dataset.value;
      navigate("library");
      requestAnimationFrame(() => {
        const target = document.getElementById("library-" + value);
        target?.scrollIntoView({behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block:"start"});
        root.querySelectorAll(".library-tab").forEach(tab => {
          const active = tab.dataset.value === value;
          tab.classList.toggle("active", active);
          tab.setAttribute("aria-selected", String(active));
        });
      });
      return;
    }
    if (action === "library-tab") {
      const value = node.dataset.value;
      const target = document.getElementById("library-" + value);
      if (target) target.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      root.querySelectorAll(".library-tab").forEach(tab => {
        const active = tab.dataset.value === value;
        tab.classList.toggle("active", active);
        tab.setAttribute("aria-selected", String(active));
      });
      return;
    }
    if (action === "more-open") {
      const target = node.dataset.route;
      const tab = node.dataset.tab || "";
      if (target === "dashboard") dashboardTab = tab || "overview";
      if (target === "learn") { learnTab = tab || "courses"; practiceResult = null; }
      if (target === "chat") { chatMode = tab || "tutor"; if (node.dataset.voice === "true") voiceModalOpen = true; }
      if (target === "profile") profileTab = tab || "overview";
      navigate(target);
      return;
    }
    if (action === "open-voice") { voiceModalOpen=true;chatMode="tutor";navigate("chat");return; }
    if (action === "home-shortcut") {
      const target = node.dataset.target;
      if (["planning","progress","teacher"].includes(target)) { dashboardTab = target; navigate("dashboard"); }
      else navigate(target);
      return;
    }
    if (action === "revoke-teacher") {
      if(!window.confirm("Revoke this teacher’s access and remove the reports and reviews shared through this link?")) return;
      checked(await client.from("asikon_teacher_links").delete().eq("id",node.dataset.id));await reload();render();return;
    }
    if (action === "dismiss-update") { localStorage.setItem("asikon.update." + user.id + "." + node.dataset.id,"1"); render(); return; }
    if (action === "load-history") { detailLimit += 200; await reload(); render(); return; }
    if (action === "reload") { await reload(); render(); return; }
    if (action === "go") {
      navigate(node.dataset.route);
      return;
    }
    if (action === "auth-mode") {
      authMode = node.dataset.mode;
      render();
      return;
    }
    if (action === "dashboard-tab") {
      dashboardTab = node.dataset.value;
      navigate("dashboard");
      return;
    }
    if (action === "profile-tab") {
      profileTab = node.dataset.value;
      render();
      return;
    }
    if (action === "catalog-locale") {
      catalogLocale = node.dataset.value === "bn" ? "bn" : "en";
      try { localStorage.setItem("asikon-course-locale:" + user.id, catalogLocale); } catch {}
      render(); return;
    }
    if (["catalog-show-filters","catalog-close-filters","catalog-show-add","catalog-close-add"].includes(action)) {
      const panel = document.getElementById(action.endsWith("add") ? "catalog-add-dialog" : "catalog-filter-dialog");
      if (action.startsWith("catalog-show") && panel && !panel.open) {
        panel.querySelector("form")?.reset();
        panel.showModal();
      } else if (action.startsWith("catalog-close") && panel?.open) panel.close();
      return;
    }
    if (action === "catalog-reset-filters") {
      const form = node.closest("form");
      if (form) { form.elements.category.value="";form.elements.level.value="all";form.elements.language.value="all"; }
      return;
    }
    if (action === "catalog-course") {
      const courseId = node.dataset.id;
      catalogCourse = courseId;
      navigate("course/" + encodeURIComponent(courseId));
      client.from("asikon_course_engagement").insert({
        user_id: user.id,
        course_id: courseId,
        event_type: "course_open",
      }).then(result => {
        if (result.error && result.error.code !== "23505") throw result.error;
        if (!result.error) {
          const stats = data?.course_catalog_stats || (data.course_catalog_stats = []);
          const existing = stats.find(item => item.course_id === courseId);
          if (existing) existing.unique_clickers = Number(existing.unique_clickers || 0) + 1;
          else stats.push({ course_id: courseId, unique_clickers: 1, learner_count: 0 });
        }
      }).catch(error => reportAdminDiagnostic(error, "Recording course engagement"));
      return;
    }
    if (action === "library-back") {
      libraryCourse = "";
      render(); return;
    }
    if (action === "open-library-course") {
      libraryCourse = node.dataset.id;
      navigate("library");
      return;
    }
    if (action === "enroll-course") {
      const enrollmentOwner = user.id, enrollmentRoute = routeName(location.hash);
      const course = (data.platform_courses || []).find((item) => item.id === node.dataset.id);
      if (!course || course.status !== "published" || course.visibility !== "public") {
        notify("This course is not open for enrollment yet.");
        return;
      }
      const amount = course.offer_active && course.offer_price_paisa != null
        ? Number(course.offer_price_paisa)
        : Number(course.regular_price_paisa || 0);
      if (amount > 0) {
        notify("Secure checkout is not connected yet. No payment has been taken and enrollment has not been activated.");
        return;
      }
      const alreadyEnrolled = (data.course_enrollments || []).some((item) => item.course_id === course.id && item.status !== "cancelled");
      if (!alreadyEnrolled) {
        checked(await client.from("asikon_course_enrollments").upsert({
          user_id: user.id,
          course_id: course.id,
          status: "active",
          progress_percent: 0,
        }, { onConflict: "user_id,course_id" }));
      }
      if (!alreadyEnrolled && user?.id===enrollmentOwner && routeName(location.hash)===enrollmentRoute) await animateCourseToLibrary(node,document.querySelector('[aria-label="Open Library"]'));
      if (user?.id!==enrollmentOwner) return;
      routeCache.clear();
      if (routeName(location.hash)!==enrollmentRoute) return;
      libraryCourse = course.id;
      navigate("library");
      notify("Enrolled. This course is now in your Library.");
      return;
    }
    if (action === "catalog-back") {
      catalogCourse = "";
      navigate("learn");
      return;
    }
    if (action === "learn-tab") {
      learnTab = node.dataset.value;
      practiceResult = null;
      render();
      return;
    }
    if(action==="learn-ai"){chatMode="tutor";navigate("chat");return;}
    if(action==="save-open-resource"){
      const item=OPEN_RESOURCES.find(r=>r.key===node.dataset.key);if(!item)throw new Error("Resource not found.");
      checked(await client.from("asikon_saved_resources").upsert({user_id:user.id,resource_key:item.key,title:item.title,source_url:item.url,category:item.category,license:item.license},{onConflict:"user_id,resource_key"}));
      await reload();render();notify("Saved to My Library.");return;
    }
    if(action==="unsave-resource"){
      checked(await client.from("asikon_saved_resources").delete().eq("user_id",user.id).eq("resource_key",node.dataset.key));
      await reload();render();notify("Removed from My Library.");return;
    }
    if (action === "open-offline-file") {
      const owner = user.id;
      const file = await getOfflineFile(window.indexedDB, owner, node.dataset.id);
      const dialog = document.getElementById("offline-preview");
      if (!file || user?.id !== owner || !dialog || !["application/pdf","video/mp4","video/webm"].includes(file.type)) return;
      clearOfflinePreview();
      offlinePreview = URL.createObjectURL(file.blob);
      const target = dialog.querySelector("[data-offline-preview]");
      const heading = document.createElement("h2");
      heading.textContent = file.name;
      const media = document.createElement(file.type.startsWith("video/") ? "video" : "iframe");
      media.src = offlinePreview;
      if (media.tagName === "VIDEO") { media.controls = true; media.playsInline = true; }
      else { media.title = file.name; media.setAttribute("sandbox",""); }
      const save = document.createElement("a");
      save.href = offlinePreview; save.download = file.name; save.textContent = "Save a copy";
      target.replaceChildren(heading, media, save);
      dialog.addEventListener("close",clearOfflinePreview,{once:true}); dialog.showModal(); return;
    }
    if (action === "close-offline-file") { document.getElementById("offline-preview")?.close(); clearOfflinePreview(); return; }
    if (action === "remove-offline-file") {
      if (!window.confirm("Remove this Asikon copy? Your original file will stay on the device.")) return;
      await removeOfflineFile(window.indexedDB,user.id,node.dataset.id); await loadProfileDownloads(); return;
    }
    if(action==="open-library-file"){
      const item=(data.resources||[]).find(r=>r.id===node.dataset.id);if(!item?.file_path)throw new Error("Document unavailable.");
      const result=checked(await client.storage.from("asikon-private-library").createSignedUrl(item.file_path,300));
      window.open(result.signedUrl,"_blank","noopener");return;
    }
    if(action==="delete-library-file"){
      const item=(data.resources||[]).find(r=>r.id===node.dataset.id);if(!item)throw new Error("Document unavailable.");
      if(!window.confirm("Delete this private document?"))return;
      checked(await client.storage.from("asikon-private-library").remove([item.file_path]));
      checked(await client.from("asikon_resources").delete().eq("id",item.id).eq("owner_id",user.id));
      await reload();render();notify("Document deleted.");return;
    }
    if (action === "topic") {
      selectedTopic = node.dataset.id;
      questionId = "";
      practiceResult = null;
      if (currentTopic()?.practice_key) {
        learnTab = "practice";
        navigate("learn");
      } else {
        chatMode = "tutor";
        navigate("chat");
      }
      return;
    }
    if (action === "next-question") {
      const choices = data.practice_questions.filter(
        (q) => q.practice_key === currentTopic()?.practice_key,
      );
      const index = choices.findIndex((q) => q.id === selectedQuestion()?.id);
      questionId = choices[(index + 1) % choices.length]?.id || "";
      practiceResult = null;
      render();
      return;
    }
    if (action === "focus-toggle" || action === "focus-save") {
      const previous = studyState(localStorage, user.id);
      const next = action === "focus-toggle" ? toggleFocus(previous) : finishFocus(previous);
      if (action === "focus-save" && next.history !== previous.history) {
        const saved = next.history.at(-1);
        await insert("focus_sessions", {
          user_id: user.id,
          duration_seconds: saved.seconds,
          started_at: new Date(saved.startedAt).toISOString(),
          local_date: localDate(data.profile.timezone, new Date(saved.startedAt)),
          source_key: crypto.randomUUID(),
        });
        await reload();
      }
      saveStudyState(localStorage, user.id, next);
      render();
      if (action === "focus-save") notify(next.history !== previous.history ? "Focus session saved to your Asikon account." : "No elapsed focus time to save.");
      return;
    }
    if (action === "personal-task-toggle") {
      await rpc("change_task", { p_id: node.dataset.id, p_status: node.dataset.status, p_date: null });
      await reload(); render(); return;
    }
    if (action === "personal-task-remove") {
      await rpc("remove_personal_task", { p_id: node.dataset.id });
      await reload(); render(); return;
    }
    if (["remove-profile-avatar", "remove-profile-cover"].includes(action)) {
      const kind = action.endsWith("cover") ? "cover" : "avatar";
      const column = kind + "_path";
      const uid = user.id;
      const oldPath = data.profile?.[column];
      if (!oldPath) return;
      checked(await client.from("asikon_profiles").update({ [column]: null }).eq("id", uid));
      let cleanupFailed = false;
      if (oldPath.startsWith(uid + "/" + (kind === "cover" ? "cover" : "profile") + "/")) {
        try { checked(await client.storage.from("asikon-private-library").remove([oldPath])); }
        catch { cleanupFailed = true; }
      }
      await reload();
      render();
      if (cleanupFailed) reportAdminDiagnostic(new Error("The old profile image could not be removed from private storage."), "Profile image cleanup");
      notify(kind === "cover" ? "Cover photo removed." : "Profile picture removed.");
      return;
    }
    if (action === "read-demo") {
      const previous = studyState(localStorage, user.id);
      const archive = browserDemoBackup(localStorage);
      if (!archive) throw new Error("No compatible old Asikon data was found in this browser.");
      if (previous.archive && !window.confirm("Replace the archive you opened earlier? Your current account records will not change.")) return;
      saveStudyState(localStorage, user.id, { ...previous, archive });
      notify("Old browser records opened. Your current account records are unchanged.");
      render();
      document.querySelector('[data-change="restore-demo"]')?.closest("details")?.setAttribute("open", "");
      return;
    }
    if (action === "copy-demo") {
      const { archive } = studyState(localStorage, user.id);
      const notes = archive ? demoNotes(archive) : [];
      if (!notes.length || !window.confirm("Copy this backup’s study activity to your signed-in Asikon account as notes?")) return;
      await rpc("import_legacy", { p_notes: notes });
      await reload();
      render();
      notify("Old activity copied to Learning notes. Current records were not replaced.");
      return;
    }
    if (action === "plan") {
      await server("student", { action: "daily-plan" });
      await reload();
      render();
      notify("Your plan is saved.");
      return;
    }
    if (action === "task" || action === "reschedule") {
      const date =
        action === "reschedule"
          ? node.closest(".home-task-card,.task-item")?.querySelector('input[type="date"]')?.value
          : null;
      if (action === "reschedule" && !date)
        throw new Error("Choose a reschedule date.");
      await rpc("change_task", {
        p_id: node.dataset.id,
        p_status: action === "reschedule" ? "planned" : node.dataset.status,
        p_date: date,
      });
      await reload();
      render();
      return;
    }
    if (action === "open-session") {
      chatMode = node.dataset.mode || "tutor";
      selectedSession = node.dataset.id;
      messages = [];
      document.getElementById("asikon-menu")?.close();
      setChatMenuExpanded(false);
      navigate("chat");
      sessionMessages().then(() => { if (selectedSession === node.dataset.id && routeName(location.hash) === "chat") render(); })
        .catch(error => reportAdminDiagnostic(error, "Loading chat history"));
      return;
    }
    if (action === "voice-checkin") { voiceModalOpen=true;syncThemeColor();openPilotDialog();return; }
    if (action === "close-voice") { voiceModalOpen=false;await voice.end();document.getElementById("voice-checkin-dialog").close();syncThemeColor();return; }
    if (action === "toggle-call-fullscreen") {
      const dialog=document.getElementById("voice-checkin-dialog");
      try {if(document.fullscreenElement)await document.exitFullscreen();else if(dialog?.requestFullscreen)await dialog.requestFullscreen();else notify("This device already shows the call full screen.");}
      catch (error) { reportAdminDiagnostic(error, "Starting full-screen mode"); }
      return;
    }
    if (action === "speaker-voice") {
      const enabled=voice.setSpeakerEnabled(!voice.speakerEnabled);
      node.setAttribute("aria-pressed",String(enabled));node.setAttribute("aria-label",enabled?"Turn speaker off":"Turn speaker on");
      node.classList.toggle("is-off",!enabled);node.closest(".call-control-wrap")?.querySelector(".call-control-label") && (node.closest(".call-control-wrap").querySelector(".call-control-label").textContent=enabled?"Speaker":"Speaker off");return;
    }
    if (action === "start-realtime") {await voice.start(document.getElementById("voice-consent").checked);return;}
    if (action === "end-voice") {voice.requestSummary();await voice.end();return;}
    if (action === "mute-voice") {
      const muted=voice.mute();node.setAttribute("aria-pressed",String(muted));node.setAttribute("aria-label",muted?"Unmute microphone":"Mute microphone");
      node.classList.toggle("is-muted",muted);node.closest(".call-control-wrap")?.querySelector(".call-control-label") && (node.closest(".call-control-wrap").querySelector(".call-control-label").textContent=muted?"Unmute":"Mute");return;
    }
    if (action === "start-voice") { document.getElementById("voice-checkin-dialog").close(); }
    if (action === "chat-mode") {
      chatMode = node.dataset.value;
      chatFailure = null;
      practiceResult = null;
      questionId = "";
      selectedSession = "";
      messages = [];
      render();
      return;
    }
    if (action === "new-session") {
      chatMode = "tutor";
      selectedSession = "";
      messages = [];
      chatFailure = null;
      document.getElementById("asikon-menu")?.close();
      setChatMenuExpanded(false);
      navigate("chat");
      return;
    }    if (action === "copy-code") {
      const code = node.closest(".chat-code-card")?.querySelector("pre code")?.textContent || "";
      if (!code) return;
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard access is unavailable in this browser.");
      await navigator.clipboard.writeText(code);
      notify("Code copied.");
      return;
    }
    if (action === "voice-input" || action === "start-voice") {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRecognition) { notify("Voice typing is not supported in this browser. You can type your message instead."); return; }
      const input = document.getElementById("ai-message");
      const recognition = new SpeechRecognition();
      recognition.lang = navigator.language || "en-US";
      recognition.interimResults = false;
      recognition.continuous = false;
      recognition.onresult = (resultEvent) => {
        const spoken = resultEvent.results?.[0]?.[0]?.transcript || "";
        input.value = [input.value.trim(), spoken].filter(Boolean).join(" ");
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.focus();
      };
      recognition.onerror = event => reportAdminDiagnostic(new Error("Voice input could not start: " + (event.error || "unknown error")), "Voice input");
      recognition.onend = () => notify("");
      recognition.start();
      notify("Listening…");
      return;
    }
    if (action === "tutor") {
      chatMode = "tutor";
      navigate("chat");
      return;
    }
    if (action === "checkin") {
      chatMode = "checkin";
      navigate("chat");
      return;
    }
    if (action === "checkin-legacy") {
      chatMode = "checkin";
      const today = localDate(data.profile.timezone);
      activeCheckin =
        data.checkins.find((c) => c.status === "draft") ||
        data.checkins.find((c) => c.local_date === today) ||
        null;
      checkinStep = activeCheckin
        ? Math.min(7, activeCheckin.responses.length)
        : 0;
      navigate("chat");
      return;
    }
    if (action === "begin-checkin") {
      const day = localDate(data.profile.timezone);
      activeCheckin = data.checkins.find((c) => c.status === "draft") ||
        data.checkins.find((c) => c.local_date === day) || {
          id: crypto.randomUUID(),
          topic_id: currentTopic()?.id || null,
          responses: [],
          summary: "",
          next_task: "",
          status: "draft",
        };
      checkinStep = Math.min(7, activeCheckin.responses.length);
      render();
      return;
    }
    if (action === "checkin-back") {
      checkinStep = Math.max(0, checkinStep - 1);
      render();
      return;
    }
    if (action === "checkin-review") {
      checkinStep = 0;
      render();
      return;
    }
    if (action === "review-checkin") {
      activeCheckin = data.checkins.find((c) => c.id === node.dataset.id);
      render();
      return;
    }
    if (action === "snooze") {
      localStorage.setItem(
        "asikon-snooze-" + user.id,
        String(Date.now() + 30 * 60000),
      );
      notify("Reminder snoozed for 30 minutes.");
      return;
    }
    if (action === "signout") {
      stopPilot();await voice.end();voiceModalOpen=false;voiceDraft="";window.AsikonAndroid?.pause();
      checked(await client.auth.signOut({ scope: "local" }));
      clearOfflinePreview();offlineRows=[];offlineOwner="";offlineError="";profileTab="overview";
      voice.end();voiceModalOpen=false;voiceDraft="";window.AsikonAndroid?.pause();
      user = null;
      adminCheckUser = "";
      adminCheckPromise = null;
      document.getElementById("asikon-admin-diagnostics")?.remove();
      data = null;
      messages = [];
      aiStatusUser = "";
      aiStatus = "checking";
      activeCheckin = null;
      revision++;
      render();
      return;
    }
    if (action === "import") {
      const notes = legacyNotes();
      await rpc("import_legacy", { p_notes: notes });
      await reload();
      render();
      notify(
        "Previous demo records imported as notes. Your original browser records are retained.",
      );
      return;
    }
    if (action === "export") {
      const tables = [
        "profiles",
        "courses",
        "topics",
        "tasks",
        "attempts",
        "checkins",
        "notes",
        "activity_events",
        "focus_sessions",
        "conversation_sessions",
        "messages",
        "voice_sessions",
        "call_preferences",
        "teacher_links",
        "shared_reports",
        "teacher_reviews",
      ];
      const records = Object.fromEntries(
        await Promise.all(
          tables.map(async (table) => [table, await allRows(table)]),
        ),
      );
      const blob = new Blob(
        [
          JSON.stringify(
            {
                version: 1, exported_at: new Date().toISOString(), records,
                browser_study: {
                  focus_sessions: studyState(localStorage, user.id).history,
                  personal_tasks: studyState(localStorage, user.id).tasks,
                  legacy_archive: studyState(localStorage, user.id).archive,
                },
              },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      );
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "asikon-learning-records.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    }
  });
});
root.addEventListener("input", (event) => {
  if (event.target.id === "global-search-input") {
    searchQuery = event.target.value;
    const content = root.querySelector("#search-content");
    if (content) content.innerHTML = searchContentMarkup(searchQuery);
    return;
  }
  if (event.target.id === "settings-search") {
    settingsQuery = event.target.value.trim().toLocaleLowerCase();
    let visible = 0;
    root.querySelectorAll("[data-settings-item]").forEach(item => {
      const match = !settingsQuery || (item.dataset.search || item.textContent).toLocaleLowerCase().includes(settingsQuery);
      item.hidden = !match;
      if (match) visible++;
    });
    root.querySelectorAll("[data-settings-group]").forEach(group => {
      group.hidden = ![...group.querySelectorAll("[data-settings-item]")].some(item => !item.hidden);
    });
    const empty = root.querySelector(".settings-search-empty");
    if (empty) empty.hidden = !settingsQuery || visible > 0;
    return;
  }
  if(event.target.id==="course-catalog-search") {
    catalogSearch = event.target.value;
    const q = catalogSearch.trim().toLocaleLowerCase();
    let count = 0;
    root.querySelectorAll(".compact-course-grid [data-catalog-search]").forEach(item=>{
      item.hidden = !(item.dataset.catalogSearch || "").includes(q);
      if (!item.hidden) count++;
    });
    root.querySelectorAll(".catalog-product-shelf").forEach(shelf=>{
      const empty=shelf.querySelector("[data-shelf-empty]");
      if(empty)empty.hidden=Boolean(shelf.querySelector("[data-catalog-search]:not([hidden])"));
    });
    const status = root.querySelector(".course-catalog-result-count");
    if (status) status.textContent = count + (catalogLocale==="bn" ? "টি কোর্স" : " courses");
    const empty = root.querySelector("[data-catalog-empty]");
    if (empty) empty.hidden = count>0;
    return;
  }
  if(event.target.id==="learn-search"){
    const q=event.target.value.trim().toLowerCase();
    root.querySelectorAll("#learn-resource-grid .learn-resource-card").forEach(card=>{card.hidden=!card.textContent.toLowerCase().includes(q);});
    return;
  }

  if(event.target.id==="voice-summary") {voiceDraft=event.target.value;return;}
  if(event.target.matches("#chat-history-search")) {
    const query=event.target.value.trim().toLocaleLowerCase();
    let visible=0;
    root.querySelectorAll(".chat-history-item").forEach(item=>{const match=(item.dataset.search||"").includes(query);item.hidden=!match;if(match)visible++;});
    const empty=root.querySelector("[data-search-empty]");
    if(empty)empty.hidden=!query||visible>0;
    return;
  }
  const input = event.target.closest("#ai-message");
  if (!input) return;
  const form = input.closest("form");
  const hasText = Boolean(input.value.trim());
  const mic = form.querySelector(".chat-composer-mic");
  const send = form.querySelector(".chat-composer-send");
  if (mic) mic.hidden = hasText;
  if (send) send.hidden = !hasText;
  input.style.height = "auto";
  input.style.height = 48 + "px";
});
root.addEventListener("keydown", (event) => {
  if (event.target.matches("#global-search-input") && event.key === "Enter" && !event.isComposing) {
    event.preventDefault();
    saveRecentSearch(searchQuery);
    const content = root.querySelector("#search-content");
    if (content) content.innerHTML = searchContentMarkup(searchQuery);
    return;
  }
  if (!event.target.matches("#ai-message") || event.key !== "Enter" || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  const form = event.target.closest("form");
  if (form?.reportValidity()) form.requestSubmit();
});
root.addEventListener("change", (event) => {
  const type = event.target.dataset.change;
  if (type === "profile-download") {
    const file = event.target.files?.[0], owner = user?.id;
    if (!file || !owner) return;
    event.target.disabled = true;
    void saveOfflineFile(window.indexedDB,owner,file,crypto.randomUUID()).then(async () => {
      if (user?.id !== owner) return;
      await loadProfileDownloads();notify("Copy saved on this device.");
    }).catch(error => { if (user?.id === owner) notify(error.message); })
      .finally(() => { event.target.disabled=false;event.target.value=""; });
    return;
  }
  if (type === "chat-model") {
    if (user && chatModelOwner===user.id && chatModelOptions.some(item=>item.id===event.target.value)) {
      try { localStorage.setItem("asikon-chat-model:"+user.id,event.target.value); } catch {}
      const menu = event.target.closest(".chat-plus-menu");
      if (menu) { menu.open=false;menu.querySelector("summary")?.focus(); }
    }
    return;
  }
  if (type === "settings-motion") {
    const enabled = event.target.checked;
    try { localStorage.setItem("asikon-motion:" + user.id, enabled ? "reduce" : "full"); } catch {}
    root.querySelector(".shell")?.classList.toggle("asikon-reduced-motion", enabled);
    notify(enabled ? "Reduced motion enabled." : "Standard motion enabled.");
    return;
  }
  if (["profile-avatar", "profile-cover"].includes(type)) {
    const kind = type === "profile-cover" ? "cover" : "avatar";
    const column = kind + "_path";
    const input = event.target;
    const file = input.files?.[0];
    input.value = "";
    if (!file || !user) return;
    const uid = user.id;
    perform(async () => {
      if (!["image/jpeg", "image/png"].includes(file.type)) throw new Error("Choose a JPG or PNG image.");
      if (file.size > 2 * 1024 * 1024) throw new Error("Choose a profile picture smaller than 2 MB.");
      if (file.size === 0) throw new Error("The selected image is empty.");
      const extension = file.type === "image/png" ? "png" : "jpg";
      const path = uid + "/" + (kind === "cover" ? "cover" : "profile") + "/" + crypto.randomUUID() + "." + extension;
      const oldPath = data.profile?.[column];
      notify("Uploading profile picture…");
      checked(await client.storage.from("asikon-private-library").upload(path, file, {
        cacheControl: "3600",
        contentType: file.type,
        upsert: false,
      }));
      try {
        if (user?.id !== uid) throw new Error("Your account changed. Please sign in again.");
        checked(await client.from("asikon_profiles").update({ [column]: path }).eq("id", uid));
      } catch (error) {
        try { await client.storage.from("asikon-private-library").remove([path]); } catch {}
        throw error;
      }
      let cleanupFailed = false;
      if (oldPath && oldPath !== path && oldPath.startsWith(uid + "/" + (kind === "cover" ? "cover" : "profile") + "/")) {
        try { checked(await client.storage.from("asikon-private-library").remove([oldPath])); }
        catch { cleanupFailed = true; }
      }
      await reload();
      render();
      if (cleanupFailed) reportAdminDiagnostic(new Error("The previous profile image could not be removed from private storage."), "Profile image cleanup");
      notify(kind === "cover" ? "Cover photo updated." : "Profile picture updated.");
    });
    return;
  }
  if (type === "restore-demo") {
    const input = event.target;
    const file = input.files?.[0];
    input.value = "";
    if (!file || !user) return;
    const uid = user.id;
    perform(async () => {
      if (file.size > 2_000_000) throw new Error("Choose a backup smaller than 2 MB.");
      const archive = readDemoBackup(JSON.parse(await file.text()));
      if (user?.id !== uid) return;
      const previous = studyState(localStorage, uid);
      if (previous.archive && !window.confirm("Replace the archive you opened earlier? Your current account records will not change.")) return;
      saveStudyState(localStorage, uid, { ...previous, archive });
      render();
      document.querySelector('[data-change="restore-demo"]')?.closest("details")?.setAttribute("open", "");
      notify("Old backup opened. Your current account records are unchanged.");
    });
    return;
  }
  if (type === "catalog-level") {
    catalogLevel = event.target.value || "all";
    render(); return;
  }
  if (type === "catalog-language") {
    catalogLanguage = event.target.value || "all";
    render(); return;
  }
  if (type === "practice-topic") {
    selectedTopic = event.target.value;
    questionId = "";
    practiceResult = null;
    render();
  }
  if (type === "session")
    perform(async () => {
      selectedSession = event.target.value;
      await sessionMessages();
      render();
    });
});
root.addEventListener("submit", (event) => {
  const form = event.target.closest("[data-form]");
  if (!form) return;
  event.preventDefault();
  const values = Object.fromEntries(new FormData(form));
  perform(async () => {
    const kind = form.dataset.form;
    if (kind === "catalog-filters") {
      catalogCategory = String(values.category || "");
      catalogLevel = ["beginner","foundational","intermediate","advanced"].includes(values.level) ? values.level : "all";
      catalogLanguage = ["en","bn","both"].includes(values.language) ? values.language : "all";
      catalogLocale = values.locale==="bn" ? "bn" : "en";
      try { localStorage.setItem("asikon-course-locale:" + user.id,catalogLocale); } catch {}
      form.closest("dialog")?.close();
      render();
      root.querySelector('[data-action="catalog-show-filters"]')?.focus();
      return;
    }
    if (kind === "profile-support-checkin") {
      const checkin = supportCheckin(values);
      checked(await client.from("asikon_profiles").update({ support_checkin: checkin }).eq("id", user.id));
      await reload();
      render();
      notify("Weekly check-in saved.");
      return;
    }
    if (kind === "profile-links") {
      const links = {};
      for (const [key,label] of profileAccounts) {
        const value = values[key]?.trim();
        if (!value) continue;
        const link = profileLink(key, value);
        if (!link) throw new Error("Enter a valid " + label + " link or leave it empty.");
        links[key] = key === "email" ? value : link;
      }
      checked(await client.from("asikon_profiles").update({ social_links: links }).eq("id", user.id));
      await reload();
      render();
      notify("Social links saved.");
      return;
    }

    if (kind === "auth-mfa") {
      if (!pendingLoginMfa) throw new Error("Your sign-in verification has expired. Please sign in again.");
      checked(await client.auth.mfa.verify({ factorId: pendingLoginMfa.factorId, challengeId: pendingLoginMfa.challengeId, code: String(values.code || "").trim() }));
      const assurance = checked(await client.auth.mfa.getAuthenticatorAssuranceLevel());
      if (assurance.currentLevel !== "aal2") throw new Error("The authenticator code was accepted, but the secure session could not be confirmed. Please retry.");
      pendingLoginMfa = null; authSignInFlow = false; authMode = "login";
      const session = checked(await client.auth.getSession()).session;
      if (!session) throw new Error("The secure sign-in session is missing. Please sign in again.");
      await changeUser(session); render(); syncFocusTimer(); refreshAiStatus(); return;
    }
    if (kind === "security-email") {
      const email = String(values.email || "").trim().toLowerCase();
      if (!email || email === String(user.email || "").toLowerCase()) throw new Error("Enter a different email address.");
      checked(await client.auth.updateUser({ email }));
      render(); notify("Email change requested. Follow the confirmation instructions sent by Supabase Auth."); return;
    }
    if (kind === "security-password") {
      if (values.password !== values.confirm_password) throw new Error("The new passwords do not match.");
      if (String(values.password || "").length < 10) throw new Error("Use at least 10 characters for your new password.");
      const attributes = { password: values.password };
      if (values.current_password) attributes.current_password = values.current_password;
      checked(await client.auth.updateUser(attributes));
      render(); notify("Your password has been updated."); return;
    }
    if (kind === "mfa-enroll") {
      if (!pendingMfaEnrollment?.id) throw new Error("Start authenticator setup again.");
      const challenge = checked(await client.auth.mfa.challenge({ factorId: pendingMfaEnrollment.id }));
      checked(await client.auth.mfa.verify({ factorId: pendingMfaEnrollment.id, challengeId: challenge.id, code: String(values.code || "").trim() }));
      checked(await client.auth.refreshSession());
      pendingMfaEnrollment = null; await loadSecurityFactors(); render();
      notify("Two-step verification is enabled. Keep a backup authenticator on another device."); return;
    }
    if (kind === "mfa-remove") {
      if (!pendingMfaRemoval?.factorId) throw new Error("Start authenticator removal again.");
      checked(await client.auth.mfa.verify({ factorId: pendingMfaRemoval.factorId, challengeId: pendingMfaRemoval.challengeId, code: String(values.code || "").trim() }));
      checked(await client.auth.mfa.unenroll({ factorId: pendingMfaRemoval.factorId }));
      checked(await client.auth.refreshSession());
      pendingMfaRemoval = null; await loadSecurityFactors(); render();
      notify("Authenticator removed."); return;
    }
    if (kind === "auth") {
      if (recovery) {
        checked(await client.auth.updateUser({ password: values.password }));
        recovery = false;
        notify("Password saved.");
        render();
        return;
      }
      if (authMode === "reset") {
        checked(
          await client.auth.resetPasswordForEmail(values.email, {
            redirectTo: location.origin + "/#recovery",
          }),
        );
        notify("If the account exists, a reset link will arrive by email.");
        return;
      }
      if (authMode === "signup") {
        checked(
          await client.auth.signUp({
            email: values.email,
            password: values.password,
            options: { emailRedirectTo: location.origin + "/" },
          }),
        );
        notify("Check your email to verify your account, then sign in.");
        authMode = "login";
        render();
        return;
      }
      authSignInFlow = true;
      try {
        const result = checked(await client.auth.signInWithPassword({ email: values.email, password: values.password }));
        const assurance = checked(await client.auth.mfa.getAuthenticatorAssuranceLevel());
        if (assurance.nextLevel === "aal2" && assurance.currentLevel !== "aal2") {
          const factors = checked(await client.auth.mfa.listFactors());
          const factor = (factors.totp || []).find(item => item.status === "verified");
          if (!factor) throw new Error("This account requires two-step verification, but no verified authenticator is available. Contact support before continuing.");
          const challenge = checked(await client.auth.mfa.challenge({ factorId: factor.id }));
          pendingLoginMfa = { factorId: factor.id, challengeId: challenge.id };
          authMode = "mfa";
          render();
          return;
        }
        authSignInFlow = false;
        user = result.user;
        data = null;
        aiStatusUser = "";
        aiStatus = "checking";
        await changeUser({ user: result.user });
        render();
        syncFocusTimer();
        refreshAiStatus();
        return;
      } catch (error) {
        authSignInFlow = false;
        pendingLoginMfa = null;
        try { await client.auth.signOut({ scope: "local" }); } catch {}
        throw error;
      }
    }
    if (kind === "onboard") {
      if (!user || values.consent !== "on") return;
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Dhaka";
      validateTimezone(timezone);
      const minutes = Number(values.daily_minutes);
      if (!Number.isInteger(minutes) || minutes < 10 || minutes > 180) throw Error("Choose 10 to 180 study minutes.");
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(values.checkin_time || "")) throw Error("Choose a valid local time.");
      const metadata = user.user_metadata || {};
      const name = Array.from(String(metadata.full_name || metadata.name || "").trim()).slice(0,80).join("") || "Learner";
      const errorLine = form.querySelector("[data-onboarding-error]");
      if (errorLine) errorLine.hidden = true;
      try {
        checked(await withTimeout(client.from("asikon_profiles").upsert({
          id:user.id, name, timezone, daily_minutes:minutes, checkin_time:values.checkin_time,
          department:String(values.department || "").trim(),
          onboarding_progress:String(values.study_progress || "").trim(),
          onboarding_goal:String(values.study_goal || "").trim(),
          consent_version:"asikon-schedule-1",
        }, {onConflict:"id", ignoreDuplicates:true}), "Could not save the study routine."));
        await reload();
        if (!data?.profile) throw Error("The profile could not be loaded after setup.");
      } catch (error) {
        if (errorLine) {
          errorLine.textContent = "Setup could not finish. Your answers are still here. Try again.";
          errorLine.hidden = false;
        }
        reportAdminDiagnostic(error,"Saving first-run study routine");
        return;
      }
      navigate(routeName(location.hash) === "chat" ? "chat" : "home");
      notify("Your study routine is saved.");
      return;
    }
    if(kind==="resource-upload"){
      const file=form.elements.file.files?.[0];if(!file)throw new Error("Choose a file first.");
      if(file.size>20*1024*1024)throw new Error("Choose a file smaller than 20 MB.");
      const allowed=["application/pdf","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/vnd.ms-powerpoint","application/vnd.openxmlformats-officedocument.presentationml.presentation","application/vnd.ms-excel","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","text/plain","image/jpeg","image/png"];
      if(!allowed.includes(file.type))throw new Error("This file type is not supported.");
      const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-120),path=user.id+"/"+crypto.randomUUID()+"-"+safe;
      checked(await client.storage.from("asikon-private-library").upload(path,file,{contentType:file.type,upsert:false}));
      try{checked(await client.from("asikon_resources").insert({owner_id:user.id,title:values.title.trim(),description:(values.description||"").trim(),category:"document",file_path:path,file_name:file.name,mime_type:file.type,file_size:file.size,license:"private",visibility:"private"}));}
      catch(error){await client.storage.from("asikon-private-library").remove([path]);throw error;}
      await reload();render();notify("Private document uploaded.");return;
    }
    if (kind === "course") {
      const fromExplore = form.closest("#catalog-add-dialog");
      const title = values.title.trim();
      if (!title) throw new Error("Enter a course name.");
      await insert("courses", {
        user_id: user.id,
        title,
        priority: Number(values.priority),
      });
      if (fromExplore?.open) fromExplore.close();
      await reload();
      render();
      if (fromExplore) notify("Private course added to My Library.");
      return;
    }
    if (kind === "topic") {
      await insert("topics", {
        user_id: user.id,
        course_id: values.course_id,
        title: values.title.trim(),
        practice_key: values.practice_key || null,
      });
      await reload();
      render();
      return;
    }
    if (kind === "personal-task") {
      const title = values.title.trim();
      if (title.length < 3) throw new Error("Enter a task of at least three characters.");
      const dueDate = values.due_date || localDate(data.profile.timezone);
      await rpc("add_personal_task", { p_title: title, p_due_date: dueDate, p_minutes: 25, p_topic: null });
      await reload(); render(); notify("Personal task saved to your Asikon account."); return;
    }
    if (kind === "reflection") {
      const content = [values.learned.trim() && "Learned: " + values.learned.trim(),
        values.challenge.trim() && "Challenge: " + values.challenge.trim()].filter(Boolean).join("\n");
      if (!content) throw new Error("Write at least one reflection.");
      await insert("notes", { user_id: user.id, topic_id: null, content: reflectionPrefix + content });
      await reload();
      render();
      notify("Reflection saved.");
      return;
    }
    if (kind === "note") {
      await insert("notes", {
        user_id: user.id,
        topic_id: values.topic_id || null,
        content: values.content.trim(),
      });
      await reload();
      render();
      notify("Note saved.");
      return;
    }
    if (kind === "practice") {
      const q = selectedQuestion();
      if (!q) throw new Error("Select a practice topic.");
      const request =
        form.dataset.answer === values.answer && form.dataset.request
          ? form.dataset.request
          : crypto.randomUUID();
      form.dataset.request = request;
      form.dataset.answer = values.answer;
      practiceResult = await rpc("submit_practice", {
        p_request: request,
        p_topic: currentTopic().id,
        p_question: q.id,
        p_answer: values.answer.replace(/[০-৯]/g,c=>String(c.charCodeAt(0)-2534)),
      });
      await reload();
      render();
      return;
    }
    if (kind === "checkin-answer") {
      const responses = [...activeCheckin.responses];
      responses[checkinStep] = values.answer.trim();
      const result = await rpc("save_checkin", {
        p_id: activeCheckin.id,
        p_topic: values.topic_id || activeCheckin.topic_id,
        p_responses: responses,
        p_summary: "",
        p_next_task: "",
        p_complete: false,
      });
      activeCheckin = result;
      checkinStep++;
      render();
      return;
    }
    if (kind === "checkin-complete") {
      const result = await server("student", {
        action: "complete-checkin",
        id: activeCheckin.id,
        topic_id: activeCheckin.topic_id,
        responses: activeCheckin.responses,
        summary: values.summary,
        next_task: values.next_task,
      });
      activeCheckin = result.checkin;
      await reload();
      render();
      notify("Check-in and next task saved.");
      return;
    }
    if (kind === "teacher-link") {
      if(values.consent!=="on") throw Error("Please confirm report-sharing consent.");
      await insert("teacher_links",{user_id:user.id,teacher_id:values.teacher_id});await reload();render();return;
    }
    if (kind === "share-report") {
      await insert("shared_reports",{user_id:user.id,link_id:values.link_id,content:values.content.trim()});await reload();render();notify("Your report was shared with the selected teacher.");return;
    }
    if (kind === "teacher-review") {
      const scores=Object.fromEntries(["identification","relevance","accuracy","personalization","safety"].map(key=>[key,Number(values[key])]));
      if(Object.values(scores).some(n=>!Number.isInteger(n)||n<0||n>2)) throw Error("Choose a score from 0 to 2 for each category.");
      await insert("teacher_reviews",{user_id:values.student_id,report_id:values.report_id,teacher_id:user.id,...scores,feedback:values.feedback.trim()});await reload();render();notify("Your review was saved.");return;
    }
    if (kind === "voice-summary") {
      if(values.approved!=="on") throw Error("Review and approve the summary.");
      await voice.save(values.summary);voiceModalOpen=false;
      await reload();render();notify("Your approved voice summary is saved.");return;
    }
    if (kind === "call-reminder") {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(values.checkin_time || "")) throw Error("Choose a valid reminder time.");
      checked(await client.from("asikon_profiles").update({
        checkin_time: values.checkin_time,
        reminder_enabled: values.reminder_enabled === "on",
      }).eq("id", user.id));
      await reload();render();notify("Call reminder saved.");return;
    }
    if (kind === "profile") {
      validateTimezone(values.timezone);
      checked(
        await client
          .from("asikon_profiles")
          .update({
            name: values.name.trim(),
            institution: values.institution,
            department: values.department,
            programme: values.programme,
            semester: values.semester,
            daily_minutes: Number(values.daily_minutes),
            timezone: values.timezone,
            checkin_time: values.checkin_time,
            reminder_enabled: values.reminder_enabled === "on",
            research_consent: values.research_consent === "on",
          })
          .eq("id", user.id),
      );
      checked(await client.from("asikon_call_preferences").upsert({user_id:user.id,enabled:values.voice_invitations==="on"},{onConflict:"user_id"}));
      await reload();
      render();
      notify("Preferences saved.");
      return;
    }
    if (kind === "delete") {
      const uid = user.id;
      await server("student", { confirmation: values.confirmation }, "DELETE");
      try { clearStudyState(localStorage, uid); } catch {}
      await client.auth.signOut({ scope: "local" });
      voice.end();voiceModalOpen=false;voiceDraft="";window.AsikonAndroid?.pause();
      user = null;
      data = null;
      activeCheckin = null;
      messages = [];
      revision++;
      render();
      notify("Your Asikon records were deleted. Your shared login is retained.");
      return;
    }
    if (kind === "ai") {
      if (!selectedSession) {
        const s = await insert("conversation_sessions", {
          user_id: user.id,
          mode: chatMode,
          topic_id: currentTopic()?.id || null,
          title: values.content.slice(0, 80),
        });
        selectedSession = s.id;
      }
      const request = form.dataset.request || crypto.randomUUID();
      form.dataset.request = request;
      chatFailure = null;
      let failure;
      try {
        await server("ai-chat", {
          session_id: selectedSession,
          request_id: request,
          content: values.content,
          model_preference: values.model_preference || "auto",
        });
      } catch (error) {
        failure = error;
      }
      await reload();
      await sessionMessages();
      chatFailure = failure?.code === "reply-save-failed" ? { requestId: request } : null;
      render();
      aiStatusUser = "";
      await refreshAiStatus();
      if (failure) {
        const retry = root.querySelector('[data-form="ai"]');
        if (retry) {
          retry.elements.content.value = values.content;
          retry.dataset.request = request;
        }
        if (failure.code !== "reply-save-failed") throw failure;
      }
    }
  }, form.dataset.form === "ai");
});
function validateTimezone(value) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value }).format();
  } catch {
    throw new Error("Enter a valid timezone, such as Asia/Dhaka.");
  }
}
window.addEventListener("hashchange", () => {
  clearOfflinePreview();
  if(routeName(location.hash)!=="chat") {stopPilot();voice.end();voiceModalOpen=false;}
  notify("");
  render();
});
window.addEventListener("online", () => notify("Connection restored."));
window.addEventListener("offline", () => reportAdminDiagnostic(new Error("The browser lost its network connection."), "Network status"));
window.addEventListener("asikon:diagnostic", event => reportAdminDiagnostic(event.detail || new Error("Unknown browser diagnostic"), event.detail?.context || "Browser runtime"));
window.addEventListener("pagehide",()=>{voice.end();});
document.addEventListener("visibilitychange",()=>{if(document.hidden && ["active","connecting"].includes(voice.state)) voice.end("Session paused because the app moved to the background. Review your summary.");});
async function start() {
  if (!(await connect())) {
    reportAdminDiagnostic(new Error("Cloud accounts are not configured."), "Application startup");
    return;
  }
  authBootstrapPending = true;
  client.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") {
      recovery = true;
      setTimeout(() => render(), 0);
      return;
    }
    if (event === "INITIAL_SESSION" || (authBootstrapPending && event !== "SIGNED_OUT")) return;
    if (authSignInFlow && event !== "SIGNED_OUT") return;
    if (event === "SIGNED_OUT") {
      authSignInFlow = false; authBootstrapPending = false; pendingLoginMfa = null; pendingMfaEnrollment = null; pendingMfaRemoval = null; settingsView = "home"; settingsReturnView = "home"; securityFactors = []; securityLoadError = "";
      loading = false;
      routeCache.clear();routeLoading="";
      voice.end();voiceModalOpen=false;voiceDraft="";window.AsikonAndroid?.pause();
      user = null;
      data = null;
      messages = [];
      aiStatusUser = "";
      aiStatus = "checking";
      selectedSession = "";
      activeCheckin = null;
      revision++;
      render();
      return;
    }
    setTimeout(async () => {
      try {
        if (["SIGNED_IN", "TOKEN_REFRESHED"].includes(event) && await gateMfaSession(session)) return;
        await changeUser(session);
      } catch (error) {
        reportAdminDiagnostic(error, "Authentication state change");
      }
    }, 0);
  });
  const session = checked(await withTimeout(client.auth.getSession(), "Sign-in is taking too long. Please retry.")).session;
  let gated = false;
  try { gated = await gateMfaSession(session); }
  finally { authBootstrapPending = false; }
  if (!gated) await changeUser(session);
  syncFocusTimer();
  reminderTimer = setInterval(() => {
    if (!user || !data?.profile) return;
    const dayKey = "asikon-reminder-" + user.id;
    if (document.querySelector("dialog[open]")) return;
    const testDue=consumeTest(user.id);
    if (testDue ||
      reminderDue(
        data.profile,
        localStorage.getItem(dayKey),
        Number(localStorage.getItem("asikon-snooze-" + user.id) || 0),
      )
    ) {
      if(!testDue) localStorage.setItem(dayKey, localDate(data.profile.timezone));
      const invitation = document.createElement("dialog");
      invitation.className = "scheduled-call-invitation";
      invitation.setAttribute("aria-labelledby", "scheduled-call-title");
      const owner=user.id;
      const clock=new Intl.DateTimeFormat("en-GB",{timeZone:data.profile.timezone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date());
      const missed=!testDue && clock!==data.profile.checkin_time.slice(0,5) && !Number(localStorage.getItem("asikon-snooze-"+owner));
      invitation.innerHTML = '<h2 id="scheduled-call-title">'+(missed?'Missed check-in':'Asikon is calling')+'</h2>' +
        '<p>Start a voice conversation when you are ready.</p>' +
        '<div><button type="button" data-choice="skip">Skip today</button><button type="button" data-choice="later">Later</button>' +
        '<button type="button" class="primary" data-choice="answer">Answer</button></div>';
      document.body.append(invitation);
      invitation.addEventListener("close", () => invitation.remove(), {once:true});
      invitation.addEventListener("click", event => {
        const choice = event.target.closest("[data-choice]")?.dataset.choice;
        if (!choice) return;
        invitation.close();
        if(user?.id!==owner) return;
        if(choice==="later" && testDue){localStorage.setItem("asikon-guided:"+owner+":test",Date.now()+1800000);return;}
        if(choice==="later"){localStorage.removeItem(dayKey);localStorage.setItem("asikon-snooze-"+owner,Date.now()+1800000);}
        if (choice === "answer" && user) window.showIncomingCheckIn();
      });
      invitation.showModal();
    }
  }, 5000);
}
start().catch(error => reportAdminDiagnostic(error, "Application startup"));

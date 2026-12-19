import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from '../docs/node_modules/jsdom/lib/api.js';
import {build} from '../docs/node_modules/esbuild/lib/main.js';
import {readFile} from 'node:fs/promises';

const bundle=await build({entryPoints:[new URL('../docs/student-app/src/main.js',import.meta.url).pathname],bundle:true,format:'iife',write:false,plugins:[{
  name:'cloud-fixture',setup(build){
    build.onResolve({filter:/\.\/cloud\.js$/},()=>({path:'fixture',namespace:'fixture'}));
    build.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:`const fixture=globalThis.testCloud; export const client=fixture.client; export const connect=fixture.connect; export const checked=fixture.checked; export const snapshot=fixture.snapshot; export const rpc=fixture.rpc; export const server=fixture.server; export const insert=fixture.insert; export const allRows=fixture.allRows; export const legacyNotes=()=>[];`}));
  }
}]});

test('startup remains visually quiet on cloud errors and sign-out clears a pending load', async(t)=>{
  for (const signOutDuringLoad of [false,true]) {
    const dom=new JSDOM('<div id="app-root"></div><p id="notification" hidden></p>',{url:'https://asikon.test/',runScripts:'outside-only'});
    t.after(()=>dom.window.close());
    const window=dom.window;
    const realTimeout=window.setTimeout.bind(window);
    window.setTimeout=(callback,delay,...args)=>realTimeout(callback,delay===15000?30:delay,...args);
    window.scrollTo=()=>{};
    let authCallback, release;
    window.testCloud={
      connect:async()=>true,
      checked:result=>result.data,
      snapshot:()=>new Promise(resolve=>{release=resolve;}),
      client:{auth:{getSession:async()=>({data:{session:{user:{id:'stalled-user',email:'private@example.test'}}}}),onAuthStateChange:callback=>{authCallback=callback;}}}
    };
    window.eval(bundle.outputFiles[0].text);
    await new Promise(resolve=>setTimeout(resolve,10));
    assert.doesNotMatch(window.document.getElementById('app-root').textContent,/Loading your learning record|Opening your study space/);
    if(signOutDuringLoad) {
      authCallback('SIGNED_OUT',null);
      assert.match(window.document.body.textContent,/Welcome back/);
      release({profile:null});
    }
    await new Promise(resolve=>setTimeout(resolve,50));
    if(signOutDuringLoad) assert.match(window.document.body.textContent,/Welcome back/);
    else {
      assert.doesNotMatch(window.document.body.textContent,/Retry loading|Let’s reconnect|temporarily unavailable/);
      assert.equal(window.document.querySelector('#asikon-admin-diagnostics'),null,'Technical errors must not be shown to student accounts');
    }
    assert.doesNotMatch(window.document.body.textContent,/private@example.test/);
  }
});


test('restored sessions with MFA are challenged before private app data loads',async(t)=>{
  const dom=new JSDOM('<div id="app-root"></div><p id="notification" hidden></p>',{url:'https://asikon.test/',runScripts:'outside-only'});
  t.after(()=>dom.window.close());
  const window=dom.window;window.scrollTo=()=>{};
  const session={access_token:'restored-access-token',user:{id:'secure-student',email:'secure@example.test'}};
  let snapshotCalls=0;
  window.testCloud={
    connect:async()=>true,
    checked:result=>{if(result.error)throw result.error;return result.data;},
    snapshot:async()=>{snapshotCalls++;throw new Error('Private app data must not load before MFA verification.');},
    client:{auth:{
      getSession:async()=>({data:{session},error:null}),
      onAuthStateChange:callback=>{callback('INITIAL_SESSION',session);},
      mfa:{
        getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:'aal1',nextLevel:'aal2'},error:null}),
        listFactors:async()=>({data:{totp:[{id:'restored-factor',status:'verified',friendly_name:'Authenticator'}],phone:[]},error:null}),
        challenge:async()=>({data:{id:'restored-challenge'},error:null})
      }
    }}
  };
  window.eval(bundle.outputFiles[0].text);
  await new Promise(resolve=>setTimeout(resolve,60));
  assert.ok(window.document.querySelector('.auth-mfa-page'),'A restored AAL1 session must show the authenticator challenge');
  assert.equal(snapshotCalls,0,'The app must not fetch private student records before the MFA challenge is completed');
  assert.doesNotMatch(window.document.body.textContent,/secure@example.test/);
});

test('only a trusted Supabase admin claim receives technical diagnostics',async(t)=>{
  const dom=new JSDOM('<div id="app-root"></div><p id="notification" hidden></p>',{url:'https://asikon.test/',runScripts:'outside-only'});
  t.after(()=>dom.window.close());
  const window=dom.window;window.scrollTo=()=>{};window.confirm=()=>true;
  window.testCloud={
    connect:async()=>true,
    checked:result=>result.data,
    snapshot:async()=>{throw new Error('database connection refused');},
    client:{auth:{getSession:async()=>({data:{session:{user:{id:'admin-a',email:'admin@example.test',app_metadata:{asikon_admin:true}}}}}),getUser:async()=>({data:{user:{id:'admin-a',app_metadata:{asikon_admin:true}}},error:null}),onAuthStateChange:()=>{}}}
  };
  window.eval(bundle.outputFiles[0].text);
  await new Promise(resolve=>setTimeout(resolve,50));
  const dialog=window.document.querySelector('#asikon-admin-diagnostics');
  assert.ok(dialog,'Admin account should receive the diagnostic popup');
  assert.match(dialog.querySelector('pre').textContent,/database connection refused/);
});
test('student can navigate, practise, resume check-in and sign out without private content remaining',{timeout:60000},async(t)=>{
  const dom=new JSDOM('<div id="app-root"></div><p id="notification" hidden></p>',{url:'https://asikon.test/',runScripts:'outside-only'});
  t.after(() => dom.window.close());
  const window=dom.window;window.scrollTo=()=>{};window.confirm=()=>true;
  const viewport = new window.EventTarget();
  Object.assign(viewport,{height:740,offsetTop:0,scale:1});
  window.visualViewport=viewport;
  window.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
  window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
  window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
  const now=new Date().toISOString(), uid='student-a';
  const state={profile:{id:uid,name:'Alex',timezone:'UTC',daily_minutes:30,checkin_time:'19:00',reminder_enabled:false,consent_at:now,avatar_path:null},courses:[{id:'course-a',title:'Math',priority:1}],topics:[{id:'topic-a',course_id:'course-a',title:'Fractions',practice_key:'fractions'}],tasks:[],attempts:[],checkins:[],notes:[],activity_events:[],conversation_sessions:Array.from({length:65},(_,i)=>({id:'saved-session-'+i,title:'Saved conversation '+i,mode:'tutor',created_at:new Date(Date.now()-i*1000).toISOString()})),practice_questions:[{id:'question-a',practice_key:'fractions',prompt:'What is 1/2 + 1/3?',hint:'Use sixths.',explanation:'The answer is 5/6.'}]};
  const avatarUploads=[],avatarRemovals=[],mfaFactors=[],authUpdates=[],signOutScopes=[];
  let authAal2=false, signInCalls=0;
  state.tasks.push({id:"home-task-fixture",title:"Review a sample",minutes:10,due_date:now.slice(0,10),status:"planned",reason:"Tip for today"});
  let authCallback, releaseSnapshot, routeGate = null;
  const snapshotLoads = [];
  const firstSnapshot = new Promise(resolve => { releaseSnapshot = resolve; });
  window.testCloud={
    checked:result=>{if(result.error)throw result.error;return result.data;},
    connect:async()=>true,snapshot:async(options)=>{await firstSnapshot;snapshotLoads.push(options?.route);if(routeGate?.route===options?.route)await routeGate.promise;const copy=structuredClone(state);if(copy.profile?.avatar_path)copy.profile.avatar_url='https://signed.test/'+copy.profile.avatar_path;return {...copy,_route:options?.route,...(options?.route==="calls"?{home_call_reports:[{source_key:"guided-2026-12-14",content:"Reviewed fractions",created_at:"2026-12-14T12:30:00Z"}]}:{})};},allRows:async name=>state[name],
    client:{
      rpc:async(name,args)=>{
        if(name==='asikon_start_guided_call')return {data:new Date().toISOString()};
        if(name==='asikon_submit_practice')return {data:{correct:args.p_answer==='5/6'}};
        throw new Error(name);
      },
      auth:{
        getSession:async()=>({data:{session:{user:{id:uid,email:'student@example.test'}}}}),
        onAuthStateChange:cb=>{authCallback=cb;},
        signOut:async({scope='local'}={})=>{signOutScopes.push(scope);if(scope!=='others'){authAal2=false;authCallback('SIGNED_OUT',null);}return {data:{},error:null};},
        signInWithPassword:async()=>{signInCalls++;return {data:{user:{id:uid,email:'student@example.test'},session:{user:{id:uid,email:'student@example.test'}}},error:null};},
        updateUser:async attributes=>{authUpdates.push(structuredClone(attributes));return {data:{user:{id:uid,email:'student@example.test'}},error:null};},
        getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:authAal2?'aal2':'aal1',nextLevel:mfaFactors.some(f=>f.status==='verified')?'aal2':'aal1'},error:null}),
        refreshSession:async()=>({data:{session:{user:{id:uid,email:'student@example.test'}}},error:null}),
        mfa:{
          getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:authAal2?'aal2':'aal1',nextLevel:mfaFactors.some(f=>f.status==='verified')?'aal2':'aal1'},error:null}),
          listFactors:async()=>({data:{totp:structuredClone(mfaFactors),phone:[]},error:null}),
          enroll:async()=>{const factor={id:'mfa-factor-a',status:'unverified',friendly_name:'Asikon authenticator'};mfaFactors.push(factor);return {data:{...factor,totp:{qr_code:'data:image/svg+xml;base64,PHN2Zy8+',secret:'TESTSECRET',uri:'otpauth://totp/Asikon'}},error:null};},
          challenge:async({factorId})=>({data:{id:'challenge-a',factorId},error:null}),
          verify:async({factorId})=>{const factor=mfaFactors.find(f=>f.id===factorId);if(factor)factor.status='verified';authAal2=true;return {data:{},error:null};},
          unenroll:async({factorId})=>{const index=mfaFactors.findIndex(f=>f.id===factorId);if(index>=0)mfaFactors.splice(index,1);authAal2=false;return {data:{},error:null};}
        }
      },
      from:table=>({update:values=>({eq:async(column,id)=>{assert.equal(table,'asikon_profiles');assert.equal(column,'id');assert.equal(id,uid);Object.assign(state.profile,values);return {data:state.profile,error:null};}})}),
      storage:{from:bucket=>({upload:async(path,file,options)=>{assert.equal(bucket,'asikon-private-library');avatarUploads.push({path,file,options});return {data:{path},error:null};},remove:async paths=>{avatarRemovals.push(...paths);return {data:paths,error:null};}})}
    },
    rpc:async(name,args)=>{
      if(name==='submit_practice'){
        const row={id:args.p_request,topic_id:args.p_topic,correct:args.p_answer==='5/6',answer:args.p_answer,created_at:now};state.attempts.push(row);return row;
      }
      if(name==='add_personal_task'){
        const row={id:'personal-task-a',user_id:uid,title:args.p_title,due_date:args.p_due_date,status:'planned',source_key:'personal:personal-task-a',minutes:args.p_minutes,created_at:now};
        state.tasks.push(row);return row;
      }
      if(name==='change_task'){
        const row=state.tasks.find(task=>task.id===args.p_id);if(row)row.status=args.p_status;return row;
      }
      if(name==='remove_personal_task'){
        state.tasks=state.tasks.filter(task=>task.id!==args.p_id);return null;
      }
      if(name==='save_checkin'){
        const row={id:args.p_id,topic_id:args.p_topic,responses:args.p_responses,summary:args.p_summary,next_task:args.p_next_task,status:'draft',created_at:now,local_date:now.slice(0,10)};
        state.checkins=[row];return structuredClone(row);
      }
    },
    insert: async (table, row) => {assert.equal(table,'notes');state.notes.push({...row,id:'note-a',created_at:now});},
    server:async(path,body)=>{
      if(body.action==='complete-checkin'){
        const row={...state.checkins[0],status:'completed',summary:body.summary,next_task:body.next_task,completed_at:now};state.checkins=[row];return {checkin:row};
      }
    }
  };
  window.eval(bundle.outputFiles[0].text);
  const pause=()=>new Promise(resolve=>setTimeout(resolve,50));
  const click=async(selector)=>{const node=window.document.querySelector(selector);assert.ok(node,selector);node.click();await pause();};
  const go=async(route)=>{
    if(route==='home'){
      await click('#nav-home');
      return;
    }
    if(route==='chat'){if(window.document.querySelector('#nav-chat'))await click('#nav-chat');return;}
    if(route==='learn'){if(window.document.querySelector('#nav-learn'))await click('#nav-learn');return;}
    if(route==='more'){if(window.document.querySelector('#nav-more'))await click('#nav-more');return;}
  };
  await pause();
  assert.doesNotMatch(window.document.getElementById('app-root').textContent,/Loading your learning record|Opening your study space/);
  releaseSnapshot();
  await pause();
  assert.equal(window.document.querySelector('h1').textContent,'Asikon');
  assert.equal(window.document.querySelectorAll('.bottom-nav > *').length,4);
  assert.deepEqual([...window.document.querySelectorAll('.bottom-nav > *')].map(node=>node.id),['nav-home','nav-learn','nav-chat','nav-more']);
  assert.ok(window.document.querySelector('#nav-learn .learning-medal-icons'));
  assert.ok(window.document.querySelector('#nav-chat .nav-icon svg'));
  assert.ok(window.document.querySelector('#nav-more .nav-icon svg'));
  assert.ok(window.document.querySelector('#nav-chat .nav-label'));
  assert.ok(window.document.querySelector('#nav-more .nav-label'));
  assert.ok(window.document.querySelector('#nav-home .home-svg-outline'));
  assert.ok(window.document.querySelector('#nav-home .home-svg-filled'));
  assert.ok(window.document.querySelector('.profile-icon .profile-svg-icon'));
  assert.ok(window.document.querySelector('.home-checkin .bell-svg-icon'));
  assert.ok(window.document.querySelector('.home-teacher .like-svg-icon'));
  assert.ok(window.document.querySelector('.home-overview'));
  assert.equal(window.document.querySelector('.home-overview').firstElementChild.querySelector('h2').textContent,'Daily Call');
  assert.ok(window.document.querySelector('#home-tasks'));
  assert.equal(window.document.querySelector('.home-call-hero [data-route="settings"]'),null);
  assert.equal(window.document.querySelector('.home-progress-highlight progress').max,100);
  const todayCard=window.document.querySelector('#home-tasks .home-task-card');
  assert.ok(todayCard);
  assert.equal(todayCard.querySelectorAll('.home-task-quick-actions button').length,3);
  assert.equal(todayCard.querySelector('.home-task-schedule').hidden,true);
  await click('#home-tasks [data-action="home-task-calendar"]');
  assert.equal(todayCard.querySelector('.home-task-schedule').hidden,false);
  assert.equal(todayCard.querySelector('.home-task-schedule input').type,"date");
  await click('#home-tasks [data-action="home-task-calendar"]');
  assert.equal(todayCard.querySelector('.home-task-schedule').hidden,true);
  assert.ok(window.document.querySelector('.home-progress-footer [data-tab="progress"]'));
  await click('a.home-call-history-link');
  assert.equal(window.location.hash,'#calls');
  assert.match(window.document.querySelector('.call-history-list').textContent,/Reviewed fractions/);
  assert.ok(window.document.querySelector('.page-call-settings [data-pilot-pref="lang"]'));
  assert.equal(window.document.querySelectorAll('.page-call-settings').length,1);
  const reminderForm=window.document.querySelector('[data-form="call-reminder"]');
  assert.equal(reminderForm.elements.checkin_time.value,'19:00');
  assert.ok(window.document.querySelector('#nav-home[aria-current="page"]'));
  await click('a.call-history-back');
  assert.equal(window.document.querySelector('#nav-dashboard'),null);
  await click('.home-call-hero [data-action="open-voice"]');
  const homeCall=window.document.querySelector('#voice-checkin-dialog[open]');
  assert.ok(homeCall,'Home and Chat share the same call dialog');
  homeCall.dispatchEvent(new window.Event('close')); await pause();
  assert.equal(window.location.hash,'#home');
  assert.match(window.document.body.textContent,/Today’s progress/);
  await go('chat');
  assert.ok(window.document.querySelector('.chat-page'));
  assert.ok(window.document.querySelector('.bottom-nav.chat-composer-nav'),'Chat should show its floating message composer.');
  assert.ok(window.document.querySelector('.bottom-chat-composer'),'The composer should remain in the chat page.');
  const chatNav=window.document.querySelector('.bottom-nav:not(.chat-composer-nav)');
  assert.ok(chatNav,'The four-item navigation must remain visible below the composer.');
  assert.equal(chatNav.children.length,4);
  assert.ok(chatNav.querySelector('#nav-chat[aria-current="page"]'));
  assert.equal(window.document.querySelectorAll('.bottom-nav').length,2);
  assert.ok(window.document.querySelector('#asikon-menu'),'The chat-only sidebar should be mounted on the Chat page.');
  assert.ok(window.document.querySelector('[data-action="voice-checkin"]'),'The voice-call action should remain in the Chat header.');
  assert.equal(window.document.querySelectorAll('.simple-chat-header [data-action="chat-menu"]').length,1,'Only the Chat header menu button should open the sidebar.');
  await go('home');
  await go('more');
  assert.ok(window.document.querySelector('.more-page'));
  assert.equal(window.document.querySelector('#asikon-menu'),null,'The Chat sidebar must not replace the original More page.');
  const moreView=window.document.querySelector('#more-panel');
  assert.match(moreView.textContent,/Study tools/);
  assert.deepEqual([...moreView.querySelectorAll("h2")].map(node=>node.textContent),["Study tools","Help & research"]);
  assert.equal(moreView.querySelectorAll(".more-tile-icon svg[stroke='currentColor']").length,6);
  assert.equal(moreView.querySelectorAll(".more-tile-description").length,6);
  assert.doesNotMatch(moreView.textContent,/Dashboard|Settings & privacy|Export my records|Sign out|Account security/);
  assert.equal(moreView.querySelectorAll('[data-action="more-open"][data-tab="planning"]').length,1);
  await go('home');
  let releaseRoute;
  routeGate={route:'profile',promise:new Promise(resolve=>releaseRoute=resolve)};
  await click('[aria-label="Open profile"]');
  assert.ok(window.document.querySelector('.profile-page'),'Destination page should render immediately while its data refreshes');
  assert.equal(window.document.querySelector('main').getAttribute('inert'),null,'Pending route data must not block navigation controls');
  assert.ok(window.document.querySelector('main').getAttribute('aria-busy'),'The destination can indicate a background refresh without blocking interaction');
  assert.doesNotMatch(window.document.body.textContent,/Opening your learning space/,'Navigation must not show a replacement loading screen');
  await go('home');
  releaseRoute();routeGate=null;await pause();
  assert.ok(window.document.querySelector('.home-overview'),'A late route response must not replace the current page');
  const profileLoads=snapshotLoads.filter(route=>route==='profile').length;
  await click('[aria-label="Open profile"]');
  assert.ok(window.document.querySelector('.profile-page'));
  assert.equal(window.document.querySelector('.profile-page-heading'),null,'The unnecessary Profile page heading should be removed');
  assert.equal(window.document.querySelector('.brand'),null);
  assert.ok(window.document.querySelector('.profile-backdrop'));
  assert.equal(window.document.querySelectorAll('.profile-ring-item').length,2);
  assert.equal(window.document.querySelector('.profile-social-stats'),null,'Duplicate profile statistics should be removed');
  assert.equal(window.document.querySelector('.profile-page .profile-heading-actions'),null,'Profile page should not show an Edit button');
  assert.equal(window.document.querySelector('.topbar .profile-icon'),null,'The redundant profile shortcut should be hidden on the Profile page');
  assert.ok(window.document.querySelector('[data-action="profile-tab"][data-value="learning"]'));
  assert.ok(window.document.querySelector('[data-action="profile-tab"][data-value="results"]'));
  assert.equal(window.document.querySelector('[data-action="profile-tab"][data-value="about"]'),null,'Personal information must be moved out of Profile tabs');
  assert.equal(window.document.querySelector('[data-action="profile-tab"][data-value="settings"]'),null,'Settings must be managed from the main Settings page');
  assert.match(window.document.body.textContent,/Upcoming learning/);
  await click('[data-action="profile-tab"][data-value="learning"]');
  assert.match(window.document.body.textContent,/Courses & topics/);
  assert.match(window.document.body.textContent,/Fractions/);
  await click('[data-action="profile-tab"][data-value="results"]');
  assert.match(window.document.body.textContent,/Previous practice results/);
  await click('[data-action="profile-tab"][data-value="library"]');
  assert.match(window.document.querySelector('.profile-library').textContent,/My documents.*Saved links/s);
  await click('[data-action="profile-tab"][data-value="downloads"]');
  assert.ok(window.document.querySelector('input[data-change="profile-download"]'));
  assert.match(window.document.querySelector('.profile-downloads').textContent,/stay on this device/);

  await click('[data-action="profile-tab"][data-value="overview"]');
  assert.equal(snapshotLoads.filter(route=>route==='profile').length,profileLoads,'Completed profile request should be reused');
  await go('home');
  await click('#teacher-feedback [data-action="open-dashboard"]');
  assert.match(window.document.body.textContent,/No verified teacher/);
  await go('home');
  await go('learn');
  await click('[aria-label="Open Library"]');
  await click('[data-action="topic"]');
  assert.match(window.document.body.textContent,/What is 1\/2/);
  const practice=window.document.querySelector('[data-form="practice"]');practice.elements.answer.value='5/6';
  practice.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await pause();
  assert.equal(state.attempts.length,1);assert.match(window.document.body.textContent,/Correct answer/);
  await go('chat');await click('[data-action="chat-menu"]');await click('[data-action="chat-mode"][data-value="checkin"]');await click('[data-action="begin-checkin"]');
  for(let i=0;i<7;i++){
    const form=window.document.querySelector('[data-form="checkin-answer"]');assert.ok(form);
    form.elements.answer.value=i===5?'3':`Response ${i+1}`;
    form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await pause();
  }
  const complete=window.document.querySelector('[data-form="checkin-complete"]');assert.ok(complete);
  complete.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await pause();
  assert.equal(state.checkins[0].status,'completed');assert.match(window.document.body.textContent,/Check-in complete/);
  window.location.hash='#dashboard';await pause();assert.equal(window.location.hash,'#home/overview');assert.ok(window.document.querySelector('#nav-home[aria-current="page"]'));assert.ok(window.document.querySelector('#home-study-details'));
  await click('[data-action="dashboard-tab"][data-value="planning"]');assert.match(window.document.body.textContent,/Planning/);
  assert.equal(window.document.querySelector('[data-focus-clock]').textContent,'25:00');
  await click('[data-action="focus-toggle"]');
  assert.match(window.document.querySelector('[data-action="focus-toggle"]').textContent,/Pause/);
  await click('[data-action="focus-toggle"]');
  assert.match(window.document.querySelector('[data-action="focus-toggle"]').textContent,/Resume/);
  const personal=window.document.querySelector('[data-form="personal-task"]');
  personal.elements.title.value='Review fractions';
  personal.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await pause();
  assert.match(window.document.body.textContent,/Review fractions/);
  await click('[data-action="personal-task-toggle"]');
  assert.match(window.document.body.textContent,/Reopen/);
  const reflection=window.document.querySelector('[data-form="reflection"]');
  reflection.elements.learned.value='Common denominators';
  reflection.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await pause();
  assert.equal(state.notes.length,1);
  assert.match(window.document.body.textContent,/Common denominators/);
  await click('[data-action="dashboard-tab"][data-value="progress"]');assert.match(window.document.body.textContent,/Your knowledge map/);
  await go('chat');
  await click('[data-action="chat-menu"]');
  assert.ok(window.document.querySelector('#asikon-menu[open]'));
  assert.ok(window.document.querySelector('#asikon-menu .chat-drawer'));
  assert.ok(window.document.querySelector('#asikon-menu #session-select'));
  assert.equal(window.document.querySelector('#asikon-menu [data-action="menu-route"]'),null);
  assert.ok(window.document.querySelector('.app-menu-history-list'));
  assert.ok(window.document.querySelector('#chat-drawer-scroll'),'Navigation and history should live inside the scrollable drawer region');
  assert.equal(window.document.querySelectorAll('.app-menu-history-list .chat-history-item').length,65,'Every loaded conversation should remain available in the menu');
  assert.equal(window.document.querySelector('.chat-drawer-footer').parentElement.classList.contains('chat-drawer-scroll'),false,'New, Search and Settings must remain outside the scrolling area');
  const menuCss=await readFile(new URL('../docs/student-app/phase1.css',import.meta.url),'utf8');
  assert.ok(menuCss.includes('.chat-drawer-scroll'),'A dedicated scroll area should be styled');
  assert.ok(menuCss.includes('overflow-y:auto !important'),'The menu must allow vertical scrolling');
  await click('[data-action="menu-search"]');
  assert.ok(window.document.querySelector('.search-page'));
  const globalSearch=window.document.querySelector('#global-search-input');
  assert.ok(globalSearch,'Search screen should expose a keyboard-ready input.');
  globalSearch.value='fractions';
  globalSearch.dispatchEvent(new window.Event('input',{bubbles:true}));
  assert.match(window.document.querySelector('#search-content').textContent,/Search results/);
  globalSearch.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
  assert.ok(window.localStorage.getItem('asikon.search.recent.'+uid));
  await click('[data-action="close-search"]');
  await click('[data-action="chat-menu"]');
  await click('[data-action="menu-settings"]');
  assert.ok(window.document.querySelector('.settings-page'));
  assert.ok(window.document.querySelector('#settings-search'));
  for(const label of ['Account','Account security','Study reminders','Research privacy','Your data & account','Backup & restore','Reduce motion','Chat usage']) {
    assert.ok(window.document.querySelector('.settings-page').textContent.includes(label),'Settings should expose '+label);
  }
  assert.equal(window.document.querySelector(".settings-page form"),null,"Settings starts as a simple menu");
  await click('[data-action="settings-open"][data-target="account"]');
  assert.match(window.document.querySelector('.settings-account-page').textContent,/student@example.test/);
  assert.ok(window.document.querySelector('[aria-label="Edit profile picture"]'));
  assert.equal(window.document.querySelector('.settings-account-page form'),null);
  await click('[data-action="settings-open"][data-target="personal"]');
  assert.ok(window.document.querySelector('[data-form="profile"]'));
  assert.equal(window.document.querySelector('[data-change="profile-avatar"]'),null,"Open only the requested editor");
  await click('[data-action="settings-back"]');
  assert.ok(window.document.querySelector('.settings-account-page'),"Editor Back should return to Account");
  await click('[data-action="settings-back"]');
  await click('[data-action="settings-open"][data-target="security"]');
  assert.ok(window.document.querySelector('.settings-security-page'));
  assert.match(window.document.body.textContent,/Change email address/);
  assert.match(window.document.body.textContent,/Change password/);
  assert.match(window.document.body.textContent,/Sign out other sessions/);
  await click('[data-action="security-enroll"]');
  assert.ok(window.document.querySelector('.security-qr'),'Authenticator setup should display the QR code');
  assert.ok(window.document.querySelector('[data-form="mfa-enroll"]'));
  const enrollForm=window.document.querySelector('[data-form="mfa-enroll"]');
  enrollForm.elements.code.value='123456';
  enrollForm.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
  await pause();
  assert.equal(mfaFactors[0].status,'verified','TOTP should be marked verified only after a valid code is submitted');
  assert.match(window.document.body.textContent,/Enabled/);
  assert.equal(window.document.querySelector('[data-security-disclosure="security-email"]').open,false);
  await click('[data-security-disclosure="security-email"] summary');
  const emailForm=window.document.querySelector('[data-form="security-email"]');
  emailForm.elements.email.value='new@example.test';
  emailForm.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
  await pause();
  assert.equal(authUpdates.at(-1).email,'new@example.test','Email changes should use Supabase Auth');
  assert.equal(window.document.querySelector('[data-security-disclosure="security-password"]').open,false);
  await click('[data-security-disclosure="security-password"] summary');
  const passwordForm=window.document.querySelector('[data-form="security-password"]');
  passwordForm.elements.current_password.value='OldPassword!123';
  passwordForm.elements.password.value='NewPassword!2026';
  passwordForm.elements.confirm_password.value='NewPassword!2026';
  passwordForm.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
  await pause();
  assert.equal(authUpdates.at(-1).password,'NewPassword!2026','Password changes should use Supabase Auth');
  assert.equal(authUpdates.at(-1).current_password,'OldPassword!123');
  await click('[data-security-disclosure="security-sessions"] summary');
  await click('[data-action="security-signout-others"]');
  assert.ok(signOutScopes.includes('others'),'Other sessions should be revocable without signing out the current device');
  await click('[data-action="settings-back"]');
  assert.ok(window.document.querySelector('#settings-search'));
  const settingsSearch=window.document.querySelector('#settings-search');
  settingsSearch.value='voice';
  settingsSearch.dispatchEvent(new window.Event('input',{bubbles:true}));
  assert.ok(!window.document.querySelector('.settings-row[data-search*="voice"]').hidden);
  await click('[data-action="close-settings"]');
  await click('[data-action="chat-menu"]');
  await click('[data-action="close-menu"]');
  assert.equal(window.document.querySelector('#asikon-menu[open]'),null);
  await click('[data-action="chat-menu"]');
  await click('[data-action="chat-mode"][data-value="guided"]');
  assert.match(window.document.body.textContent,/What is 1\/2/);
  await click('[data-action="chat-menu"]');
  await click('[data-action="chat-mode"][data-value="tutor"]');assert.match(window.document.body.textContent,/What are we learning today\?/);assert.match(window.document.body.textContent,/Server error — retry/);
  assert.equal(window.document.querySelector('.ai-chat-mode-switch'),null);
  assert.equal(window.document.querySelector('.chat-session-bar'),null);
  await click('[data-action="voice-checkin"]');
  assert.ok(window.document.querySelector('#voice-checkin-dialog[open]'));
  await click('[data-start]');
  const answer=window.document.querySelector('[data-pilot-body] textarea');
  answer.value='I can add fractions';answer.dispatchEvent(new window.Event('input'));
  await click('[data-answer]');
  assert.match(window.document.querySelector('[data-question]').textContent,/1\/2/);
  answer.value='5/6';await click('[data-answer]');
  assert.match(window.document.querySelector('[data-question]').textContent,/Correct/);
  await click('[data-end]');
  assert.match(window.document.querySelector('[data-field="learned"]').value,/What is/);
  await click('[data-save]');
  assert.match(window.localStorage.getItem('asikon-guided:'+uid+':last'),/What is/);
  await click('[data-pilot-close]');
  window.document.querySelector('#voice-checkin-dialog').dispatchEvent(new window.Event('close'));
  const aiBottomBar=window.document.querySelector('.bottom-nav');
  assert.ok(aiBottomBar?.classList.contains('chat-composer-nav'),'AI Tutor should replace the icon nav with the message bar');
  const aiComposer=window.document.querySelector('.bottom-chat-composer');
  assert.ok(aiComposer,'AI message composer should occupy the bottom navigation slot');
  assert.equal(aiComposer.querySelector('.chat-composer-caution'),null);
  assert.ok(aiComposer.querySelector('.chat-composer-input-row').firstElementChild.classList.contains('chat-composer-plus'));
  const chatBrand=window.document.querySelector('.chat-header-title h1');
  assert.equal(chatBrand.textContent.trim(),'');
  assert.equal(chatBrand.querySelector('img').alt,'Asikon');
  const aiBottomInput=aiComposer.querySelector('textarea[name="content"]');
  assert.ok(aiBottomInput,'AI message textarea should be available in the composer');
  assert.equal(aiBottomInput.disabled,false,'AI message input must remain editable when the AI service is offline');
  assert.match(aiBottomInput.placeholder,/Message Asikon/);
  assert.ok(aiComposer.querySelector('[data-action="new-session"]'),'Plus control should start a new conversation');
  assert.ok(aiComposer.querySelector('[data-action="voice-input"]'),'Microphone control should be available');
  const plusMenu=aiComposer.querySelector('.chat-plus-menu');
  assert.equal(plusMenu.open,false);
  assert.ok(plusMenu.querySelector('select[name="model_preference"]'));
  plusMenu.querySelector('summary').click();
  assert.equal(plusMenu.open,true);
  plusMenu.querySelector('summary').click();
  const aiSend=aiComposer.querySelector('button[type="submit"]');
  assert.ok(aiSend,'AI composer should include a send button');
  assert.equal(aiSend.hidden,true,'Send button should stay hidden until the student types');
  aiBottomInput.value='Explain this topic';
  aiBottomInput.dispatchEvent(new window.Event('input',{bubbles:true}));
  assert.equal(aiSend.hidden,false,'Send button should appear after typing');
  assert.equal(aiComposer.querySelector('[data-action="voice-input"]').hidden,true,'Microphone should switch to Send while typing');
  assert.equal(window.document.querySelector('.ai-chat-room form[data-form="ai"]'),null,'AI composer should not be duplicated inside the chat panel');
  const html=window.document.documentElement;
  window.matchMedia=()=>({matches:true});
  const dockAnchor=window.document.querySelector(".chat-keyboard-anchor");
  let fixedBottom=740;
  dockAnchor.getBoundingClientRect=()=>({bottom:fixedBottom});
  viewport.dispatchEvent(new window.Event("resize"));
  aiBottomInput.focus();
  assert.equal(html.classList.contains("chat-keyboard-open"),false,"Focus alone must not lift the composer");
  viewport.height=420;
  viewport.dispatchEvent(new window.Event("resize"));
  assert.equal(html.classList.contains("chat-keyboard-open"),true);
  assert.equal(html.style.getPropertyValue("--chat-keyboard-offset"),"320px","Visual-only resize should lift by the measured gap");
  viewport.offsetTop=24;
  viewport.dispatchEvent(new window.Event("scroll"));
  assert.equal(html.style.getPropertyValue("--chat-keyboard-offset"),"296px","Viewport panning must not double-count keyboard offset");
  fixedBottom=444;
  viewport.dispatchEvent(new window.Event("resize"));
  assert.equal(html.classList.contains("chat-keyboard-open"),true);
  assert.equal(html.style.getPropertyValue("--chat-keyboard-offset"),"0px","An already resized fixed area must not remove keyboard height twice");
  aiBottomInput.blur();
  viewport.dispatchEvent(new window.Event("resize"));
  assert.equal(html.classList.contains("chat-keyboard-open"),true,"Tapping Plus/Send must not move the dock while the IME is visible");
  viewport.height=740;viewport.offsetTop=0;fixedBottom=740;
  viewport.dispatchEvent(new window.Event("resize"));
  assert.equal(html.classList.contains("chat-keyboard-open"),false);
  assert.equal(html.style.getPropertyValue("--chat-keyboard-offset"),"");
  window.matchMedia=()=>({matches:false});
  await click('[data-action="chat-menu"]');
  await click('[data-action="chat-mode"][data-value="checkin"]');
  assert.equal(window.document.querySelectorAll('.bottom-nav > *').length,4,'Daily Check-in should show the four-icon navigation');
  assert.equal(window.document.querySelector('.bottom-nav.chat-composer-nav'),null,'Daily Check-in should not show the AI composer.');assert.match(window.document.body.textContent,/7 thoughtful prompts/);
  await click('[aria-label="Open profile"]');assert.match(window.document.body.textContent,/student@example.test/);
  assert.ok(window.document.querySelector('.profile-social-card'),'Profile should keep the compact identity panel');
  assert.ok(window.document.querySelector('.profile-study-rings'),'Profile should show learning metrics');
  await click('[data-action="profile-tab"][data-value="activity"]');
  assert.match(window.document.body.textContent,/Activity timeline/);
  assert.equal(window.document.querySelector('[data-action="profile-tab"][data-value="about"]'),null);
  assert.equal(window.document.querySelector('[data-action="profile-tab"][data-value="settings"]'),null);
  await go('more');
  await click('[aria-label="Open settings"]');
  assert.equal(window.document.querySelector('[data-change="profile-avatar"]'),null);
  await click('[data-action="settings-open"][data-target="account"]');
  await click('[aria-label="Edit profile picture"]');
  const photoInput=window.document.querySelector('[data-change="profile-avatar"]');
  const photoFile=new window.File(['image-bytes'],'profile.png',{type:'image/png'});
  Object.defineProperty(photoInput,'files',{configurable:true,value:[photoFile]});
  photoInput.dispatchEvent(new window.Event('change',{bubbles:true}));
  await pause();
  assert.equal(avatarUploads.length,1,'Selecting a profile picture should upload it to private storage');
  assert.match(state.profile.avatar_path,/^student-a\/profile\/.+\.png$/);
  assert.ok(window.document.querySelector('.profile-avatar-image'),'The uploaded profile picture should appear in the identity card');
  const uploadedPath=state.profile.avatar_path;
  await click('[data-action="remove-profile-avatar"]');
  assert.equal(state.profile.avatar_path,null,'Removing the photo should clear the saved profile path');
  assert.ok(avatarRemovals.includes(uploadedPath),'Removing the photo should delete the private storage object');
  assert.equal(window.document.querySelector('.profile-avatar-image'),null,'The avatar should return to initials after removal');
  window.localStorage.setItem('asikon.student.preview.v1', JSON.stringify({version:1,profile:{name:'Old student'},attempts:[],tasks:[{title:'Old task',id:'old-1',createdAt:1}]}));
  await click('[data-action="settings-back"]');
  await click('[data-action="settings-back"]');
  await click('[data-action="close-settings"]');
  await go('home');
  await click('[aria-label="Open profile"]');
  await go('more');await click('[aria-label="Open settings"]');
  await click('[data-action="settings-open"][data-target="data"]');
  await click('[data-action="read-demo"]');
  assert.match(window.document.body.textContent,/Old task/);
  assert.match(window.document.body.textContent,/current account records are unchanged/i);
  await click('[data-action="signout"]');
  assert.match(window.document.body.textContent,/Welcome back/);
  assert.doesNotMatch(window.document.body.textContent,/student@example.test|Response 1/);
  await new Promise(resolve=>setTimeout(resolve,250));
  const loginForm=window.document.querySelector('[data-form="auth"]');
  assert.ok(loginForm,'Signed-out users should see the login form');
  loginForm.elements.email.value='student@example.test';
  loginForm.elements.password.value='ExistingPassword!123';
  loginForm.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
  await new Promise(resolve=>setTimeout(resolve,150));
  assert.equal(signInCalls,1,'The password form should call Supabase sign-in once. UI: '+window.document.body.textContent.slice(0,300));
  assert.ok(window.document.querySelector('.auth-mfa-page'),'Accounts with an authenticator must complete MFA before the app opens. UI: '+window.document.body.textContent.slice(0,500)+'; notice: '+window.document.getElementById('notification').textContent+'; factor: '+JSON.stringify(mfaFactors));
  const loginMfaForm=window.document.querySelector('[data-form="auth-mfa"]');
  loginMfaForm.elements.code.value='123456';
  loginMfaForm.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
  await pause();
  assert.ok(window.document.querySelector('.shell'),'A verified MFA challenge should complete sign-in');
});

test('pilot test reminder becomes due after two minutes, belongs to its owner and fires once', async t=>{
 const {consumeTest,bindPrefs}=await import('../docs/student-app/src/pilot-call.js');
 const dom=new JSDOM('<button data-pilot-test>Test</button>',{url:'https://example.test'});
 const beforeWindow=globalThis.window,beforeStore=globalThis.localStorage;
 Object.defineProperty(globalThis,'window',{value:dom.window,configurable:true});
 Object.defineProperty(globalThis,'localStorage',{value:dom.window.localStorage,configurable:true});
 t.after(()=>{Object.defineProperty(globalThis,'window',{value:beforeWindow,configurable:true});Object.defineProperty(globalThis,'localStorage',{value:beforeStore,configurable:true});dom.window.close();});
 let now=10000;t.mock.method(Date,'now',()=>now);
 bindPrefs(dom.window.document,'student-a',()=>{});
 dom.window.document.querySelector('button').click();
 now+=119999;assert.equal(consumeTest('student-a'),false);
 now++;assert.equal(consumeTest('student-b'),false);assert.equal(consumeTest('student-a'),true);
 assert.equal(consumeTest('student-a'),false);
});

test('guided call uses the server start time, reviews at fourteen minutes, stops at fifteen and recalls the approved task',async t=>{
  const pilot=await build({entryPoints:[new URL('../docs/student-app/src/pilot-call.js',import.meta.url).pathname],bundle:true,format:'iife',globalName:'pilot',write:false});
  const {window}=new JSDOM('<body></body>',{url:'https://asikon.test/',runScripts:'outside-only'});
  t.after(()=>window.close());
  window.eval(pilot.outputFiles[0].text);
  window.document.body.innerHTML=window.pilot.pilotDialog();
  const dialog=window.document.querySelector('dialog');
  let tick,now=Date.parse('2026-12-12T12:00:00Z'),start=now,stops=0;
  window.Date.now=()=>now;window.setInterval=fn=>{tick=fn;return 1;};
  window.AsikonAndroid={stopTutorSpeech(){stops++;},speakTutor(){return true;}};
  const client={rpc:async()=>({data:new Date(start).toISOString()})};
  const bind=notes=>window.pilot.bindPilot(dialog,{id:'student',zone:'UTC',topic:'Fractions',topicId:'topic',questions:[],attempts:[],notes,client,onClose(){}});
  bind([{source_key:'guided-2026-12-11',content:'Next practice task: Try two fraction sums'}]);
  await dialog.querySelector('[data-start]').onclick();
  assert.match(dialog.querySelector('[data-question]').textContent,/Try two fraction sums/);
  now=start+840000;tick();assert.match(dialog.querySelector('[data-question]').textContent,/One minute left/);
  now=start+900000;tick();assert.equal(dialog.querySelector('time'),null);
  assert.ok(dialog.querySelector('[data-save]'));assert.ok(stops>0);
  window.pilot.stopPilot();
});


test("AI chat shows ready, guided-only, auth and server-error states with a working Retry button", async t => {
  const dom = new JSDOM('<div id="app-root"></div><p id="notification" hidden></p>', {
    url:"https://asikon.test/",runScripts:"outside-only",
  });
  t.after(() => dom.window.close());
  const window = dom.window;
  window.scrollTo = () => {};
  window.HTMLDialogElement.prototype.showModal = function(){this.setAttribute("open","");};
  window.HTMLDialogElement.prototype.close = function(){this.removeAttribute("open");};
  const now = new Date().toISOString();
  let session = {access_token:"first-access-token",user:{id:"chat-student-a",email:"student@example.test"}};
  let authCallback;
  let requestCount = 0;
  const statusResponses = [
    {status:403,body:{configured:false,mode:"guided-only",reason:"verify-email"}},
    {status:401,body:{configured:false,mode:"guided-only",reason:"sign-in"}},
    {status:503,body:{configured:false,mode:"guided-only",reason:"server-error"}},
    {status:200,body:{configured:false,mode:"guided-only",reason:"no-model-provider",remaining:20}},
    {status:200,body:{configured:true,mode:"ai",reason:null,remaining:17}},
  ];
  window.fetch = async (url, options={}) => {
    assert.equal(url,"/api/ai-chat");
    assert.equal(options.method,"GET");
    requestCount++;
    const next = statusResponses.shift();
    assert.ok(next,"Unexpected extra AI status request");
    return {ok:next.status>=200 && next.status<300,status:next.status,json:async()=>next.body};
  };
  const stateFor = uid => ({
    profile:{id:uid,name:"Alex",timezone:"UTC",daily_minutes:30,checkin_time:"19:00",reminder_enabled:false,consent_at:now,avatar_path:null},
    courses:[{id:"course-a",title:"Math",priority:1}],
    topics:[{id:"topic-a",course_id:"course-a",title:"Fractions",practice_key:"fractions"}],
    tasks:[],attempts:[],checkins:[],notes:[],activity_events:[],
    conversation_sessions:[],practice_questions:[],
  });
  window.testCloud = {
    connect:async()=>true,
    checked:result=>{if(result.error)throw result.error;return result.data;},
    snapshot:async()=>stateFor(session.user.id),
    rpc:async()=>({}),
    server:async()=>({}),
    insert:async()=>({}),
    allRows:async()=>[],
    client:{auth:{
      getSession:async()=>({data:{session},error:null}),
      mfa:{
        getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:"aal1",nextLevel:"aal1"},error:null}),
        listFactors:async()=>({data:{totp:[],phone:[]},error:null}),
      },
      onAuthStateChange:callback=>{authCallback=callback;return {data:{subscription:{unsubscribe(){}}}};},
    }},
  };
  window.eval(bundle.outputFiles[0].text);
  const pause = (ms=45) => new Promise(resolve=>setTimeout(resolve,ms));
  const click = async selector => {
    const node=window.document.querySelector(selector);
    assert.ok(node,selector);
    node.click();
    await pause();
  };
  await pause(90);
  assert.equal(requestCount,1,"Startup should check AI status once");
  await click("#nav-chat");
  assert.match(window.document.body.textContent,/Verify your email/);
  assert.ok(window.document.querySelector('[data-action="retry-ai-status"]'));

  await click('[data-action="retry-ai-status"]');
  assert.equal(requestCount,2,"Retry must perform another GET");
  assert.match(window.document.body.textContent,/Please sign in again/);

  await click('[data-action="retry-ai-status"]');
  assert.equal(requestCount,3);
  assert.match(window.document.body.textContent,/Server error — retry/);

  await click('[data-action="retry-ai-status"]');
  assert.equal(requestCount,4);
  assert.match(window.document.body.textContent,/Guided practice mode \(AI not configured\)/);
  assert.equal(window.document.querySelector('[data-action="retry-ai-status"]'),null);

  session = {access_token:"second-access-token",user:{id:"chat-student-b",email:"student-b@example.test"}};
  authCallback("SIGNED_IN",session);
  await pause(100);
  assert.equal(requestCount,5,"A new signed-in user should trigger a fresh status check");
  await click("#nav-chat");
  assert.match(window.document.body.textContent,/Asikon AI is ready/);
  assert.equal(window.document.querySelector('[data-action="retry-ai-status"]'),null);
  assert.equal(window.document.querySelector(".chat-quota-warning"),null,"Only warn near the allowance");
  await click('[data-action="chat-menu"]');
  await click('[data-action="menu-settings"]');
  assert.equal(window.document.querySelector("#settings-chat-usage"),null);
  await click('[data-action="settings-open"][data-target="usage"]');
  assert.match(window.document.querySelector("#settings-chat-usage").textContent,/85% remaining/);
  assert.match(window.document.querySelector("#settings-chat-usage").textContent,/3 used.*17 left/);
  await click('[data-action="settings-back"]');
  await click('[data-action="close-settings"]');
});


test("AI tutor shows a retry action under the student message when reply saving fails", async t => {
  const dom = new JSDOM('<div id="app-root"></div><p id="notification" hidden></p>', {
    url:"https://asikon.test/",
    runScripts:"outside-only",
    pretendToBeVisual:true,
  });
  t.after(()=>dom.window.close());
  const window=dom.window;
  window.scrollTo=()=>{};
  window.fetch=async (url,options={}) => {
    if (String(url).endsWith("/api/ai-chat") && (options.method||"GET")==="GET")
      return {ok:true,status:200,json:async()=>({configured:true,mode:"ai",remaining:20,model_options:[{id:"groq",label:"GPT OSS"},{id:"gemini",label:"Gemini Flash"}]})};
    throw new Error("Unexpected browser fetch: "+String(url));
  };
  const uid="student-ai";
  const now=new Date().toISOString();
  const state={
    profile:{id:uid,name:"Alex",timezone:"UTC",daily_minutes:30,checkin_time:"19:00",reminder_enabled:false,consent_at:now,avatar_path:null},
    courses:[{id:"course-ai",title:"Math",priority:1}],
    topics:[{id:"topic-ai",course_id:"course-ai",title:"Fractions",practice_key:"fractions"}],
    tasks:[],attempts:[],checkins:[],notes:[],activity_events:[],focus_sessions:[],
    conversation_sessions:[],practice_questions:[],teacher_reviews:[],teachers:[],
    teacher_links:[],shared_reports:[],voice_sessions:[],announcements:[],call_preferences:[],
    resources:[],saved_resources:[],
  };
  const savedMessages=[];
  const requestIds=[];
  let authCallback, finishFirstReply;
  window.testCloud={
    connect:async()=>true,
    checked:result=>{if(result.error)throw result.error;return result.data;},
    snapshot:async options=>({...structuredClone(state),_route:options?.route||"home"}),
    client:{
      auth:{
        getSession:async()=>({data:{session:{access_token:"student-session-token",user:{id:uid,email:"student@example.test"}}},error:null}),
        onAuthStateChange:callback=>{authCallback=callback;},
        signOut:async()=>({data:{},error:null}),
        mfa:{
          getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:"aal1",nextLevel:"aal1"},error:null}),
          listFactors:async()=>({data:{totp:[],phone:[]},error:null}),
        },
      },
      from:table=>{
        assert.equal(table,"asikon_messages");
        return {select:()=>({eq:()=>({order:()=>({limit:async()=>({data:structuredClone(savedMessages),error:null})})})})};
      },
    },
    insert:async(table,row)=>{
      assert.equal(table,"conversation_sessions");
      const session={...row,id:"session-ai",created_at:now};
      state.conversation_sessions.push(session);
      return session;
    },
    server:async(path,body,method="POST")=>{
      assert.equal(path,"ai-chat");
      if(method==="GET") return {configured:true,mode:"ai",remaining:20};
      assert.equal(body.model_preference,"groq");
      requestIds.push(body.request_id);
      if(requestIds.length===1){
        await new Promise(resolve=>{finishFirstReply=resolve;});
        savedMessages.push({id:body.request_id,user_id:uid,session_id:body.session_id,role:"user",content:body.content,created_at:now});
        const error=new Error("The tutor could not save its reply — Retry");
        error.status=503;
        error.code="reply-save-failed";
        throw error;
      }
      savedMessages.push({id:"assistant-reply",user_id:uid,session_id:body.session_id,role:"assistant",content:"Retry succeeded.",created_at:now});
      return {reply:"Retry succeeded."};
    },
    rpc:async()=>null,
    allRows:async()=>[],
    legacyNotes:()=>[],
  };
  window.eval(bundle.outputFiles[0].text);
  const pause=()=>new Promise(resolve=>setTimeout(resolve,40));
  await pause();
  const chatLink=window.document.querySelector("#nav-chat");
  assert.ok(chatLink);
  chatLink.click();
  await pause();
  const form=window.document.querySelector('[data-form="ai"]');
  assert.ok(form);
  const select=form.elements.model_preference;
  assert.ok(select && !select.disabled);
  select.value="groq";
  select.dispatchEvent(new window.Event("change",{bubbles:true}));
  assert.equal(window.localStorage.getItem("asikon-chat-model:"+uid),"groq");
  form.elements.content.value="Explain fractions.";
  form.dispatchEvent(new window.Event("submit",{bubbles:true,cancelable:true}));
  await pause();
  assert.equal(requestIds.length,1);
  const indicator=window.document.querySelector(".asikon-chat-thinking[role='status']");
  assert.match(indicator.textContent,/Asikon is thinking/);
  assert.equal(indicator.querySelectorAll(".asikon-loading-wave[aria-hidden='true'] i").length,5);
  finishFirstReply();
  await pause();
  assert.equal(window.document.querySelector(".asikon-chat-thinking"),null);
  assert.match(window.document.querySelector("#conversation").textContent,/Explain fractions\./);
  const failure=window.document.querySelector(".chat-message-error[role='alert']");
  assert.ok(failure,"the failure must be shown beneath the saved student message");
  assert.match(failure.textContent,/The tutor could not save its reply — Retry/);
  const retry= failure.querySelector('[data-action="retry-ai-message"]');
  assert.ok(retry);
  assert.equal(retry.textContent,"Retry");
  retry.click();
  await pause();
  assert.equal(requestIds.length,2);
  assert.equal(requestIds[1],requestIds[0],"Retry must reuse the failed request ID and avoid a duplicate user message");
  assert.match(window.document.querySelector("#conversation").textContent,/Retry succeeded\./);
  assert.equal(window.document.querySelector(".chat-message-error"),null);
  assert.equal(window.document.querySelectorAll(".user-message").length,1);
});

test("new student sees one setup question at a time and can open Chat without creating course records", async t => {
  const dom=new JSDOM('<div id="app-root"></div><p id="notification" hidden></p>',{url:'https://asikon.test/#chat',runScripts:'outside-only'});
  t.after(()=>dom.window.close());
  const w=dom.window, d=w.document, uid="new-learner";
  w.scrollTo=()=>{};
  w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
  w.fetch=async()=>({ok:true,json:async()=>({configured:true,mode:"ai",remaining:20})});
  let profile=null, writes=0;
  w.testCloud={
    connect:async()=>true,checked:r=>{if(r.error)throw r.error;return r.data;},allRows:async()=>[],
    snapshot:async options=>({...Object.fromEntries(["courses","topics","tasks","attempts","checkins","notes","activity_events","conversation_sessions","practice_questions","call_preferences","announcements","teacher_reviews"].map(key=>[key,[]])),profile,_route:options.route}),
    client:{
      from:table=>{
        assert.equal(table,"asikon_profiles","onboarding writes only the learner profile");
        return {upsert:async (row,opts)=>{
          writes++;assert.equal(opts.onConflict,"id");assert.equal(opts.ignoreDuplicates,true);
          if(writes===1)return {error:new Error("Test timeout")};
          profile={...row,reminder_enabled:false,consent_at:new Date().toISOString()};return {data:null};
        }};
      },
      auth:{getSession:async()=>({data:{session:{access_token:"fixture",user:{id:uid,user_metadata:{full_name:"New learner"}}}}}),
        onAuthStateChange:()=>{},mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:"aal1",nextLevel:"aal1"}}),
          listFactors:async()=>({data:{totp:[],phone:[]}})}},
    },
    rpc:async()=>assert.fail("legacy onboarding RPC creates an unintended course"),
  };
  w.eval(bundle.outputFiles[0].text);
  const settle=()=>new Promise(resolve=>setTimeout(resolve,25));
  await settle();
  const form=d.querySelector('[data-form="onboard"]');
  assert.ok(form);
  assert.equal(form.querySelectorAll("[data-onboarding-step]:not([hidden])").length,1);
  assert.equal(form.querySelectorAll('[name="course"],[name="topic"],[name="practice_key"]').length,0);
  const next=()=>form.dispatchEvent(new w.Event("submit",{bubbles:true,cancelable:true}));
  form.elements.department.value="Computer Science"; next();
  form.elements.study_progress.value="Second semester"; next();
  form.elements.study_goal.value="Prepare for data structures"; next();
  form.querySelector("[data-onboarding-back]").click();
  assert.equal(form.elements.study_goal.value,"Prepare for data structures"); next();
  form.elements.daily_minutes.value="5"; next();
  assert.match(d.querySelector("[data-onboarding-position]").textContent,/Step 4/);
  form.elements.daily_minutes.value="60"; next();
  form.elements.checkin_time.value="20:30"; next();
  assert.match(form.querySelector("[data-onboarding-review]").textContent,/60 min.*20:30/);
  next();assert.equal(writes,0,"the test does not consent on the student's behalf");
  form.elements.consent.checked=true;next();await settle();
  assert.equal(writes,1);
  assert.match(form.querySelector("[data-onboarding-error]").textContent,/Try again/);
  assert.equal(form.elements.study_goal.value,"Prepare for data structures");
  next();await settle();await settle();
  assert.equal(writes,2);
  assert.equal(profile.daily_minutes,60);assert.equal(profile.checkin_time,"20:30");
  assert.equal(profile.department,"Computer Science");assert.equal(profile.onboarding_progress,"Second semester");
  assert.equal(profile.onboarding_goal,"Prepare for data structures");
  assert.equal(w.location.hash,"#chat");
  assert.ok(d.querySelector('#ai-message'));
});

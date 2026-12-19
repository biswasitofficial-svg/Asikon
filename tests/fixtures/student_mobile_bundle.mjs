// Bundle the real signed-in UI against deterministic, synthetic account data.
import {build} from "../../docs/node_modules/esbuild/lib/main.js";

const firstRun = process.argv.includes('--onboarding');
const result = await build({
  entryPoints: [new URL("../../docs/student-app/src/main.js", import.meta.url).pathname],
  bundle: true, format: "iife", write: false,
  plugins:[{
    name:"mobile-fixture",
    setup(build){
      build.onResolve({filter:/\.\/cloud\.js$/},()=>({path:"fixture",namespace:"fixture"}));
      build.onLoad({filter:/.*/,namespace:"fixture"},()=>({contents:`
        const id="mobile-pilot";
        const now=new Date().toISOString();
        const user={id,email:"mobile@example.test",email_confirmed_at:now};
        const rows=Object.fromEntries("tasks attempts checkins notes activity_events focus_sessions practice_questions teacher_reviews teachers teacher_links shared_reports voice_sessions announcements call_preferences resources saved_resources".split(" ").map(key=>[key,[]]));
        export const snapshot=async options=>({
          ...rows, _route:options?.route || "home",
          profile:${firstRun ? "null" : `{id, name:"Mobile learner", timezone:"Asia/Dhaka", daily_minutes:30, checkin_time:"20:00", reminder_enabled:false, consent_at:now,
            institution:"Institution".repeat(14)}`},
          courses:[{id:"personal",title:"LongCourseTitle".repeat(9),priority:1},{id:"secondary",title:"Second course",priority:2}],
          topics:[{id:"topic",course_id:"personal",title:"LongTopicName".repeat(10)}],
          platform_courses:[{id:"fixture-course",slug:"fundamentals-of-computer-engineering",level:"beginner",language_mode:"both",visibility:"public",status:"published"}],
          conversation_sessions:[{id:"fixture-chat",mode:"tutor",title:"Conversation".repeat(20),created_at:now}]
        });
        const messages=[{id:"long",role:"assistant",content:"LongChatWord".repeat(50)+"\\n\\n\x60\x60\x60text\\n"+"CodeLine".repeat(90)+"\\n\x60\x60\x60"}];
        const messageRows={select(){return this},eq(){return this},order(){return this},async limit(){return {data:messages}}};
        export const client={auth:{
          getSession:async()=>({data:{session:{access_token:"fixture-token",user}}}),
          onAuthStateChange:()=>{},
          mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:"aal1",nextLevel:"aal1"}}),listFactors:async()=>({data:{totp:[],phone:[]}})}
        },from:()=>messageRows};
        export const checked=result=>{if(result.error)throw result.error;return result.data};
        export const connect=async()=>true;
        export const rpc=async()=>null,server=async()=>({}),insert=async()=>({}),allRows=async()=>[],legacyNotes=()=>[];
      `}));
    }
  }]
});
process.stdout.write(result.outputFiles[0].text);

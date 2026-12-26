/** Isolated signup source-path regression; no actual accounts or network. */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { TERMS_VERSION, PRIVACY_VERSION } from "../lib/auth/legalVersions.js";
const baseline = process.argv.includes("--baseline");
const source = fs.readFileSync(new URL("../components/AuthForm.jsx", import.meta.url), "utf8");
const start=source.indexOf("  const finalizeAuthenticatedSession ="), end=source.indexOf("  const redirectToLoginForExistingEmail",start);
const rStart=source.indexOf("        const regData ="),rEnd=source.indexOf("    } catch (err) {",rStart);
const snippet=source.slice(start,end)+'\n(async()=>{if(mode==="signup"){\n'+source.slice(rStart,rEnd)+'\n})()';
const session={access_token:"test-token",refresh_token:"test-refresh",user:{id:"test-account"}};
const regSession={access_token:session.access_token,refresh_token:session.refresh_token};
const response={ok:true,userId:"test-account",user:{id:"test-account"},session:regSession};
const profile={id:"test-account",termsAgreedAt:"2026-12-26T00:00:00.000Z",privacyAgreedAt:"2026-12-26T00:00:00.000Z",termsVersion:TERMS_VERSION,privacyVersion:PRIVACY_VERSION};
const valid={ok:true,profile}, invalid={ok:false,profilesReady:false};
async function run(o={}){
 const log={events:[],apis:[],headers:[],auth:0,reads:0,toasts:[],modes:[],wrongWrites:0};let profiles=0;
 const global={mode:o.mode??"signup",MODES:{signup:"signup",login:"login"},email:"fixture@example.invalid",password:"fixture",saveEmail:false,marketingAgreed:false,authContext:"test",signupSuccessEmittedRef:{current:!!o.alreadyEmitted},TERMS_VERSION,PRIVACY_VERSION,useCallback:f=>f,onToast:(_,t)=>log.toasts.push(t),onAuthSuccess:()=>log.auth++,persistSavedEmail:()=>{},recordSignupFunnelStep:s=>log.events.push(s),getSignupAttributionSource:()=>"fixture",redirectToLoginForExistingEmail:()=>log.modes.push("existing"),setMode:m=>log.modes.push(m),regRes:{ok:o.httpOK??true,json:async()=>o.response??response},
  fetchWithAuth:async(path,options)=>{log.apis.push(path);const header=options.headers?.["X-Briclog-Expected-User-Id"]??null;log.headers.push(header);if(o.switchAccountDuringWrite){if(header!=="test-account"){log.wrongWrites++;return valid;}throw Error("server rejected wrong authenticated account");}
    const val=path.endsWith("terms")?o.terms:(Array.isArray(o.profile)?o.profile[profiles++]:o.profile);
    if(val==="throw")throw Error("injected");return val??valid;},
  supabase:{auth:{setSession:async()=>({error:o.setError??null}),getSession:async()=>{log.reads++;return{data:{session:o.observed?o.observed(log.reads):session}};}}},
  applyServerAuthSession:async()=>{log.apis.push("/api/auth/login/session");return {session};},setTimeout:f=>f()};
 await vm.runInNewContext(snippet,global);return JSON.parse(JSON.stringify(log));
}
let passes=0;async function test(name,opts,check){check(await run(opts));console.log("PASS",name);passes++;}
const emitted=r=>r.events.includes("signup_success");
const normal=r=>{assert.equal(emitted(r),true);assert.equal(r.auth,1);if(!baseline)assert.ok(r.headers.every(h=>h==="test-account"));};
const no=r=>assert.equal(emitted(r),baseline);
await test("authoritative registration identity; token-only session",{},r=>{normal(r);if(!baseline)assert.deepEqual(r.apis,["/api/auth/profile"]);});
await test("same account, refreshed token",{observed:()=>({...session,access_token:"rotated-token"})},normal);
await test("needsLogin remains incomplete",{response:{ok:true,userId:"test-account",needsLogin:true}},r=>{assert.equal(emitted(r),false);assert.equal(r.auth,0);});
await test("manual login unchanged",{mode:"login"},r=>{assert.equal(emitted(r),false);assert.equal(r.auth,1);assert.deepEqual(r.apis,["/api/auth/login/session","/api/auth/profile"]);assert.deepEqual(r.headers,[null]);});
await test("failed HTTP",{httpOK:false,response:{ok:false}},r=>assert.equal(emitted(r),false));
await test("setSession error",{setError:"failure"},r=>assert.equal(emitted(r),false));
await test("missing authoritative userId",{response:{ok:true,session:regSession}},no);
await test("conflicting registration identities",{response:{...response,user:{id:"other"}}},no);
await test("wrong observed user",{observed:()=>({...session,user:{id:"other"}})},no);
await test("no session after polls",{observed:()=>null},no);
await test("session disappears after writes",{observed:n=>n===1?session:null},no);
await test("session switch before write is blocked",{switchAccountDuringWrite:true},r=>{no(r);assert.equal(r.wrongWrites>0,baseline);});
await test("existing profile omitted current consent",{profile:{ok:true,profile:{id:"test-account"}}},no);
await test("old consent versions",{profile:{ok:true,profile:{...profile,termsVersion:"old",privacyVersion:"old"}}},no);
await test("one old consent version",{profile:{ok:true,profile:{...profile,privacyVersion:"old"}}},no);
await test("invalid persisted date",{profile:{ok:true,profile:{...profile,termsAgreedAt:"not-a-date"}}},no);
await test("different profile identity",{profile:{ok:true,profile:{...profile,id:"other"}}},no);
await test("profile reports ok false",{profile:invalid},no);
await test("profile throws",{profile:"throw"},no);
await test("metadata consent already durable despite unavailable terms",{terms:"throw"},normal);
await test("if initial profile incomplete, then terms and verified profile",{profile:[invalid,valid]},r=>{normal(r);if(!baseline)assert.deepEqual(r.apis,["/api/auth/profile","/api/auth/terms","/api/auth/profile"]);});
await test("terms fails but final profile proves metadata recovery",{terms:"throw",profile:[invalid,valid]},normal);
await test("same mounted form emits once",{alreadyEmitted:true},no);
for(const endpoint of ["terms","profile"]){
 const text=fs.readFileSync(new URL("../app/api/auth/"+endpoint+"/route.js",import.meta.url),"utf8");
 const pos=text.indexOf("export async function POST(request)"), next=text.indexOf("\nexport ",pos+1);
 const fn=text.slice(pos,next<0?undefined:next).replace("export async function POST","async function POST");
 for(const [name,header,expectedWrites,expectedStatus] of [["mismatch","other",0,409],["blank","",0,409],["match","test-account",1,200],["ordinary missing",null,1,200]]){
  let writes=0;
  const global={NextResponse:{json:(body,options)=>({body,status:options?.status??200})},requireUser:async()=>({user:{id:"test-account"},supabase:{}}),recordTermsConsent:async()=>{writes++;return profile},upsertProfileOnLogin:async()=>{writes++;return profile},withTrustedProfileRole:x=>x,isMissingProfilesTable:()=>false,request:{headers:{get:key=>{assert.equal(key,"X-Briclog-Expected-User-Id");return header;}},json:async()=>({termsAgreed:true,privacyAgreed:true})}};
  const res=await vm.runInNewContext(fn+"\nPOST(request)",global);
  if(baseline&&expectedStatus===409){assert.equal(res.status,200);assert.equal(writes,1);}else{assert.equal(res.status,expectedStatus);assert.equal(writes,expectedWrites);}
  console.log("PASS server",endpoint,name);passes++;
 }
}
console.log("PASS",passes,"/31",baseline?"baseline behavior including defects reproduced":"R2 regression assertions");

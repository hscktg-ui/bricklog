import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {registerHooks} from "node:module";
import {readFileSync} from "node:fs";
import {checkProbeConfiguration, probeFailureMessage, probeLogin} from "./asyncProbeAuth.mjs";
const env={BRICLOG_TEST_EMAIL:"example@example.invalid",BRICLOG_TEST_PASSWORD:"test-only",
  BRICLOG_TEST_PUBLISHABLE_KEY:"sb_publishable_dummy"};

test("every incomplete combination identifies only the missing settings without signing in", async () => {
  const keys = Object.keys(env);
  let calls = 0;
  for (let mask = 1; mask < (1 << keys.length); mask++) {
    const missing = keys.filter((_, i) => mask & (1 << i));
    const inputs = {...env};
    for (const name of missing) inputs[name] = mask === 7 ? "" : "  ";
    const result = await probeLogin(inputs, () => { calls++; });
    assert.equal(result.reason, "missing_probe_configuration");
    assert.deepEqual(result.missing.sort(), [...missing].sort());
    const message = probeFailureMessage(result);
    for (const key of keys) assert.equal(message.includes(key), missing.includes(key));
    for (const value of Object.values(env)) assert(!message.includes(value));
  }
  assert.equal(calls, 0);
});

test("preflight fails closed before npm ci and accepts complete configuration without logging values", () => {
  const path = fileURLToPath(new URL("./asyncProbeAuth.mjs", import.meta.url));
  const run = inputs => spawnSync(process.execPath, [path], {env:inputs, encoding:"utf8"});
  const keyOnly = run({BRICLOG_TEST_PUBLISHABLE_KEY:env.BRICLOG_TEST_PUBLISHABLE_KEY});
  assert.equal(keyOnly.status, 1);
  assert.match(keyOnly.stderr, /::error .*secrets\.BRICLOG_TEST_EMAIL, secrets\.BRICLOG_TEST_PASSWORD/);
  assert(!keyOnly.stderr.includes(env.BRICLOG_TEST_PUBLISHABLE_KEY));
  const ready = run(env);
  assert.equal(ready.status, 0);
  assert.equal(ready.stdout + ready.stderr, "");
  assert.deepEqual(checkProbeConfiguration(env), {ok:true});
});

test("configured sign-in rejection stays distinct from setup failures and never logs provider data", async () => {
  const client = () => ({auth:{signInWithPassword:async () => ({error:{message:"sensitive"}})}});
  const result = await probeLogin(env, client);
  assert.deepEqual(result, {ok:false, reason:"probe_auth_failed"});
  assert(!probeFailureMessage(result).includes("sensitive"));
  assert.match(probeFailureMessage(result), /login failed/);
});

test("missing account, wrong origin and non-public key make no request",async()=>{
 let calls=0;
 for (const x of [{BRICLOG_TEST_EMAIL:''},{BRICLOG_TEST_PASSWORD:''},{BASE_URL:'https://example.invalid'},
                  {BRICLOG_TEST_PUBLISHABLE_KEY:''},{BRICLOG_TEST_PUBLISHABLE_KEY:'private'}]){
   assert(!(await probeLogin({...env,...x},()=>{calls++})).ok);
 }
 assert.equal(calls,0);
});
test("sign-in uses only an existing confirmed QA account, no admin actions",async()=>{
 const user={id:"qa-id",email:env.BRICLOG_TEST_EMAIL,email_confirmed_at:"synthetic"};
 const client=()=>({auth:{signInWithPassword:async()=>({data:{user,session:{access_token:"synthetic"}}})}});
 assert.deepEqual(await probeLogin(env,client,async () => ({ok:true,json:async()=>({ok:true,probe:"read-only-v1",profile:{id:"qa-id",role:"USER",plan:"FREE"}})})),{ok:true,token:"synthetic"});
 user.email_confirmed_at=null;
 assert(!(await probeLogin(env,client)).ok);
 assert.deepEqual(await probeLogin(env,()=>{throw new Error("marker")}),
    {ok:false,reason:"probe_auth_failed"});
});

const authUser = {id:"qa-id",email:env.BRICLOG_TEST_EMAIL,email_confirmed_at:"synthetic",is_anonymous:false};
const validProfile={id:"qa-id",role:"USER",plan:"FREE"};
const goodResponse={ok:true,probe:"read-only-v1",profile:validProfile};
const syntheticClient=user=>()=>({auth:{signInWithPassword:async()=>({data:{user,session:{access_token:"synthetic"}}})}});

test("exact bearer, URL, and single read-only profile request are required before token returns",async()=>{
 let count=0;
 const result=await probeLogin(env,syntheticClient(authUser),async(url,options)=>{
   count++;
   assert.equal(url,"https://briclog.ai/api/auth/profile?probe=read-only-v1");
   assert.equal(options.method,"GET");
   assert.equal(options.redirect,"error");
   assert.equal(options.cache,"no-store");
   assert.equal(options.headers.Authorization,"Bearer synthetic");
   return {ok:true,json:async()=>goodResponse};
 });
 assert.equal(count,1);
 assert.deepEqual(result,{ok:true,token:"synthetic"});
});

test("missing or unsafe profile proof fails closed, without credential or provider details",async()=>{
 const variants=[
   {ok:false,json:async()=>goodResponse},
   {ok:true,json:async()=>({ok:true,profile:validProfile})},
   {ok:true,json:async()=>({ ...goodResponse,profile:null})},
   ...[{id:"wrong"},{role:"ADMIN"},{role:null},{role:"user"},{plan:"PRO"},{plan:null},{plan:"free"}].map(delta=>({ok:true,json:async()=>({...goodResponse,profile:{...validProfile,...delta}})})),
   {ok:true,json:async()=>{throw Error("sensitive")}},
 ];
 for(const response of variants){
   const result=await probeLogin(env,syntheticClient(authUser),async()=>response);
   assert.deepEqual(result,{ok:false,reason:"probe_profile_unverified"});
   assert(!probeFailureMessage(result).includes("sensitive"));
 }
 assert.deepEqual(await probeLogin(env,syntheticClient(authUser),async()=>{throw Error("sensitive")}),{ok:false,reason:"probe_profile_unverified"});
});

test("unauthenticated or anonymous or mismatched sign-in never reaches profile lookup",async()=>{
 let profileCalls=0;
 for(const changes of [{id:null},{is_anonymous:true},{email:"other@example.invalid"},{email_confirmed_at:null}]){
   const result=await probeLogin(env,syntheticClient({...authUser,...changes}),async()=>{profileCalls++});
   assert.equal(result.reason,"probe_auth_failed");
 }
 assert.equal(profileCalls,0);
});

test("actual authenticated profile GET probe branch is read-only, strict and preserves normal GET",async()=>{
 const moduleKey="__briclogSyntheticProfileRoute";
 let dbResult={data:validProfile,error:null}, authResult, trustedRole="USER", writes=0, reads=0, regularReads=0;
 const fakeDb={from(table){assert.equal(table,"profiles");return {select(columns){assert.equal(columns,"id, role, plan");return {eq(key,id){assert.equal(key,"id");assert.equal(id,"qa-id");return {async maybeSingle(){reads++;if(dbResult instanceof Error)throw dbResult;return dbResult;}}}}}}}};
 authResult={user:authUser,supabase:fakeDb};
 globalThis[moduleKey]={
   NextResponse:{json:(body,options={})=>({body,status:options.status??200,headers:options.headers})},
   requireUser:async()=>authResult,
   fetchProfile:async()=>{regularReads++;return null},
   upsertProfileOnLogin:async()=>{writes++;return validProfile},
   withTrustedProfileRole:(row)=>row?{...row,role:trustedRole}:null,
 };
 const mockNames={
   "next/server":["NextResponse"],
   "@/lib/api/auth":["requireUser"],
   "@/lib/auth/profileServer":["fetchProfile","isMissingProfileColumn","isMissingProfilesTable","profileSaveUserMessage","upsertProfileOnLogin","updateSignupProfile","withTrustedProfileRole"],
 };
 const hooks=registerHooks({resolve(specifier,ctx,next){
    if(!mockNames[specifier])return next(specifier,ctx);
    const src=mockNames[specifier].map(name=>"export const "+name+"=globalThis["+JSON.stringify(moduleKey)+"]["+JSON.stringify(name)+"];").join("\n");
    return {url:"data:text/javascript,"+encodeURIComponent(src),shortCircuit:true};
 }});
 try {
   const {GET}=await import("../../app/api/auth/profile/route.js");
   const request=new Request("https://briclog.ai/api/auth/profile?probe=read-only-v1");
   const valid=await GET(request);
   assert.equal(valid.status,200);
   assert.deepEqual(valid.body,goodResponse);
   assert.equal(valid.headers["Cache-Control"],"no-store");
   for(const row of [null,{...validProfile,id:"other"},{...validProfile,role:"ADMIN"},{...validProfile,role:null},{...validProfile,plan:"PRO"},{...validProfile,plan:null}]){
     dbResult={data:row,error:null}; const response=await GET(request);
     assert.equal(response.status,403);
     assert.deepEqual(response.body,{ok:false});
   }
   dbResult={data:validProfile,error:null};trustedRole="ADMIN";
   assert.equal((await GET(request)).status,403);
   trustedRole="USER"; dbResult={data:validProfile,error:{message:"sensitive"}};
   assert.equal((await GET(request)).status,403);
   dbResult=Error("sensitive");assert.equal((await GET(request)).status,403);
   authResult={error:{message:"unauthorized",status:401}};
   assert.equal((await GET(request)).status,401);
   authResult={user:{...authUser,is_anonymous:true},supabase:fakeDb};
   assert.equal((await GET(request)).status,403);
   authResult={user:authUser,supabase:fakeDb};dbResult={data:validProfile,error:null};
   assert.equal(reads,10);
   assert.equal(writes,0);assert.equal(regularReads,0);
   assert.equal((await GET(new Request("https://briclog.ai/api/auth/profile"))).status,200);
   assert.equal(writes,1);assert.equal(regularReads,1);
 }finally{hooks.deregister();delete globalThis[moduleKey]}
});

test("manual auth-only and live generation both call the same fail-closed probe before generation",()=>{
 const workflow=readFileSync(new URL("../../.github/workflows/quality-regression.yml",import.meta.url),"utf8");
 const live=readFileSync(new URL("../probe-async-signup-sla.mjs",import.meta.url),"utf8");
 assert.match(workflow,/const result = await probeLogin\(process.env\)/);
 assert.match(workflow,/if \(!result.ok\)/);
 assert.match(live,/const auth = await probeLogin/);
 assert(live.indexOf("if (!auth.ok)")<live.indexOf("const axis = await applyV2AxisResearch"));
 assert.match(live,/if \(!auth.ok\)[\s\S]*?process.exit\(1\)/);
});

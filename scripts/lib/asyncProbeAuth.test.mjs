import test from "node:test";
import assert from "node:assert/strict";
import {probeLogin} from "./asyncProbeAuth.mjs";
const env={BRICLOG_TEST_EMAIL:"example@example.invalid",BRICLOG_TEST_PASSWORD:"test-only",
  BRICLOG_TEST_PUBLISHABLE_KEY:"sb_publishable_dummy"};
test("missing account, wrong origin and non-public key make no request",async()=>{
 let calls=0;
 for (const x of [{BRICLOG_TEST_EMAIL:''},{BRICLOG_TEST_PASSWORD:''},{BASE_URL:'https://example.invalid'},
                  {BRICLOG_TEST_PUBLISHABLE_KEY:''},{BRICLOG_TEST_PUBLISHABLE_KEY:'private'}]){
   assert(!(await probeLogin({...env,...x},()=>{calls++})).ok);
 }
 assert.equal(calls,0);
});
test("sign-in uses only an existing confirmed QA account, no admin actions",async()=>{
 const user={email:env.BRICLOG_TEST_EMAIL,email_confirmed_at:"synthetic"};
 const client=()=>({auth:{signInWithPassword:async()=>({data:{user,session:{access_token:"synthetic"}}})}});
 assert.deepEqual(await probeLogin(env,client),{ok:true,token:"synthetic"});
 user.email_confirmed_at=null;
 assert(!(await probeLogin(env,client)).ok);
 assert.deepEqual(await probeLogin(env,()=>{throw new Error("marker")}),
    {ok:false,reason:"probe_auth_failed"});
});

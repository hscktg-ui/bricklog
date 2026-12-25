import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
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
 const user={email:env.BRICLOG_TEST_EMAIL,email_confirmed_at:"synthetic"};
 const client=()=>({auth:{signInWithPassword:async()=>({data:{user,session:{access_token:"synthetic"}}})}});
 assert.deepEqual(await probeLogin(env,client),{ok:true,token:"synthetic"});
 user.email_confirmed_at=null;
 assert(!(await probeLogin(env,client)).ok);
 assert.deepEqual(await probeLogin(env,()=>{throw new Error("marker")}),
    {ok:false,reason:"probe_auth_failed"});
});

import test from "node:test";
import assert from "node:assert/strict";
import { ensureAccountProfile } from "../lib/auth/ensureAccountProfile.js";
import { missingProfileCounts } from "../lib/admin/profileCoverage.js";
import { signupSessions } from "../lib/admin/signupSessions.js";
import { readFileSync } from "node:fs";

const user = {
  id: "synthetic", email: "qa@example.invalid", email_confirmed_at: "2026-01-01T00:00:00Z",
  user_metadata: { role: "ADMIN", plan: "PRO" },
};

test("a confirmed identity can provision only its own minimum profile once", async () => {
  let existing;
  const db = { from(name) {
    assert.equal(name, "profiles");
    return { async upsert(row, opts) {
      assert.deepEqual(opts, { onConflict: "id", ignoreDuplicates: true });
      existing ??= row;
      return { error: null };
    } };
  } };
  assert.equal(await ensureAccountProfile(db, { ...user, email_confirmed_at: null }), false);
  assert.equal(await ensureAccountProfile(db, { ...user, is_anonymous: true }), false);
  assert.equal(existing, undefined);
  assert.equal(await ensureAccountProfile(db, user), true);
  assert.deepEqual(existing, { id: user.id, email: user.email, provider: "email" });
  existing.nickname = "preserved";
  assert.equal(await ensureAccountProfile(db, user), true);
  assert.equal(existing.nickname, "preserved");
  assert.equal(await ensureAccountProfile({from: () => ({upsert: () => ({error: {}})})}, user), false);
});

test("match by ID, classify only missing profiles, return counts only", async () => {
  const db = { from: () => ({ select: () => ({ in: () => ({
    data: [{id:"already"}], error:null
  }) }) }) };
  const pending = Array.from({length:4}, (_,i) => ({ id: String(i) }));
  assert.deepEqual(await missingProfileCounts(db, [
    ...pending, user, { ...user, id: "already" }, { id: "active", last_sign_in_at: "2026-01-02" }
  ]), { unconfirmed:4, awaitingLogin:1, signedIn:1, other:0 });
  const offline = {from:()=>({select:()=>({in:()=>({error:{}})})})};
  assert.equal(await missingProfileCounts(offline, [user]), null);
});

test("separate duplicate clicks and unpaired opens from conversions", () => {
  const clicks = Array.from({length:12}, (_, i) => ({session_id: String(i%11)}));
  const opens = Array.from({length:14}, (_, i) => ({session_id:String(i), path:"modal_open"}));
  assert.deepEqual(signupSessions(clicks, opens, step => ({ step })), {
    clicked:11, opened:14, clickedAndOpened:11, openedWithoutClick:3,
    submitted:0, openedAndSubmitted:0, clickedAndCompleted:0, submittedAndCompleted:0,
  });
});

// Inject in-memory dependencies into the server modules. No credentials or network.
function loadModule(file, stubs, exported) {
  const source = readFileSync(new URL("../lib/auth/" + file + ".js", import.meta.url), "utf8")
    .replace(/^import [^;]*;/gm, "").replace(/^export /gm, "");
  return Function(...Object.keys(stubs), source + "\nreturn " + exported)(...Object.values(stubs));
}
const validateEmailFormat = () => ({ok:true,value:user.email});
const input = { email:user.email, password:"synthetic" };
test("registration persists before sign-in and does not retry creation after storage failure", async () => {
  const order = [];
  const createUser = async () => {order.push("create");return {data:{user}}};
  const deps = {
    validateEmailFormat, isSignupPhoneOptional:()=>true,
    resolveEmailRegistered:async()=>({ok:true,registered:false}),
    createServiceSupabase:()=>({auth:{admin:{createUser}}}),
    TERMS_VERSION:"test", PRIVACY_VERSION:"test",
    ensureAccountProfile:async()=>{order.push("profile");return true;},
    signInNewlyRegisteredUser:async()=>{order.push("login");return null;},
    assertPhoneVerificationConsumable:async()=>({ok:false,message:"expired"}),
    console: {error(){}},
  };
  const register = loadModule("signupRegisterServer",deps,"registerSignupAccount");
  assert.equal((await register({...input,phone:"fixture",phoneVerificationId:"expired"})).ok,false);
  assert.deepEqual(order,[]);
  assert.equal((await register(input)).needsLogin,true);
  assert.deepEqual(order,["create","profile","login"]);
  const fail = loadModule("signupRegisterServer",{...deps,ensureAccountProfile:async()=>false},"registerSignupAccount");
  assert.equal((await fail(input)).profilePending,true);
  assert.deepEqual(order,["create","profile","login","create"]);
  const conflict = loadModule("signupRegisterServer", {
    ...deps, assertPhoneVerificationConsumable:async()=>({ok:true}),
    assertPhoneAvailableForSignup:async()=>({ok:true}),
    applyPhoneVerificationToProfile:async()=>{throw new Error("test");},
  }, "registerSignupAccount");
  const pending = await conflict({...input,phone:"fixture",phoneVerificationId:"fixture"});
  assert.ok(pending.needsLogin && pending.phonePending && !pending.session);
  assert.deepEqual(order.slice(4),["create","profile"]);
});

test("only a verified password session triggers login repair, never a client ID hint", async () => {
  const writes = [];
  let result = { error:{code:"email_not_confirmed"}, data:null };
  const login = loadModule("completeAuthSessionServer",{
    validateEmailFormat,createServiceSupabase:()=>({}),process:{env:{
      NEXT_PUBLIC_SUPABASE_URL:"test",NEXT_PUBLIC_SUPABASE_ANON_KEY:"test"
    }},createClient:()=>({auth:{signInWithPassword:async()=>result}}),
    ensureAccountProfile:async(_db,u)=>{writes.push(u.id);return true},
  },"completeAuthSessionForUserId");
  const run=()=>login({}, "other", user.email, input.password);
  assert.equal((await run()).code, "EMAIL_NOT_CONFIRMED");
  result = {error:{code:"invalid_credentials"},data:null};
  assert.equal((await run()).ok, false);
  assert.deepEqual(writes, []);
  result = {data:{session:{user,access_token:"fixture",refresh_token:"fixture"}}};
  assert.equal((await run()).ok, true);
  assert.deepEqual(writes, [user.id]);
});

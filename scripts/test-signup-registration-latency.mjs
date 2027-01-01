// node scripts/test-signup-registration-latency.mjs
// Execute the real route and registration code with isolated provider doubles.
// The clock is synthetic. No accounts, outbound calls, or production samples.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { validateEmailFormat } from "../lib/auth/emailFormat.js";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const source = [
  "lib/auth/ensureAccountProfile.js",
  "lib/auth/completeAuthSessionServer.js",
  "lib/auth/signupRegisterServer.js",
  "app/api/auth/signup/register/route.js",
].map(path => read(path)
  .replace(/^import\s+[\s\S]*?;\s*$/gm, "")
  .replace(/^export /gm, "")).join("\n");
const body = { email: "example@example.invalid", password: "test-only" };
async function register(flags = {}) {
  const calls = [], logs = [];
  let ms = 0;
  const call = label => { calls.push(label); ms += 50; };
  const context = {
    request: { json: async () => {
      if (flags.badJson) throw Error("bad input");
      return { ...body, ...flags.input };
    } },
    performance: { now: () => ms },
    console: { info: (name, data) => logs.push([name, JSON.parse(data)]) },
    NextResponse: { json: (data, opts) => Response.json(data, opts) },
    getClientIp: () => "test",
    checkRateLimit: key => ({ ok: !flags.limit || !key.includes(flags.limit) }),
    rateLimit429: () => Response.json({ ok: false }, { status: 429 }),
    TERMS_VERSION: "fixture", PRIVACY_VERSION: "fixture",
    isSignupPhoneOptional: () => !flags.requirePhone,
    validateEmailFormat,
    resolveEmailRegistered: async () => {
      call("precheck");
      return { ok: !flags.down, registered: !!flags.duplicate };
    },
    createServiceSupabase: () => ({
      from: table => ({
        upsert: async (row, options) => {
          call("profile");
          assert.equal(table, "profiles");
          assert.equal(row.id, "created");
          assert.equal(row.email, body.email);
          assert.equal(options.onConflict, "id");
          assert.equal(options.ignoreDuplicates, true);
          return {error:null};
        }
      }),
      auth: { admin: {
      createUser: async ({ email }) => {
        call("create");
        if (flags.crash) throw Error("mock registration failure");
        if (flags.race) return { error: { message: "email already registered" } };
        return { data: { user: { id: "created", email, email_confirmed_at: "2026-12-25T00:00:00Z" } } };
      },
    } } }),
    process: { env: { NEXT_PUBLIC_SUPABASE_URL: "fixture", NEXT_PUBLIC_SUPABASE_ANON_KEY: "fixture" } },
    lookupAuthUserByEmail: async () => { call("second lookup"); return {}; },
    createClient: () => ({ auth: {
      signInWithPassword: async ({ email, password }) => {
        call("authenticate");
        assert.equal(email, body.email);
        assert.equal(password, body.password);
        if (flags.network) throw Error("mock network failure");
        if (flags.noSession) return { error: { message: "no session" } };
        return { data: { session: {
          user: { id: flags.mismatch ? "other" : "created" },
          access_token: "fixture-access", refresh_token: flags.partial ? "" : "fixture-refresh",
        } } };
      },
    } }),
  };
  const res = await vm.runInNewContext(source + "\nPOST(request)", context);
  const result = await res.json();
  assert.equal(logs.length, 1);
  const [event, data] = logs[0];
  assert.equal(event, "briclog_signup_register");
  assert.deepEqual(Object.keys(data).sort(), ["ms", "outcome", "status"]);
  assert.equal(data.ms, ms);
  assert.equal(data.status, res.status);
  assert.equal(res.headers.get("server-timing"), "register;dur=" + ms);
  assert.equal(res.headers.get("cache-control"), "no-store");
  return { result, calls, ...data };
}
const good = await register();
assert.deepEqual(good.calls, ["precheck", "create", "profile", "authenticate"]);
assert.equal(good.outcome, "session_issued");
assert.equal(good.result.userId, "created");
assert.equal(good.result.session.access_token, "fixture-access");
assert.equal(good.status, 200);
for (const flag of ["network", "noSession", "mismatch", "partial"]) {
  const r = await register({ [flag]: true });
  assert.equal(r.status, 200);
  assert.equal(r.outcome, "needs_login");
  assert.equal(r.result.needsLogin, true);
  assert.equal(r.result.session, undefined);
  assert.deepEqual(r.calls, good.calls);
}
for (const [input, status, outcome] of [
  [{ badJson: true }, 400, "bad_request"],
  [{ limit: ":email:" }, 429, "rate_limited"],
  [{ limit: ":ip:" }, 429, "rate_limited"],
  [{ input: { email: "invalid" } }, 400, "rejected"],
  [{ input: { password: "no" } }, 400, "rejected"],
  [{ requirePhone: true }, 400, "rejected"],
  [{ duplicate: true }, 409, "rejected"],
  [{ race: true }, 409, "rejected"],
  [{ down: true }, 503, "unavailable"],
  [{ crash: true }, 500, "server_error"],
]) {
  const r = await register(input);
  assert.equal(r.status, status);
  assert.equal(r.outcome, outcome);
  assert.ok(!r.calls.includes("authenticate"));
  assert.equal(r.result.ok, false);
}

// A registration request that times out, or returns an unreadable body,
// cannot be safely repeated. Verify the form suggests login and does not retry.
const form = read("components/AuthForm.jsx");
const first = form.indexOf("        const regRes = await fetch(");
const last = form.indexOf("        let sessionReady =", first);
const onError = form.indexOf("      if (mode === MODES.signup && [\"TimeoutError\"");
const errorEnd = form.indexOf("      const mapped =", onError);
assert.ok(first >= 0 && last > first && onError > last && errorEnd > onError);
for (const kind of ["timeout", "unreadable"]) {
  let submissions = 0, step, message;
  const global = {
    ...body, mode: "signup", MODES: { signup: "signup", login: "login" },
    marketingAgreed: false, contactPhone: "", signupPhoneVerificationId: null,
    setMode: v => { step = v; }, onToast: v => { message = v; },
    AbortSignal: { timeout: ms => ({ ms }) },
    fetch: async (url, options) => {
      submissions++;
      assert.equal(url, "/api/auth/signup/register");
      assert.equal(options.signal.ms, 30000);
      if (kind === "timeout") throw { name: "TimeoutError" };
      return { json: async () => { throw Error("invalid response"); } };
    },
  };
  await vm.runInNewContext("(async()=>{try{"+form.slice(first,last)+"}catch(err){"+
    form.slice(onError,errorEnd)+"throw err;}})()",global);
  assert.equal(submissions, 1);
  assert.equal(step, "login");
  assert.match(message, /로그인/);
}
console.log("PASS 17 isolated registration, identity, fallback, timer and timeout cases");

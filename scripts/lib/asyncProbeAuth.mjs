// Production SLA runs require an explicitly configured, pre-existing,
// non-admin QA account. Never provision users, change passwords or use a
// service-role credential. Responses and login errors stay out of logs.
const inputs = {
  BRICLOG_TEST_EMAIL: "secrets",
  BRICLOG_TEST_PASSWORD: "secrets",
  BRICLOG_TEST_PUBLISHABLE_KEY: "vars",
};

export function checkProbeConfiguration(env) {
  const base = env.BASE_URL || "https://briclog.ai";
  if (base.replace(/\/$/,"")!=="https://briclog.ai") return {ok:false,reason:"wrong_probe_origin"};
  const missing = Object.keys(inputs).filter(name => !env[name]?.trim());
  if (missing.length) return {ok:false, reason:"missing_probe_configuration", missing};
  if (!/^sb_publishable_[\w-]+$/.test(env.BRICLOG_TEST_PUBLISHABLE_KEY)) {
    return {ok:false, reason:"publishable_key_required"};
  }
  return {ok:true};
}

// Only fixed identifiers and internal reason codes are safe to include in CI annotations.
export function probeFailureMessage(result) {
  if (result.reason === "missing_probe_configuration") {
    const names = Object.keys(inputs).filter(name => result.missing.includes(name));
    return "Production SLA not measured. Configure GitHub Actions " +
      names.map(name => `${inputs[name]}.${name}`).join(", ") +
      " for a confirmed, non-admin QA account. Re-run the failed job.";
  }
  if (result.reason === "wrong_probe_origin") return "Production SLA requires https://briclog.ai.";
  if (result.reason === "publishable_key_required") return "Check vars.BRICLOG_TEST_PUBLISHABLE_KEY. Only a publishable key is allowed.";
  return "Production SLA login failed. Check the existing confirmed QA account.";
}

if (import.meta.main) {
  const check = checkProbeConfiguration(process.env);
  if (!check.ok) {
    console.error("::error title=Production SLA configuration::" + probeFailureMessage(check));
    process.exitCode = 1;
  }
}

export async function probeLogin(env, makeClient) {
  const config = checkProbeConfiguration(env);
  if (!config.ok) return config;
  const url = "https://rftuibjhyecmvewhkeel.supabase.co";
  const email=env.BRICLOG_TEST_EMAIL.trim();
  const password=env.BRICLOG_TEST_PASSWORD;
  const publicKey=env.BRICLOG_TEST_PUBLISHABLE_KEY;
  const denied={ok:false,reason:"probe_auth_failed"};
  const createClient = makeClient ?? (await import("@supabase/supabase-js")).createClient;
  try {
    const client=createClient(url,publicKey,{
      auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false},
      global:{fetch:(resource,options)=>fetch(resource,{...options,redirect:"error",
        signal:AbortSignal.timeout(15000)})},
    });
    const {data,error}=await client.auth.signInWithPassword({email,password});
    if(error || !data?.session?.access_token || !data?.user?.email_confirmed_at ||
       data.user.is_anonymous || data.user.email?.toLowerCase()!==email.toLowerCase())return denied;
    return {ok:true,token:data.session.access_token};
  } catch { return denied; }
}

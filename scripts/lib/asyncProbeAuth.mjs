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
  if (result.reason === "probe_profile_unverified") return "Existing QA account USER/FREE profile not verified. No generation was started.";
  return "Production SLA login failed. Check the existing confirmed QA account.";
}

if (import.meta.main) {
  const check = checkProbeConfiguration(process.env);
  if (!check.ok) {
    console.error("::error title=Production SLA configuration::" + probeFailureMessage(check));
    process.exitCode = 1;
  }
}

export async function probeLogin(env, makeClient, request = fetch) {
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
       !data.user.id || data.user.is_anonymous || data.user.email?.toLowerCase()!==email.toLowerCase())return denied;
    const profileDenied = {ok:false,reason:"probe_profile_unverified"};
    try {
      const response = await request("https://briclog.ai/api/auth/profile?probe=read-only-v1", {
        method:"GET", redirect:"error", cache:"no-store",
        headers:{Authorization:`Bearer ${data.session.access_token}`},
        signal:AbortSignal.timeout(15000),
      });
      if (!response.ok) return profileDenied;
      const body = await response.json();
      if (body?.ok !== true || body.probe !== "read-only-v1" ||
          body.profile?.id !== data.user.id || body.profile?.role !== "USER" ||
          body.profile?.plan !== "FREE") return profileDenied;
    } catch { return profileDenied; }
    return {ok:true,token:data.session.access_token};
  } catch { return denied; }
}

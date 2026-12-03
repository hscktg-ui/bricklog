// Production SLA runs require an explicitly configured, pre-existing,
// non-admin QA account. Never provision users, change passwords or use a
// service-role credential. Responses and login errors stay out of logs.
import { createClient } from "@supabase/supabase-js";

export async function probeLogin(env, makeClient=createClient) {
  const base = env.BASE_URL || "https://briclog.ai";
  const url = "https://rftuibjhyecmvewhkeel.supabase.co";
  if (base.replace(/\/$/,"")!=="https://briclog.ai") return {ok:false,reason:"wrong_probe_origin"};
  const email=env.BRICLOG_TEST_EMAIL?.trim();
  const password=env.BRICLOG_TEST_PASSWORD;
  const publicKey=env.BRICLOG_TEST_PUBLISHABLE_KEY;
  if(!email || !password || !publicKey) return {ok:false,reason:"missing_probe_configuration"};
  if(!/^sb_publishable_[\w-]+$/.test(publicKey)) return {ok:false,reason:"publishable_key_required"};
  const denied={ok:false,reason:"probe_auth_failed"};
  try {
    const client=makeClient(url,publicKey,{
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

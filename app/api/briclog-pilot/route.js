import { requireUser } from "@/lib/api/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { checkPage, handlePost, deliver } from "@/components/briclogPilotServer.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() { return checkPage(); }

export async function POST(req) {
  const key = process.env.BRICLOG_PH_PROJECT_TOKEN;
  return handlePost(req, {
    live: () => process.env.VERCEL_ENV === "production" && Boolean(key) &&
      new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname === "rftuibjhyecmvewhkeel.supabase.co",
    auth: async r => (await requireUser(r)).user,
    claim: async (oper, subject_id, args) => {
      const {data,error} = await createServiceSupabase().rpc("briclog_copy_pilot_v1", {oper,subject_id,args});
      if (error) throw new Error("unconfirmed");
      return data;
    },
    send: data => deliver(data,key),
  });
}

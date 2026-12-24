// Run both handlers against an in-memory Supabase test double. No external requests.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = file => readFileSync(new URL("../"+file, import.meta.url),"utf8");
const start = "2026-12-23T15:00:00.000Z";
const end = "2026-12-24T15:00:00.000Z";
const clock = class extends Date {
  constructor(...args) { super(...(args.length ? args : [start])); }
};
const startOfTodayKstIso = runInNewContext(
  source("lib/admin/kstTime.js").replaceAll("export function", "function") + "\nstartOfTodayKstIso",
  { Date: clock }
);
assert.equal(startOfTodayKstIso(), start);

for (const name of ["stats","bootstrap"]) {
  let fail = false, denied = true, queries = [];
  const db = {
    from(table) {
      const r = {
        table, data: [], count: 0,
        select(fields, opts){ this.fields=fields; this.opts=opts; return this; },
        gte(k,v){ assert.equal(k,"created_at"); this.lower=v; return this; },
        lt(k,v){ assert.equal(k,"created_at"); this.upper=v; return this; },
        or(filter){ this.filter=filter; this.count=45; return this; },
        order(){return this;}, eq(){return this;}, in(){return this;}, not(){return this;},
        limit(n){ this.limitValue=n; return this; },
        get error(){return fail && this.lower && this.opts?.head ? {message:"private error details"} : null;}
      };
      queries.push(r);
      return r;
    }
  };
  const code = source("app/api/admin/"+name+"/route.js")
    .replace(/^import .*?;$/gm, "").replace(/^export /gm,"");
  const get = runInNewContext(code+"\nGET",{
    requireAdminApi: async()=>denied ? {denied:404} : {auth:{}},
    createServiceSupabase:()=>db, startOfTodayKstIso,
    PLANS:{free:{},brand:{},studio:{}}, getDailyLimit:()=>1,
    aggregateFeedbackStats:()=>({}),fetchAdminDashboardExtras:async()=>({}),
    buildOperatorAdvisory:async()=>null,getQualityOpsSnapshotAsync:async()=>null,
    fetchSignupFunnelMetrics:async()=>null,fetchAdminLiveMetrics:async()=>null,
    NextResponse:{json:(body,opts)=>({body,opts})},process:{env:{}}
  });
  assert.equal(await get({}),404);
  assert.equal(queries.length,0);
  denied=false;
  const {body,opts}=await get({});
  assert.equal(opts.headers["Cache-Control"],"private, no-store");
  assert.equal(body.stats.memory.aiFailuresToday,45);
  assert.equal(body.stats.aiGenerationsToday,0);
  const daily=queries.filter(r=>r.lower||r.upper);
  assert.equal(daily.length,7);
  for(const r of daily){
    assert.equal(r.lower,start);
    assert.equal(r.upper,end);
  }
  const failure=daily.find(r=>r.table==="error_logs");
  assert.equal(failure.opts.head,true);
  assert.equal(failure.opts.count,"exact");
  assert.equal(failure.limitValue,undefined);
  for(const k of ["route","message"])for(const term of ["openai","generate","quality","memory"])
    assert.ok(failure.filter.split(",").includes(k+".ilike.*"+term+"*"));
  assert.equal(queries.find(r=>r.table==="error_logs"&&!r.lower).limitValue,30);
  fail=true;
  const {body:partial}=await get({});
  assert.equal(partial.stats.memory.aiFailuresToday,null);
  for(const k of ["generationsToday","aiGenerationsToday","openaiCallsToday","imageGenerationsToday"])
    assert.equal(partial.stats[k],null);
  assert.equal(partial.warnings.length,2);
  assert.ok(!JSON.stringify(partial).includes("private error details"));
}
console.log("PASS · admin daily KST windows, gate, exact AI errors beyond latest 30, null handling and no-store");

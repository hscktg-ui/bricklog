// node scripts/test-usage-ledger-read.mjs
// Execute the ledger against a user-scoped mock. No network or billing writes.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const source = fs.readFileSync(new URL("../lib/billing/usageLedger.js", import.meta.url), "utf8")
  .replace(/^import\s+[\s\S]*?;\s*$/gm,"").replace(/^export /gm,"");
const warnings = [];
const { getUsageSummary, incrementContentUsage, incrementImageUsage } = vm.runInNewContext(
  source + "\n({ getUsageSummary, incrementContentUsage, incrementImageUsage })", {
    ownerPlanOverride: () => ({ planId: "fixture", source:"fixture", bypassQuotas:false }),
    getPlanDefinition: () => ({ label: "fixture", contentPerMonth:10, imagesPerMonth:5 }),
    computeUsageWarning: () => false,
    createServiceSupabase: () => { throw new Error("Unexpected privileged access"); },
    console: { error: (...args) => warnings.push(args) },
  }
);
const user = "test-private-user";
const error = { code: "42501", message: user };
const row = { content_count: 4, image_count: 2 };
function fake(options = {}) {
  const calls = [], events = [];
  const db = { from(table) {
    if (table === "usage_logs") return { insert: async item => {
      calls.push("event");events.push(item);
      return { error:options.eventError };
    }};
    assert.equal(table, "usage_monthly");
    let op = "read", fields;
    const where = {};
    return {
      select(){return this;},
      eq(key,value){where[key] = value;return this;},
      insert(item) { assert.equal(item.user_id,user);op="create";fields=item;return this; },
      update(item){op="update";fields=item;return this;},
      async maybeSingle() {
        calls.push(op);
        assert.equal(where.user_id, user);
        assert.match(where.period_yyyymm,/^\d{4}-\d\d$/);
        return op==="read" ? { data: options.row, error: options.readError }
          : { data: options.zeroRows ? null : fields, error: options.updateError };
      },
      async single() {
        calls.push(op);
        return { data: options.insertError ? null : fields, error: options.insertError };
      },
    };
  }};
  return { db,calls,events };
}
for (const [options,status,used] of [
  [{},"no_row",0], [{row},"present",4],
  [{readError:error},"unavailable",0], [{readError:{code:"42P01"}},"unavailable",0],
]) {
  const { db,calls } = fake(options);
  const got = await getUsageSummary(db, user);
  assert.deepEqual(calls,["read"]);
  assert.equal(got.monthlyUsageStatus,status);
  assert.equal(got.content.used,used);
  assert.equal(got.content.limit,10);
  assert.equal(got.content.remaining,10-used);
  assert.equal(got.image.limit,5);
}
for (const [options,recorded,logged,trace] of [
  [{row},true,true,["read","update","event"]],
  [{},true,true,["read","create","update","event"]],
  [{row,zeroRows:true},false,true,["read","update","event"]],
  [{row,updateError:error},false,true,["read","update","event"]],
  [{row,eventError:error},true,false,["read","update","event"]],
  [{insertError:error},false,true,["read","create","event"]],
  [{readError:error},false,true,["read","event"]],
  [{readError:{code:"42P01"}},false,true,["read","event"]],
]) {
  const { db,calls,events } = fake(options);
  const got=await incrementContentUsage(db,user);
  assert.equal(got.monthlyRecorded,recorded);
  assert.equal(got.eventRecorded,logged);
  assert.equal(got.content_count,(options.row?.content_count||0)+Number(recorded));
  assert.deepEqual(calls,trace);
  assert.equal(events.length,1);
  assert.equal(events[0].user_id,user);
  assert.equal(events[0].action,"blog_generate");
  assert.equal(!!events[0].meta.billingFallback,options.readError?.code==="42P01");
}
const images=fake({row}),review=fake({row});
assert.equal((await incrementImageUsage(images.db,user)).image_count,3);
assert.equal(images.events[0].action,"image_generate");
assert.equal((await incrementContentUsage(review.db,user,"draft_review_improve")).content_count,5);
assert.equal(review.events[0].action,"draft_review_improve");
assert.ok(warnings.some(([,stage,code])=>stage==="monthly_insert" && code==="42501"));
assert.ok(warnings.some(([,stage,code])=>stage==="monthly_update" && code==="unconfirmed"));
assert.ok(warnings.some(([,stage,code])=>stage==="event_insert" && code==="42501"));
assert.ok(!JSON.stringify(warnings).includes(user));
console.log("PASS 14 read-only checks, tenant scope, limits, affected rows and event status scenarios");

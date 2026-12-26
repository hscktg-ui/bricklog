import assert from "node:assert/strict";
import {guideFormat,unpackGuide} from "../lib/product/expertGuideBrief.mjs";
import {stripSearchSnippetLeakFromPack} from "../lib/product/brandJournalistDirective.js";
import {filterBlogPack} from "../utils/filterForbiddenWords.js";
const body="집에서 쓸 물건이 지나갈 문 폭부터 줄자로 재어 보면 좁은 길을 먼저 찾을 수 있죠.";
const sample={title:"가구를 옮길 때 먼저 살펴볼 문",conclusion:body};
for (const key of guideFormat.json_schema.schema.properties.blog.required)
  if (!(key in sample)) sample[key]={heading:"문을 여는 방향",body};
const pack=JSON.parse(unpackGuide(JSON.stringify({blog:sample}))).blog;
assert.equal(pack.sections.length,7);
delete sample.method;
assert.equal(unpackGuide(JSON.stringify({blog:sample})),"");
assert.equal(unpackGuide('{"blog":'),"");
pack.sections[1].heading="금칙단어";
const p=stripSearchSnippetLeakFromPack(filterBlogPack(pack,["금칙단어"]),{});
assert.equal(p.sections[0].heading,"문을 여는 방향");
assert.equal(p.sections[1].heading,"");
console.log("PASS short validated headings and typed sections");

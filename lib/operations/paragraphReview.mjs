// Compare within the signed-in workspace. No server, cross-account cache or
// inferred edits. Keep numbers so a changed quantity is never thrown away.
const normalize = text => String(text || "").normalize("NFKC").toLowerCase()
  .replace(/[\u200B-\u200D\uFEFF]/gu, "").replace(/[^\p{L}\p{N}]/gu, "");

function labelFor(store) {
  const name = String(store.name || "").trim();
  const branch = String(store.branch || "").trim();
  return !branch || normalize(name).includes(normalize(branch)) ? name : (name + " " + branch).trim();
}

export function draftParagraphs(text, store = {}) {
  const label = labelFor(store);
  const remove = [label,store.branch,store.name].map(normalize).filter(t=>t.length >= 2)
    .sort((a,b)=>b.length-a.length);
  const out = [];
  for (const raw of String(text || "").split(/[\r\n]+/u)) {
    const line = raw.trim();
    if (!line || /^(?:https?:\/\/|#\S)/iu.test(line)) continue;
    let key=normalize(line);
    for (const part of remove) key=key.replaceAll(part,"");
    if (key.length >= 32) out.push({key, line});
  }
  return out;
}

export function indexParagraphs(stores = []) {
  const byKey = new Map();
  for (const s of stores) {
    for (const doc of (s.docs || [])) {
      if (doc.kind === "live") continue;
      const keys = new Set(draftParagraphs(doc.text,s).map(r=>r.key));
      const source = {storeId:s.id, docId:doc.id, name:labelFor(s), title:doc.title};
      for (const key of keys) {
        if (!byKey.has(key)) byKey.set(key,[]);
        byKey.get(key).push(source);
      }
    }
  }
  return byKey;
}

export function paragraphIssues(draft, store, index) {
  if (!draft || draft.kind === "live") return [];
  const seen = new Set(), repeated = new Set();
  const matches = [];
  for (const {key,line} of draftParagraphs(draft.text,store)) {
    if (repeated.has(key)) continue;
    const prior = index.get(key)?.find(r=>r.docId !== draft.id || r.storeId !== store.id);
    if (seen.has(key) || prior) {
      const here = seen.has(key);
      matches.push({
        severity:"check", field:"중복 문단",
        quote:line.length > 100 ? line.slice(0,100) + "…" : line,
        reason:here ? "같은 원고 안에 이 문단이 두 번 나옵니다."
          : "저장된 원고와 같은 문단입니다. " + [prior.name, prior.title].filter(Boolean).join(" · "),
        suggestion: here ? "겹치는 부분을 한 번만 남기세요."
          : "이번 지점에서 확인한 내용이나 다른 사례로 바꿔 주세요.",
      });
      repeated.add(key);
    }
    seen.add(key);
  }
  return matches;
}

// The previous persistent draft is intentionally left untouched.
const STORAGE_DRAFT = "briclog-public-test-tab-draft";
const SIGNUP_DRAFT = "briclog-public-test-signup-draft";

/** @typedef {{ brandName: string, region: string, topic: string, sampleId?: string, savedAt?: number }} PublicTestFormDraft */

/**
 * @returns {PublicTestFormDraft | null}
 */
export function loadPublicTestFormCache() {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_DRAFT);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const brandName = String(parsed?.brandName || "").trim();
    const region = String(parsed?.region || "").trim();
    const topic = String(parsed?.topic || "").trim();
    if (!brandName || !region || !topic) return null;
    const savedAt = Number(parsed?.savedAt) || 0;
    return {
      brandName,
      region,
      topic,
      sampleId: parsed?.sampleId ? String(parsed.sampleId) : undefined,
      savedAt: savedAt || Date.now(),
    };
  } catch {
    return null;
  }
}

/**
 * @param {{ brandName?: string, region?: string, topic?: string, sampleId?: string }} draft
 */
export function savePublicTestFormCache(draft = {}) {
  if (typeof window === "undefined") return;
  const brandName = String(draft.brandName || "").trim();
  const region = String(draft.region || "").trim();
  const topic = String(draft.topic || "").trim();
  if (!brandName || !region || !topic) return;
  try {
    sessionStorage.setItem(
      STORAGE_DRAFT,
      JSON.stringify({
        brandName,
        region,
        topic,
        sampleId: draft.sampleId ? String(draft.sampleId) : undefined,
        savedAt: Date.now(),
      })
    );
  } catch {
    /* private mode */
  }
}

export function clearPublicTestFormCache({ includeSignup = false } = {}) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(STORAGE_DRAFT);
    if (includeSignup) sessionStorage.removeItem(SIGNUP_DRAFT);
  } catch {
    /* ignore */
  }
}

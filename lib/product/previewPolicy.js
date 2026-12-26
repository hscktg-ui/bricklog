// Keep these markers independent of mutable grades and quality scores.
export function isPlanningDraft(pack) {
  const m = pack?._meta;
  return Boolean(pack?.localGuidePreview || m?.localGuidePreview ||
    m?.groundedDraft || m?.evidenceBlocked ||
    m?.generationMode === "local_guide_preview" || m?.generationMode === "grounded_notice_preview");
}

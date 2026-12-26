import {getBlogFullText} from "@/utils/qualityCheck";
import {assessVisitReviewBenchmark} from "./visitReviewBenchmarkRubric";
import {assessUneditedPublishGrade} from "./uneditedPublishGradeGate";
import {scoreHumanBelief} from "./humanBeliefEngine";
import {assessFirstDeliveryQuality} from "./firstDeliveryQuality";
import {evidenceProblem} from "@/lib/content/groundedSafety";
import {draftParagraphs} from "@/lib/operations/paragraphReview.mjs";

// Certify only the text actually returned after every delivery transform.
// No cached prose score, writer exemption, template or AI rewrite in this step.
export function finalGuideReview(pack,input) {
  const m=pack?._meta;
  if (!m?.columnistSovereignLlm || m.llmGenerated !== true || !pack.sections?.length ||
      m.generationMode !== "columnist_sovereign" || !m.expertGuide) return pack;
  const bare={...pack,_meta:{}};
  const full=getBlogFullText(bare);
  const benchmark=assessVisitReviewBenchmark(bare,input);
  const grade=assessUneditedPublishGrade({...pack,_meta:{...m,visitReviewBenchmark:benchmark}},input);
  const belief=scoreHumanBelief(full,input,bare);
  const first=assessFirstDeliveryQuality({...bare,_meta:{humanBelief:belief}},input);
  const paragraphs=draftParagraphs([...pack.sections.map(s=>s.body),pack.conclusion].join("\n"),{name:input.brandName});
  const reasons=[...(grade.reasons||[]),...(first.reasons||[])];
  const problem=evidenceProblem(full,input);
  if (problem) reasons.push(problem);
  if (/체험은 예약 후 진행|운영 시간은 플레이스·전화|알려 주시면 안내가 수월/.test(full)) reasons.push("unsupported_boilerplate");
  if (!String(pack.title||pack.representativeTitle||"").trim() ||
      !pack.sections.every(s=>s.heading?.trim() && s.body?.trim()) || !pack.conclusion?.trim())
    reasons.push("incomplete_text");
  if (!input.brandName || !full.replace(/\s/g,"").includes(input.brandName.replace(/\s/g,""))) reasons.push("brand_missing");
  if (paragraphs.length!==new Set(paragraphs.map(p=>p.key)).size) reasons.push("duplicate_paragraph");
  if (m.outputWithheld || m.passOutput===false || m.publishReady===false || m.contentQualityDelivered===false ||
      m.softPass || m.deliveryGrade==="draft" || m.isPreview || m.deliveryPreview || pack.isPreview ||
      m.localBatchFinish || m.deliveryRescue || m.evidenceBlocked || m.placeholderWithheld) reasons.push("restricted");
  if (first.scores?.skipped || !first.displayReady) reasons.push("first_delivery_not_verified");
  const ready=grade.ok && benchmark.publishOk && !benchmark.hardFails?.length && reasons.length===0;
  return {...pack,_meta:{...m,visitReviewBenchmark:benchmark,visitReviewBenchmarkOk:benchmark.publishOk,
    humanBelief:belief,finalGuideReview:{reasons:[...new Set(reasons)],scores:first.scores,chars:grade.chars},
    contentQualityDelivered:m.contentQualityDelivered!==false && !first.scores?.skipped && !m.outputWithheld,
    publishReady:ready}};
}

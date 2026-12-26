import {detectOpeningContamination} from "@/lib/persona/speakerSurfacePatterns";
import {detectSentenceStructureOveruse} from "./humanityCommonSenseEngine";
import {getBlogFullText} from "@/utils/qualityCheck";
import {assessVisitReviewBenchmark} from "./visitReviewBenchmarkRubric";
import {assessUneditedPublishGrade} from "./uneditedPublishGradeGate";
import {scoreHumanBelief} from "./humanBeliefEngine";
import {assessFirstDeliveryQuality} from "./firstDeliveryQuality";
import {evidenceProblem} from "@/lib/content/groundedSafety";
import {draftParagraphs} from "@/lib/operations/paragraphReview.mjs";

// Repair one verified malformed comparison heading, not arbitrary Korean text.
// Broader variants require editorial review; never infer new product facts.
const knownMattressHeading = /^매트리스만과\s+프레임\s+세트\s+선택지의\s+다른\s+점[.!?]?$/u;
const unresolvedMattressHeading = /매트리스만(?:과|와)\s+프레임\s+세트/u;
function polishGuideHeadings(pack) {
  let changed=false;
  const sections=pack.sections.map(section=>{
    if (!knownMattressHeading.test(String(section.heading||"").trim())) return section;
    changed=true;
    return {...section,heading:"매트리스 단품과 프레임 세트의 차이"};
  });
  return changed?{...pack,sections}:pack;
}

// Certify only the text actually returned after every delivery transform,
// including the narrow heading repair. No cached prose score or AI rewrite.
export function finalGuideReview(pack,input) {
  const m=pack?._meta;
  if (!m?.columnistSovereignLlm || m.llmGenerated !== true || !pack.sections?.length ||
      m.generationMode !== "columnist_sovereign" || !m.expertGuide) return pack;
  pack=polishGuideHeadings(pack);
  const bare={...pack,_meta:{}};
  const full=getBlogFullText(bare);
  const benchmark=assessVisitReviewBenchmark(bare,input);
  const grade=assessUneditedPublishGrade({...pack,_meta:{...m,visitReviewBenchmark:benchmark}},input);
  const belief=scoreHumanBelief(full,input,bare);
  const first=assessFirstDeliveryQuality({...bare,_meta:{humanBelief:belief}},input);
  const paragraphs=draftParagraphs([...pack.sections.map(s=>s.body),pack.conclusion].join("\n"),{name:input.brandName});
  const reasons=[...(grade.reasons||[]),...(first.reasons||[])];
  if (pack.sections.some(s=>/^[가-힣]{8,}$/.test(String(s.heading||"").trim()))) reasons.push("heading_spacing");
  if (pack.sections.some(s=>unresolvedMattressHeading.test(String(s.heading||"")))) reasons.push("heading_naturalness");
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

export function guideFeedback(pack,input) {
  const text=getBlogFullText(pack);
  const spare=[];
  if (pack._meta?.finalGuideReview?.reasons?.includes("heading_spacing")) spare.push("각 소제목의 모든 어절을 배열로 분리해 띄어쓰기를 복원하세요.");
  if (pack._meta?.finalGuideReview?.reasons?.includes("heading_naturalness")) spare.push("매트리스 단품과 프레임 세트를 비교하는 소제목은 선택 대상이 자연스럽게 연결되도록 고치세요.");
  if ((pack._meta?.visitReviewBenchmark?.dimensions?.field?.score||0)<20) spare.push("하루 일과 중 독자가 직접 살펴볼 조건과 특히 눈에 띄는 차이를 구체적으로 보여 주세요.");
  const leaks=detectOpeningContamination(text);
  const samples=leaks.hits.map(re=>text.match(re)?.[0]).filter(Boolean).slice(0,5);
  if (samples.length) spare.push("체험으로 오인할 표현을 구체적인 조언으로 고쳐요. 해당 구절은 "+JSON.stringify(samples));
  if (detectSentenceStructureOveruse(text).issues.length)
    spare.push("같은 끝맺음을 연달아 쓰지 말고 문장 구조를 바꿔요. ‘~거든요’와 질문형은 각각 두 번까지만 써요.");
  if (!/왜|헷갈|궁금/.test(pack.sections[0]?.body?.slice(0,160))) spare.push("첫 문단에서 왜 헷갈리는지 궁금증을 명확하게 짚어요.");
  if ((pack._meta?.finalGuideReview?.chars||0)<2200) spare.push("실제 예시와 판단의 이유를 확장해서 일곱 개 절에 각 420자 이상 쓰세요.");
  if (input?.brandName) spare.push("상호는 제목, 본문에 딱 한 번씩만 사용해요.");
  return spare.join(" ");
}

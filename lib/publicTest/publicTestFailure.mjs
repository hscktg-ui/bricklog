import { providerCreditExhausted } from "../llm/providerQuota.mjs";

// Never expose or log a provider message, prompt, example, topic, session or IP.
const gateCodes = new Set([
  "empty_pack", "industry_contamination", "brand_topic_mismatch", "fiction_detected",
  "insufficient_information_units", "verbatim_topic_repeat", "not_publishable",
  "grounded_specificity_low", "length_tier_under", "length_tier_over",
  "unedited_publish_not_a", "output_withheld", "content_evaluation_fail",
  "missing_axes", "meta_strategy_unresolved", "prep_fallback_blocked",
  "output_verify_blocked", "time_budget_exceeded", "llm_soft_pass_withheld",
  "draft_fallback_blocked", "speaker_topic_mismatch", "information_yield_low",
]);

function reasonFor(stage, error, reasons) {
  if (providerCreditExhausted(error)) return "credit_exhausted";
  if (error?.status === 429 || error?.code === "rate_limit_exceeded") return "rate_limit";
  if ([401,403].includes(error?.status) || error?.message === "OPENAI_NOT_CONFIGURED") return "provider_config";
  if (error?.name === "AbortError" || /timeout|time_budget_exceeded|etimedout/i.test(error?.message || "")) return "time_budget_exceeded";
  if (/^(OPENAI_EMPTY_RESPONSE|OPENAI_TRUNCATED|OPENAI_INCOMPLETE|LLM_PARSE_FAILED)$/.test(error?.message || "")) return "incomplete_response";
  if (/^(LLM_QUALITY_FAILED|OUTPUT_VERIFY_BLOCKED|OUTLINE_ONLY_OUTPUT|HUMAN_COLUMN_REGEN)(:|$)/.test(error?.message || "")) return "writer_gate";
  if (error) return "service_error";
  return (Array.isArray(reasons) && reasons.find(item => gateCodes.has(item))) || stage;
}

export function withholdPublicTest(stage, {error, reasons, userMessage} = {}) {
  if (!["research","writer","fallback","non_llm","writer_gate","quality","operation_conflict"].includes(stage)) {
    stage = "unknown";
  }
  const reason = reasonFor(stage, error, reasons);
  const retryable = ["rate_limit","time_budget_exceeded","incomplete_response","service_error"].includes(reason);
  // Log only literal codes generated here and the retry decision.
  console.warn("[public/brand-test] withheld", {stage, reason, retryable});
  const unavailable = reason === "credit_exhausted" || reason === "provider_config";
  return {
    ok:false, withheld:true, llmGenerated:false, publishReady:false, retryable,
    userMessage: unavailable
      ? "현재 맞춤 초안 생성을 이용할 수 없습니다. 운영자에게 문의해 주세요."
      : retryable
        ? "맞춤 초안 생성을 마치지 못했습니다. 잠시 후 다시 시도해 주세요."
        : userMessage || "맞춤 초안을 보류했습니다. 매장 특징이나 확인된 정보를 주제에 추가해 주세요.",
  };
}

// A depleted account cannot recover by retrying the request. A transient
// request-per-minute 429 is different, and retains its own backoff policy.
export function providerCreditExhausted(error) {
  return [error?.code,error?.type,error?.error?.code,error?.error?.type,error?.message,error?.error?.message]
    .some(value=>/^(?:insufficient_quota|billing_hard_limit_reached|openai_quota|credit_balance_exhausted)$|no credits remaining|exceeded your current quota|insufficient_quota|credit balance is too low/i.test(String(value||"")));
}
export const quotaMessage="현재 AI 서비스의 이용 한도가 소진되어 새 글을 만들 수 없습니다. 운영자에게 문의해 주세요.";

// Only explicit unresolved booking terms suppress the custom industry fallback.
export function hasUnconfirmedPublicTestReservation(input = {}) {
  const fields = [input.topic, input.mainKeyword, input.includePhrases, input.storeFeatures];
  const bookingUnknown = /예약\s*(?:(?:가능\s*)?여부|방식|일정|접수\s*여부)?\s*(?:은|는|이|가|도|을|를)?\s*(?:아직\s*)?(?:미\s*확정|미정|확인\s*(?:중|필요)|정해지지\s*않|확정되지\s*않|받지\s*않|안\s*받|불가|없(?:음|습니다))/u;
  return fields.some((field) => typeof field === "string" && bookingUnknown.test(field));
}

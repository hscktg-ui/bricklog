// Edit only known stock copy from the local fallback. Never edit supplied facts,
// generated articles or the explicit no-publish flags attached to previews.
const prompts = [
  [/예약|운영 시간|평일/, "원하는 시간에 이용할 수 있을까요?"],
  [/주차|이동|동선/, "도착해서 움직일 경로"],
  [/가격|비용|요금/, "예산에 포함된 항목"],
  [/주말|가족/, "일행과 함께 일정을 정할 때"],
  [/프로그램|메뉴/, "선택할 수 있는 구성"],
  [/문의|상담/, "첫 문의에 남길 질문"],
  [/행사|이벤트/, "행사가 적용되는 기간"],
];

export function editPlanningDraft(pack, input) {
  if (!pack?.sections?.length || !pack._meta?.localBatchFinish ||
      pack._meta?.llmGenerated || pack._meta?.isPreview || pack._meta?.publishReady ||
      pack._meta?.outputWithheld || pack._meta?.placeholderWithheld) return pack;
  const used = new Set(pack.sections.map(s => s.heading));
  const brand = String(input.brandName || "").trim();
  const region = String(input.region || "").trim();
  const topic = String(input.topic || "").trim();
  const protectedFacts = (Array.isArray(input.researchFacts) ? input.researchFacts : [])
    .map(f => typeof f === "string" ? f : f?.fact).filter(Boolean);
  const sections = pack.sections.map(({ heading, body, ...rest }) => {
    if (!body) return { heading, body, ...rest };
    if (/ — 비교 기준|^목적별로 나눠 보면$|대표 서비스 — (방문·상담 전|상담·체험에서 확인한 것)/.test(heading)) {
      const choice = prompts.find(([re, label]) => re.test(body) && !used.has(label));
      if (choice) {
        heading = choice[1];
        used.add(heading);
      }
    }
    body = body.split(/(?<=[.!?])(?=\s)|(?=\n)/u).map(part => {
      if (protectedFacts.some(f => part.includes(f))) return part;
      if (brand && region && brand.startsWith(region)) {
        part = part.replaceAll(region + " " + brand, () => brand);
      }
      if (brand && topic) {
        const prefix = brand + " " + topic + " — ";
        part = part.replaceAll(prefix + prefix, () => prefix);
      }
      return part
        .replace(/검색만 하다 보면 기준이 많아서 어디서부터 볼지 막히는 날이 있다\./g,
          "안내 글이 여러 개라 어느 쪽을 봐야 할지 고민된다면 작성 날짜부터 살펴보세요. 같은 곳이라도 시기에 따라 이용 조건이 달라질 수 있습니다.")
        .replace(/^[ \t]*[^.!?\n]{1,45}비교해 보니 가격·구성·조건 기준이 조금씩 보였어요\./,
          " 같은 가격이라도 기본 구성과 따로 내야 하는 비용은 다를 수 있어요. 필요한 항목을 더한 총액을 나란히 적어 보세요.")
        .replace(/왜 [^.!?\n]{1,48}찾게 됐는지 — 방문·상담 때문에 상담 전에 기준부터 정리했습니다\./g,
          "처음 문의할 때는 원하는 날짜와 가장 궁금한 점을 함께 전해 보세요.")
        .replace(/직접 보니 ([^.!?\n]{1,60}) 방문 시 주차·예약·시즌 이벤트 운영 시간 확인\./g,
          "$1 방문을 앞두고 있다면 주차 위치와 예약 시간, 행사 일정을 각각 물어보세요.");
    }).join("").trim();
    return { ...rest, heading, body };
  });
  return { ...pack, sections };
}

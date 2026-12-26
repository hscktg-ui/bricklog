// Classify the question, never the branch or region. A missing match leaves
// the ordinary guide in control. The caller checks the business category.
export function furnitureIntent(value = "") {
  const topic = String(value || "").normalize("NFKC").replace(/\s+/gu, "");
  if (!topic || /후기|방문기|실제경험|효능|치료|환불|취소|폐업|영업종료|채용/.test(topic)) return "";
  const sofa = /소파|쇼파/.test(topic);
  const bed = /침대|매트리스|침실|프레임|침구/.test(topic);
  const delivery = /배송|운반|반입|진입|설치/.test(topic);
  const mall = /백화점|쇼핑몰|복합몰/.test(topic);
  if (sofa && bed) return "";
  if (/전시품|전시상품|전시모델|아울렛|아웃렛/.test(topic)) return "displayItem";
  if (delivery && /날짜|배송일|일정|설치일|시간대|며칠|언제|납기/.test(topic)) return "schedule";
  if (delivery) return sofa ? "sofaAccess" : "access";
  if (mall && /일반매장|로드숍|로드샵|두매장|구분|구별/.test(topic)) return "branchChoice";
  if (mall && /문의|상담|예약|준비/.test(topic)) return "mallConsult";
  if (mall && /위치|찾기|방문|주차|층수|입구/.test(topic)) return "mallVisit";
  if (/주말|일요일|토요일|휴일/.test(topic) && /위치|지점|방문|가는길|영업/.test(topic)) return "weekend";
  if (sofa) {
    if (/가죽|레더/.test(topic) && !/패브릭|직물|천소파/.test(topic)) return "leather";
    if (/패브릭|직물|천소파|패브리크/.test(topic) && !/가죽|레더/.test(topic)) return "fabric";
    if (/동선|크기|폭|넓이|치수|통로|배치|사이즈/.test(topic)) return "sofaSpace";
    return "";
  }
  if (!bed && !/신혼|혼수/.test(topic)) return "";
  if (/높이|부모님|어르신|걸터앉/.test(topic)) return "seatHeight";
  if (/옆으로|측면수면|옆잠|옆누움/.test(topic)) return "sideSleep";
  if (/체형|체격|몸무게|체중/.test(topic)) return "bodyFit";
  if (/프레임|받침대/.test(topic)) {
    if (/기존|교체|재사용|그대로|유지/.test(topic)) return "reuseFrame";
    if (/이사|이전|입주/.test(topic)) return "moveFrame";
    return "bedSet";
  }
  if (/실측|치수|크기|사이즈|규격|넓이|폭|배치/.test(topic)) {
    if (/입주|새집/.test(topic)) return /침실|실측|체크리스트/.test(topic) ? "moveMeasure" : "moveSize";
    if (/이사/.test(topic)) return "movingRoom";
    return /침실|방크기|벽면|도면/.test(topic) ? "roomMeasure" : "bedFootprint";
  }
  if (/가족|자녀|아이와/.test(topic)) return "family";
  if (/체험순서|순서|어떤순|어떤것부터/.test(topic) && /체험|비교|테스트/.test(topic)) return "trialOrder";
  if (/두사람|둘이|함께/.test(topic) && /체험|누워|신혼/.test(topic)) return "sharedTrial";
  if (/혼수|신혼|결혼/.test(topic)) return "wedding";
  if (/부부|커플|두사람|둘이/.test(topic)) return "couple";
  return /체험|누워|테스트/.test(topic) ? "mattressTrial" : "";
}

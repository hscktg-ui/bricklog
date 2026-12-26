// Optional worked examples for local planning guides. They describe a
// reader's decision, never a transaction or a condition at a named store.
import { furnitureIntent } from "@/lib/content/furnitureIntent";
import { countBlogBodyCharsWithSpaces } from "@/lib/prompts/engine/textUtils";

const examples = {
  measure: [
    ["종이 한 장으로 배치를 바꿔 본다면", "방을 그린 종이 위에 침대 모양으로 오린 종이를 올려 보세요. 벽에 바짝 붙인 배치와 양옆을 비운 배치를 각각 찍어 두면 차이가 잘 보입니다. 이때 거실에서 들어와 불을 끄고 자리에 눕기까지 손이 닿는 곳을 순서대로 짚어 보세요. 어느 쪽에 협탁을 놓을지, 문에서 먼 쪽을 누가 쓸지처럼 줄자만으로는 정하기 어려운 부분이 드러납니다."],
    ["벽의 길이가 전부 쓸 수 있는 폭일까요?", "가령 벽의 폭이 300cm인데 문이 안으로 열리는 자리를 80cm 비워야 한다고 가정해 볼게요. 남는 220cm에 폭 180cm짜리 프레임을 놓으면 여유는 총 40cm입니다. 가운데 놓으면 양쪽에 20cm씩 남습니다. 같은 치수라도 한쪽을 붙여야 할지, 더 작은 후보를 찾을지 판단이 달라지는 이유입니다. 필요한 통로 폭은 직접 걸어 보고 정하세요."],
  ],
  frame: [
    ["같은 크기 이름인데 모서리가 남는다면", "가령 매트리스를 얹는 자리가 직사각형처럼 보여도 모서리 네 곳에 고정 부품이 튀어나와 있을 수 있어요. 한가운데와 양 끝을 잰 결과가 다르다면 작은 쪽과 큰 쪽을 둘 다 남겨 두세요. 기존 제품의 라벨 사진이 있다면 그 치수가 바깥 테두리를 뜻하는지, 안쪽 받침을 뜻하는지 판매처에 물어볼 수 있습니다."],
    ["받침이 보이는 사진 한 장", "교체할 부분만 찍으면 새 제품 아래에 무엇이 놓이는지 알기 어렵습니다. 가로 지지대와 가운데 받침이 함께 보이는 사진, 옆면 턱의 깊이를 줄자로 잰 사진을 따로 준비해 보세요. 두 제품의 설명서에서 받침 조건이 다르다면 모델 번호를 함께 제시하고 호환 여부와 설치 후 보증 적용 범위를 각각 물어보세요."],
  ],
  trial: [
    ["짧은 비교 메모를 남기는 요령", "‘편하다’라고 적어 둔 두 후보가 나중에 구분되지 않을 때가 있어요. 한쪽에는 ‘옆으로 돌아설 때 팔을 둘 자리가 넉넉함’, 다른 쪽에는 ‘끝에 앉아 신발을 신기 쉬움’처럼 그때의 동작을 적는 방법이 있습니다. 이런 표현은 예시예요. 자신이 평소 자주 하는 동작 하나로 두 제품을 똑같이 비교하는 게 핵심입니다."],
    ["두 번째 비교에서 한 가지만 바꾸기", "처음에는 베개와 받침이 달라서 차이가 났을 수도 있어요. 가능하다면 같은 베개로 바꾸고, 같은 방향을 보고, 같은 위치에 누운 뒤 느낌이 달라지는지 살펴보세요. 조건을 바꿀 수 없다면 처음 비교했을 때 무엇이 달랐는지만 적어 두면 됩니다. 집에 돌아와서도 어떤 부분을 더 알아봐야 할지 남습니다."],
  ],
  shared: [
    ["두 장의 메모를 나란히 두면", "첫 번째 후보에서 한 사람은 ‘돌아눕기 좋음’, 다른 사람은 ‘가장자리가 아쉬움’이라고 적었다고 해 볼까요? 다음 후보에서는 두 가지 동작만 먼저 살펴보세요. 각자 편하게 쓰는 자리가 정해져 있다면 자리를 바꿔 보는 것도 방법입니다. 의견 차이가 제품에서 오는지, 눕는 위치에서 오는지 나눠 볼 수 있으니까요."],
    ["둘 중 한 사람만 먼저 보러 간다면", "함께 오지 못한 사람에게 보낼 자료는 제품 전체가 보이는 사진과 정확한 모델명, 다시 살펴볼 질문 한 가지면 충분할 수 있어요. 사진 촬영이 가능한지 먼저 물어보고 다른 방문객은 담지 마세요. 다른 사람의 느낌을 대신 정하지 않고 빈칸으로 남겨 두면 나중에 두 사람이 고른 이유를 훨씬 정확하게 비교할 수 있습니다."],
  ],
  delivery: [
    ["이사하는 날의 순서를 그려 보기", "예를 들어 현관 앞에 이삿짐 상자가 먼저 쌓이면 들어올 때는 넉넉하던 곳도 가구를 돌리기 어려워집니다. 평면도에 상자를 잠시 둘 자리와 비워 둘 길을 다른 색으로 그려 보세요. 먼저 도착할 물건이 바뀌면 어느 쪽을 비울지도 달라집니다. 운반 경로에 걸리는 문이나 난간이 있다면 현장에서 임의로 떼기 전에 관리 주체와 먼저 협의하세요."],
    ["출발 전 공유할 세 장면", "건물 입구에서 승강기까지, 승강기에서 현관까지, 현관에서 설치할 방까지 방향이 꺾이는 곳을 중심으로 사진을 준비해 보세요. 크기를 가늠할 수 있게 줄자를 두되 집 호수와 이름표는 가려 주세요. 필요한 장비나 추가 비용이 달라지는 조건이 있다면 어떤 사진을 근거로 판단했는지 함께 설명을 요청하세요."],
  ],
  visit: [
    ["지도 화면 두 개를 대조하는 법", "약속을 잡은 사람이 보낸 지도와 내 검색 결과에 같은 이름이 떠도 건물 번호가 서로 다를 수 있습니다. 검색 결과의 순번 대신 주소 끝자리와 건물 이름이 보이는 링크를 공유해 보세요. 건물 안에서 만나기로 했다면 ‘정문’처럼 보는 사람에 따라 달라지는 표현보다 안내도에 적힌 출입구 명칭이 편리합니다."],
    ["매장을 옮겨 다닐 계획이라면", "두 곳을 같은 날 들를 때는 각각의 지도 링크와 알아볼 제품을 한 줄씩 짝지어 두세요. 먼저 들른 곳에서 받은 견적은 어느 지점의 어떤 제품에 해당하는지 그 자리에서 표시해 두는 편이 좋습니다. 비슷한 사진이 이어지면 나중에 한 지점의 설명을 다른 곳의 조건으로 오해하기 쉽습니다."],
  ],
  display: [
    ["인도할 제품을 어떻게 구별할까요?", "같은 모델이 여러 곳에 놓여 있다면 어느 제품을 받게 되는지 알아볼 표시가 필요합니다. 예를 들어 제품 뒷면의 식별 번호를 주문서에 적을 수 있는지 물어보세요. 외관 사진을 남겨도 되는 경우에는 살펴본 날짜와 함께 보관하면 이후 배송된 물건을 대조하기 쉽습니다. 다른 고객의 정보가 사진에 들어가지 않도록 주의하세요."],
    ["받는 날 비교할 순서", "전체 사진에서 먼저 방향과 색상을 맞추고 가까이 찍어 둔 모서리나 연결 부위를 찾아보세요. 살펴볼 때 없었던 흔적이 보인다면 포장 상태와 발견한 시점을 함께 기록합니다. 사전에 안내받은 부분과 새로 궁금해진 부분을 나눠 적고 문의할 곳과 필요한 자료를 주문처에 물어보세요."],
  ],
  sofa: [
    ["거실을 평소처럼 써 보세요", "소파가 놓일 자리에 의자를 두고 앉아 보세요. 한 사람은 앉아 있고 다른 사람은 청소기를 들고 지나간다고 가정하면 빈 거실에서는 보이지 않던 불편이 드러납니다. 쿠션이 옆으로 나오는 부분이나 움직이는 발받침이 있다면 펼쳤을 때의 경계도 바닥에 표시해 보세요. 청소하거나 손님이 온 날의 동선까지 비교하기 좋습니다."],
    ["거실 조명이 바뀌면", "낮에 햇빛이 들어오는 방향과 저녁에 켜는 조명의 위치를 같은 각도에서 각각 찍어 보세요. 작은 소재 견본을 빌릴 수 있다면 같은 자리에 놓고 두 시간대의 느낌을 비교합니다. 화면 밝기에 따라 색이 달라 보일 수 있으니 사진으로는 후보를 좁히고 최종 색상은 제품의 색 번호와 실제 견본을 함께 놓고 결정하세요."],
  ],
  print: [
    ["재인쇄할 때 다시 찾기 쉬운 정보", "작년에 만든 홍보물을 다시 찍는다고 해 볼까요? 인쇄용 파일과 수정 가능한 원본을 구분하고, 이번에 바뀐 문구와 그대로 둘 색상을 따로 표시해 보세요. 이전 작업물의 종이와 표면 느낌을 유지하려면 남은 한 부를 견본으로 보낼 수 있는지 먼저 물어보세요. 마지막으로 승인한 버전만 인쇄 대상으로 표시하면 혼선도 줄어듭니다."],
    ["수령할 곳이 여러 군데라면", "가령 총 500부를 세 곳으로 나눌 때는 250부, 150부, 100부처럼 먼저 합계를 맞추고, 지점마다 어떤 파일을 몇 부씩 써야 하는지 적어 보세요. 배송 상자의 겉면에 구분 표시가 필요한지도 이때 정할 수 있습니다. 연락처는 교정용 시안에 그대로 적어 돌리지 말고 발송에 필요한 담당자에게만 전달하세요."],
  ],
  design: [
    ["기존 건물을 바꾸는 경우", "예를 들어 사무실 한 층의 용도만 바꾼다면 해당 층과 공용 공간의 경계를 도면에 나누어 표시해 보세요. 이번에 바꿀 부분과 기존에 쓰던 부분이 한 장에 있으면 담당자가 다른 자료를 요청할 때 기준점이 생깁니다. 아직 정해지지 않은 내용에는 예상이라는 표시와 함께 결정할 사람을 적어 두세요."],
    ["회의에서 남길 결정 기록", "하나의 변경 요청을 예로 들어 누가 어떤 자료를 받아야 판단할 수 있는지 거꾸로 짚어 보세요. 답변이 오면 도면의 변경 번호, 답변 날짜, 다음 검토자를 함께 남깁니다. 설계 범위와 현장 확인 범위가 서로 다를 수 있으므로 각 단계에서 어떤 문서를 전달받을지는 계약 당사자와 따로 정리하는 편이 좋습니다."],
  ],
};

// These example records are for comparing options after the consultation.
// The editing hint stays in metadata, outside the copyable article.
const notes = {
  measure: ["더 작은 쪽을 골라야 할 때", "침대를 놓은 뒤 남는 공간이 예상보다 좁다면 가구를 한 개씩 빼 보세요. 예를 들어 협탁을 없애면 양옆으로 드나들기는 쉬워져도 안경과 스마트폰을 둘 곳이 사라집니다. 침대를 한 단계 줄였을 때 되찾는 공간에 무엇을 놓을 수 있는지 생각해 보세요. 둘 중 어느 쪽이 생활에 더 큰 영향을 주는지 보입니다. 한쪽 벽에 창이 있다면 청소할 때 손을 뻗는 동작까지 해 보는 게 좋겠죠.", "전체 외경과 매트리스 규격을 대조할 제품표를 넣어 주세요."],
  frame: ["주문서에 두 모델을 함께 적는 이유", "침대 전체를 교체하면 기존 제품을 수거하는 날과 새 제품을 설치하는 날을 맞춰야 할 수 있어요. 매트리스만 바꾼다면 남겨 둘 프레임의 모델 번호가 중요해집니다. 서로 다른 규격을 비교하다가 주문할 때 헷갈리지 않도록 사진 파일과 메모에 같은 이름을 붙여 보세요. 이전에 쓰던 물건과 새로 주문할 물건을 나눠 표시하면 어느 쪽의 수치가 빠졌는지 쉽게 찾을 수 있습니다.", "해당 매장에서 안내하는 모델별 프레임 호환 조건을 추가해 주세요."],
  trial: ["집에 돌아와 한 번 더 읽을 메모", "한 후보는 처음 닿는 느낌이 좋고 다른 후보는 자세를 바꾸기 편했다고 가정해 볼게요. 두 항목에 단순히 같은 점수를 줘 버리면 나중에는 왜 고민했는지 떠오르지 않아요. 평소 잠들기 전 자주 하는 행동을 하나 고르고 두 후보 중 어느 쪽에서 그 동작이 더 편했는지 한 줄로 남겨 보세요. 차이가 뚜렷하지 않았다면 그대로 적어 두는 게 다음 비교에 더 도움이 됩니다.", "직접 비교할 수 있는 전시 모델과 체험 조건을 확인해 주세요."],
  shared: ["의견이 끝까지 다를 때", "두 사람이 다섯 가지 기준을 모두 맞추기는 쉽지 않아요. 한 사람은 몸을 돌렸을 때의 움직임을, 다른 사람은 잠자리 폭을 더 중요하게 여길 수 있습니다. 서로 양보하기 힘든 조건을 한 가지씩 적어 바꾸어 읽어 보세요. 둘 중 하나를 포기해야 하는 상황이라면 일단 결정을 미루고, 원하는 조건 두 가지를 함께 충족할 다른 구성이 있는지 물어보는 방법도 있어요.", "두 사람이 비교할 수 있는 모델과 실제 치수를 확인해 주세요."],
  delivery: ["계획이 틀어지면 어디부터 바꿀까요?", "예정한 시간에 승강기를 쓰지 못한다고 가정해 보세요. 현장에서 바로 기다릴 수 있는지, 다른 날짜로 다시 잡아야 하는지에 따라 비용과 일정이 바뀔 수 있습니다. 변경 연락은 누구에게 하는지, 언제까지 알려야 하는지 미리 적어 두면 급하게 주문 내역을 뒤질 일이 줄어들어요. 새 날짜를 정한 다음에는 건물 쪽 예약까지 같은 날로 바뀌었는지 대조해 보세요.", "해당 지점의 배송 가능 지역, 일정 변경 절차와 추가 비용을 확인해 주세요."],
  visit: ["약속 장소를 한 문장으로 정하기", "일행 중 한 명이 늦게 도착한다고 해 볼게요. 큰 건물이라면 ‘매장 앞’이라고만 알려 줬을 때 서로 다른 층에서 기다리게 될 수도 있어요. 만날 건물과 층을 먼저 쓰고, 그 자리에서 바로 보이는 표지 하나를 덧붙여 보세요. 자동차로 오는 사람과 대중교통을 이용하는 사람이 다른 문으로 들어올 수도 있으니 누구나 찾기 쉬운 지점을 정하는 것이 요령입니다.", "공식 지도 링크와 정확한 건물명, 층, 방문일 운영시간을 대조해 주세요."],
  display: ["사진 속 소품까지 포함될까요?", "진열 상태가 마음에 들었다면 제품 주변의 물건이 어디까지 기본 구성인지 하나씩 짚어 보세요. 예를 들어 보조 쿠션이나 다리처럼 본체와 색이 같은 부속품도 별도로 선택하는 항목일 수 있습니다. 사진에 작은 번호를 붙이고 각 번호 옆에 포함 여부를 기록해 두면 견적서에서 찾기 쉬워요. 빠진 물건을 따로 주문한다면 도착 예정일도 함께 적어 두세요.", "판매 대상 전시품, 상태, 포함 구성과 인도 조건을 확인해 주세요."],
  sofa: ["거실에 손님이 오는 날", "평소에는 한 사람이 길게 누워 쉬지만 가족이 모인 날은 여러 명이 마주 앉아 이야기하는 자리로 바뀔 수 있어요. 이때는 소파 자체의 좌석 수보다 나머지 의자를 어디에 놓을 수 있는지도 중요합니다. 여분의 의자를 두고 작은 탁자를 옮겼을 때 현관에서 주방까지 지나갈 수 있는지 살펴보세요. 탁자 모서리가 어디쯤 오는지 표시하면 자리에서 일어날 때 걸리는 부분도 찾기 쉽습니다.", "실제 전시 규격과 소재명, 제조사가 권장하는 관리 방법을 확인해 주세요."],
  print: ["최종 교정에서 자주 빠지는 작은 글자", "수량을 확정한 뒤에는 인쇄물에서 연락처, 날짜, 금액처럼 한 글자만 달라도 다시 찍어야 하는 부분을 따로 뽑아 보세요. 원본을 작성한 사람과 교정을 보는 사람이 같은 문구를 소리 내어 대조하는 방법도 좋습니다. 큐알 코드가 있다면 실제 크기의 출력물에서 읽히는지, 연결된 화면의 행사 이름이 맞는지도 살펴보세요. 최종 확인한 시안에는 날짜를 남겨 두세요.", "인쇄소의 실제 파일 규격, 교정 횟수와 납기 조건을 확인해 주세요."],
  design: ["의뢰할 범위와 별도 협의가 필요한 부분", "한 장의 도면을 여러 사람이 수정하는 상황이라면 각자 맡은 범위를 색으로 나눠 보세요. 두 가지 색이 겹치는 부분은 담당자들이 함께 검토하고 색이 없는 부분은 이번 의뢰에 포함되는지 물어볼 수 있습니다. 기존 도면과 현장 사진이 일치하지 않는 곳은 어느 쪽이 더 최근인지 표시해 두세요. 견적을 받을 때도 같은 자료를 기준으로 이야기를 이어 갈 수 있습니다.", "설계·감리별 계약 범위와 실제로 받을 산출물 목록을 확인해 주세요."],
};

export function previewEditHint(input) {
  const note = notes[exampleKey(input)];
  return note ? note[2] : "지점별 판매 조건과 이용 안내를 확인해 주세요.";
}

function exampleKey(input) {
  if (/인쇄/.test(input.industry)) return "print";
  if (/설계|감리/.test(input.industry)) return "design";
  if (!/가구|침대|소파|쇼파|매트리스|furniture/i.test(input.industry)) return "";
  const intent = furnitureIntent(input.topic || input.mainKeyword);
  return ({
    bedFootprint:"measure", roomMeasure:"measure", movingRoom:"measure", moveMeasure:"measure", moveSize:"measure",
    moveFrame:"frame", bedSet:"frame", reuseFrame:"frame",
    seatHeight:"trial", sideSleep:"trial", bodyFit:"trial", mattressTrial:"trial", trialOrder:"trial",
    family:"shared", couple:"shared", wedding:"shared", sharedTrial:"shared",
    access:"delivery", schedule:"delivery", sofaAccess:"delivery",
    mallVisit:"visit", branchChoice:"visit", mallConsult:"visit", weekend:"visit",
    displayItem:"display", sofaSpace:"sofa", leather:"sofa", fabric:"sofa",
  })[intent] || "";
}

// Only the local guide has this length contract. Preserve complete paragraphs,
// the supplied evidence at the front, and every non-publication flag.
export function previewRows(guide, input, tier, minimum) {
  const rows = [...guide.rows];
  // A grounded, sufficiently rich brief should lead with facts and its two
  // intent-specific decision sections. Add whole existing planning sections
  // only until the existing draft floor is attained; no cosmetic length padding.
  if (guide.evidencePriority > 0) {
    const selected = rows.slice(0, guide.evidencePriority + 2);
    for (const row of rows.slice(selected.length)) {
      if (countBlogBodyCharsWithSpaces({sections:selected.map(([,body]) => ({body})), conclusion:guide.close}) >= minimum) break;
      selected.push(row);
    }
    return selected;
  }
  if (guide.editorialKey) {
    if (tier === "long" && guide.longer) rows.push(guide.longer);
    if (tier === "short") {
      // Trim complete secondary sections only. Preserve supplied facts, opening
      // and ending so a short version cannot lose a restriction or its answer.
      const floor = Math.max(minimum, 1500);
      for (let i = rows.length-2; i > (guide.evidenceRows || 0) + 1 && rows.length > 4; i--) {
        const sections = rows.filter((_,j)=>j!==i).map(([,body])=>({body}));
        if (countBlogBodyCharsWithSpaces({sections, conclusion:guide.close}) >= floor) rows.splice(i,1);
      }
    }
    return rows;
  }
  const extra = examples[exampleKey(input)];
  if (!extra) return rows;
  if (tier === "short") {
    while (rows.length > 4) {
      const sections = rows.slice(0,-1).map(([,body]) => ({body}));
      if (countBlogBodyCharsWithSpaces({sections, conclusion:guide.close}) < minimum) break;
      rows.pop();
    }
    return rows;
  }
  rows.push(extra[0], notes[exampleKey(input)].slice(0, 2));
  if (tier === "long") rows.push(extra[1]);
  return rows;
}

/**
 * Last-resort planning drafts only. Require an explicit industry AND an
 * applicable reader intent. Never derive a discount, stock, treatment claim or
 * first-hand experience from keywords. Leave unsupported topics to the caller.
 */
import { resolveBlogLengthTier, DEFAULT_BLOG_LENGTH_TIER } from "@/lib/constants";
import { countBlogBodyCharsWithSpaces } from "@/lib/prompts/engine/textUtils";
import { resolveDraftFallbackMinChars } from "@/lib/product/draftFallbackLength";
import { assertNoPlaceholderContamination } from "@/lib/content/placeholderContaminationEngine";
import { groundedEvidence, evidenceProblem } from "@/lib/content/groundedSafety";
import { previewEditHint, previewRows } from "./previewDepth";
import { planningOutline } from "./localPlanningGuide";
import { visitPlanning } from "./visitPlanning";
import { visitGuide } from "./visitGuidePreview";
import { formatBlogFullCopy } from "@/utils/copyFormatter";

const singleLine = x => typeof x === "string" ? x.trim() : "";
const isLabel = s => /^[\p{L}\p{N} &'().·-]{1,48}$/u.test(s) && /\p{L}/u.test(s);

function bouquet(place, topic, input) {
  const occasion = /졸업/.test(topic) ? "졸업식" : /입학/.test(topic) ? "입학식" :
    /생일/.test(topic) ? "생일" : /기념일/.test(topic) ? "기념일" : "선물";
  const ceremony = /졸업|입학/.test(occasion);
  const selfService = /무인|셀프/.test([input.industry,input.storeFeatures,input.brandDescription].join(" "));
  return {
    title: place + " · " + occasion + " 꽃다발, 건네는 순간부터 거꾸로 고르는 법",
    rows: [
      ["어디서 꽃을 건넬까요?", ceremony
        ? "식이 끝나면 가족 사진부터 찍을지, 친구들을 만나러 갈지에 따라 손에 들기 좋은 꽃다발이 달라집니다. 꽃을 고르기 전에 사진을 찍을 장소와 다음 일정을 먼저 떠올려 보세요. 두 팔로 안을 만큼 큰 꽃은 단체 사진에서 멋진 장식이 되지만, 가방을 들고 교실과 운동장을 오갈 때는 작은 다발이 훨씬 편할 수 있어요. 사진을 찍은 다음 누가 꽃을 맡고 어디에서 다시 만날지까지 정하면 받는 사람이 친구들과 인사할 시간을 넉넉히 쓸 수 있습니다."
        : "문 앞에서 짧게 인사를 나눌 수도 있고, 식사 약속을 마친 뒤 천천히 산책을 하다가 선물을 전할 수도 있죠. 같은 꽃다발이라도 어디에서 건네느냐에 따라 어울리는 크기가 달라집니다. 작은 식탁에 함께 앉을 예정이라면 잠깐 내려놓을 자리도 생각해 보세요. 꽃에 둘러싸인 사진 한 장이 목적이라면 옆으로 넓게 펼쳐지는 모양도 좋습니다. 받는 분이 약속이 끝난 뒤 어디까지 들고 갈지 그려 보면 마음에 드는 모양을 한두 가지로 좁힐 수 있어요."],
      ["사진에서 마음에 드는 부분을 하나만 고르세요",
        "참고 사진을 고를 때는 꽃 종류, 색 조합, 다발의 윤곽 중 무엇이 가장 마음에 드는지 짚어 보세요. 같은 꽃을 모아도 크기가 비슷하면 둥근 덩어리처럼 보이고, 높낮이를 달리하면 줄기의 선이 살아납니다. 꽃송이는 마음에 드는데 포장이 아쉽다면 사진 속 포장지 부분을 손으로 가려 보세요. 꽃의 색을 더 분명하게 볼 수 있습니다. 평소 받는 분이 즐겨 입는 옷 한 벌을 떠올리고 그 옆에 어울릴 만한 색 두 가지를 고르는 방법도 있어요."],
      ["예산 안에서 무엇을 남길지",
        "원하는 꽃을 구하기 어려울 때 바꿔도 되는 부분을 정해 두면 선택이 쉬워집니다. 예를 들어 분홍빛이 중요하다면 꽃 이름은 열어 두고, 특정 꽃에 추억이 있다면 그 꽃 한 송이를 중심에 두는 식이에요. 잎과 작은 꽃을 얼마나 넣느냐에 따라서도 인상이 달라집니다. 같은 예산으로 두 다발을 비교할 때는 겉포장 폭과 실제 꽃이 모인 부분의 폭을 따로 보세요. 카드나 운반용 가방이 필요하면 함께 준비할 수 있는지, 비용이 따로 드는지도 확인할 만합니다."],
      ["만나는 시각에서 거꾸로 계산하기",
        place + "에서 꽃을 고른다면 매장에 도착하는 시각과 선물을 건네는 시각을 나눠 생각해 보세요. 매장에서 약속 장소까지 걷는 시간 외에도 대중교통을 기다리고 상대를 찾아가는 시간이 듭니다. " +
        (selfService ? "무인 매대를 이용할 때는 현장에 진열된 다발이 기준입니다. 사진에 보인 색이 없을 때 고를 두 번째 색을 미리 생각해 두세요. 상품에 붙은 표시와 결제 화면의 품목을 비교하고, 문의가 필요하면 매장에 게시된 연락 방법을 확인하세요." :
        "미리 주문하려면 원하는 수령 시각에 맞출 수 있는지 매장에 물어보세요. 색이나 꽃 종류를 바꿔야 할 때 연락받을 방법도 정해 두면 좋아요. 사진에 보인 구성이 당일에도 있는지, 주문을 마쳤다면 어디서 수령하는지는 따로 확인하세요.")],
      ["한 손으로 들어 보는 이유",
        "꽃다발을 집어 들었을 때 손이 닿는 부분이 너무 넓으면 오래 들고 있기 어렵습니다. 정면에서 본 크기와 옆에서 본 두께가 다르니 가능하면 두 방향을 모두 살펴보세요. 가방을 더 들고 간다면 안에서 꽃이 기울거나 포장 윗부분이 눌리지 않을지도 봅니다. 차를 타고 이동할 예정이라면 함께 타는 사람이 세워서 잡아 줄 수 있는지 생각해 보세요. 줄기 끝에 물 처리가 되어 있는지는 겉모습만으로 알기 어려우니 포장 안내를 살펴보는 편이 좋습니다."],
      ["카드에는 둘이 기억하는 장면을",
        "긴 문장을 준비할 필요는 없어요. 함께 기다렸던 날, 돌아오는 길에 나눴던 말, 꾸준히 애쓴 모습처럼 두 사람만 아는 장면을 한 줄 적어 보세요. 그다음에 앞으로 함께하고 싶은 일을 덧붙이면 꽃을 고른 이유도 자연스럽게 전해집니다. 카드의 글씨가 사진에 나오는 게 부담스러우면 접어서 넣거나 사진을 찍은 뒤 따로 건네도 좋습니다. 여러 다발을 함께 전하는 날에는 누구에게 줄 꽃인지 포장을 풀지 않고도 알아볼 작은 표시를 해 두세요."],
      ["꽃을 받은 뒤의 자리까지",
        "집에 돌아와 어디에 둘지도 선물을 고를 때 도움이 됩니다. 책상 한쪽에 놓을지, 식탁 가운데에 놓을지에 따라 어울리는 높이가 달라져요. 받는 분이 쓰는 꽃병의 입구가 좁다면 한곳에 꽂기 쉬운 크기를 택하거나 몇 묶음으로 나눠 놓는 방법도 생각해 보세요. 꽃마다 손질하는 방법이 다를 수 있으니 꽃 이름과 관리 안내가 있다면 카드와 함께 전달하세요."],
    ],
    close: "꽃을 고르러 가기 전에 건넬 장소, 가장 남기고 싶은 색, 집까지 들고 갈 방법을 짧게 적어 보세요. 셋 중 한 가지라도 분명하면 진열대 앞에서 고르는 시간이 한결 즐거워집니다.",
  };
}

function consultation(place, topic) {
  const subject = /임플란트/.test(topic) ? "임플란트 상담" :
    /교정/.test(topic) ? "교정 상담" : "치과 상담";
  return {
    title: place + " · " + subject + "을 예약할 때 확인할 일정과 비용",
    rows: [
      ["예약할 때 어디까지 이야기할까요?",
        subject + "을 처음 예약할 때는 어떤 이야기를 나누고 싶은지 한두 문장으로 정리해 보세요. 처음 문의하는 경우와 이전에 안내받은 내용을 다시 확인하려는 경우에는 필요한 시간이 다를 수 있습니다. 일정과 비용이 궁금하다면 그 두 가지부터 말해도 됩니다. 예약을 담당하는 분이 바로 알려 줄 수 있는 내용과 의료진을 만나서 확인할 내용을 나눠 두면 통화가 끝난 뒤 어떤 질문이 남았는지도 알아보기 쉽습니다."],
      ["날짜를 골랐다면 확정 여부까지",
        place + "에 방문할 날을 정할 때는 가능한 시간대를 두 가지 정도 골라 두세요. 온라인에서 신청을 보낸 경우에는 신청 내역과 실제로 확정된 날짜가 같은지 확인합니다. 상담이 끝난 뒤 다른 약속이 있다면 접수부터 마칠 때까지 어느 정도 시간을 비워 두면 좋을지도 물어보세요. 첫 방문 서류를 작성해야 하는지, 미리 도착해야 하는지에 따라 출발 시각이 달라질 수 있습니다."],
      ["안내에 적힌 비용의 범위",
        (/무료/.test(topic) ? "‘무료 상담’이라는 문구를 보셨다면 어떤 항목에 한해 적용되는지 먼저 물어보세요. " : "상담과 관련된 비용을 문의할 때는 한 번 방문할 때 어떤 항목이 포함되는지 나눠 물어보세요. ") +
        "설명만 듣는 경우와 진찰이나 촬영을 함께 하는 경우에 각각 어떤 비용이 생기는지 확인하면 됩니다. 예약 안내만으로 당일의 모든 비용을 알아내기는 어렵습니다. 아직 정해지지 않은 항목이 있다면 어떤 절차를 거친 뒤 금액을 알 수 있는지, 추가 절차를 진행하기 전에 별도로 안내받을 수 있는지 물어보세요."],
      ["가져갈 자료를 미리 묻기",
        "이전에 받은 자료를 보여 주고 싶다면 어떤 형식으로 가져가면 되는지 먼저 확인하세요. 출력물을 가져갈지, 가지고 있는 파일을 현장에서 보여 줄지 정해 두면 같은 내용을 두 번 준비할 일을 줄일 수 있습니다. 예약 화면의 공개 문의란에는 개인 기록이나 사진을 올리지 않는 편이 좋습니다. 치과에서 자료를 요청하면 치과에서 지정한 접수 방법을 확인한 뒤 전달하세요."],
      ["상담실에서 질문을 놓치지 않으려면",
        "메모 맨 위에 오늘 꼭 듣고 싶은 답을 적어 두세요. 그 아래에는 나중에 확인해도 되는 질문을 따로 둡니다. 처음 듣는 용어가 나오면 그 용어가 설명 중 어느 부분을 가리키는지 다시 물어보세요. 여러 방안을 들었다면 각각을 설명받은 순서대로 적어 두는 방법이 편합니다. 내가 이해한 내용을 짧게 말해 보고 맞는지 확인하면, 집에 돌아와 메모를 읽을 때 헷갈리는 부분이 줄어듭니다."],
      ["일정을 바꾸거나 다시 문의할 때",
        "예약 확정 안내에서 날짜를 바꿀 수 있는 연락 경로와 접수 시간을 찾아 두세요. 다른 날로 옮겨야 한다면 기존 예약을 어떻게 처리하는지와 새 날짜가 확정됐는지를 각각 확인합니다. 동행이 필요하거나 이동할 때 도움이 필요하다면 방문할 층과 출입구, 동행 가능한 범위도 미리 물어볼 수 있습니다. 접수를 마친 뒤에는 어느 창구에서 다음 안내를 받는지 기억해 두세요."],
      ["돌아와서 정리할 두 가지",
        "상담을 마친 날에는 설명을 들은 내용과 아직 확인해야 하는 내용을 구분해 두세요. 방문 횟수나 일정이 예상 단계라면 확정된 날짜와 다른 칸에 기록하는 것이 편합니다. 서면 안내가 있다면 그날의 메모와 나란히 놓고 빠뜨린 질문을 표시하세요. 다음에 문의할 때 어떤 설명을 다시 듣고 싶은지 구체적으로 이야기할 수 있습니다."],
    ],
    close: "이 글은 예약 준비에 관한 안내입니다. 개인별 진료 계획은 의료진과 상담하고, 실제 예약 가능 시간과 비용은 방문할 치과에 직접 확인하세요.",
  };
}

function classPass(place, topic, industry) {
  const className = /요가/.test(industry) ? "요가" : "필라테스";
  const month = topic.match(/(?:^|\s)(1[0-2]|[1-9])월(?:\s|$)/)?.[1];
  const start = month ? month+"월 " : "";
  return {
    title: place + " · " + start + className + " 등록 전, 내 달력에 맞춰 수강권 비교하기",
    rows: [
      ["첫 수업 날짜를 달력에 표시해 보세요",
        start + className + " 수업을 시작할 생각이라면 앞으로 몇 주 동안 실제로 갈 수 있는 날을 먼저 골라 보세요. 마음처럼 바쁜 날의 일정을 바꾸기 어려울 수 있으니까요. 퇴근 뒤 바로 갈 수 있는 날과 집에서 출발해야 하는 날을 다른 색으로 표시하면 좋습니다. 갈 수 있는 날이 얼마나 되는지, 같은 요일에 꾸준히 갈 수 있는지가 수강권을 비교할 출발점이 됩니다."],
      ["시간표에서 내 자리를 찾는 법",
        place + "의 시간표를 볼 때는 관심 있는 수업 하나와 시간이 맞지 않을 때 들을 다른 수업 하나를 짝지어 보세요. 저녁에만 시간이 난다면 수업을 마친 뒤 집으로 돌아오는 길까지 생각해 보는 게 좋습니다. 한 번도 들어 보지 못한 수업 이름이 보이면 처음 참여해도 되는지, 어떤 순서로 진행되는지 물어보세요. 같은 시간대의 수업이어도 요일마다 준비할 물품이나 예약 방식이 다를 수 있습니다."],
      ["횟수와 기간을 함께 읽기",
        "횟수가 정해진 수강권이라면 내가 갈 수 있는 날과 이용 기간을 함께 놓고 봅니다. 가령 한 주에 두 번씩 네 주를 비워 뒀더라도 한 주를 통째로 쉬면 실제로 갈 수 있는 날은 여섯 번입니다. 여덟 번을 모두 간다고 계산할 때와 여섯 번을 간다고 계산할 때 한 차례에 드는 비용은 달라져요. 기간을 기준으로 쓰는 수강권이라면 그 안에 예약할 수 있는 횟수나 수업 종류에 제한이 있는지도 살펴보세요."],
      ["등록 혜택은 항목을 나눠서 비교하세요",
        "신규 등록 안내를 보셨다면 ‘처음 등록한 사람’의 범위부터 물어보세요. 체험에 참여했거나 이전에 다른 지점을 이용한 경우도 해당하는지 확인할 수 있습니다. 금액이 줄어드는 조건과 수업 횟수가 추가되는 조건은 따로 적어 두면 좋습니다. 특정 시간대에만 쓸 수 있는 혜택이라면 그 시간에 내 달력이 비어 있는지도 봅니다. 안내를 본 날짜와 신청할 날짜가 다르면 현재 적용되는 내용부터 다시 확인하세요."],
      ["예약을 바꿔야 하는 날도 생각하기",
        "예정한 수업에 못 가는 경우를 한 번 떠올려 보세요. 예약을 취소할 수 있는 시각, 취소한 횟수가 돌아오는 시점, 다른 날로 옮기는 방법이 궁금해집니다. 자리가 났을 때 대기자가 자동으로 등록되는 방식이라면 알림을 받고도 참석하기 어려운 날이 있을 수 있어요. 자주 일정이 바뀌는 분은 문의할 때 평소 가장 바쁜 요일을 예로 들면 나에게 필요한 답을 구체적으로 들을 수 있습니다."],
      ["등록일과 이용 시작일",
        "다음 달부터 다닐 생각인데 이번 달에 결제한다면 이용 기간이 언제부터 시작하는지 살펴보세요. 결제한 날과 첫 수업을 듣는 날이 며칠만 달라도 마지막으로 예약할 수 있는 주가 달라집니다. 잠시 쉬어야 할 일이 예정돼 있다면 기간을 멈추거나 옮길 수 있는지, 해당 조건이 안내문 어디에 적혀 있는지 알아 두면 편합니다. 중도에 그만둘 때 남은 수업을 어떻게 처리하는지도 함께 물어보세요."],
      ["첫 방문 전에 챙길 것",
        "수업 전날에는 출입구와 접수 위치, 도착해야 할 시각을 확인해 두세요. 개인 준비물이 있다면 빌릴 수 있는 것과 꼭 가져와야 하는 것을 구분해 가방을 챙깁니다. 첫 수업을 마치면 집을 나서서 돌아오기까지 걸린 시간을 달력에 적어 보세요. 다음 주에 같은 수업을 다시 예약할지, 다른 요일을 택할지 결정할 때 이 기록이 도움이 됩니다."],
    ],
    close: "수강권 두 가지를 놓고 고민한다면 실제로 참여할 수 있는 횟수, 그때의 총비용, 일정을 바꿀 수 있는 범위를 한 줄씩 써 보세요. 적용되는 시간표와 등록 조건은 신청 전에 직접 확인하는 편이 좋습니다.",
  };
}

// An explicit preview marker survives packing and prevents store-copy credit.
export function localGuidePreview(input = {}, { allowPlanning = false } = {}) {
  if (!input || input.v2PreWriteVerified!==true) return null;
  const topic=singleLine(input.topic), industry=singleLine(input.industry);
  const brand=singleLine(input.brandName), region=singleLine(input.region);
  if (!isLabel(brand) || !isLabel(region) || !topic || topic.length>200) return null;
  const place = brand.startsWith(region) ? brand : region + " " + brand;
  const flower = /꽃|플라워|플로리스트|flower/i.test(industry);
  const dental = /치과/.test(industry);
  const classes = /요가|필라테스/.test(industry);
  if (Number(flower)+Number(dental)+Number(classes)>1 ||
      /후기|치료법|부작용|효능|진단|취소|환불|휴업|폐업|채용|강사 모집/.test(topic)) return null;
  let guide=visitGuide(industry,topic,place,brand,region);
  if (!guide && allowPlanning) guide=visitPlanning(industry,topic,place,brand);
  if (flower && /꽃다발|꽃\s*선물/.test(topic) &&
      /선물|고르|구입|구매|졸업|입학|기념일|생일/.test(topic) &&
      !/보관|관리|장례|조문|근조|드라이|조화|치과|요가/.test(topic))
    guide=bouquet(place, topic, input);
  if (dental && /상담/.test(topic) && /예약|준비|문의|비용/.test(topic) &&
      !/꽃다발|요가|필라테스/.test(topic))
    guide=consultation(place, topic);
  if (classes && /신규|회원|등록|수강권/.test(topic) &&
      /등록|가격|비용|혜택|비교/.test(topic) && !/치과|꽃다발|재등록/.test(topic))
    guide=classPass(place, topic, industry);
  if (!guide && allowPlanning && !dental && !classes) {
    const evidence = groundedEvidence(input);
    if (evidence.reason) return null;
    guide = planningOutline(input, [...new Set([...evidence.direct, ...evidence.lines])]);
  }
  return formatPreview(input, guide);
}

// A retail campaign without verifiable terms can only support a comparison
// guide. Keep any numbers, discount promises and invented visits out of it.
function onlineOfferGuide(input) {
  if (!/^(?:온라인\s*쇼핑몰|인터넷\s*쇼핑몰|온라인\s*스토어|쇼핑몰)$/.test(singleLine(input.industry)) ||
      !/프로모션|할인|쿠폰|기획전|행사/.test(input.topic) ||
      /후기|실제|취소|보장|환불|종료|마감|시작|무료|판매 중|오늘|[0-9<>%]/.test(input.topic)) return null;
  const brand = singleLine(input.brandName);
  return {
    title: brand + " · 온라인 행사 가격을 비교하는 방법",
    rows: [
      ["첫 화면과 주문서의 가격이 다르다면",
        "상품을 고를 때 가장 헷갈리는 순간은 처음 본 금액이 결제 화면에서 달라질 때예요. 무엇을 선택하고 나서 숫자가 달라졌는지 직접 확인해 보세요. 옵션을 고른 뒤인지, 수량을 바꾼 뒤인지 구분하면 어떤 항목부터 읽어야 할지 알 수 있습니다. 가격 비교를 위해 여러 창을 띄웠다면 같은 상품명과 옵션이 보이도록 맞춰 두세요."],
      ["비슷한 두 상품을 나란히 놓고",
        "겉모양이 같아도 상세 설명을 펼쳐 보면 한쪽은 본품만, 다른 쪽은 부속품까지 묶은 구성일 수 있어요. 필요한 물건 하나를 기준으로 수량과 용량을 맞춰 보세요. 쓰지 않을 물건까지 포함돼 있다면 묶음 전체가 얼마인지와 낱개로 살 때의 비용을 따로 적어 두는 편이 좋습니다."],
      ["선택한 색상과 크기",
        "대표 사진에 나온 색상을 주문하려는데 어떤 이름으로 골라야 할지 고민된다면, 옵션을 바꿀 때마다 함께 바뀌는 사진과 제품 번호부터 살펴보세요. 사이즈 표에 적힌 치수가 실제 상품의 크기인지 포장을 포함한 크기인지도 중요합니다. 원하는 옵션에서 추가되는 금액은 배송비와 구분해서 보세요."],
      ["할인 대상이 어느 쪽일까요?",
        "장바구니에 담은 모든 상품이 같은 조건을 따르지는 않아요. 안내가 있다면 적용되는 상품과 제외되는 상품을 먼저 분리해 보세요. 최소 주문 금액을 계산할 때 배송비가 포함되는지, 이미 할인이 적용된 상품도 합계에 들어가는지 알아보면 주문서에서 금액이 달라지는 이유를 찾기 쉬워요."],
      ["결제 수단에 따라 달라지는 부분",
        "특정 카드를 써야 하는 조건이 보이면 결제하는 순간에 금액이 바뀌는지, 카드 명세서에 반영되는지도 읽어 보세요. 나중에 사용할 수 있는 적립금이라면 이번 주문에 필요한 돈은 그대로일 수 있습니다. 결제하는 날 실제로 빠져나가는 금액과 이후의 혜택을 나누어 기록해 두세요."],
      ["같은 장바구니에서 따로 오는 물건",
        "두 물건을 같이 담았는데 배송비가 두 번 표시된다면 판매자와 발송지가 같은지 살펴보세요. 묶음 배송이 가능한 경우에도 큰 물건은 별도 운송 조건이 있을 수 있습니다. 받는 지역을 정확히 입력한 뒤에 나온 비용을 기준으로 비교하는 편이 안전합니다."],
      ["물건이 필요한 날부터 거꾸로",
        "선물할 물건이라면 언제 보내는지와 언제 받는지를 구분해야 해요. 발송 예정일이 약속 전날이라면 도착 시점을 판매처에 직접 문의해 보세요. 주문 뒤 제작을 시작하는 상품이라면 제작에 걸리는 기간도 함께 물어볼 내용입니다. 여러 품목 중 하나만 늦어지는 경우에는 나눠 받을 수 있는지도 궁금해지죠."],
      ["여러 개 중 하나만 바꾼다면",
        "묶음 상품에서 일부만 교환할 수 있는지, 수량을 바꾸면 적용받은 혜택에 어떤 변화가 있는지 주문 전에 읽어 보세요. 상품을 받자마자 포장을 뜯어야 알 수 있는 내용이 있다면 어떤 상태까지 교환 신청이 가능한지 미리 물어보면 좋습니다. 판매자에게 보낼 질문은 한 번에 한 가지씩 정리하세요."],
      ["결제 직전 한 번 더",
        "장바구니를 며칠 뒤 다시 열었다면 이전에 봤던 조건이 그대로 적용되는지 마지막으로 살펴보세요. 수량과 배송지를 바꾸다가 다른 옵션을 고른 건 아닌지도 확인할 수 있어요. 행사 안내 화면과 최종 주문서에서 서로 다르게 보이는 부분이 있다면 두 화면의 상품 번호와 선택한 구성을 먼저 대조해 보세요."],
    ],
    close: brand + "의 현재 조건은 해당 상품의 상세 안내와 최종 결제 화면에서 확인하세요. 상품명, 선택한 옵션, 원하는 수량을 함께 적어 질문하면 어떤 가격을 비교하는지 더 분명히 전달할 수 있습니다.",
  };
}

// Local batch inputs are not preflighted by the production orchestration.
// Use the same validation, length and draft-only metadata on both paths.
export function missionPlanningPreview(input = {}, facts = []) {
  if (input.v2PreWriteVerified !== true && input.batchLocalFinish !== true) return null;
  if (!isLabel(singleLine(input.brandName)) || !isLabel(singleLine(input.region)) ||
      !singleLine(input.topic) || !singleLine(input.industry)) return null;
  return formatPreview(input, planningOutline(input, facts) || (!facts.length && onlineOfferGuide(input)));
}

function formatPreview(input, guide) {
  if (!guide) return null;
  const tier=input.blogLengthTier || DEFAULT_BLOG_LENGTH_TIER;
  const minimum = resolveDraftFallbackMinChars(tier,resolveBlogLengthTier(tier));
  const rows = previewRows(guide, input, tier, minimum);
  const pack={
    title:guide.title,representativeTitle:guide.title,titles:[guide.title],
    sections:rows.map(([heading,body])=>({heading,body})),conclusion:guide.close,
    isPreview:true,localGuidePreview:true,
  };
  const n=countBlogBodyCharsWithSpaces(pack);
  if(n<minimum ||
      !assertNoPlaceholderContamination(pack,input).ok)return null;
  const copy = formatBlogFullCopy(pack, {includeSubheadings: input.includeSubheadings !== false});
  if (evidenceProblem(copy, input)) return null;
  const planningNote = guide.planningEvidenceCount === 0
    ? "매장별 확인 근거가 없는 일반 비교 예시입니다. 실제 제품·가격·이용 조건 중 관련 사실을 제공해 주세요. "
    : "";
  const message="편집용 예시입니다. " + planningNote + previewEditHint(input);
  const meta={
    generationMode:"local_guide_preview",deliveryGrade:"draft",llmGenerated:false,
    isPreview:true,localGuidePreview:true,deliveryPreview:true,deliveryPreviewMessage:message,
    draftFallback:true,passOutput:false,publishReady:false,softPass:true,
    includeSubheadings:input.includeSubheadings!==false,blogLengthTier:tier,
    charCount:n,blogCharCount:n,
  };
  pack._meta=meta;
  pack.fullCopyText=copy;
  return {ok:true,mode:meta.generationMode,blogContent:pack,meta,softPass:true,
          withheld:false,userMessage:message};
}

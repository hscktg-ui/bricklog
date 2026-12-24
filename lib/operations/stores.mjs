export const STORES = [
  {
    "name": "그랩앤고플라워 운정점",
    "url": "https://grabandgoflower.com/stores/unjeong",
    "address": "경기도 파주시 가람로 2 1층 101호",
    "naver": "https://m.place.naver.com/place/1972417038/home",
    "branch": "운정점",
    "slug": "unjeong"
  },
  {
    "name": "그랩앤고플라워 식사점",
    "url": "https://grabandgoflower.com/stores/siksa",
    "address": "경기도 고양시 일산동구 위시티2로11번길 14-31 1층",
    "naver": "https://m.place.naver.com/place/2053201864/home",
    "branch": "식사점",
    "slug": "siksa"
  },
  {
    "name": "그랩앤고플라워 삼송점",
    "url": "https://grabandgoflower.com/stores/samsong",
    "address": "경기도 고양시 덕양구 동송로 33 상가동 1층 1-117호",
    "naver": "https://m.place.naver.com/place/2078006651/home",
    "branch": "삼송점",
    "slug": "samsong"
  },
  {
    "name": "그랩앤고플라워 일산호수공원 가로수길점",
    "url": "https://grabandgoflower.com/stores/ilsan-garosugil",
    "address": "경기도 고양시 일산서구 주엽로 80 1층 K101호",
    "naver": "https://m.place.naver.com/place/2006577167/home",
    "branch": "일산호수공원 가로수길점",
    "slug": "ilsan-garosugil"
  }
];
export const storeStandard = "365일 24시간 무인 운영. 카드 결제만 가능. 생화 꽃다발 1만 원·2만 원. 꽃바구니 예약 중단. 진열 꽃다발은 사전 주문·픽업 예약·보관 불가.";
export const storeBySlug = slug => STORES.find(s=>s.slug===slug);
export function sampleStores(at) {
  return STORES.map(s=>({
    id:'gg-'+s.slug, slug:s.slug, name:s.name, branch:s.branch, address:s.address, url:s.url,
    facts:storeStandard, basis:'공식 매장 안내 · 2026-12-24', banned:'', docs:[], changes:[], updated:at
  }));
}

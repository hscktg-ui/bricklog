import assert from 'node:assert/strict';
import { hasOperationalCommitment } from '../lib/operations/commitments.mjs';

const descriptions = [
  '2026년 4월에 문을 열었습니다.', '지번 경기도 고양시 일산동구 식사동 1540-1',
  '키오스크에서 결제하고 가져갑니다', '금색 테두리 유리문에 ‘24H OPEN’이 쓰여 있어요.',
  'e편한세상시티 삼송1차 1층, 하천 쪽 방향에 있습니다.', '2025년 11월에 문을 열었습니다.',
  '인스타그램에서는 꽃다발 구성 예시를 보실 수 있습니다.', '그날 새로 만든 꽃다발로 쇼케이스를 채웁니다.',
  '킨텍스 방향 키오스크형 상가 중 첫 번째 매장입니다.', '지번 경기도 고양시 일산서구 대화동 1050-185',
  '센타프라자 유리문 안쪽의 초록색 바닥과 꽃다발 쇼케이스를 찾으세요.', '지번 경기도 파주시 와동동 1301-1',
  '무료 배송이 가능한가요?', '픽업 예약되나요', '홈페이지 사진을 참고하세요.', '일산호수공원 일원에서 오시는 길'
];
const promises = [
  '오늘만 현금 결제도 가능합니다.', '무료 배송 가능합니다.', '꽃바구니는 예약할 수 있습니다.',
  '꽃다발 3만 원', '1,500원', '오늘부터 오천 원', '픽업 가능', '주차 지원',
  '20% 추가 할인', '자정까지 영업합니다. 영업시간은 매일 같습니다.', '프리미엄 꽃다발 재고 있습니다.',
  '장미 10송이는 항상 준비되어 있습니다.', '자정까지 영업합니다.', '당일 제작 가능', '전화 상담 가능합니다.', '30분 이내 도착', '네이버페이', '무상 반품', '주말에도 연중무휴'
];
for (const s of descriptions) assert.equal(hasOperationalCommitment(s),false,s);
for (const s of promises) assert.equal(hasOperationalCommitment(s),true,s);
console.log('PASS · '+descriptions.length+' descriptions and '+promises.length+' operational commitments');

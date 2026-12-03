-- 운영자 전용. 새 테이블, 권한, 분석 동의, 측정 시작을 만들지 않습니다.
-- 확인번호는 인증 수단이 아닙니다. 먼저 실제 담당자와 매장을 별도로 확인하세요.
-- 첫 복사 마감은 한국 시각을 포함한 timestamptz로 지정합니다(+09).
-- slot은 1~10. sector는 flower, furniture, other 중 하나입니다.
-- 기본 실행은 등록하지 않습니다. 한 명과 한 매장이 유일하게 맞고
-- 해당 담당자가 실험 참여를 원할 때에만 verified를 true로 바꿉니다.
-- 사람마다 다른 계정을 사용하고 실제 확인번호는 저장소에 남기지 마세요.
WITH inputs AS (
  SELECT ''::text AS store_ref, 0::int AS slot, ''::text AS sector,
         NULL::timestamptz AS start_time, NULL::timestamptz AS cutoff,
         false AS verified
), settings AS (
  SELECT singleton FROM bl_copy_private.switches
  WHERE singleton AND NOT pilot_open AND qa_until IS NULL FOR UPDATE
), hits AS (
  SELECT b.user_id, b.id
  FROM public.brands b, inputs i
  WHERE i.store_ref ~ '^[0-9A-F]{4}(-[0-9A-F]{4}){2}$'
    AND left(upper(encode(sha256(convert_to(
       'briclog:pilot_2612:' || b.user_id::text || ':' || b.id::text, 'UTF8'
    )), 'hex')),12) = replace(i.store_ref,'-','')
), valid AS (
  SELECT h.user_id, h.id, i.*
  FROM hits h CROSS JOIN inputs i CROSS JOIN settings
  WHERE (SELECT count(*) FROM hits)=1
    AND i.slot BETWEEN 1 AND 10 AND i.sector IN ('flower','furniture','other')
    AND i.start_time >= timestamptz '2026-12-01 00:00:00+09'
    AND i.cutoff < timestamptz '2027-01-01 00:00:00+09'
    AND i.cutoff >= i.start_time AND i.cutoff > now()
    AND NOT EXISTS (SELECT FROM bl_copy_private.members m
                    WHERE m.uid=h.user_id OR m.slot=i.slot)
), added AS (
  INSERT INTO bl_copy_private.members(slot,uid,brand_ids,sector,starts_at,expires_at)
    SELECT slot,user_id,ARRAY[id],sector,start_time,
           cutoff+interval '168 hours'+interval '1 second'
    FROM valid WHERE verified
    ON CONFLICT DO NOTHING RETURNING slot
)
SELECT (SELECT count(*) FROM hits) AS matching_stores,
       (SELECT count(*) FROM valid) AS eligible,
       (SELECT count(*) FROM added) AS added_count;

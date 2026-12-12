"use client";

import BriclogDepthPanel from "@/components/quality/BriclogDepthPanel";

export default function PublicTestContextScore({ contextScore, channelReady = {} }) {
  const hint = contextScore?.readiness?.hint;
  const previewScore = hint?.includes("복사해서 네이버·인스타에 붙여 넣으면 됩니다.")
    ? {
        ...contextScore,
        readiness: {
          ...contextScore.readiness,
          hint: "미리보기입니다. 전체 초안은 가입 후 작업실에서 확인하고 복사할 수 있습니다.",
        },
      }
    : contextScore;

  return (
    <div className="border-t border-[var(--vision-line)] px-5 py-4">
      <BriclogDepthPanel
        contextScore={previewScore}
        variant="compact"
        channelReady={channelReady}
      />
      {contextScore?.improvementHint ? (
        <p className="mt-3 text-[11px] leading-relaxed text-[var(--vision-muted)]">
          {contextScore.improvementHint}
        </p>
      ) : null}
    </div>
  );
}

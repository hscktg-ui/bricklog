import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimit429 } from "@/lib/api/rateLimit";
import { registerSignupAccount } from "@/lib/auth/signupRegisterServer";
import { validateEmailFormat } from "@/lib/auth/checkEmailServer";

export const runtime = "nodejs";

const RATE_LIMIT_MSG = "요청이 많습니다. 잠시 후 다시 시도해 주세요.";

/**
 * 서버 가입 — admin.createUser로 Supabase 공개 signUp rate limit 회피
 */
export async function POST(request) {
  const started = performance.now();
  // Only measure the register handler. Neither automatic login on the
  // device nor profile/consent completion is implied by a successful POST.
  function finish(response, outcome) {
    const ms = Math.round(performance.now() - started);
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Server-Timing", `register;dur=${ms}`);
    console.info("briclog_signup_register", JSON.stringify({
      outcome, status: response.status, ms,
    }));
    return response;
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return finish(NextResponse.json(
      { ok: false, userMessage: "요청 형식이 올바르지 않습니다." },
      { status: 400 }
    ), "bad_request");
  }

  const emailCheck = validateEmailFormat(body?.email);
  const ip = getClientIp(request);

  if (emailCheck.ok) {
    const emailLimit = checkRateLimit(
      `signup-register:email:${emailCheck.value}`,
      { max: 8, windowMs: 60 * 60_000 }
    );
    if (!emailLimit.ok) {
      return finish(rateLimit429(
        NextResponse,
        emailLimit,
        "같은 이메일로 가입 시도가 많습니다. 1시간 뒤 다시 시도해 주세요."
      ), "rate_limited");
    }
  }

  const ipLimit = checkRateLimit(`signup-register:ip:${ip}`, {
    max: 20,
    windowMs: 60_000,
  });
  if (!ipLimit.ok) {
    return finish(rateLimit429(NextResponse, ipLimit, RATE_LIMIT_MSG), "rate_limited");
  }

  try {
    const result = await registerSignupAccount({
      email: body?.email,
      password: body?.password,
      marketingAgreed: Boolean(body?.marketingAgreed),
      phone: body?.phone,
      phoneVerificationId: body?.phoneVerificationId,
    });

    if (!result.ok) {
      const status =
        result.code === "EMAIL_TAKEN" || result.code === "PHONE_TAKEN"
          ? 409
          : result.code === "CONFIG"
            ? 503
            : 400;
      return finish(NextResponse.json(result, { status }), status === 503 ? "unavailable" : "rejected");
    }

    return finish(NextResponse.json(result), result.needsLogin ? "needs_login" : "session_issued");
  } catch {
    return finish(NextResponse.json(
      { ok: false, userMessage: "가입에 실패했습니다. 잠시 후 다시 시도해 주세요." },
      { status: 500 }
    ), "server_error");
  }
}

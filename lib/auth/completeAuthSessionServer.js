import { createClient } from "@supabase/supabase-js";
import { validateEmailFormat } from "@/lib/auth/emailFormat";
import { ensureAccountProfile } from "@/lib/auth/ensureAccountProfile";
import { createServiceSupabase } from "@/lib/supabase/server";

function createAnonAuthClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return null;
  return createClient(url, anon, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/** @param {import('@supabase/supabase-js').Session} session */
export function toClientSessionPayload(session) {
  return {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_in: session.expires_in,
    expires_at: session.expires_at,
    token_type: session.token_type,
  };
}

/**
 * @param {string} email
 * @param {string} password
 */
async function signInWithPassword(email, password) {
  const client = createAnonAuthClient();
  if (!client) {
    return { session: null, error: new Error("auth_config_missing") };
  }
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  return { session: data?.session ?? null, error };
}

/**
 * Registration has just created this ID. Sign in with the same password
 * challenge as an ordinary login without looking the account up a second
 * time. Never return tokens for a different or unidentified account.
 */
export async function signInNewlyRegisteredUser(email, password, createdUserId) {
  if (!createdUserId) return null;
  const { session, error } = await signInWithPassword(email, password);
  if (error || session?.user?.id !== createdUserId ||
      !session.access_token || !session.refresh_token) return null;
  return toClientSessionPayload(session);
}

/**
 * 기존 계정은 로그인 성공 후에만 프로필을 복구합니다.
 *
 * @param {string} emailRaw
 * @param {string} password
 */
export async function completeAuthSession(emailRaw, password) {
  const emailCheck = validateEmailFormat(emailRaw);
  if (!emailCheck.ok) {
    return { ok: false, code: "VALIDATION", userMessage: emailCheck.message };
  }

  const pass = String(password ?? "");
  if (pass.length < 6) {
    return {
      ok: false,
      code: "VALIDATION",
      userMessage: "비밀번호를 확인해 주세요.",
    };
  }

  const service = createServiceSupabase();
  if (!service) {
    return {
      ok: false,
      code: "CONFIG",
      userMessage: "인증 서버를 사용할 수 없습니다.",
    };
  }

  const { session, error } = await signInWithPassword(emailCheck.value, pass);
  if (session?.user?.id && session.access_token && session.refresh_token) {
    // The session identity, never the request email or ID hint, owns this row.
    const saved = await ensureAccountProfile(service, session.user).catch(() => false);
    if (!saved) console.warn("[login] profile write pending");
    return {
      ok: true,
      session: toClientSessionPayload(session),
      alreadyActive: true,
    };
  }

  const errMsg = String(error?.message || "");
  if (/rate limit/i.test(errMsg)) {
    return {
      ok: false,
      code: "RATE_LIMIT",
      userMessage: "요청이 너무 많습니다. 1~2분 후 다시 시도해 주세요.",
    };
  }

  if (error?.code === "email_not_confirmed" || /email not confirmed/i.test(errMsg)) {
    return {
      ok: false, code: "EMAIL_NOT_CONFIRMED",
      userMessage: "이메일 인증을 완료해 주세요. 인증 메일이 만료됐다면 비밀번호 찾기를 이용해 주세요.",
    };
  }

  return {
    ok: false, code: "INVALID_CREDENTIALS",
    userMessage: "이메일 또는 비밀번호가 맞지 않습니다. 비밀번호 찾기로 재설정할 수 있습니다.",
  };
}

// A client-provided ID is not evidence of authentication.
export async function completeAuthSessionForUserId(_service, _userId, emailRaw, password) {
  return completeAuthSession(emailRaw, password);
}

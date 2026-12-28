import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api/auth";
import {
  fetchProfile,
  isMissingProfileColumn,
  isMissingProfilesTable,
  profileSaveUserMessage,
  upsertProfileOnLogin,
  updateSignupProfile,
  withTrustedProfileRole,
} from "@/lib/auth/profileServer";

export const runtime = "nodejs";

export async function GET(request) {
  const auth = await requireUser(request);
  if (auth.error) {
    return NextResponse.json(
      { ok: false, userMessage: auth.error.message },
      { status: auth.error.status }
    );
  }

  // Dedicated QA check: read only the authenticated user's explicit raw fields.
  // Never fall through to the normal GET's profile creation or default values.
  if (new URL(request.url).searchParams.get("probe") === "read-only-v1") {
    const options = { status: 403, headers: { "Cache-Control": "no-store" } };
    try {
      if (!auth.user.id || !auth.user.email_confirmed_at || auth.user.is_anonymous) {
        return NextResponse.json({ ok: false }, options);
      }
      const { data: row, error } = await auth.supabase
        .from("profiles").select("id, role, plan").eq("id", auth.user.id).maybeSingle();
      const trusted = withTrustedProfileRole(row, auth.user.email);
      if (error || row?.id !== auth.user.id || row?.role !== "USER" ||
          row?.plan !== "FREE" || trusted?.role !== "USER") {
        return NextResponse.json({ ok: false }, options);
      }
      return NextResponse.json({
        ok: true, probe: "read-only-v1",
        profile: { id: row.id, role: "USER", plan: "FREE" },
      }, { headers: { "Cache-Control": "no-store" } });
    } catch {
      return NextResponse.json({ ok: false }, options);
    }
  }

  try {
    let profile = await fetchProfile(auth.supabase, auth.user.id);
    if (!profile) {
      profile = await upsertProfileOnLogin(auth.supabase, auth.user);
    }
    return NextResponse.json({
      ok: true,
      profile: withTrustedProfileRole(profile, auth.user.email),
    });
  } catch (err) {
    if (isMissingProfilesTable(err)) {
      return NextResponse.json({
        ok: false,
        userMessage:
          "프로필 기능을 준비 중입니다. Supabase에서 schema-v7-auth-profiles.sql을 실행해 주세요.",
        profilesReady: false,
      });
    }
    return NextResponse.json(
      { ok: false, userMessage: "프로필을 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  const auth = await requireUser(request);
  if (auth.error) {
    return NextResponse.json(
      { ok: false, userMessage: auth.error.message },
      { status: auth.error.status }
    );
  }

  // Signup requests carry the account ID returned by registration. Do not
  // mutate a different account even if the browser switched sessions.
  const expectedUserId = request.headers.get("X-Briclog-Expected-User-Id");
  if (expectedUserId !== null && expectedUserId !== auth.user.id) {
    return NextResponse.json(
      { ok: false, code: "SIGNUP_ACCOUNT_MISMATCH", userMessage: "로그인 계정이 변경되었습니다. 다시 로그인해 주세요." },
      { status: 409 }
    );
  }

  try {
    const profile = await upsertProfileOnLogin(auth.supabase, auth.user);
    return NextResponse.json({
      ok: true,
      profile: withTrustedProfileRole(profile, auth.user.email),
    });
  } catch (err) {
    if (isMissingProfilesTable(err)) {
      return NextResponse.json({
        ok: false,
        userMessage:
          "프로필 기능을 준비 중입니다. Supabase에서 schema-v7-auth-profiles.sql을 실행해 주세요.",
        profilesReady: false,
      });
    }
    return NextResponse.json(
      { ok: false, userMessage: "프로필을 갱신하지 못했습니다." },
      { status: 500 }
    );
  }
}

export async function PATCH(request) {
  const auth = await requireUser(request);
  if (auth.error) {
    return NextResponse.json(
      { ok: false, userMessage: auth.error.message },
      { status: auth.error.status }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, userMessage: "요청 형식이 올바르지 않습니다." },
      { status: 400 }
    );
  }

  try {
    const profile = await updateSignupProfile(
      auth.supabase,
      auth.user.id,
      body
    );
    return NextResponse.json({
      ok: true,
      profile: withTrustedProfileRole(profile, auth.user.email),
    });
  } catch (err) {
    if (err.code === "VALIDATION" || err.code === "NICKNAME_TAKEN") {
      return NextResponse.json(
        { ok: false, userMessage: err.message },
        { status: 400 }
      );
    }
    if (isMissingProfilesTable(err) || isMissingProfileColumn(err)) {
      return NextResponse.json({
        ok: false,
        userMessage: profileSaveUserMessage(err),
        profilesReady: false,
      });
    }
    return NextResponse.json(
      { ok: false, userMessage: profileSaveUserMessage(err) },
      { status: 500 }
    );
  }
}

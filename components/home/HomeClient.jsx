"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import TrendLandingPage from "@/components/home/TrendLandingPage";
import { LandingPreviewProvider } from "@/components/landing/LandingPreviewContext";
import {
  recordLoginIntent,
  recordSignupIntent,
  setSignupAttributionSource,
} from "@/lib/analytics/signupIntent";
import BriclogAssistant from "@/components/assistant/BriclogAssistant";
import TermsConsentModal from "@/components/auth/TermsConsentModal";
import ProfileCompletionModal from "@/components/auth/ProfileCompletionModal";
import {
  clearProfileModalDefer,
  deferProfileModalUntilNextSignIn,
  isProfileModalDeferredForUser,
  profileNeedsSetup,
  profileNeedsSetupModal,
} from "@/lib/auth/profilePersonalization";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";
import { fetchWithAuth } from "@/lib/api/clientAuth";
import { isEmailVerified } from "@/lib/auth/emailVerification";
import LoggedInDebugTools from "@/components/dev/LoggedInDebugTools";
import PageLoadingState from "@/components/ui/PageLoadingState";
import Toast from "@/components/Toast";
import { LOADING } from "@/lib/product/craft";
import { isFastOnboarding } from "@/lib/config/productFlags";
import { peekPublicTestSignupDraft } from "@/lib/publicTest/restorePublicTestSignupDraft";
import { stashLandingIntentFromUrl } from "@/lib/landing/landingCreateIntent";

// Do not download the account form until the existing guest modal opens.
// Their original modal containers and callbacks are unchanged.
const AccountFormLoading = () => <div role="status" aria-live="polite" className="rounded-2xl bg-white p-6 text-center text-sm text-[#46594e]">Loading account form… / 계정 화면을 여는 중…</div>;
const AuthForm = dynamic(() => import("@/components/AuthForm"), {
  ssr: false, loading: AccountFormLoading,
});

const Operations = dynamic(() => import("@/components/operations/Operations"), {
  ssr:false, loading:()=> <PageLoadingState message="지점 정보를 불러오는 중…" />
});
const Dashboard = dynamic(() => import("@/components/Dashboard"), {
  ssr: false,
  loading: () => (
    <PageLoadingState message="작업실을 여는 중…" />
  ),
});

export default function HomeClient({
  trendCatalog,
  initialQuery = "",
  initialCategory = "all",
}) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authMode, setAuthMode] = useState(null);
  const [loginSource, setLoginSource] = useState("auth_modal");
  const [profileModalDeferred, setProfileModalDeferred] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const lastUserIdRef = useRef(null);
  const fastOnboardingDeferRef = useRef(false);
  const [toast, setToast] = useState({
    visible: false,
    message: "",
    type: "info",
  });
  const [studio,setStudio]=useState(false);
  const [forceLanding, setForceLanding] = useState(false);

  const showToast = useCallback((message, type = "info") => {
    setToast({ visible: true, message, type });
  }, []);

  const loadProfile = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setProfile(null);
      setProfileLoading(false);
      return;
    }
    setProfileLoading(true);
    try {
      const data = await Promise.race([
        fetchWithAuth("/api/auth/profile"),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("profile_timeout")), 8_000)
        ),
      ]);
      setProfile(data.profile ?? null);
    } catch {
      setProfile(null);
    } finally {
      setProfileLoading(false);
    }
  }, []);

  const syncUser = useCallback(async () => {
    try {
      if (!isSupabaseConfigured) {
        setUser(null);
        setProfile(null);
        return;
      }
      let sessionData = null;
      try {
        sessionData = await Promise.race([
          supabase.auth.getSession().then((r) => r.data),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error("auth_timeout")), 4_000)
          ),
        ]);
      } catch (err) {
        // 세션 읽기 타임아웃은 로그아웃이 아님 — 기존 로그인 UI 유지
        if (err?.message === "auth_timeout") {
          setLoading(false);
          return;
        }
        setUser(null);
        setProfile(null);
        return;
      }
      const u = sessionData?.session?.user;
      if (u) {
        setUser({
          id: u.id,
          email: u.email ?? "",
          emailVerified: isEmailVerified(u),
        });
        setAuthMode(null);
        setLoading(false);
        void loadProfile();
        void (async () => {
          try {
            await Promise.race([
              fetchWithAuth("/api/auth/profile", { method: "POST" }),
              new Promise((_, reject) =>
                setTimeout(() => reject(new Error("profile_upsert_timeout")), 8_000)
              ),
            ]);
            await loadProfile();
          } catch {
            /* profiles 테이블 미적용·타임아웃 시 대시보드는 유지 */
          }
        })();
      } else {
        setUser(null);
        setProfile(null);
      }
    } finally {
      setLoading(false);
    }
  }, [loadProfile]);

  useEffect(() => {
    document.getElementById("briclog-seo-intro")?.classList.add("sr-only");
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const incoming = stashLandingIntentFromUrl(params);
    setStudio(params.get('studio')==='1'||Boolean(incoming)||Boolean(peekPublicTestSignupDraft()?.brandName)&&params.get('ops')!=='1');
    const err = params.get("error");
    if (err) {
      showToast(decodeURIComponent(err), "error");
      const url = new URL(window.location.href);
      url.searchParams.delete("error");
      window.history.replaceState({}, "", url.pathname + url.search + url.hash);
    }
    if (params.get("landing") === "1") {
      setForceLanding(true);
      const url = new URL(window.location.href);
      url.searchParams.delete("landing");
      window.history.replaceState({}, "", url.pathname + url.search + url.hash);
    }
    if (params.get("reset") === "ok") {
      showToast("비밀번호가 변경되었습니다. 작업실로 이동합니다.", "success");
      const url = new URL(window.location.href);
      url.searchParams.delete("reset");
      window.history.replaceState({}, "", url.pathname + url.search + url.hash);
    }
    const authParam = params.get("auth");
    if (authParam === "login" || authParam === "signup") {
      // A direct signup link opens the form without a landing-page click.
      if (authParam === "signup") setSignupAttributionSource("signup_link");
      setAuthMode(authParam === "signup" ? "signup" : "login");
      const url = new URL(window.location.href);
      url.searchParams.delete("auth");
      window.history.replaceState({}, "", url.pathname + url.search + url.hash);
    }
  }, [showToast]);

  useEffect(() => {
    if (!user?.id || profileLoading) return;
    const continueFromSample = Boolean(peekPublicTestSignupDraft()?.brandName);
    if (!isFastOnboarding() && !continueFromSample) return;
    if (!profileNeedsSetup(profile) && !continueFromSample) return;
    if (isProfileModalDeferredForUser(user.id)) return;
    if (fastOnboardingDeferRef.current) return;
    fastOnboardingDeferRef.current = true;
    deferProfileModalUntilNextSignIn(user.id);
    setProfileModalDeferred(true);
  }, [user?.id, profileLoading, profile]);

  useEffect(() => {
    if (!user?.id) return;
    lastUserIdRef.current = user.id;
    setProfileModalDeferred(isProfileModalDeferredForUser(user.id));
    setAuthMode(null);
    setLoading(false);
    if (typeof document !== "undefined") {
      document.body.style.pointerEvents = "";
      document.documentElement.style.pointerEvents = "";
    }
    window.dispatchEvent(new CustomEvent("briclog-dismiss-loading-overlay"));
  }, [user?.id]);

  useEffect(() => {
    if (!loading) return undefined;
    const t = window.setTimeout(() => setLoading(false), 3_000);
    return () => window.clearTimeout(t);
  }, [loading]);

  useEffect(() => {
    if (!profileLoading) return undefined;
    const t = window.setTimeout(() => setProfileLoading(false), 10_000);
    return () => window.clearTimeout(t);
  }, [profileLoading]);

  useEffect(() => {
    syncUser();
    if (!isSupabaseConfigured) return undefined;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT" && lastUserIdRef.current) {
        clearProfileModalDefer(lastUserIdRef.current);
        lastUserIdRef.current = null;
        setProfileModalDeferred(false);
      }
      if (
        event === "SIGNED_IN" ||
        event === "TOKEN_REFRESHED" ||
        event === "SIGNED_OUT"
      ) {
        syncUser();
      } else {
        syncUser();
      }
    });
    return () => subscription.unsubscribe();
  }, [syncUser]);

  useEffect(() => {
    if (!toast.visible) return;
    const ms =
      toast.type === "error" ? 4200 : toast.type === "success" ? 2400 : 3000;
    const t = setTimeout(
      () => setToast((prev) => ({ ...prev, visible: false })),
      ms
    );
    return () => clearTimeout(t);
  }, [toast.visible, toast.message, toast.type]);

  const openAuth = useCallback((mode, source) => {
    // An explicit guest auth action must leave a forced landing after sign-in.
    setForceLanding(false);
    setStudio(source === "public_test");
    if (mode !== "signup") {
      const src = source || "auth_modal";
      recordLoginIntent(src);
      setLoginSource(src);
    }
    setAuthMode(mode === "signup" ? "signup" : "login");
  }, []);

  const openStart = useCallback((source) => {
    setForceLanding(false);
    recordSignupIntent(source);
    setStudio(false);
    setAuthMode("signup");
  }, []);

  const handleTermsComplete = useCallback(() => {
    loadProfile();
  }, [loadProfile]);

  const needsTerms =
    Boolean(user) &&
    !profileLoading &&
    profile?.needsTermsConsent === true;

  const profileIncomplete =
    Boolean(user) && !profileLoading && !needsTerms && profileNeedsSetup(profile);

  const autoProfileModal =
    profileIncomplete &&
    profileNeedsSetupModal(profile, {
      userId: user?.id,
      deferredUntilNextSignIn: profileModalDeferred,
    });

  const showProfileModal = autoProfileModal || profileModalOpen;

  const pageDebugSnapshot = useMemo(
    () => ({
      loading,
      profileLoading,
      needsTerms,
      profileIncomplete,
      showProfileModal,
      hasUser: Boolean(user?.id),
    }),
    [
      loading,
      profileLoading,
      needsTerms,
      profileIncomplete,
      showProfileModal,
      user?.id,
    ]
  );

  const handleProfileModalDefer = useCallback(() => {
    if (user?.id) {
      deferProfileModalUntilNextSignIn(user.id);
      setProfileModalDeferred(true);
    }
    setProfileModalOpen(false);
  }, [user?.id]);

  const handleProfileModalComplete = useCallback(() => {
    setProfileModalOpen(false);
    loadProfile();
  }, [loadProfile]);

  const handleRequestProfileSetup = useCallback(() => {
    setProfileModalOpen(true);
  }, []);

  if (loading) {
    if (!user || forceLanding) {
      return (
        <LandingPreviewProvider>
          <TrendLandingPage
            key={`${initialQuery}:${initialCategory}:${trendCatalog?.updatedAt || ""}`}
            trendCatalog={trendCatalog}
            initialQuery={initialQuery}
            initialCategory={initialCategory}
            onAuthOpen={user && forceLanding ? (_, source) => { setStudio(source === "public_test"); setForceLanding(false); } : openAuth}
            onStart={user && forceLanding ? () => { setStudio(false); setForceLanding(false); } : openStart}
          />
          <Toast
            visible={toast.visible}
            message={toast.message}
            type={toast.type}
          />
        </LandingPreviewProvider>
      );
    }
    return (
      <PageLoadingState
        message="브릭로그를 준비하는 중…"
        hint="3초 이상 걸리면 네트워크를 확인한 뒤 새로고침해 주세요."
      />
    );
  }

  if (!user || forceLanding) {
    return (
      <LandingPreviewProvider>
        {user && forceLanding ? (
          <div className="fixed left-1 bottom-1 z-[75] flex p-2 pointer-events-none">
            <button
              type="button"
              onClick={() => setForceLanding(false)}
              className="pointer-events-auto rounded-full border border-[#E8EBED] bg-white px-4 py-2 text-[13px] font-semibold text-[#191F28] shadow-md hover:bg-[#F7F8FA]"
            >
              작업실로 돌아가기
            </button>
          </div>
        ) : null}
        <TrendLandingPage
          key={`${initialQuery}:${initialCategory}:${trendCatalog?.updatedAt || ""}`}
          trendCatalog={trendCatalog}
          initialQuery={initialQuery}
          initialCategory={initialCategory}
          onAuthOpen={user && forceLanding ? (_, source) => { setStudio(source === "public_test"); setForceLanding(false); } : openAuth}
          onStart={user && forceLanding ? () => { setStudio(false); setForceLanding(false); } : openStart}
        />
        {authMode && (
          <div
            className="pointer-events-none fixed inset-0 z-[95] flex items-end justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-center sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-label={authMode === "signup" ? "회원가입" : "로그인"}
          >
            <div
              role="presentation"
              aria-hidden
              className="pointer-events-auto absolute inset-0 bg-[rgba(15,26,20,0.42)] backdrop-blur-[2px]"
              onClick={() => {
                if (authMode === "signup") return;
                setAuthMode(null);
              }}
            />
            <div className="pointer-events-auto relative z-10 w-full max-w-[440px] max-h-[92dvh] overflow-y-auto overscroll-contain">
              <AuthForm
                embedded
                initialMode={authMode}
                authContext={loginSource}
                onClose={() => setAuthMode(null)}
                onToast={showToast}
                onAuthSuccess={syncUser}
              />
            </div>
          </div>
        )}
        <Toast
          visible={toast.visible}
          message={toast.message}
          type={toast.type}
        />
        {!authMode && <BriclogAssistant layout="landing" />}
      </LandingPreviewProvider>
    );
  }

  if (profileLoading && !profile) {
    return (
      <PageLoadingState
        message={LOADING.profile}
        hint={LOADING.profileHint}
      />
    );
  }

  if (needsTerms) {
    return (
      <LoggedInDebugTools pageSnapshot={pageDebugSnapshot}>
        <div
          className="pointer-events-none flex min-h-[100dvh] items-center justify-center bg-[#F7F8FA] p-4 opacity-40"
          aria-hidden
        >
          <Dashboard
            user={user}
            profile={profile}
            demoMode={false}
            onProfileRefresh={loadProfile}
          />
        </div>
        <TermsConsentModal
          onToast={showToast}
          onComplete={handleTermsComplete}
        />
        <Toast
          visible={toast.visible}
          message={toast.message}
          type={toast.type}
        />
      </LoggedInDebugTools>
    );
  }

  if (!studio) {
    return <LoggedInDebugTools pageSnapshot={pageDebugSnapshot}>
      <Operations key={user.id} user={user} profile={profile} onLogout={()=>supabase.auth.signOut()} onProfile={handleRequestProfileSetup} />
      {showProfileModal ? <ProfileCompletionModal userId={user.id} onToast={showToast} onComplete={handleProfileModalComplete} onDefer={handleProfileModalDefer}/> : null}
      <Toast visible={toast.visible} message={toast.message} type={toast.type}/>
    </LoggedInDebugTools>;
  }

  if (profileIncomplete) {
    return (
      <LoggedInDebugTools pageSnapshot={pageDebugSnapshot}>
        <Dashboard
          user={user}
          profile={profile}
          demoMode={false}
          onProfileRefresh={loadProfile}
          suppressProfileBanner={showProfileModal}
          onRequestProfileSetup={handleRequestProfileSetup}
        />
        {showProfileModal ? (
          <ProfileCompletionModal
            userId={user.id}
            onToast={showToast}
            onComplete={handleProfileModalComplete}
            onDefer={handleProfileModalDefer}
          />
        ) : null}
        <Toast
          visible={toast.visible}
          message={toast.message}
          type={toast.type}
        />
      </LoggedInDebugTools>
    );
  }

  return (
    <LoggedInDebugTools pageSnapshot={pageDebugSnapshot}>
      <div className="flex min-h-dvh flex-1 flex-col">
        <div className="min-h-0 flex-1 pointer-events-auto">
          <Dashboard
            user={user}
            profile={profile}
            demoMode={false}
            onProfileRefresh={loadProfile}
            suppressProfileBanner={false}
            onRequestProfileSetup={handleRequestProfileSetup}
          />
          {profileModalOpen && profileNeedsSetup(profile) ? (
            <ProfileCompletionModal
              userId={user.id}
              onToast={showToast}
              onComplete={handleProfileModalComplete}
              onDefer={handleProfileModalDefer}
            />
          ) : null}
        </div>
        <Toast
          visible={toast.visible}
          message={toast.message}
          type={toast.type}
        />
      </div>
    </LoggedInDebugTools>
  );
}

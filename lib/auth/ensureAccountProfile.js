// Called only with an identity returned by Supabase on successful registration
// or sign-in. Existing roles, profile fields and consent must never be replaced.
export async function ensureAccountProfile(service, user) {
  if (!service || !user?.id || !user.email || user.is_anonymous || !user.email_confirmed_at) {
    return false;
  }
  const { error } = await service.from("profiles").upsert({
    id: user.id,
    email: user.email,
    provider: user.app_metadata?.provider || "email",
  }, { onConflict: "id", ignoreDuplicates: true });
  return !error;
}

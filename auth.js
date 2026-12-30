import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export const supabase = createClient(
  "https://ythlvedpkluoijamfckb.supabase.co",
  "sb_publishable_l0DEFeuhFlDoxB_NlWXWqQ_j0EQXFcb",
);

export async function signInWithGoogle() {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: window.location.origin,
      queryParams: { prompt: "select_account" },
    },
  });
  if (error) throw error;
}

export async function getVerifiedGoogleSession() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;
  const provider = session.user?.app_metadata?.provider;
  if (provider !== "google") {
    await supabase.auth.signOut();
    return null;
  }
  return session;
}

export async function signOut() {
  await supabase.auth.signOut();
}

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) ||
  "https://dltavabvjwocknkyvwgz.supabase.co";

const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ||
  "sb_publishable_CcgPNUZrnmSSZRx8EjgiEA_2Rud447o";

// Rider APK ships with the project's public Supabase URL + publishable key as a
// safe runtime fallback. These values are public client credentials; RLS/RPC
// authorization remains authoritative on the backend.
export const supabase = (SUPABASE_URL && SUPABASE_ANON_KEY)
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { "x-britium-data-epoch": "2026-11-01" } },
    })
  : null;

export const isSupabaseConfigured = !!(SUPABASE_URL && SUPABASE_ANON_KEY);

const RiderGoogleStorage = "britium-rider-google-pkce";
const RiderGooglePending = RiderGoogleStorage + "-pending";

function RiderGoogleClient() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) throw new Error("Authentication configuration is missing.");
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { flowType: "pkce", storage: sessionStorage, storageKey: RiderGoogleStorage,
      detectSessionInUrl: false, autoRefreshToken: false, persistSession: true },
  });
}

export async function startRiderGoogleSignIn() {
  const callback = new URL("/", window.location.origin);
  const { data, error } = await RiderGoogleClient().auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callback.href, skipBrowserRedirect: true, queryParams: { prompt: "select_account" } },
  });
  if (error) throw error;
  if (!data.url) throw new Error("Google sign-in could not be started.");
  sessionStorage.setItem(RiderGooglePending, "1");
  window.location.assign(data.url);
}

export function hasRiderGoogleReturn() {
  const query = new URLSearchParams(window.location.search);
  return sessionStorage.getItem(RiderGooglePending) === "1" &&
    (query.has("code") || query.has("error") || query.has("error_code"));
}

export async function finishRiderGoogleSignIn() {
  const callback = new URL(window.location.href);
  const code = callback.searchParams.get("code");
  const canceled = callback.searchParams.has("error") || callback.searchParams.has("error_code");
  for (const name of ["code", "error", "error_code", "error_description", "oauth"]) callback.searchParams.delete(name);
  window.history.replaceState(window.history.state, "", callback);
  sessionStorage.removeItem(RiderGooglePending);
  try {
    if (canceled || !code) throw new Error("Google sign-in did not complete. Try again.");
    const { data, error } = await RiderGoogleClient().auth.exchangeCodeForSession(code);
    if (error) throw error;
    if (!data.session) throw new Error("Google sign-in returned no session.");
    return data.session;
  } finally {
    sessionStorage.removeItem(RiderGoogleStorage);
    sessionStorage.removeItem(RiderGoogleStorage + "-code-verifier");
  }
}

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { supabase, isSupabaseConfigured, finishRiderGoogleSignIn, hasRiderGoogleReturn, startRiderGoogleSignIn } from "../integrations/supabase/client";
import { useAppState } from "../hooks/useAppState";
import { riderFeedback } from "../lib/riderFeedback";

type View = "password" | "forgot" | "request";

const SUPABASE_CONFIGURED = isSupabaseConfigured;

function getRememberedEmail() {
  return localStorage.getItem("britium.rider.remember.email") || "";
}

function setRememberedEmail(value: string) {
  if (value.trim()) localStorage.setItem("britium.rider.remember.email", value.trim());
  else localStorage.removeItem("britium.rider.remember.email");
}

function getRememberMe() {
  return localStorage.getItem("britium.rider.remember") === "true";
}

function setRememberMe(value: boolean) {
  localStorage.setItem("britium.rider.remember", value ? "true" : "false");
}

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { language, setLanguage } = useAppState();
  const initialView: View = new URLSearchParams(location.search).get("view") === "request" ? "request" : "password";
  const [view, setView] = useState<View>(initialView);
  const [loading, setLoading] = useState(false);
  const [remember, setRemember] = useState(getRememberMe());
  const [email, setEmail] = useState(getRememberedEmail());
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [logoFailed, setLogoFailed] = useState(false);
  const googleReturnStarted = useRef(false);
  const [riderRelease, setRiderRelease] = useState({
    build: 95,
    version: "1.0.95",
    apk: "/downloads/Britium-Express-Rider.apk",
  });

  const t = (en: string, my: string) => (language === "en" ? en : my);

  useEffect(() => {
    let active = true;
    fetch(`/rider-release.json?ts=${Date.now()}`, { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error(`release metadata ${response.status}`);
        return response.json();
      })
      .then((data) => {
        if (!active) return;
        const build = Number(data?.build || 0);
        const apk = String(data?.apk || "");
        const version = String(data?.version || "");
        if (build > 0 && apk) {
          setRiderRelease({ build, apk, version: version || `1.0.${build}` });
        }
      })
      .catch((error) => console.warn("Unable to load Rider release metadata", error));
    return () => {
      active = false;
    };
  }, []);

  const pageTitle = useMemo(() => {
    if (view === "forgot") return t("Secure Password Recovery", "စကားဝှက် ပြန်လည်ရယူခြင်း");
    if (view === "request") return t("Request Rider Access", "Rider ဝင်ရောက်ခွင့် တောင်းမည်");
    return t("Rider Sign In", "Rider အကောင့်ဝင်မည်");
  }, [view, language]);

  function clearMessages() {
    setErrorMsg("");
    setSuccessMsg("");
  }

  function switchView(next: View) {
    clearMessages();
    setView(next);
  }


  useEffect(() => {
    if (Capacitor.isNativePlatform() || googleReturnStarted.current || !hasRiderGoogleReturn() || !supabase) return;
    googleReturnStarted.current = true;
    setLoading(true);
    const auth = supabase.auth;
    void (async () => {
      try {
        const session = await finishRiderGoogleSignIn();
        const { error } = await auth.setSession(session);
        if (error) throw error;
        // The app's existing profile guard resolves approval and the landing screen.
      } catch (failure) {
        setErrorMsg(failure instanceof Error ? failure.message : t("Google sign-in failed.", "Google ဖြင့် ဝင်ရောက်၍ မရပါ။"));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function loginWithGoogle() {
    clearMessages();
    setLoading(true);
    try {
      setRememberMe(remember);
      await startRiderGoogleSignIn();
    } catch (failure) {
      setErrorMsg(failure instanceof Error ? failure.message : t("Google sign-in failed.", "Google ဖြင့် ဝင်ရောက်၍ မရပါ။"));
      setLoading(false);
    }
  }

  async function loginWithPassword(event: React.FormEvent) {
    event.preventDefault();
    clearMessages();

    if (!SUPABASE_CONFIGURED) {
      setErrorMsg(t("Authentication configuration is missing.", "Authentication config မပြည့်စုံပါ။"));
      return;
    }

    setLoading(true);
    try {
      setRememberMe(remember);
      setRememberedEmail(remember ? email : "");

      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) throw error;

      riderFeedback("success");
      setSuccessMsg(t("Login successful. Opening Rider jobs…", "အောင်မြင်ပါပြီ။ Rider jobs ဖွင့်နေသည်…"));
      window.setTimeout(() => navigate("/jobs", { replace: true }), 250);
    } catch (error: any) {
      riderFeedback("error");
      setErrorMsg(error?.message || t("Invalid login credentials.", "အကောင့်ဝင် အချက်အလက်မှားနေသည်။"));
    } finally {
      setLoading(false);
    }
  }

  async function sendRecovery(event: React.FormEvent) {
    event.preventDefault();
    clearMessages();
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: "https://www.britiumexpress.com/reset-password",
      });
      if (error) throw error;
      riderFeedback("success");
      setSuccessMsg(t("Recovery link sent. Please check your email.", "Recovery link ပို့ပြီးပါပြီ။"));
    } catch (error: any) {
      setErrorMsg(error?.message || t("Unable to send recovery link.", "Recovery link ပို့မရပါ။"));
    } finally {
      setLoading(false);
    }
  }


  return (
    <main
      style={{
        minHeight: "100dvh",
        width: "100%",
        boxSizing: "border-box",
        overflowX: "hidden",
        overflowY: "auto",
        margin: 0,
        padding: "64px 16px 24px",
        background: "#07111f",
        color: "#f8fafc",
        fontFamily: "Arial, Helvetica, sans-serif",
        position: "relative",
      }}
    >
      <button
        type="button"
        onClick={() => setLanguage(language === "en" ? "my" : "en")}
        style={{
          position: "absolute",
          top: 12,
          right: 12,
          minWidth: 72,
          minHeight: 44,
          borderRadius: 14,
          border: "1px solid #334155",
          background: "#0f172a",
          color: "#ffffff",
          fontWeight: 800,
          fontSize: 13,
          padding: "8px 12px",
          zIndex: 10,
        }}
      >
        {language === "en" ? "MY" : "EN"}
      </button>

      <div
        style={{
          width: "100%",
          maxWidth: 520,
          margin: "0 auto",
          boxSizing: "border-box",
        }}
      >
        <div style={{ textAlign: "center", marginBottom: 18 }}>
          {!logoFailed ? (
            <img
              src="data:image/webp;base64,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"
              alt="Britium"
              onError={() => setLogoFailed(true)}
              style={{
                display: "block",
                width: 72,
                height: 72,
                objectFit: "contain",
                margin: "0 auto",
                borderRadius: 0,
                background: "transparent",
                padding: 0,
                boxSizing: "border-box",
              }}
            />
          ) : (
            <div
              style={{
                width: 72,
                height: 72,
                margin: "0 auto",
                borderRadius: 16,
                background: "#0f766e",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 30,
                fontWeight: 900,
              }}
            >
              B
            </div>
          )}
          <h1 style={{ margin: "12px 0 2px", fontSize: 28, lineHeight: 1.15, color: "#ffffff" }}>BRITIUM</h1>
          <p style={{ margin: 0, color: "#cbd5e1", fontSize: 14, fontWeight: 700 }}>{t("Rider App", "Rider App")}</p>
          <p style={{ margin: "6px 0 0", color: "#22d3ee", fontSize: 10, fontWeight: 900, letterSpacing: "1.5px" }}>
            RIDER BUILD {riderRelease.build} · ANDROID 8+ COMPATIBLE
          </p>
        </div>

        <section
          style={{
            width: "100%",
            boxSizing: "border-box",
            background: "#0b1424",
            border: "1px solid #334155",
            borderRadius: 22,
            boxShadow: "0 16px 38px rgba(0,0,0,.28)",
            overflow: "hidden",
          }}
        >
          <div style={{ height: 6, background: "#f4d66d" }} />
          <div style={{ padding: 22, boxSizing: "border-box" }}>
            <div style={{ marginBottom: 20 }}>
              <h2 style={{ margin: 0, color: "#ffffff", fontSize: 22, lineHeight: 1.25 }}>{pageTitle}</h2>
              <p style={{ margin: "6px 0 0", color: "#94a3b8", fontSize: 13, fontWeight: 700 }}>
                {t("Approved Britium accounts only", "Approved Britium account များသာ")}
              </p>
            </div>

            {errorMsg && (
              <div style={{ marginBottom: 14, border: "1px solid #be123c", borderRadius: 12, background: "#4c0519", color: "#fecdd3", padding: 12, fontSize: 13, fontWeight: 700 }}>
                {errorMsg}
              </div>
            )}
            {successMsg && (
              <div style={{ marginBottom: 14, border: "1px solid #047857", borderRadius: 12, background: "#052e16", color: "#bbf7d0", padding: 12, fontSize: 13, fontWeight: 700 }}>
                {successMsg}
              </div>
            )}

            {view === "password" && (
              <form onSubmit={loginWithPassword}>
                {!Capacitor.isNativePlatform() && SUPABASE_CONFIGURED && (
                  <button type="button" disabled={loading} onClick={() => void loginWithGoogle()}
                    style={{ width: "100%", minHeight: 48, marginBottom: 14, borderRadius: 12, border: "1px solid #64748b", background: "#f8fafc", color: "#0f172a", fontWeight: 800 }}>
                    {t("Sign in with Google", "Google ဖြင့် ဝင်ရောက်ရန်")}
                  </button>
                )}
                <label style={{ display: "block", marginBottom: 16 }}>
                  <span style={{ display: "block", marginBottom: 7, color: "#cbd5e1", fontSize: 12, fontWeight: 800 }}>
                    {t("Rider Email", "Rider အီးမေးလ်")}
                  </span>
                  <input
                    type="email"
                    required
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="rider@britiumventures.com"
                    style={{
                      display: "block",
                      width: "100%",
                      minHeight: 52,
                      boxSizing: "border-box",
                      border: "1px solid #64748b",
                      borderRadius: 12,
                      background: "#ffffff",
                      color: "#0f172a",
                      padding: "0 14px",
                      fontSize: 16,
                    }}
                  />
                </label>

                <label style={{ display: "block", marginBottom: 14 }}>
                  <span style={{ display: "block", marginBottom: 7, color: "#cbd5e1", fontSize: 12, fontWeight: 800 }}>
                    {t("Password", "စကားဝှက်")}
                  </span>
                  <div style={{ position: "relative" }}>
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    style={{
                      display: "block",
                      width: "100%",
                      minHeight: 52,
                      boxSizing: "border-box",
                      border: "1px solid #64748b",
                      borderRadius: 12,
                      background: "#ffffff",
                      color: "#0f172a",
                      padding: "0 56px 0 14px",
                      fontSize: 16,
                    }}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    title={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((current) => !current)}
                    style={{ position: "absolute", right: 4, top: 4, width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", border: 0, borderRadius: 10, background: "transparent", color: "#334155", cursor: "pointer" }}
                  >
                    {showPassword ? <EyeOff size={22} /> : <Eye size={22} />}
                  </button>
                  </div>
                </label>

                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 16 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, color: "#cbd5e1", fontSize: 12, fontWeight: 700 }}>
                    <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} style={{ width: 18, height: 18 }} />
                    {t("Remember me", "မှတ်ထားမည်")}
                  </label>
                  <button
                    type="button"
                    onClick={() => switchView("forgot")}
                    style={{ minHeight: 40, border: 0, background: "transparent", color: "#67e8f9", fontSize: 12, fontWeight: 800, padding: "6px 0" }}
                  >
                    {t("Forgot password?", "စကားဝှက် မေ့နေပါသလား")}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  style={{
                    display: "block",
                    width: "100%",
                    minHeight: 54,
                    border: 0,
                    borderRadius: 12,
                    background: loading ? "#a78b3f" : "#f4d66d",
                    color: "#07111f",
                    fontWeight: 900,
                    fontSize: 15,
                    padding: "10px 14px",
                    opacity: loading ? 0.7 : 1,
                  }}
                >
                  {loading ? t("Authenticating…", "စစ်ဆေးနေသည်…") : t("Login", "အကောင့်ဝင်မည်")}
                </button>
              </form>
            )}

            {view === "forgot" && (
              <form onSubmit={sendRecovery}>
                <p style={{ color: "#cbd5e1", fontSize: 13, lineHeight: 1.6 }}>
                  {t("Enter your approved Rider email to receive a secure password recovery link.", "Password recovery link ရယူရန် approved Rider အီးမေးလ် ထည့်ပါ။")}
                </p>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="rider@britiumventures.com"
                  style={{ display: "block", width: "100%", minHeight: 52, boxSizing: "border-box", border: "1px solid #64748b", borderRadius: 12, background: "#ffffff", color: "#0f172a", padding: "0 14px", fontSize: 16, marginBottom: 14 }}
                />
                <button type="submit" disabled={loading} style={{ width: "100%", minHeight: 52, border: 0, borderRadius: 12, background: "#334155", color: "#ffffff", fontWeight: 900 }}>
                  {t("Send Recovery Link", "Recovery Link ပို့မည်")}
                </button>
                <button type="button" onClick={() => switchView("password")} style={{ width: "100%", minHeight: 44, marginTop: 8, border: 0, background: "transparent", color: "#cbd5e1", fontWeight: 800 }}>
                  {t("Back to Login", "Login သို့ ပြန်မည်")}
                </button>
              </form>
            )}

            {view === "request" && (
              <section aria-label={t("Administrator-provided accounts", "အက်ဒမင်မှ ဖန်တီးပေးသော အကောင့်များ")}>
                <p style={{ color: "#cbd5e1", fontSize: 14, lineHeight: 1.7 }}>
                  {t("Britium administrators create all Rider, Driver and Helper accounts. Contact your Britium administrator to request an account or correct your access.", "Rider၊ Driver နှင့် Helper အကောင့်အားလုံးကို Britium အက်ဒမင်မှသာ ဖန်တီးပေးပါသည်။ အကောင့်ရယူရန် သို့မဟုတ် ဝင်ရောက်ခွင့်ပြင်ဆင်ရန် Britium အက်ဒမင်ကို ဆက်သွယ်ပါ။")}
                </p>
                <a href="mailto:md@britiumventures.com?subject=Britium%20Rider%20account%20access" style={{ display: "block", minHeight: 48, boxSizing: "border-box", padding: "14px", borderRadius: 12, background: "#f4d66d", color: "#07111f", textAlign: "center", fontWeight: 900 }}>
                  {t("Contact Britium administrator", "Britium အက်ဒမင်ကို ဆက်သွယ်ရန်")}
                </a>
                <p style={{ color: "#cbd5e1", fontSize: 13, lineHeight: 1.6 }}>{t("Do not send passwords or verification codes. Opening this link does not create an account.", "စကားဝှက်နှင့် အတည်ပြုကုဒ်များ မပို့ပါနှင့်။ ဤလင့်ခ်ကို ဖွင့်ရုံဖြင့် အကောင့်မဖန်တီးပါ။")}</p>
                <button type="button" onClick={()=>switchView("password")} style={{width:"100%",minHeight:48,marginTop:8,border:0,background:"transparent",color:"#cbd5e1",fontWeight:800}}>
                  {t("Back to Login","Login သို့ ပြန်မည်")}
                </button>
              </section>
            )}

            {view === "password" && (
              <div style={{ borderTop: "1px solid #334155", marginTop: 20, paddingTop: 16 }}>
                <button
                  type="button"
                  onClick={() => switchView("request")}
                  style={{ width: "100%", minHeight: 46, borderRadius: 12, border: "1px solid #a78b3f", background: "#1f2937", color: "#f4d66d", fontWeight: 800, marginBottom: 10 }}
                >
                  {t("Request account access", "အကောင့်ဝင်ရောက်ခွင့် တောင်းရန်")}
                </button>
                <a
                  href={riderRelease.apk}
                  download={`Britium-Express-Rider-Build${riderRelease.build}.apk`}
                  style={{ display: "flex", width: "100%", minHeight: 46, boxSizing: "border-box", alignItems: "center", justifyContent: "center", borderRadius: 12, border: "1px solid #0891b2", background: "#083344", color: "#cffafe", fontWeight: 800, textDecoration: "none" }}
                >
                  {t("Download Rider APK", "Rider APK ဒေါင်းလုဒ်")}
                </a>
              </div>
            )}
          </div>
        </section>

            <a href="https://www.britiumexpress.app/account-deletion.html" style={{ display: "block", padding: "14px 12px", color: "#f6d178", fontSize: 14, textAlign: "center", textDecoration: "underline" }}>{t("Request account and data deletion", "အကောင့်နှင့် အချက်အလက် ဖျက်ရန် တောင်းဆိုမည်")}</a>
        <p style={{ margin: "16px 0 0", textAlign: "center", color: "#64748b", fontSize: 11, fontWeight: 700 }}>
          © {new Date().getFullYear()} Britium Express · Field Operations Platform
        </p>
      </div>
    </main>
  );
}

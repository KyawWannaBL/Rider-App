import { useEffect, useRef, useState } from "react";
import {
  Bell,
  CheckCheck,
  CircleDollarSign,
  Clock3,
  Globe2,
  Home,
  LogOut,
  MapPinned,
  Menu,
  PackageCheck,
  RefreshCw,
  Route,
  UserRound,
} from "lucide-react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { supabase } from "../integrations/supabase/client";
import { useAppState } from "../hooks/useAppState";
import { riderFeedback } from "../lib/riderFeedback";
import { useAuth } from "../contexts/AuthContext";

type NotificationRow = Record<string, any>;

const navItems = [
  { to: "/dashboard", en: "Dashboard", my: "ပင်မ", icon: Home },
  { to: "/rider-portal", en: "Portal", my: "Portal", icon: UserRound },
  { to: "/jobs", en: "Pickup", my: "Pickup", icon: PackageCheck },
  { to: "/route", en: "Route", my: "လမ်းကြောင်း", icon: MapPinned },
  { to: "/delivery", en: "Delivery", my: "ပို့ဆောင်", icon: Route },
  { to: "/cod-settlement", en: "COD", my: "COD", icon: CircleDollarSign },
  { to: "/history", en: "History", my: "မှတ်တမ်း", icon: Clock3 },
  { to: "/profile", en: "Profile", my: "ကိုယ်ရေး", icon: UserRound },
];

const primaryNav=navItems.filter(item=>["/dashboard","/jobs","/route","/delivery","/cod-settlement"].includes(item.to));
const secondaryNav=navItems.filter(item=>!primaryNav.includes(item));

const otherScreens = [
  { to: "/pickup-verification", en: "Pickup Verification", my: "ပစ္စည်းလက်ခံ စစ်ဆေးခြင်း" },
  { to: "/branch-sync", en: "Branch Sync", my: "ဌာနခွဲ ချိတ်ဆက်မှု" },
  { to: "/wallet", en: "Wallet", my: "ငွေစာရင်း" },
  { to: "/availability", en: "Availability", my: "အလုပ်ဆင်းနိုင်မှု" },
  { to: "/documents", en: "Documents", my: "စာရွက်စာတမ်း" },
  { to: "/support", en: "Support", my: "အကူအညီ" },
];


function desktopNavClass({ isActive }: { isActive: boolean }) {
  return [
    "group inline-flex min-h-11 items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-black transition-all duration-200",
    isActive
      ? "bg-slate-950 text-white shadow-[0_12px_30px_rgba(15,23,42,.18)]"
      : "text-slate-600 hover:bg-white hover:text-slate-950 hover:shadow-sm",
  ].join(" ");
}

function mobileNavClass({ isActive }: { isActive: boolean }) {
  return [
    "be-mobile-nav-item relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl px-1 py-2 text-[10px] font-black transition-all duration-200",
    isActive ? "text-blue-700" : "text-slate-500 active:bg-slate-100",
  ].join(" ");
}

export function Layout() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { language, toggleLanguage } = useAppState();
  const tx = (en: string, my: string) => (language === "my" ? my : en);
  const activeScreen = [...navItems, ...otherScreens].find(({ to }) => pathname === to || pathname.startsWith(to + "/"));
  const screenTitle = activeScreen ? tx(activeScreen.en, activeScreen.my) : tx("Rider App", "Rider အက်ပ်");
  const [openNotifications, setOpenNotifications] = useState(false);
  const [openMore,setOpenMore]=useState(false);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const unreadCount = notifications.filter((n) => !(n.is_read || n.read_at)).length;
  const previousNotifications = useRef<Set<string> | null>(null);
  const notificationSession = useRef(0);
  const notificationRequest = useRef<number | null>(null);

  async function loadNotifications() {
    const session = notificationSession.current;
    if (notificationRequest.current === session) return;
    notificationRequest.current = session;
    setLoadingNotifications(true);
    try {
      const { data, error } = await (supabase as any).rpc("be_field_team_mobile_snapshot_v187", {
        p_payload: { notification_limit: 50 },
      });
      if (session !== notificationSession.current) return;
      if (error) throw error;
      const next = Array.isArray(data?.notifications) ? data.notifications : [];
      const previous = previousNotifications.current;
      const newUnread = previous !== null && next.some((n: NotificationRow) =>
        n.id && !(n.is_read || n.read_at) && !previous.has(String(n.id))
      );
      if (newUnread) riderFeedback("dispatch");
      previousNotifications.current = new Set(next.filter((n: NotificationRow) => n.id).map((n: NotificationRow) => String(n.id)));
      setNotifications(next);
    } catch (error) {
      if (session !== notificationSession.current) return;
      console.error("Unable to load Rider notifications", error);
    } finally {
      if (notificationRequest.current === session) notificationRequest.current = null;
      if (session === notificationSession.current) setLoadingNotifications(false);
    }
  }

  async function markNotificationRead(notification: NotificationRow) {
    if (!notification?.id || notification.is_read || notification.read_at) return;
    const { error } = await (supabase as any).rpc("be_mark_app_notification_read", {
      p_notification_id: notification.id,
      p_login: null,
    });
    if (!error) {
      setNotifications((current) =>
        current.map((item) =>
          item.id === notification.id
            ? { ...item, is_read: true, read_at: new Date().toISOString() }
            : item
        )
      );
    }
  }

  async function markAllRead() {
    const unread = notifications.filter((n) => n?.id && !(n.is_read || n.read_at));
    await Promise.all(unread.map((n) => markNotificationRead(n)));
  }

  async function signOut() {
    await supabase.auth.signOut();
    navigate("/login", { replace: true });
  }

  useEffect(() => {
    notificationSession.current++;
    previousNotifications.current = null;
    setNotifications([]);
    if (!user?.id) return;
    void loadNotifications();
    // Check incoming notifications while the app is open, even with the bell closed.
    const refresh = () => {
      if (document.visibilityState === "visible") void loadNotifications();
    };
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      notificationSession.current++;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [user?.id]);

  return (
    <div lang={language} className="be-screen-shell min-h-[100dvh] bg-[var(--be-bg)] text-slate-950">
      <header data-rider-screen-header className="sticky top-0 z-40 border-b border-white/60 bg-white/90 px-3 py-2.5 shadow-[0_8px_30px_rgba(15,23,42,.06)] backdrop-blur-2xl sm:px-4 sm:py-3">
        <div className="mx-auto max-w-7xl">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="relative grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-[15px] bg-slate-950 text-white shadow-[0_12px_30px_rgba(15,23,42,.22)] v142-glow sm:h-12 sm:w-12 sm:rounded-[18px]">
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-500 via-cyan-400 to-amber-300" />
                <span className="text-lg font-black tracking-tight sm:text-xl">B</span>
              </div>
              <div className="min-w-0">
                <p className="truncate text-[9px] font-black uppercase tracking-[0.20em] text-blue-700 sm:text-[10px] sm:tracking-[0.30em]">BRITIUM EXPRESS</p>
                <div className="mt-0.5 flex items-center gap-2">
                  <h1 className="truncate text-base font-black tracking-tight text-slate-950 sm:text-xl">{screenTitle}</h1>
                  <span className="hidden rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-emerald-700 sm:inline-flex">
                    Live
                  </span>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={toggleLanguage}
                className="be-icon-button v142-jelly"
                aria-label={tx("Switch language", "ဘာသာစကားပြောင်းရန်")}
                title={tx("Switch to Myanmar", "English သို့ပြောင်းရန်")}
              >
                <Globe2 className="h-5 w-5" />
                <span className="hidden text-xs font-black sm:inline">{language === "my" ? "EN" : "မြန်မာ"}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpenNotifications((value) => !value);
                  void loadNotifications();
                }}
                className="be-icon-button relative v142-jelly"
                aria-label={tx("Notifications", "အသိပေးချက်များ")}
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 grid min-h-5 min-w-5 place-items-center rounded-full bg-rose-600 px-1 text-[10px] font-black text-white ring-2 ring-white">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={signOut}
                className="be-icon-button v142-jelly text-rose-600 hover:border-rose-200 hover:bg-rose-50"
                aria-label={tx("Sign Out", "အကောင့်မှထွက်ရန်")}
              >
                <LogOut className="h-5 w-5" />
              </button>
            </div>
          </div>

          <nav aria-label={tx("Primary Rider navigation","Rider လုပ်ငန်းမီနူး")} className="be-rider-desktop-nav mt-3 hidden items-center gap-1 rounded-2xl bg-slate-100/80 p-1 lg:flex">
            {primaryNav.map(({to,en,my,icon:Icon})=><NavLink key={to} to={to} className={desktopNavClass}><Icon className="h-4 w-4"/>{tx(en,my)}</NavLink>)}
            <details className="group relative ml-auto">
              <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-4 text-sm font-bold text-slate-600 hover:bg-white"><Menu className="h-4 w-4"/>{tx("More","နောက်ထပ်")}</summary>
              <div className="absolute right-0 top-full z-50 mt-2 grid w-56 gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                {secondaryNav.map(({to,en,my,icon:Icon})=><NavLink key={to} to={to} className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-semibold text-slate-700 hover:bg-blue-50"><Icon className="h-4 w-4"/>{tx(en,my)}</NavLink>)}
                {[
                  ["/availability",tx("Availability","အလုပ်ဆင်းနိုင်မှု")],
                  ["/documents",tx("Documents","စာရွက်စာတမ်း")],
                  ["/support",tx("Support","အကူအညီ")]
                ].map(([to,label])=><NavLink key={to} to={to} className="flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-slate-700 hover:bg-blue-50">{label}</NavLink>)}
              </div>
            </details>
          </nav>
        </div>
      </header>

      {openNotifications && (
        <section className="be-rider-notification-panel fixed right-3 top-[76px] z-50 w-[calc(100vw-1.5rem)] max-w-md overflow-hidden rounded-[28px] border border-white/70 bg-white/95 shadow-[0_30px_80px_rgba(15,23,42,.22)] backdrop-blur-2xl sm:right-4 sm:top-20">
          <div className="border-b border-slate-100 bg-gradient-to-r from-slate-950 to-slate-800 p-4 text-white">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.24em] text-cyan-300">Live Updates</p>
                <h2 className="mt-1 text-lg font-black">{tx("Notifications", "အသိပေးချက်များ")}</h2>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={markAllRead}
                  disabled={loadingNotifications || unreadCount === 0}
                  className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 transition hover:bg-white/20 disabled:opacity-40"
                  title={tx("Mark all read", "အားလုံးဖတ်ပြီးအဖြစ်သတ်မှတ်ရန်")}
                >
                  <CheckCheck className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void loadNotifications()}
                  disabled={loadingNotifications}
                  className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 transition hover:bg-white/20"
                >
                  <RefreshCw className={["h-4 w-4", loadingNotifications ? "animate-spin" : ""].join(" ")} />
                </button>
              </div>
            </div>
          </div>

          <div className="be-rider-notification-list be-scrollbar max-h-[62vh] space-y-2 overflow-y-auto p-3">
            {notifications.length === 0 && (
              <div className="rounded-2xl bg-slate-50 p-8 text-center">
                <Bell className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-3 text-sm font-black text-slate-500">{tx("No notifications yet.", "အသိပေးချက်မရှိသေးပါ။")}</p>
              </div>
            )}

            {notifications.map((n, index) => {
              const unread = !(n.is_read || n.read_at);
              return (
                <article
                  key={n.id || index}
                  onClick={() => void markNotificationRead(n)}
                  className={[
                    "cursor-pointer rounded-2xl border p-4 transition-all duration-200",
                    unread
                      ? "border-blue-100 bg-amber-50/80 shadow-sm hover:-translate-y-0.5 hover:shadow-md"
                      : "border-slate-100 bg-white hover:bg-slate-50",
                  ].join(" ")}
                >
                  <div className="flex items-start gap-3">
                    <span className={["mt-1 h-2.5 w-2.5 shrink-0 rounded-full", unread ? "bg-[#d4af37]" : "bg-slate-300"].join(" ")} />
                    <div className="min-w-0 flex-1">
                      <h3 className="font-black text-slate-950">{n.title || tx("Workflow notification", "လုပ်ငန်းစဉ်အသိပေးချက်")}</h3>
                      <p className="mt-1 text-sm font-semibold leading-5 text-slate-600">{n.message || "-"}</p>
                      <p className="mt-2 text-[11px] font-black text-slate-400">{n.pickup_id || ""} {n.created_at?.slice?.(0, 16) || ""}</p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="border-t border-slate-100 p-3">
            <button type="button" onClick={() => setOpenNotifications(false)} className="be-secondary-button w-full">
              {tx("Close", "ပိတ်ရန်")}
            </button>
          </div>
        </section>
      )}

      <main className="pb-[calc(88px+env(safe-area-inset-bottom))] lg:pb-0">
        <Outlet />
      </main>

      <nav aria-label={tx("Mobile Rider navigation","Rider မီနူး")} className="be-mobile-bottom-nav fixed z-40 rounded-[24px] border border-white/70 bg-white/95 p-1.5 shadow-[0_22px_60px_rgba(15,23,42,.20)] backdrop-blur-2xl lg:hidden">
        {openMore&&<div className="absolute bottom-full right-0 mb-3 grid w-64 gap-1 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
          {secondaryNav.map(({to,en,my,icon:Icon})=><NavLink key={to} to={to} onClick={()=>setOpenMore(false)} className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-slate-700 hover:bg-blue-50"><Icon className="h-4 w-4"/>{tx(en,my)}</NavLink>)}
          {[["/availability",tx("Availability","အလုပ်ဆင်းနိုင်မှု")],["/documents",tx("Documents","စာရွက်စာတမ်း")],["/support",tx("Support","အကူအညီ")]].map(([to,label])=><NavLink key={to} to={to} onClick={()=>setOpenMore(false)} className="flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-slate-700 hover:bg-blue-50">{label}</NavLink>)}
        </div>}
        <div className="flex items-stretch gap-0.5 px-0.5">
          {primaryNav.map(({to,en,my,icon:Icon})=><NavLink key={to} to={to} onClick={()=>setOpenMore(false)} className={mobileNavClass}>{({isActive})=><>
            {isActive&&<span className="absolute inset-x-2 top-0 h-0.5 rounded-full bg-blue-600"/>}
            <span className={`grid h-8 w-8 place-items-center rounded-xl ${isActive?"bg-blue-50":""}`}><Icon className="h-[18px] w-[18px]"/></span>
            <span className="max-w-[64px] truncate">{tx(en,my)}</span>
          </>}</NavLink>)}
          <button type="button" aria-expanded={openMore} onClick={()=>setOpenMore(value=>!value)} className="be-mobile-nav-item relative flex min-w-[56px] flex-1 flex-col items-center justify-center gap-1 rounded-2xl px-1 py-2 text-[10px] font-bold text-slate-600"><Menu className="h-[18px] w-[18px]"/>{tx("More","နောက်ထပ်")}</button>
        </div>
      </nav>
    </div>
  );
}

export default Layout;

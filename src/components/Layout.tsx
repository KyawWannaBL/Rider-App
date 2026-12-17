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
  { to: "/dashboard", en: "Home", my: "ပင်မ", icon: Home },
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


function mobileNavClass({ isActive }: { isActive: boolean }) {
  return "be-mobile-nav-item" + (isActive ? " be-nav-active" : "");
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
    <div lang={language} className="be-screen-shell be-rider-mobile-app" data-rider-mobile-app="true">
      <header data-rider-screen-header className="be-rider-mobile-header">
        <div className="be-rider-brand"><img className="be-rider-brandmark" src="data:image/webp;base64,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" alt="Britium Express" width={38} height={38}/><div><p>BRITIUM EXPRESS</p><h1>{screenTitle}</h1></div></div>
        <div className="be-rider-header-actions">
          <button type="button" onClick={toggleLanguage} aria-label={tx("Switch language","ဘာသာစကားပြောင်းရန်")}><Globe2 size={18}/><span>{language==="my"?"EN":"မြန်မာ"}</span></button>
          <button type="button" onClick={()=>{setOpenMore(false);setOpenNotifications(value=>!value);void loadNotifications()}} aria-label={tx("Notifications","အသိပေးချက်များ")} aria-expanded={openNotifications}><Bell size={20}/>{unreadCount>0&&<span className="be-rider-unread">{unreadCount>99?"99+":unreadCount}</span>}</button>
          <button type="button" data-rider-tools-toggle aria-label={tx("Tools menu","လုပ်ငန်းမီနူး")} aria-controls="rider-tools-menu" aria-expanded={openMore} onClick={()=>{setOpenNotifications(false);setOpenMore(value=>!value)}}><Menu size={20}/></button>
        </div>
        <button type="button" data-rider-logout className="be-rider-logout" onClick={signOut} aria-label={tx("Sign Out","အကောင့်မှထွက်ရန်")}><LogOut size={17}/><span>{tx("Log out","ထွက်ရန်")}</span></button>
        {openMore&&<nav id="rider-tools-menu" aria-label={tx("All Rider tools","လုပ်ငန်းမီနူး")} className="be-rider-tools-menu">
          {secondaryNav.map(({to,en,my,icon:Icon})=><NavLink key={to} to={to} onClick={()=>setOpenMore(false)}><Icon size={20}/>{tx(en,my)}</NavLink>)}
          {otherScreens.map(({to,en,my})=><NavLink key={to} to={to} onClick={()=>setOpenMore(false)}>{tx(en,my)}</NavLink>)}
        </nav>}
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

      <main className="be-rider-app-main"><Outlet /></main>
      <nav aria-label={tx("Mobile Rider navigation","Rider မီနူး")} className="be-mobile-bottom-nav be-rider-fixed-nav">
        {primaryNav.map(({to,en,my,icon:Icon})=><NavLink key={to} to={to} onClick={()=>{setOpenMore(false);setOpenNotifications(false);window.scrollTo(0,0)}} className={mobileNavClass}><Icon size={21}/><span>{tx(en,my)}</span></NavLink>)}
      </nav>
    </div>
  );
}

export default Layout;

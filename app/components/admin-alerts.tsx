import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Bell, BellOff, Volume2, VolumeX } from "lucide-react";

const SOUND_KEY = "shrouk-admin-sound";
const POLL_MS = 30_000;
let ctx: AudioContext | null = null;

type Pulse = { orders: { count: number; last: number }; tickets: { open: number; last: number } };

function unlockAudio() {
  try {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    /* sound unavailable */
  }
}

/** Three-note chime from Web Audio, no sound file to download. */
function chime() {
  unlockAudio();
  if (!ctx || ctx.state !== "running") return;
  const t0 = ctx.currentTime + 0.02;
  (
    [
      [880, 0],
      [1175, 0.16],
      [1568, 0.32],
    ] as const
  ).forEach(([f, o]) => {
    const osc = ctx!.createOscillator();
    const g = ctx!.createGain();
    osc.type = "sine";
    osc.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0 + o);
    g.gain.exponentialRampToValueAtTime(0.3, t0 + o + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o + 0.45);
    osc.connect(g).connect(ctx!.destination);
    osc.start(t0 + o);
    osc.stop(t0 + o + 0.5);
  });
}

export function AdminAlerts({
  lang,
  canOrders,
  canSupport,
}: {
  lang: string;
  canOrders: boolean;
  canSupport: boolean;
}) {
  const navigate = useNavigate();
  const [sound, setSound] = useState(true);
  const [perm, setPerm] = useState<NotificationPermission | "none">("none");
  const [unseen, setUnseen] = useState(0);
  const seen = useRef<{ order: number; ticket: number } | null>(null);
  const baseTitle = useRef("");
  const soundRef = useRef(true);

  useEffect(() => {
    baseTitle.current = document.title;
    const stored = localStorage.getItem(SOUND_KEY) !== "off";
    // Read after hydration so server and client markup match.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSound(stored);
    soundRef.current = stored;
    if ("Notification" in window) setPerm(Notification.permission);
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  const announce = useCallback(
    (title: string, body: string, to: string) => {
      if (soundRef.current) chime();
      setUnseen((n) => n + 1);
      document.title = `(•) ${title}`;
      if ("Notification" in window && Notification.permission === "granted") {
        const n = new Notification(title, { body, tag: to, icon: "/favicon.ico" });
        n.onclick = () => {
          window.focus();
          void navigate(to);
          n.close();
        };
      }
    },
    [navigate],
  );

  useEffect(() => {
    if (!canOrders && !canSupport) return;
    let stop = false;
    const tick = async () => {
      if (document.hidden && seen.current) return;
      try {
        const res = await fetch(`/${lang}/admin/pulse`, { headers: { accept: "application/json" } });
        if (!res.ok) return;
        const p = (await res.json()) as Pulse;
        if (stop) return;
        if (!seen.current) {
          seen.current = { order: p.orders.last, ticket: p.tickets.last };
          return;
        }
        if (p.orders.last > seen.current.order) {
          seen.current.order = p.orders.last;
          announce("طلب جديد", "وصل طلب جديد على المتجر", `/${lang}/admin/orders`);
        }
        if (p.tickets.last > seen.current.ticket) {
          seen.current.ticket = p.tickets.last;
          announce("رسالة جديدة", "وصلت رسالة دعم جديدة", `/${lang}/admin/support`);
        }
      } catch {
        /* offline: try again next tick */
      }
    };
    void tick();
    const id = setInterval(tick, POLL_MS);
    const onVisible = () => {
      if (!document.hidden) {
        document.title = baseTitle.current || document.title;
        setUnseen(0);
        void tick();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stop = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [lang, canOrders, canSupport, announce]);

  const btn = "relative grid size-11 place-items-center rounded-full hover:bg-panel focus-visible:outline-2";
  return (
    <>
      <button
        type="button"
        className={btn}
        aria-pressed={perm === "granted"}
        aria-label={perm === "granted" ? "إشعارات المتصفح مفعّلة" : "تفعيل إشعارات الطلبات"}
        title={perm === "denied" ? "الإشعارات محظورة من إعدادات المتصفح" : "إشعارات الطلبات"}
        onClick={async () => {
          unlockAudio();
          if (!("Notification" in window)) return;
          if (Notification.permission === "default") setPerm(await Notification.requestPermission());
          else setUnseen(0);
          if (soundRef.current) chime();
        }}
      >
        {perm === "granted" ? (
          <Bell className="size-5" aria-hidden />
        ) : (
          <BellOff className="size-5" aria-hidden />
        )}
        {unseen > 0 ? (
          <span className="absolute -top-0.5 -end-0.5 grid min-w-4 place-items-center rounded-full bg-cta px-1 text-[10px] font-bold text-cta-fg">
            {unseen}
          </span>
        ) : null}
      </button>
      <button
        type="button"
        className={btn}
        aria-pressed={sound}
        aria-label={sound ? "كتم صوت التنبيهات" : "تشغيل صوت التنبيهات"}
        onClick={() => {
          const next = !sound;
          setSound(next);
          soundRef.current = next;
          localStorage.setItem(SOUND_KEY, next ? "on" : "off");
          if (next) {
            unlockAudio();
            chime();
          }
        }}
      >
        {sound ? <Volume2 className="size-5" aria-hidden /> : <VolumeX className="size-5" aria-hidden />}
      </button>
    </>
  );
}

// تنبيهات الجوال (ADR-0007، ج-6): Web Push مجاني. الصندوق الداخلي يعمل دائماً، وهذا إضافة إن سمح المتصفح.
import { api } from "./api";

export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const toKey = (b64: string) => {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

export async function pushStatus(): Promise<"unsupported" | "disabled" | "denied" | "on" | "off"> {
  if (!pushSupported()) return "unsupported";
  const { enabled } = await api<{ enabled: boolean }>("/push/key");
  if (!enabled) return "disabled";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.ready;
  return (await reg.pushManager.getSubscription()) ? "on" : "off";
}

export async function enablePush(): Promise<void> {
  const { publicKey } = await api<{ publicKey: string | null }>("/push/key");
  if (!publicKey) throw new Error("التنبيهات غير مفعّلة في الخادم.");
  if ((await Notification.requestPermission()) !== "granted") throw new Error("لم يُسمح بالتنبيهات في المتصفح.");
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(publicKey) });
  await api("/push/subscribe", { body: sub.toJSON() });
}

export async function disablePush(): Promise<void> {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return;
  await api("/push/unsubscribe", { body: { endpoint: sub.endpoint } }).catch(() => undefined);
  await sub.unsubscribe();
}

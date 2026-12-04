// التخزين المحلي الدائم على الجهاز (ADR-0002): IndexedDB، مع طلب «التخزين الدائم» من المتصفح.
import { get, set, del } from "idb-keyval";
import type { Bootstrap, User } from "./api";

const K = { session: "session", bootstrap: "bootstrap" } as const;

export interface Session {
  token: string;
  user: User;
}

export const loadSession = () => get<Session>(K.session);
export const saveSession = (s: Session) => set(K.session, s);
export const loadBootstrap = () => get<Bootstrap>(K.bootstrap);
export const saveBootstrap = (b: Bootstrap) => set(K.bootstrap, b);

export async function clearLocal() {
  await Promise.all([del(K.session), del(K.bootstrap)]);
}

/** يطلب من المتصفح ألا يمسح البيانات عند امتلاء الجهاز (خطر ADR-0002 الرئيسي). */
export async function requestPersistence(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}

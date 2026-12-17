// تنقل بسيط بعلامة # في الرابط: يعمل على GitHub Pages دون إعداد خادم، ودون اتصال.
import { useEffect, useState } from "react";

export type Route = string[];

const parse = (): Route => decodeURI(location.hash.replace(/^#\/?/, "")).split("/").filter(Boolean);

const REPLACED = "route-replaced";
let moves = 0;

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(parse);
  useEffect(() => {
    const on = () => { moves++; setRoute(parse()); window.scrollTo(0, 0); };
    const swap = () => setRoute(parse());
    window.addEventListener("hashchange", on);
    window.addEventListener(REPLACED, swap);
    return () => { window.removeEventListener("hashchange", on); window.removeEventListener(REPLACED, swap); };
  }, []);
  return route;
}

export const go = (path: string) => { location.hash = path.startsWith("#") ? path : `#/${path.replace(/^\//, "")}`; };
export const href = (path: string) => `#/${path.replace(/^\//, "")}`;
/** تغيير خيار في الصفحة نفسها: الرابط يحفظه، وزر الرجوع لا يمر به، والصفحة لا تقفز إلى أعلاها. */
export const replace = (path: string) => { history.replaceState(history.state, "", href(path)); window.dispatchEvent(new Event(REPLACED)); };
/** هل جاء المستخدم إلى هذه الصفحة من داخل التطبيق؟ */
export const canStepBack = () => moves > 0;

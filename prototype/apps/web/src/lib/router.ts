// تنقل بسيط بعلامة # في الرابط: يعمل على GitHub Pages دون إعداد خادم، ودون اتصال.
import { useEffect, useState } from "react";

export type Route = string[];

const parse = (): Route => decodeURI(location.hash.replace(/^#\/?/, "")).split("/").filter(Boolean);

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(parse);
  useEffect(() => {
    const on = () => { setRoute(parse()); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

export const go = (path: string) => { location.hash = path.startsWith("#") ? path : `#/${path.replace(/^\//, "")}`; };
export const href = (path: string) => `#/${path.replace(/^\//, "")}`;

// أيقونات خطية بسيطة: تُفهم من النظرة الأولى في التنقل وفي أقسام الصفحة الرئيسية. ومعها اسم دائماً.
const ICONS = {
  home: "M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z",
  chart: "M5 20V10m7 10V4m7 16v-7M3 20h18",
  person: "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4.4 3.6-7 8-7s8 2.6 8 7",
  report: "M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm7 0v5h5M9 13h6M9 17h6",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zm4 4h4",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3m0 14v3M4.9 4.9 7 7m10 10 2.1 2.1M2 12h3m14 0h3M4.9 19.1 7 17M17 7l2.1-2.1",
  book: "M12 6.5C10 5 7 4.5 3 4.5V18.5c4 0 7 .5 9 2 2-1.5 5-2 9-2V4.5c-4 0-7 .5-9 2zm0 0v14",
  away: "M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4.4 3.6-7 8-7 1.3 0 2.5.2 3.6.6M16.5 16.5l5 5m0-5-5 5",
  calendar: "M5 5h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM8 3v4m8-4v4M4 10h16",
  building: "M3 21h18M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16M10 21v-4h4v4M9 8h.01M15 8h.01M9 12h.01M15 12h.01",
  key: "M8 19a5 5 0 1 1 4.6-7H21v4h-3v3h-4v-3h-1.4A5 5 0 0 1 8 19zM8 14h.01",
  plus: "M12 5v14M5 12h14",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  check: "M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8 12.5l3 3 5-6",
  upload: "M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4",
  table: "M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM3 9.5h18M3 14.5h18M9.5 9.5V20",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5",
  print: "M7 9V3h10v6M7 18H4v-8h16v8h-3M7 14h10v7H7z",
  refresh: "M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7",
  pen: "M4 20l1-4L16 5l3 3L8 19zM14 7l3 3",
  // الاتجاهان على الواجهة العربية: الرجوع يشير يميناً، والتقدم يساراً
  back: "M9 5l7 7-7 7",
  chev: "M15 5l-7 7 7 7",
  close: "M6 6l12 12M18 6L6 18",
  send: "M21 3L3 10.5l7 2.5 2.5 7zM10 13l11-10",
  "wifi-off": "M2 8.5a15 15 0 0 1 20 0M5.5 12a10 10 0 0 1 13 0M9 15.5a5 5 0 0 1 6 0M12 19h.01M3 3l18 18",
  logout: "M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10",
} as const;
export type IconName = keyof typeof ICONS;
export const NavIcon = ({ name }: { name: IconName }) => (
  <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden><path d={ICONS[name]} /></svg>
);

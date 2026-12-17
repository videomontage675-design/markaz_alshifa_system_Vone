// الإشعارات اليدوية (قرار صاحب المشروع، 17 ديسمبر 2026): يكتبها شخص لا حدث، باتجاه واحد، ويرى المرسِل من قرأ.
//   - يرسل: صاحب إذن announcements.send (المديرة والمشرفون).
//   - المشرف: إلى الحسابات المسندة إلى فروعه، وإلى المديرة. لا إلى مشرف فرع آخر.
//   - من قرأ: المرسِل وحده، وصاحب إذن announcements.all (المديرة) يرى كل المرسَل.

export const ANNOUNCEMENT_KINDS = ["circular", "directive", "alert", "note", "message", "warning"] as const;
export type AnnouncementKind = (typeof ANNOUNCEMENT_KINDS)[number];

export const ANNOUNCEMENT_LABELS: Record<AnnouncementKind, string> = {
  circular: "تعميم",
  directive: "توجيه",
  alert: "تنبيه",
  note: "ملاحظة",
  message: "رسالة",
  warning: "إنذار",
};

export const ANNOUNCEMENT_MAX = 1000;

/** إلى من: الجميع، أو أدوار، أو فروع، أو أشخاص بأعينهم. والخادم يقيّد كل ذلك بنطاق المرسِل. */
export type AnnouncementTarget =
  | { type: "all" }
  | { type: "roles"; roles: string[] }
  | { type: "branches"; branchIds: number[] }
  | { type: "users"; userIds: number[] };

/** ما يحتاجه نموذج الكتابة: ما يجوز للمرسِل اختياره، داخل نطاقه. */
export interface AnnouncementOptions {
  roles: { code: string; label: string }[];
  branches: { id: number; name: string }[];
  users: { id: number; name: string; roleLabel: string }[];
}

/** إشعار مرسَل، بعدد من وصلهم ومن قرأ منهم. */
export interface SentAnnouncement {
  id: number;
  kind: AnnouncementKind;
  body: string;
  sentAt: string;
  sender: string;
  /** وصف المستلمين: «الجميع»، «مشرف الفرع»، «عناقب، ضية»، «3 أشخاص» */
  to: string;
  total: number;
  read: number;
}

export interface AnnouncementReads {
  announcement: SentAnnouncement;
  recipients: { id: number; name: string; readAt: string | null }[];
}

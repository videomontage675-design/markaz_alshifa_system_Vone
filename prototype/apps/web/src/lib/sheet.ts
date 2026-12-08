// الكشف بعد رفعه: أرقام البطاقة العليا، وعبارة الغياب القصيرة في سطر الطالب. دوال صرفة لتُختبر وحدها.
import { attendanceRate, type WeeklyEntry } from "@alshifa/domain";
import { missedDays } from "./entry";
import { daysPhrase } from "./format";

type Days = Pick<WeeklyEntry, "absenceDays" | "excuseDays">;

/** العذر غياب عن الحلقة أيضاً (R5)، فيُعدّ صاحبه مع من غابوا كما في ملخص ما قبل الرفع. */
export const sheetTotals = (records: readonly Days[], meetingDays: number) => ({
  rate: attendanceRate(records.map((r) => ({ meetingDays, absenceDays: r.absenceDays, excuseDays: r.excuseDays }))),
  students: records.length,
  missed: records.filter((r) => missedDays(r) > 0).length,
});

/** «غابت يومين»، «عذر يوم»، «غاب الأسبوع كله». فارغة لمن لم يغب: السطر الهادئ هو الأصل. */
export function absenceChip(r: Days, meetingDays: number, female: boolean): string {
  const days = missedDays(r);
  if (!days) return "";
  if (!r.absenceDays) return `عذر ${days === 1 ? "يوم" : daysPhrase(days)}`;
  return `${female ? "غابت" : "غاب"} ${days >= meetingDays ? "الأسبوع كله" : days === 1 ? "يوماً" : daysPhrase(days)}`;
}

// اللغة المنشورة بين الوحدات: ما تعلنه كل وحدة أعمال حين يقع شيء يهم غيرها (ADR-0017، مقترح).
//
// قاعدة: الحدث وقائع بالماضي وبيانات المجال فقط. لا نص عربي للإشعار، ولا مستلمين، ولا رابط شاشة:
// تلك قرارات وحدة الإشعارات (modules/notifications/application/subscriptions.ts).
// فإضافة قناة، أو تغيير من يُبلَّغ، أو إضافة دور يُبلَّغ، لا تفتح وحدة الأسبوع ولا الشهر ولا الهيكل.
import type { EditField, IsoDate } from "@alshifa/domain";

interface CircleRef { circleId: number; circleName: string; branchId: number; branchName: string }

// ─── weekly ────────────────────────────────────────────────────
export interface WeekSubmitted extends CircleRef {
  type: "WeekSubmitted"; submissionId: number; revision: number; weekStart: IsoDate; attendanceRate: number | null;
}
export interface StudentReachedDropout extends CircleRef {
  type: "StudentReachedDropout"; studentId: number; studentName: string; guardianPhone: string | null; weekStart: IsoDate; weeks: number;
}
export interface WeekEditRequested extends CircleRef {
  type: "WeekEditRequested"; requestId: number; weekStart: IsoDate; fields: EditField[];
}
export interface WeekEditDecided extends CircleRef {
  type: "WeekEditDecided"; requestId: number; weekStart: IsoDate; allowed: boolean;
}

// ─── monthly ───────────────────────────────────────────────────
export interface MonthlyApproved extends CircleRef { type: "MonthlyApproved"; month: string }
/** اعتماد دفعة من التقارير السليمة: حدث واحد لكل فرع */
export interface MonthlyBatchApproved {
  type: "MonthlyBatchApproved"; month: string; branchId: number; branchName: string; circles: { id: number; name: string }[];
}
export interface MonthlyReturned extends CircleRef { type: "MonthlyReturned"; month: string; note: string; at: string }

// ─── organization ──────────────────────────────────────────────
export interface BranchLaunchChanged {
  type: "BranchLaunchChanged"; branchId: number; branchName: string; liveFrom: IsoDate | null; at: string;
}
export interface BranchOfficialChanged {
  type: "BranchOfficialChanged"; branchId: number; branchName: string; official: boolean; at: string;
}

// ─── insights (المتابعة) ───────────────────────────────────────
export interface UploadReminderRequested {
  type: "UploadReminderRequested"; branchId: number; branchName: string; weekStart: IsoDate; missing: string[];
  /** يوم التذكير بتوقيت المركز: تذكير واحد في اليوم */
  day: IsoDate; current: boolean;
}

export type DomainEvent =
  | WeekSubmitted | StudentReachedDropout | WeekEditRequested | WeekEditDecided
  | MonthlyApproved | MonthlyBatchApproved | MonthlyReturned
  | BranchLaunchChanged | BranchOfficialChanged
  | UploadReminderRequested;

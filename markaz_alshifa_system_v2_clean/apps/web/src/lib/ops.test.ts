import { describe, expect, it } from "vitest";
import type { AuditDTO, OpsEventDTO, OpsSummary } from "@alshifa/domain";
import { actionLabel, auditRow, eventRow, healthLine, opLabel } from "./ops";

const summary = (s: Partial<OpsSummary> = {}): OpsSummary =>
  ({ errors: 0, rejected: 0, failedLogins: 0, pushFailed: 0, lockedUsernames: [], lastErrorAt: null, ...s });

describe("سطر صحة النظام", () => {
  it("لا شيء: سليم بنبرة هادئة", () => {
    expect(healthLine(summary({ failedLogins: 3 }))).toEqual({ tone: "ok", title: "النظام سليم" });
  });
  it("الأعطال أولاً بنبرة الخطأ، ثم المقفل، ثم المرفوض", () => {
    expect(healthLine(summary({ errors: 1, rejected: 2, lockedUsernames: ["sup.wadi"] })))
      .toEqual({ tone: "error", title: "عطل واحد · حساب مقفل · طلبان مرفوضان" });
  });
  it("دون أعطال: تنبيه لا خطأ، وتمييز العدد", () => {
    expect(healthLine(summary({ rejected: 5 }))).toEqual({ tone: "warn", title: "5 طلبات مرفوضة" });
    expect(healthLine(summary({ errors: 12 })).title).toBe("12 عطلاً");
  });
});

describe("أسماء العمليات", () => {
  it("المسار يصير اسماً، وما لا يُعرف يبقى بمساره", () => {
    expect(opLabel("PUT", "/weeks")).toBe("رفع كشف الأسبوع");
    expect(opLabel("POST", "/weeks/4/2026-12-05/import")).toBe("رفع كشف من Excel");
    expect(opLabel("POST", "/admin/branches")).toBe("الإعداد");
    expect(opLabel("DELETE", "/x")).toBe("DELETE /x");
  });
  it("رمز سجل التدقيق يصير اسماً", () => {
    expect(actionLabel("week_submit")).toBe("رفع كشف الأسبوع");
    expect(actionLabel("new_thing")).toBe("new_thing");
  });
});

const ev = (e: Partial<OpsEventDTO>): OpsEventDTO => ({
  id: 1, at: "2026-12-23T07:15:00Z", kind: "rejected", userName: "مشرف عناقب", method: "PUT", path: "/weeks",
  status: 409, code: "CONFLICT", message: "الأسبوع مقفل.", context: null, ...e,
});

describe("صفوف الأحداث", () => {
  it("الرفض: الفاعل والحلقة والأسبوع والسبب", () => {
    const r = eventRow(ev({ context: { circleId: 7, weekStart: "2026-12-05", reason: "WEEK_LOCKED" } }), (id) => (id === 7 ? "حلقة النور" : undefined));
    expect(r).toEqual({ tone: "warn", icon: "close", title: "رُفض: رفع كشف الأسبوع", detail: "مشرف عناقب · حلقة النور · أسبوع 05/12/2026 · الأسبوع مقفل." });
  });
  it("الرفض: أول جملة من رسالة الخادم، واليوم باسمه لإدخال المعلم", () => {
    const r = eventRow(ev({ path: "/daily/attendance", context: { date: "2026-12-20" }, message: "رُفع هذا الكشف من قبل وأُقفل. إن وجدت خطأً فاطلب تعديله." }), () => undefined);
    expect(r.title).toBe("رُفض: حضور اليوم");
    expect(r.detail).toMatch(/^مشرف عناقب · .+ 20\/12\/2026 · رُفع هذا الكشف من قبل وأُقفل\.$/);
  });
  it("العطل: نبرة الخطأ والرسالة الداخلية، ودون جلسة إن لم يكن مستخدم", () => {
    const r = eventRow(ev({ kind: "error", method: "GET", path: "/announcements/sent", userName: null, message: "error: relation missing", status: 500 }), () => undefined);
    expect(r).toMatchObject({ tone: "error", icon: "alert", title: "عطل: الإشعارات المرسلة", detail: "دون جلسة · error: relation missing" });
  });
});

describe("صفوف سجل التدقيق", () => {
  const a = (x: Partial<AuditDTO>): AuditDTO => ({ id: 1, at: "", userName: "المديرة", action: "login", entity: "user", entityId: "1", details: null, ...x });
  it("الدخول الفاشل يذكر الاسم المكتوب بنبرة تنبيه", () => {
    expect(auditRow(a({ action: "login_failed", userName: null, entityId: "ghost" }))).toEqual({ icon: "key", tone: "warn", title: "دخول فاشل", detail: "ghost" });
  });
  it("الفاعل تحت اسم العملية، والأيقونة بمجالها", () => {
    expect(auditRow(a({ action: "week_submit", userName: "مشرف ضية" }))).toEqual({ icon: "report", title: "رفع كشف الأسبوع", detail: "مشرف ضية" });
    expect(auditRow(a({ action: "branch_add" })).icon).toBe("gear");
  });
});

import { describe, expect, it } from "vitest";
import type { DashboardBranch } from "@alshifa/domain";
import { byNeed, centerRate, circleTrend, delta, isPastDeadline, managementAttention } from "./insights";

const b = (id: number, p: Partial<DashboardBranch> = {}): DashboardBranch => ({
  id, name: `ف${id}`, students: 20, circles: 2, attendanceRate: 0.9, flagged: 0, notUploaded: [], ...p,
});

describe("centerRate", () => {
  it("weights by students and ignores branches that did not upload (R9)", () => {
    expect(centerRate([b(1, { students: 30, attendanceRate: 1 }), b(2, { students: 10, attendanceRate: 0.6 }), b(3, { attendanceRate: null })]))
      .toBeCloseTo(0.9);
  });
  it("is null when nobody uploaded, not zero", () => {
    expect(centerRate([b(1, { attendanceRate: null })])).toBeNull();
  });
});

describe("delta", () => {
  it("needs both sides", () => {
    expect(delta(0.8, null)).toBeNull();
    expect(delta(0.8, 0.9)).toBeCloseTo(-0.1);
  });
});

describe("circleTrend", () => {
  it("keeps missing weeks as null in order", () => {
    const subs = [{ circleId: 1, weekStart: "2026-11-21", attendanceRate: 0.5 }] as never;
    expect(circleTrend(subs, 1, ["2026-11-14", "2026-11-21"])).toEqual([null, 0.5]);
  });
});

describe("isPastDeadline", () => {
  it("compares the center's local time with the week's deadline", () => {
    const dl = { weekday: 4, time: "20:00" }; // الخميس
    expect(isPastDeadline("2026-11-28", dl, new Date("2026-12-03T10:00:00Z"))).toBe(false); // الخميس 13:00 بتوقيت عدن
    expect(isPastDeadline("2026-11-28", dl, new Date("2026-12-03T18:00:00Z"))).toBe(true);  // الخميس 21:00
  });
});

describe("byNeed", () => {
  it("puts late branches first after the deadline, then the lowest attendance", () => {
    const list = [b(1, { attendanceRate: 0.7 }), b(2, { notUploaded: [{ circleId: 9, name: "x" }] }), b(3, { attendanceRate: 0.5 })];
    expect(byNeed(list, true).map((x) => x.id)).toEqual([2, 3, 1]);
    expect(byNeed(list, false).map((x) => x.id)).toEqual([3, 1, 2]);
  });
});

describe("managementAttention", () => {
  const base = { previous: null, pastDeadline: true, awaitingApproval: 2, approvalMonthHref: "#/monthly/2026-11", approvalMonthLabel: "نوفمبر" };
  it("orders by severity and only shows approvals to the manager", () => {
    const items = managementAttention({ ...base, role: "manager", branches: [b(1, { flagged: 3, notUploaded: [{ circleId: 4, name: "النور" }] })] });
    expect(items.map((i) => i.id)).toEqual(["late-1", "approvals", "dropouts"]);
    expect(managementAttention({ ...base, role: "admin", branches: [b(1)] })).toEqual([]);
  });
  it("does not flag late circles before the deadline", () => {
    expect(managementAttention({ ...base, role: "admin", pastDeadline: false, branches: [b(1, { notUploaded: [{ circleId: 4, name: "x" }] })] })).toEqual([]);
  });
  it("flags a drop of 10 points or more", () => {
    const items = managementAttention({ ...base, role: "admin", previous: [b(1, { attendanceRate: 0.9 })], branches: [b(1, { attendanceRate: 0.78 })] });
    expect(items[0]?.id).toBe("drop-1");
  });
});

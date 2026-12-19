import { expect, test } from "@playwright/test";
import { todayAtCenter } from "../packages/domain/src/time";
import { login, open } from "./helpers";

test("المعلم يحفظ الحضور والتسميع دون اتصال ثم يزامنهما", async ({ page }) => {
  await login(page, "teacher.demo");
  await open(page, `day/1/${todayAtCenter()}`);

  const firstStudent = page.locator("li.ec").first();
  await expect(firstStudent).toBeVisible();
  await firstStudent.getByRole("button", { name: "إضافة تسميع" }).click();
  await expect(firstStudent.getByRole("button", { name: "الموضع من" })).not.toHaveText("اختر");

  await page.context().setOffline(true);
  await page.getByRole("button", { name: "حفظ ومزامنة متابعة اليوم" }).click();
  await expect(firstStudent.getByText("بانتظار الإرسال").first()).toBeVisible();

  await page.context().setOffline(false);
  await expect(firstStudent.getByText("رُفع إلى الخادم")).toHaveCount(2, { timeout: 15_000 });

  await page.reload();
  await expect(page.locator("li.ec").first().getByText("رُفع إلى الخادم")).toHaveCount(2);
});

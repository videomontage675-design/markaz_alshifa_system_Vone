import { expect, test } from "@playwright/test";
import { todayAtCenter } from "../packages/domain/src/time";
import { login, open } from "./helpers";

test("المعلم يحفظ الحضور والتسميع دون اتصال ثم يزامنهما", async ({ page }) => {
  await login(page, "teacher.demo");
  await open(page, `day/1/${todayAtCenter()}`);

  const firstStudent = page.locator("li.ec").first();
  await expect(firstStudent).toBeVisible();
  // شكل بطاقة المشرف: السورة وآية البداية معبأتان، والمعلم يكمل «إلى»
  await firstStudent.getByRole("group", { name: "الحفظ" }).getByRole("button", { name: /كامل السورة|إلى آخر السورة/ }).click();
  const total = await page.locator("li.ec").count();

  await page.context().setOffline(true);
  await firstStudent.getByRole("button", { name: "حفظ", exact: true }).click();
  await expect(page.locator(".ec-sum")).toHaveCount(1);
  await expect(page.locator(".ec-sum")).toContainText("بانتظار الإرسال");
  await expect(page.getByText(`بقي ${total - 1} من ${total}`)).toBeVisible();

  await page.context().setOffline(false);
  await expect(page.locator(".ec-sum")).not.toContainText("بانتظار الإرسال", { timeout: 15_000 });

  await page.reload();
  await expect(page.locator(".ec-sum")).toHaveCount(1);
  await expect(page.locator(".ec-sum")).not.toContainText("بانتظار الإرسال");

  // المعلم يومي: لا أقسام أسبوعية
  await open(page, "");
  await expect(page.getByRole("navigation", { name: "الأقسام" }).getByRole("link")).toHaveText(["الرئيسية", "اليوم", "طلابي"]);
});

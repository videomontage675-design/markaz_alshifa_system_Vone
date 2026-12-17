// رحلة طلب التعديل كاملة بين دورين: المشرف يرفع ويطلب التعديل، والمديرة تسمح، والمشرف يعدّل ويرفع من جديد فيُقفل.
import { expect, test } from "@playwright/test";
import { fillWeek, login, open, uploadWeek, WEEK } from "./helpers";

test("طلب التعديل: رفع ← طلب ← سماح ← تعديل ← رفع", async ({ browser }) => {
  const sup = await (await browser.newContext()).newPage();
  const mgr = await (await browser.newContext()).newPage();
  await login(sup, "sup.wadi");
  await open(sup, `week/3/${WEEK}`);
  await fillWeek(sup);
  await uploadWeek(sup);
  await expect(sup.getByText(/رُفعت/).first()).toBeVisible();
  await open(sup, `report/week/3/${WEEK}`);
  await sup.getByRole("button", { name: "اطلب التعديل" }).click();
  await sup.getByRole("button", { name: "التقدير", exact: true }).click();
  await sup.getByRole("button", { name: "أرسل الطلب إلى المديرة" }).click();
  await expect(sup.getByText("طُلب تعديله")).toBeVisible();

  await login(mgr, "manager");
  await open(mgr, "requests");
  // حلقة البيان في فرعين: الطلب المقصود هو حلقة البيان في العين (الحلقة 3)
  const card = mgr.locator("article.request-card").filter({ hasText: "حلقة البيان" }).filter({ hasText: "العين" });
  await expect(card).toHaveCount(1);
  await expect(card.getByText(/الخطأ في: .*التقدير/)).toBeVisible();
  await card.getByRole("button", { name: "اسمحي بالتعديل" }).click();
  await expect(mgr.getByText(/فُتح كشف .* للمشرف ليصحّحه/)).toBeVisible();

  await sup.reload();
  await open(sup, `report/week/3/${WEEK}`);
  await expect(sup.getByText("مفتوح للتعديل").first()).toBeVisible({ timeout: 20_000 });
  await sup.getByRole("link", { name: "عدّل الكشف" }).or(sup.getByRole("button", { name: "عدّل الكشف" })).click();
  await sup.getByRole("button", { name: /^تعديل / }).first().click();
  const grades = sup.locator("li.ec[data-current]");
  await grades.getByRole("group", { name: "التقدير" }).getByRole("button").last().click();
  await grades.getByRole("button", { name: "حفظ", exact: true }).click();
  await uploadWeek(sup);
  await open(sup, `report/week/3/${WEEK}`);
  await expect(sup.getByText("✓ رُفع الكشف")).toBeVisible({ timeout: 20_000 });
  await expect(sup.getByRole("button", { name: "اطلب التعديل" })).toBeVisible();
});

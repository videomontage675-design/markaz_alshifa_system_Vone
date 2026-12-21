// مسؤول النظام: الفروع، والمعلمون، والحلقات، والحسابات (ودخول الحساب الجديد)، والإعدادات، والكشوف الأولى، والصلاحيات.
import { expect, test } from "@playwright/test";
import ExcelJS from "exceljs";
import { download, login, notFound, open, WEEK } from "./helpers";

test.describe.configure({ mode: "serial" });
const BRANCH = "فرع اختبار";

test("الفروع: إضافة فرع", async ({ page }) => {
  await login(page, "admin");
  await open(page, "admin/branches");
  await page.getByLabel("اسم الفرع").fill(BRANCH);
  await page.getByRole("button", { name: "إضافة فرع" }).click();
  await expect(page.getByText(`أُضيف فرع ${BRANCH}`)).toBeVisible();
  await expect(page.getByRole("cell", { name: BRANCH })).toBeVisible();
});

test("المعلمون: إضافة معلم للفرع الجديد", async ({ page }) => {
  await login(page, "admin");
  await open(page, "admin/teachers");
  await page.getByLabel("الاسم").fill("الأستاذ اختبار الوهمي");
  await page.getByLabel("الجوال").fill("770000000");
  await page.getByLabel("الفرع").selectOption({ label: BRANCH });
  await page.getByRole("button", { name: "إضافة معلم" }).click();
  await expect(page.getByText("أُضيف الأستاذ اختبار الوهمي")).toBeVisible();
});

test("الحلقات: إضافة حلقة بمعلمها وأيامها", async ({ page }) => {
  await login(page, "admin");
  await open(page, "admin/circles");
  await page.getByText("إضافة حلقة", { exact: true }).click();
  await page.getByLabel("اسم الحلقة").fill("حلقة الاختبار");
  await page.getByLabel("الفرع").selectOption({ label: BRANCH });
  await page.getByLabel("المعلم").selectOption({ label: "الأستاذ اختبار الوهمي" });
  await page.getByRole("radio", { name: "ذكور" }).click();
  await page.getByRole("radiogroup", { name: "أيام الانعقاد في الأسبوع" }).getByRole("radio", { name: "4" }).click();
  await page.getByRole("button", { name: "حفظ الحلقة" }).click();
  await expect(page.getByRole("cell", { name: "حلقة الاختبار" })).toBeVisible();
});

test("الحسابات: إضافة مشرف للفرع الجديد، ودخوله", async ({ page }) => {
  await login(page, "admin");
  await open(page, "admin/users");
  await page.getByRole("button", { name: "إضافة حساب" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("اسم المستخدم").fill("sup.test");
  await sheet.getByLabel("الاسم الظاهر").fill("مشرف الاختبار");
  await sheet.getByRole("radio", { name: "مشرف الفرع" }).click();
  await sheet.getByRole("textbox", { name: /كلمة المرور/ }).fill("test-pass-1");
  await sheet.getByLabel(BRANCH).check();
  await sheet.getByRole("button", { name: "حفظ" }).click();
  await expect(page.locator(".account-card", { hasText: "sup.test" })).toBeVisible();
  await page.getByRole("link", { name: /^حسابي/ }).click();
  await page.getByRole("button", { name: "خروج" }).click();
  await login(page, "sup.test", "test-pass-1");
  await page.getByLabel("كلمة المرور الجديدة").fill("changed-pass-9");
  await page.getByLabel("تأكيد كلمة المرور").fill("changed-pass-9");
  await page.getByRole("button", { name: "حفظ والدخول" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("حسابي");
  await expect(page.locator(".id-card")).toContainText("مشرف الاختبار");
});

test("الإعدادات: حفظ الإعدادات وسلّم التقدير", async ({ page }) => {
  await login(page, "admin");
  await open(page, "admin/settings");
  await page.getByRole("button", { name: "حفظ الإعدادات" }).click();
  await expect(page.getByText(/حُفظت|حُفظ/).first()).toBeVisible();
  await page.getByRole("button", { name: "حفظ السلّم" }).click();
  await expect(page.getByText(/حُفظ/).first()).toBeVisible();
});

test("الكشوف الأولى: تنزيل القالب وتعبئته ورفعه وحفظه", async ({ page }) => {
  await login(page, "admin");
  await open(page, "admin/roster");
  const circle = page.getByLabel("الحلقة");
  const value = await circle.locator("option").evaluateAll((os) => (os as HTMLOptionElement[]).find((o) => o.textContent!.includes("حلقة الاختبار"))!.value);
  await circle.selectOption(value);
  const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "تنزيل قالب الكشف" }).click()]);
  const path = await d.path();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path);
  const ws = wb.getWorksheet("الكشف")!;
  let first = 1;
  for (let r = 1; r < 20; r++) if (String(ws.getCell(r, 1).value ?? "").includes("الاسم رباعياً")) first = r + 1;
  ws.getCell(first, 1).value = "سعيد أحمد علي الوهمي";
  ws.getCell(first, 6).value = "الملك";
  ws.getCell(first + 1, 1).value = "ماجد حسن صالح الوهمي";
  ws.getCell(first + 1, 6).value = "الجزء الثلاثون";
  const out = path + ".filled.xlsx";
  await wb.xlsx.writeFile(out);
  await page.locator("input[type=file]").setInputFiles(out);
  await expect(page.getByText("سعيد أحمد علي الوهمي")).toBeVisible();
  await page.getByRole("button", { name: /احفظ|حفظ|أضف/ }).last().click();
  await expect(page.getByText(/أُضيف|حُفظ/).first()).toBeVisible();
  // الطالبان صارا في الحلقة فعلاً
  await open(page, `circle/${value}`);
  await expect(page.getByText("سعيد أحمد علي الوهمي")).toBeVisible();
  await expect(page.getByText("ماجد حسن صالح الوهمي")).toBeVisible();
});

test("لا يفتح الإحصاء ولا إدخال المشرف", async ({ page }) => {
  await login(page, "admin");
  for (const p of ["stats", `week/1/${WEEK}`, "supporters", "launch"]) {
    await open(page, p);
    await expect(notFound(page), p).toBeVisible();
  }
});

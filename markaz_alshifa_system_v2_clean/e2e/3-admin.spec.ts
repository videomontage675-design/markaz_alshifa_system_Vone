// مسؤول النظام: الفروع، والمعلمون، والحلقات، والحسابات (ودخول الحساب الجديد)، والإعدادات، والكشوف الأولى، والصلاحيات.
import { expect, test } from "@playwright/test";
import ExcelJS from "exceljs";
import { download, login, notFound, open, WEEK } from "./helpers";

test.describe.configure({ mode: "serial" });
const BRANCH = "الاختبار";

/** صفحة الفرع الجديد من «الفروع»، وقسم بعينه فيها. */
async function openBranch(page: import("@playwright/test").Page, tab?: string) {
  await open(page, "branches");
  await page.getByRole("link", { name: new RegExp(`^${BRANCH}`) }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`فرع ${BRANCH}`);
  if (tab) await page.getByRole("navigation", { name: "أقسام الفرع" }).getByRole("link", { name: tab }).click();
}

test("الفروع: إضافة فرع", async ({ page }) => {
  await login(page, "admin");
  await open(page, "branches");
  await page.getByRole("link", { name: "فرع جديد" }).click();
  await page.getByRole("dialog").getByLabel("اسم الفرع").fill(BRANCH);
  await page.getByRole("button", { name: "أضف الفرع" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`فرع ${BRANCH}`);
  await open(page, "branches");
  await expect(page.getByRole("link", { name: new RegExp(`^${BRANCH}`) })).toBeVisible();
});

test("المعلمون: إضافة معلم للفرع الجديد", async ({ page }) => {
  await login(page, "admin");
  await openBranch(page, "الأشخاص");
  await page.getByRole("button", { name: "معلم", exact: true }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("الاسم").fill("الأستاذ اختبار الوهمي");
  await sheet.getByLabel("الجوال").fill("770000000");
  await sheet.getByRole("button", { name: "إضافة معلم" }).click();
  await expect(page.getByText("أُضيف الأستاذ اختبار الوهمي")).toBeVisible();
  await expect(page.getByText("بلا حلقة").first()).toBeVisible();
});

test("الحلقات: إضافة حلقة بمعلمها وأيامها", async ({ page }) => {
  await login(page, "admin");
  await openBranch(page);
  await page.getByRole("button", { name: "حلقة جديدة" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("اسم الحلقة").fill("حلقة الاختبار");
  await sheet.getByLabel("المعلم").selectOption({ label: "الأستاذ اختبار الوهمي" });
  await sheet.getByRole("radio", { name: "ذكور" }).click();
  await sheet.getByRole("radiogroup", { name: "أيام الانعقاد" }).getByRole("radio", { name: "4" }).click();
  await sheet.getByRole("button", { name: "حفظ الحلقة" }).click();
  await expect(page.getByRole("link", { name: /حلقة الاختبار/ })).toBeVisible();
});

test("الحسابات: إضافة مشرف للفرع الجديد، ودخوله", async ({ page }) => {
  await login(page, "admin");
  await openBranch(page, "الأشخاص");
  await page.getByRole("link", { name: /لا يوجد مشرف/ }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("اسم المستخدم").fill("sup.test");
  await sheet.getByLabel("الاسم الظاهر").fill("مشرف الاختبار");
  await sheet.getByRole("radio", { name: "مشرف الفرع" }).click();
  await sheet.getByRole("textbox", { name: /كلمة المرور/ }).fill("test-pass-1");
  await sheet.getByLabel(BRANCH).check();
  await sheet.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByText(/أُنشئ حساب sup\.test/)).toBeVisible();
  await expect(page.locator(".ros-row", { hasText: "مشرف الاختبار" })).toBeVisible();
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
  await open(page, "settings");
  await page.getByRole("link", { name: /الأسبوع الدراسي/ }).click();
  await page.getByRole("button", { name: "حفظ", exact: true }).click();
  await expect(page.getByText("حُفظت الإعدادات.")).toBeVisible();
  await open(page, "settings/grades");
  await page.getByRole("button", { name: "حفظ السلّم" }).click();
  await expect(page.getByText(/حُفظ/).first()).toBeVisible();
});

test("الكشوف الأولى: تنزيل القالب وتعبئته ورفعه وحفظه", async ({ page }) => {
  await login(page, "admin");
  await openBranch(page, "الكشوف");
  await page.getByRole("link", { name: /حلقة الاختبار/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("الكشف الأول · حلقة الاختبار");
  const value = page.url().split("/").pop()!;
  const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "نزّل القالب" }).click()]);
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
  await page.getByRole("button", { name: /^احفظ الكشف/ }).click();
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

test("الأشخاص: إزالة «بلا حلقة» تعيد القائمة كلها", async ({ page }) => {
  await login(page, "admin");
  await open(page, "people/idle");
  await expect(page.getByRole("button", { name: "معلمون" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: "بلا حلقة ✕" }).click();
  await expect(page.getByRole("button", { name: "الكل" })).toHaveAttribute("aria-pressed", "true");
});

// حالات تكمل ما قبلها: رفع الكشف بملف Excel، وطلاب الحلقة (الترتيب والحالة والنقل)،
// وتعديل الفرع والمعلم والحلقة، وتغيير كلمة المرور، و«اعتمديها كلها».
import { expect, test, type Page } from "@playwright/test";
import ExcelJS from "exceljs";
import { LAST_MONTH, login, open, PASSWORD, WEEK } from "./helpers";

test.describe.configure({ mode: "serial" });

/** أسماء طلاب الحلقة المعروضين بترتيب الدفتر. */
const roster = (page: Page) => page.locator("ol.students li .decide-text b").allTextContents();

/** يفتح لوحة Excel لأول حلقة كشفها مفتوح. */
async function openExcel(page: Page) {
  await open(page, "pick/excel");
  await expect(page.getByRole("heading", { name: "ملفات Excel" })).toBeVisible();
  await page.locator("ul.decide-rows li button.decide-row").first().click();
  await expect(page.getByRole("dialog")).toContainText("العمل بقالب Excel");
}

test("Excel: ملف ليس القالب يُرفض برسالة", async ({ page }, info) => {
  await login(page, "sup.wadi");
  await openExcel(page);
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet("ورقة").getCell(1, 1).value = "ليس قالباً";
  const path = info.outputPath("not-template.xlsx");
  await wb.xlsx.writeFile(path);
  await page.getByLabel("ملف Excel").setInputFiles(path);
  await page.getByRole("button", { name: "افحص الملف" }).click();
  await expect(page.getByRole("dialog")).toContainText("هذا الملف ليس قالب أسبوع من النظام.");
  await expect(page.getByRole("button", { name: "نعم، ارفع الكشف" })).toHaveCount(0);
});

test("Excel: تنزيل القالب وتعديله ورفعه يقفل الكشف", async ({ page }, info) => {
  await login(page, "sup.wadi");
  await openExcel(page);
  const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "تنزيل القالب" }).click()]);
  expect(d.suggestedFilename()).toMatch(/\.xlsx$/);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(await d.path());
  const ws = wb.getWorksheet("الأسبوع")!;
  // أول طالب: سطر فيه رقمه في العمود المخفي (11)
  let row = 0;
  for (let r = 1; r <= ws.rowCount && !row; r++) if (typeof ws.getCell(r, 11).value === "number") row = r;
  expect(row).toBeGreaterThan(0);
  ws.getCell(row, 3).value = 1; // غاب يوماً
  ws.getCell(row, 10).value = "غاب يوماً لمرض";
  const path = info.outputPath("week.xlsx");
  await wb.xlsx.writeFile(path);

  await page.getByLabel("ملف Excel").setInputFiles(path);
  await page.getByRole("button", { name: "افحص الملف" }).click();
  // إن رأى الفحص تراجعاً في الحفظ يسأل أولاً
  const sure = page.getByRole("button", { name: "نعم، التراجع صحيح" });
  const send = page.getByRole("button", { name: "نعم، ارفع الكشف" });
  await expect(sure.or(send)).toBeVisible();
  if (await sure.isVisible()) await sure.click();
  await expect(page.getByRole("dialog")).toContainText("هل هذا صحيح؟");
  await expect(page.getByText("لم يتغير شيء في هذا الملف منذ تنزيله.")).toHaveCount(0);
  await send.click();
  await expect(page).toHaveURL(new RegExp(`report/week/\\d+/${WEEK}`));
  await expect(page.getByText("✓ رُفع الكشف")).toBeVisible();
  // ما كُتب في الملف وصل: الملاحظة في الكشف المرفوع (داخل تفاصيل الطالب المطوية على الجوال)
  await expect(page.getByText("غاب يوماً لمرض").first()).toBeAttached();
});

test("طلاب الحلقة: ترتيب الدفتر، وتغيير الحالة، والنقل بسجله", async ({ page }) => {
  await login(page, "sup.wadi");
  await open(page, "circle/6");
  const before = await roster(page);
  expect(before.length).toBeGreaterThan(3);

  // الترتيب: الأول ينزل درجة
  await page.getByRole("button", { name: "ترتيب", exact: true }).click();
  await page.getByRole("button", { name: "أسفل في الدفتر" }).first().click();
  await expect(page.getByText("تغيّر ترتيب الدفتر.")).toBeVisible();
  await expect.poll(() => roster(page)).toEqual([before[1], before[0], ...before.slice(2)]);
  // ويبقى بعد إعادة التحميل: حُفظ على الخادم
  await page.reload();
  await expect.poll(() => roster(page)).toEqual([before[1], before[0], ...before.slice(2)]);

  // الحالة: «خاتم» يخرجه من المنتظمين إلى قائمة الخاتمين والمغادرين
  const khatim = before[2]!;
  await page.locator("ol.students li", { hasText: khatim }).getByRole("button", { name: /^خيارات/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "أخرجه من الحلقة" }).click();
  await page.getByRole("dialog").getByRole("radio", { name: "خاتم" }).click();
  await expect(page.getByText(`تغيّرت حالة ${khatim} إلى «خاتم».`)).toBeVisible();
  await expect(page.locator("ol.students").getByText(khatim)).toHaveCount(0);
  await page.getByText(/^خاتمون ومغادرون ومنتقلون/).click();
  await expect(page.locator("details.others").getByText(khatim)).toBeVisible();

  // النقل: إلى حلقة 5، ويظهر فيها
  const moved = before[3]!;
  await page.locator("ol.students li", { hasText: moved }).getByRole("button", { name: /^خيارات/ }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "انقله إلى حلقة أخرى" }).click();
  const choose = sheet.getByLabel("الحلقة الجديدة");
  await expect(choose.locator("option")).not.toHaveCount(1);
  const target = await choose.locator("option").evaluateAll((os) =>
    (os as HTMLOptionElement[]).find((o) => o.value && Number(o.value) === 5)!.value);
  await expect(sheet.getByRole("button", { name: "نقل الطالب" })).toBeDisabled();
  await choose.selectOption(target);
  await sheet.getByRole("button", { name: "نقل الطالب" }).click();
  await expect(page.getByText(new RegExp(`نُقل ${moved} إلى .* مع سجله\\.`))).toBeVisible();
  await expect(page.locator("ol.students").getByText(moved)).toHaveCount(0);
  await open(page, "circle/5");
  await expect(page.locator("ol.students").getByText(moved)).toBeVisible();
});

test("الإدارة: تعديل فرع ومعلم وحلقة", async ({ page }) => {
  await login(page, "admin");

  await open(page, "branches");
  await page.getByRole("link", { name: /^الاختبار/ }).click();
  await page.getByRole("button", { name: "تعديل الفرع" }).click();
  let sheet = page.getByRole("dialog");
  await sheet.getByLabel("اسم الفرع").fill("التجربة");
  await sheet.getByRole("radio", { name: "موقوف" }).click();
  await sheet.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByText("حُفظ الفرع.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("فرع التجربة");
  await expect(page.locator(".page-head p")).toHaveText("موقوف");

  await page.getByRole("navigation", { name: "أقسام الفرع" }).getByRole("link", { name: "الأشخاص" }).click();
  await page.getByRole("button", { name: "خيارات الأستاذ اختبار الوهمي" }).click();
  sheet = page.getByRole("dialog");
  await sheet.getByLabel("الجوال").fill("771111111");
  await sheet.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByText("حُفظ.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "خيارات الأستاذ اختبار الوهمي" }).click();
  await expect(page.getByRole("dialog").getByLabel("الجوال")).toHaveValue("771111111");
  await page.getByRole("dialog").getByRole("button", { name: "إغلاق" }).click();

  await page.getByRole("navigation", { name: "أقسام الفرع" }).getByRole("link", { name: "الحلقات" }).click();
  await page.getByRole("button", { name: "خيارات حلقة الاختبار" }).click();
  sheet = page.getByRole("dialog");
  await sheet.getByLabel("اسم الحلقة").fill("حلقة التجربة");
  await sheet.getByRole("radiogroup", { name: "أيام الانعقاد" }).getByRole("radio", { name: "5" }).click();
  await sheet.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByText("حُفظت الحلقة.")).toBeVisible();
  await expect(page.locator(".ros-row", { hasText: "حلقة التجربة" })).toContainText("5 أيام");
});

test("الإدارة: تغيير كلمة مرور مشرف", async ({ page }) => {
  const NEW = "new-pass-9";
  await login(page, "admin");
  await open(page, "people");
  await page.getByLabel("ابحث بالاسم").fill("sup.dhayah");
  await page.locator(".ros-row").getByRole("button", { name: /^خيارات/ }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "كلمة مرور جديدة" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel(/كلمة مرور جديدة/).fill(NEW);
  await sheet.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByText("حُفظ الحساب.")).toBeVisible();
  await page.getByRole("link", { name: /^حسابي/ }).click();
  await page.getByRole("button", { name: "خروج" }).click();

  // القديمة لا تُدخل، والجديدة تُدخل
  await page.getByLabel("اسم المستخدم").fill("sup.dhayah");
  await page.getByLabel("كلمة المرور").fill(PASSWORD);
  await page.locator("form button[type=submit]").click();
  await expect(page.getByRole("alert").or(page.locator(".notice"))).toContainText(/غير صحيح/);
  await login(page, "sup.dhayah", NEW);
  // الكلمة التي يضعها المسؤول مؤقتة: يغيّرها المشرف عند دخوله
  await page.getByLabel("كلمة المرور الجديدة").fill("own-pass-77");
  await page.getByLabel("تأكيد كلمة المرور").fill("own-pass-77");
  await page.getByRole("button", { name: "حفظ والدخول" }).click();
  await expect(page.locator(".brand-user strong")).toHaveText("ضية");
});

test("الشهري: «اعتمديها كلها» تعتمد السليمة دفعة واحدة", async ({ page }) => {
  await login(page, "manager");
  await open(page, `monthly/${LAST_MONTH}`);
  const all = page.getByRole("button", { name: /^اعتمدي السليمة/ });
  await expect(all).toBeVisible();
  await all.click();
  await expect(page.getByText(/اعتُمدت التقارير السليمة كلها \(\d+\)، ووصل الخبر إلى المشرفين\./)).toBeVisible();
  // لم يبقَ سليم ينتظر
  await expect(all).toHaveCount(0);
});

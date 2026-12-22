// المشرف: الدخول، والحلقات، وإدخال الأسبوع ورفعه، والإقفال وطلب التعديل، والرفع دون اتصال، والتقارير، والطلاب، والصلاحيات.
import { expect, test } from "@playwright/test";
import { download, fillWeek, LAST_MONTH, login, notFound, open, uploadWeek, WEEK } from "./helpers";

test.describe.configure({ mode: "serial" });

test("كلمة مرور خاطئة تُرفض، والصحيحة تُدخل", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("اسم المستخدم").fill("sup.wadi");
  await page.getByLabel("كلمة المرور").fill("wrong-pass");
  await page.locator("form button[type=submit]").click();
  await expect(page.getByRole("alert").or(page.locator(".notice"))).toContainText(/غير صحيح/);
  await login(page, "sup.wadi");
  await expect(page.locator(".brand-user strong")).toContainText("وبرة · العين · الوادي");
});

test("حلقاتي: تصفية الحلقات بالفرع", async ({ page }) => {
  await login(page, "sup.wadi");
  await open(page, "circles");
  await expect(page.getByRole("heading", { name: "حلقاتي" })).toBeVisible();
  // تفتح على أول فرع فيه عمل، لا على «الكل»
  const sheets = page.locator("a[href*='week/']");
  await expect(sheets).toHaveCount(2);
  await page.getByRole("button", { name: /^الكل/ }).click();
  await expect(sheets).toHaveCount(6);
  await page.getByRole("button", { name: /^العين/ }).click();
  await expect(sheets).toHaveCount(2);
  await expect(page.getByRole("button", { name: /^العين/ })).toHaveAttribute("aria-pressed", "true");
});

test("إدخال أسبوع كامل ورفعه", async ({ page }) => {
  await login(page, "sup.wadi");
  await open(page, `week/1/${WEEK}`);
  // صفحة الحلقة أولاً، ثم بطاقة ناقصة لا تُحفظ: تبقى مفتوحة برسالة
  await page.getByRole("link", { name: "ابدأ الإدخال" }).click();
  const first = page.locator("li.one[data-current]");
  await first.getByRole("button", { name: /^حفظ/ }).click();
  await expect(first.getByRole("alert")).toBeVisible();
  await fillWeek(page);
  await uploadWeek(page);
  await expect(page.getByText(/رُفعت/).first()).toBeVisible();
});

test("الكشف المرفوع مقفل، وطلب التعديل يصل إلى المديرة", async ({ page }) => {
  await login(page, "sup.wadi");
  await open(page, `report/week/1/${WEEK}`);
  await expect(page.getByText("✓ رُفع الكشف")).toBeVisible();
  await expect(page.getByRole("button", { name: "عدّل الكشف" })).toHaveCount(0);
  await page.getByRole("button", { name: "اطلب التعديل" }).click();
  const send = page.getByRole("button", { name: "أرسل الطلب إلى المديرة" });
  await expect(send).toBeDisabled();
  await page.getByRole("button", { name: "الحفظ", exact: true }).click();
  await send.click();
  await expect(page.getByText("طُلب تعديله")).toBeVisible();
});

test("الرفع دون اتصال: يُحفظ على الجهاز ويُرسل وحده عند عودة الاتصال", async ({ page, context }) => {
  await login(page, "sup.wadi");
  await open(page, `week/2/${WEEK}`);
  await fillWeek(page);
  await context.setOffline(true);
  await uploadWeek(page);
  await expect(page.getByText("لا يوجد اتصال الآن. سيُرسل الكشف وحده حين يعود الاتصال.")).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText(/رُفعت/).first()).toBeVisible({ timeout: 30_000 });
});

test("لا يفتح صفحات الإدارة ولا فروع غيره", async ({ page }) => {
  await login(page, "sup.wadi");
  for (const p of ["admin", "branch/1", "stats", "supporters", "launch", "week/7/" + WEEK]) {
    await open(page, p);
    await expect(notFound(page).or(page.getByText(/غير موجودة في بياناتك|ليست من صلاحيتك|ليست في بيانات جهازك/)).first(), p).toBeVisible();
  }
});

test("التقارير: كشف الأسبوع، والشهري بصيغة Excel، وصفحة الطالب", async ({ page }) => {
  await login(page, "sup.wadi");
  await open(page, "sheets");
  await expect(page.getByRole("heading", { name: "التقارير" })).toBeVisible();
  await open(page, `month/1/${LAST_MONTH}`);
  expect(await download(page, () => page.getByRole("button", { name: "Excel", exact: true }).click())).toMatch(/\.xlsx$/);
  await open(page, "student/1001");
  await page.getByRole("button", { name: "الشهر الماضي" }).click();
  expect(await download(page, () => page.getByRole("button", { name: "ملف Excel" }).click())).toMatch(/\.xlsx$/);
  await open(page, `report/week/1/${WEEK}`);
  expect(await download(page, () => page.getByRole("link", { name: "تنزيل الكشف بصيغة Excel" }).or(page.getByRole("button", { name: "تنزيل الكشف بصيغة Excel" })).click())).toMatch(/\.xlsx$/);
});

test("الطلاب: البحث، وإضافة طالب إلى الحلقة", async ({ page }) => {
  await login(page, "sup.wadi");
  await open(page, "students");
  await page.getByPlaceholder("ابحث باسم الطالب").fill("القاسمي");
  await expect(page.getByText("زيد معاذ أنس القاسمي")).toBeVisible();
  await open(page, "circle/1");
  await page.getByRole("button", { name: "إضافة طالب" }).click();
  await page.getByLabel("الاسم رباعياً").fill("عمر خالد سعيد الوهمي");
  await page.getByRole("button", { name: "إضافة", exact: true }).click();
  await expect(page.getByText("أُضيف عمر خالد سعيد الوهمي.")).toBeVisible();
  await expect(page.getByRole("link", { name: "عمر خالد سعيد الوهمي" })).toBeVisible();
  // «إجراء سريع ← طالب جديد»: اختيار الحلقة، ثم الإضافة، ثم دفترها
  await open(page, "students/new");
  await page.getByRole("dialog").getByRole("button", { name: /حلقة/ }).first().click();
  await page.getByLabel("الاسم رباعياً").fill("سعد عمر خالد الوهمي");
  await page.getByRole("button", { name: "إضافة", exact: true }).click();
  await expect(page).toHaveURL(/#\/circle\/\d+$/);
  await expect(page.getByRole("link", { name: "سعد عمر خالد الوهمي" })).toBeVisible();
});

test("الخروج يعيد إلى شاشة الدخول", async ({ page }) => {
  await login(page, "sup.wadi");
  await page.getByRole("link", { name: /^حسابي/ }).click();
  await page.getByRole("button", { name: "خروج" }).click();
  await expect(page.getByLabel("اسم المستخدم")).toBeVisible();
});

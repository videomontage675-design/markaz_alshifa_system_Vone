// المديرة: الرئيسية والتذكير، والإحصاء، والطلاب، ومتابعة الرفع، والشهري واعتماده وإعادته، والتقارير، والداعمون، والفروع في النظام، والصلاحيات.
import { expect, test } from "@playwright/test";
import { download, LAST_MONTH, login, notFound, open, WEEK } from "./helpers";

test.describe.configure({ mode: "serial" });

// قبل تذكير الرئيسية: بعد موعد الرفع يصير أسبوع الرئيسية هو الأسبوع الحالي، فلو ذكّرت الرئيسية أولاً لم يبقَ مشرف يُذكَّر هنا.
test("متابعة الرفع: تذكير مشرف واحد", async ({ page }) => {
  await login(page, "manager");
  await open(page, `uploads/${WEEK}`);
  await expect(page.getByRole("heading", { name: "متابعة الرفع" })).toBeVisible();
  await page.getByRole("button", { name: /^ذكّري مشرف/ }).first().click();
  await expect(page.getByText(/وصل التذكير|ذُكّر/).first()).toBeVisible();
});

test("الرئيسية: تذكير المشرفين بما لم يُرفع", async ({ page }) => {
  await login(page, "manager");
  // بعد الموعد يكون مشرف قد ذُكّر في الاختبار السابق، فيسمّي الزر الباقين أو واحداً منهم
  const remind = page.getByRole("button", { name: /^ذكّري / });
  await remind.click();
  await expect(page.getByText(/وصل التذكير|ذُكّر/).first()).toBeVisible();
  await expect(page.getByText("✓ ذُكّر المشرفون اليوم")).toBeVisible();
});

test("الإحصاء: كل مقياس وكل فترة تُجيب، والتصدير يعمل", async ({ page }) => {
  await login(page, "manager");
  await open(page, "stats");
  for (const m of ["الحضور", "الحفظ", "المراجعة", "التقدير", "الأعداد", "الأعمار"]) {
    await page.getByRole("button", { name: m, exact: true }).click();
    await expect(page.getByRole("button", { name: m, exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("main")).not.toContainText("تعذّر عرض هذه الصفحة");
  }
  // الأعداد والأعمار للحظة الحاضرة بلا فترة؛ الفترات لبقية المقاييس
  await page.getByRole("button", { name: "الحضور", exact: true }).click();
  for (const p of ["هذا الأسبوع", "هذا الشهر", "الشهر الماضي", "آخر 3 أشهر"]) {
    await page.getByRole("button", { name: p, exact: true }).click();
    await expect(page.getByRole("button", { name: p, exact: true })).toHaveAttribute("aria-pressed", "true");
  }
  expect(await download(page, () => page.getByRole("button", { name: "ملف Excel" }).click())).toMatch(/\.xlsx$/);
});

test("الطلاب: البحث بالاسم، وقوائم المتابعة", async ({ page }) => {
  await login(page, "manager");
  await open(page, "students");
  await page.getByPlaceholder("اكتبي جزءاً من الاسم").fill("القاسمي");
  await expect(page.getByText("زيد معاذ أنس القاسمي")).toBeVisible();
  for (const [path, title] of [["students/dropout", "منقطعون"], ["students/stuck", "يحضرون ولا يتقدّم حفظهم"], ["students/all", "كل الطلاب"]] as const) {
    await open(page, path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  }
  expect(await download(page, () => page.getByRole("button", { name: "ملف Excel" }).click())).toMatch(/\.xlsx$/);
});

test("التقرير الشهري: الاعتماد، والإعادة إلى المشرف", async ({ page }) => {
  await login(page, "manager");
  await open(page, `month/3/${LAST_MONTH}`);
  await page.getByRole("button", { name: "اعتمدي التقرير" }).click();
  await expect(page.getByText(/معتمد/).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "اعتمدي التقرير" })).toHaveCount(0);
  await open(page, `month/4/${LAST_MONTH}`);
  await page.getByRole("button", { name: "أعيديه", exact: true }).click();
  const sheet = page.getByRole("dialog");
  const send = sheet.getByRole("button", { name: "أعيديه بالملاحظة" });
  await expect(send).toBeDisabled(); // لا إعادة دون ملاحظة
  await sheet.locator("textarea, input").first().fill("أسبوع ناقص، راجع الكشوف.");
  await send.click();
  await expect(page.getByText("أُعيد إلى المشرف").first()).toBeVisible();
  await expect(page.getByText("أسبوع ناقص، راجع الكشوف.", { exact: false })).toBeVisible();
});

test("إنشاء تقرير المركز والفرع، وتقرير الداعمين", async ({ page }) => {
  await login(page, "manager");
  await open(page, "make/center");
  await expect(page.getByRole("heading", { name: "تقرير المركز" })).toBeVisible();
  expect(await download(page, () => page.getByRole("button", { name: "ملف Excel" }).click())).toMatch(/\.xlsx$/);
  await open(page, "make/branch");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("تقرير فرع");
  await open(page, "supporters");
  await page.getByRole("button", { name: "أنشئي التقرير" }).click();
  await expect(page.getByText(/طالب|حلقة/).first()).toBeVisible();
  await expect(page.locator("main")).not.toContainText("تعذّر");
});

test("الفروع في النظام: تأخير البداية بعد أسبوع مرفوع يُرفض، وتقديمها يُقبل", async ({ page }) => {
  await login(page, "manager");
  await open(page, "launch");
  await expect(page.getByRole("heading", { name: "الفروع في النظام" })).toBeVisible();
  await page.getByRole("button", { name: "تعديل" }).first().click();
  const sheet = page.getByRole("dialog");
  const save = sheet.getByRole("button", { name: "احفظي البداية" });
  await expect(save).toBeDisabled(); // لا حفظ دون تغيير
  const select = sheet.locator("select");
  const options = await select.locator("option").evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
  const current = await select.inputValue();
  await select.selectOption(options.find((v) => v > current)!);
  await save.click();
  await expect(sheet.getByText(/فلا تكون بدايته بعده/)).toBeVisible();
  await select.selectOption(options.filter((v) => v < current).at(-1)!);
  await save.click();
  await expect(page.getByText(/يبدأ فرع .* ووصل الخبر إلى مشرفيه/)).toBeVisible();
});

test("لا تفتح الإعداد ولا إدخال المشرف", async ({ page }) => {
  await login(page, "manager");
  for (const p of ["admin", `week/1/${WEEK}`, "circles", "pick/excel"]) {
    await open(page, p);
    await expect(notFound(page), p).toBeVisible();
  }
});

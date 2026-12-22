// أدوات مشتركة لاختبارات الشاشات.
import { expect, type Page } from "@playwright/test";
import { currentMonth, currentWeekStart, previousMonth } from "../packages/domain/src/time";

export const PASSWORD = "demo-1234";
/** أسبوع الإدخال: الأسبوع الحالي بحساب التطبيق نفسه. البيانات الوهمية تُبذر حتى ما قبله، فيبقى مفتوحاً. */
export const WEEK = currentWeekStart();
/** الشهر الماضي: انتهى، وتقاريره الشهرية بانتظار اعتماد المديرة في البيانات الوهمية. */
export const LAST_MONTH = previousMonth(currentMonth());

/** دخول بحساب، والانتظار حتى تختفي شاشة الدخول. */
export async function login(page: Page, username: string, password = PASSWORD) {
  await page.goto("/");
  await page.getByLabel("اسم المستخدم").fill(username);
  await page.getByLabel("كلمة المرور").fill(password);
  await page.locator("form button[type=submit]").click();
  await expect(page.getByLabel("اسم المستخدم")).toHaveCount(0);
}

/** ينتقل إلى رابط داخل التطبيق (#/...). */
export async function open(page: Page, path: string) {
  await page.evaluate((p) => { location.hash = `#/${p}`; }, path);
  await page.waitForTimeout(300);
}

export const notFound = (page: Page) => page.getByText("هذه الصفحة غير موجودة أو ليست من صلاحيتك");

/** يملأ كل بطاقات الأسبوع: كامل السورة للحفظ والمراجعة، بالتقدير المختار مسبقاً، ثم «حفظ». */
export async function fillWeek(page: Page) {
  // صفحة الحلقة، ثم طالب في كل شاشة حتى تعود إليها
  if (!/\/s\/\d+$/.test(page.url())) {
    await expect(page.getByText(/^بقي \d+ من \d+$/).first()).toBeVisible();
    await page.getByRole("link", { name: /^(ابدأ الإدخال|أكمل من)/ }).click();
  }
  await expect(page.locator("li.one[data-current]")).toHaveCount(1);
  for (let i = 0; i < 60; i++) {
    const id = page.url().match(/\/s\/(\d+)$/)?.[1];
    if (!id) break;
    // الرابط يتغير قبل أن تُرسم البطاقة التالية: ننتظر بطاقة صاحب الرابط
    const card = page.locator(`li#st-${id}[data-current]`);
    await expect(card).toHaveCount(1);
    const whole = card.getByRole("button", { name: /كامل السورة|إلى آخر السورة/ });
    for (let k = 0; k < (await whole.count()); k++) await whole.nth(k).click();
    const grades = card.getByRole("group", { name: "التقدير" }).getByRole("button");
    if (!(await card.locator("[aria-pressed=true]").count())) await grades.first().click();
    const at = page.url();
    await card.getByRole("button", { name: /^حفظ/ }).click();
    await expect(page).not.toHaveURL(at);
  }
  await expect(page.getByRole("link", { name: "راجع الكشف وارفعه" })).toBeVisible();
}

/** «راجع الكشف وارفعه» ثم «ارفع الكشف». */
export async function uploadWeek(page: Page) {
  await page.getByRole("link", { name: "راجع الكشف وارفعه" }).click();
  await expect(page.getByRole("heading", { name: "راجع قبل الرفع" })).toBeVisible();
  await page.getByRole("button", { name: "ارفع الكشف" }).click();
}

/** ينتظر تنزيلاً من زر، ويعيد اسم الملف. */
export async function download(page: Page, click: () => Promise<void>) {
  const [d] = await Promise.all([page.waitForEvent("download"), click()]);
  return d.suggestedFilename();
}

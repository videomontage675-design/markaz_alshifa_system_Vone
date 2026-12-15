// كل شاشة يصل إليها كل دور من روابطه تُفتح: بلا خطأ في الشيفرة، ولا «صفحة غير موجودة».
// يمشي على الروابط من الرئيسية، ويزور كل نوع رابط مرة واحدة (رقم أو تاريخ مختلف = النوع نفسه).
import { expect, test } from "@playwright/test";
import { login, open } from "./helpers";

for (const user of ["sup.wadi", "manager", "admin"]) {
  test(`كل شاشات ${user} تُفتح بلا خطأ`, async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(`${page.url()}: ${m.text()}`); });
    await login(page, user);
    const kind = (h: string) => h.replace(/^#\/?/, "").replace(/\d{4}-\d{2}(-\d{2})?|r\d{8}\.\d{8}(-\d+)?|\b[bc]?\d+\b/g, "#");
    const seen = new Set<string>(), queue = [""], broken: string[] = [];
    let visited = 0;
    while (queue.length) {
      const path = queue.shift()!;
      await open(page, path);
      await page.waitForTimeout(250);
      visited++;
      if (await page.getByText(/هذه الصفحة غير موجودة|تعذّر عرض هذه الصفحة/).count()) broken.push(path);
      for (const href of await page.locator("a[href^='#']").evaluateAll((as) => as.map((a) => a.getAttribute("href")!))) {
        const k = kind(href);
        if (!seen.has(k)) { seen.add(k); queue.push(href.replace(/^#\/?/, "")); }
      }
    }
    console.log(`${user}: ${visited} شاشة`);
    expect(broken, "روابط تفتح صفحة غير موجودة أو معطوبة").toEqual([]);
    expect(errors, "أخطاء في الشيفرة").toEqual([]);
    expect(visited).toBeGreaterThan(10);
  });
}

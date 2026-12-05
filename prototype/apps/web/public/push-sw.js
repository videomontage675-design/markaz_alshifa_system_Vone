// تنبيهات الجوال (ADR-0007): يُضاف إلى عامل الخدمة الذي يولّده vite-plugin-pwa.
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: "مركز الشفاء", body: event.data && event.data.text() }; }
  const scope = self.registration.scope;
  event.waitUntil(self.registration.showNotification(data.title || "متابعة الحلقات", {
    body: data.body || "",
    icon: scope + "logo-512.png",
    badge: scope + "logo-96.webp",
    dir: "rtl",
    lang: "ar",
    data: { url: scope + (data.link || "") },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || self.registration.scope;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) {
      if (c.url.startsWith(self.registration.scope)) { await c.focus(); return c.navigate(url); }
    }
    return self.clients.openWindow(url);
  })());
});

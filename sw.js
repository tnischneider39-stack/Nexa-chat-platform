// Service Worker: macht Nexa installierbar, lädt die App-Hülle schneller
// und öffnet beim Antippen einer Benachrichtigung den passenden Chat.
const CACHE = "nexa-v5";
const SHELL = ["./", "index.html", "style.css", "app.js", "config.js", "manifest.json", "icon-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
// Zuerst Netzwerk (immer aktuell), bei Offline aus dem Cache
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
// Benachrichtigung angetippt -> App öffnen und Chat anzeigen
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const chatId = e.notification.data?.chatId || "";
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) {
      if ("focus" in c) {
        await c.focus();
        if (chatId) c.postMessage({ type: "open-chat", chatId });
        return;
      }
    }
    await self.clients.openWindow("./" + (chatId ? "?chat=" + encodeURIComponent(chatId) : ""));
  })());
});

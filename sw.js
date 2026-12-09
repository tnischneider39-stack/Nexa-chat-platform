// =====================================================================
//  Nexa – Service Worker
//  • speichert die App und die Firebase-Bausteine auf dem Gerät,
//    damit Nexa auch ohne Internet vollständig startet
//  • öffnet beim Antippen einer Benachrichtigung den passenden Chat
// =====================================================================
const VERSION = "nexa-v14";
const APP_CACHE = VERSION + "-app";
const LIB_CACHE = "nexa-libs-11.0.1"; // Firebase-Version – ändert sich nur bei einem Firebase-Update

const APP_FILES = [
  "./", "index.html", "style.css", "app.js", "config.js", "manifest.json",
  "icon-192.png", "icon-512.png", "icon-maskable.png",
];
const FIREBASE = "https://www.gstatic.com/firebasejs/11.0.1/";
const LIB_FILES = [FIREBASE + "firebase-app.js", FIREBASE + "firebase-auth.js", FIREBASE + "firebase-firestore.js"];

self.addEventListener("install", (e) => {
  e.waitUntil(Promise.all([
    caches.open(APP_CACHE).then((c) => c.addAll(APP_FILES)).catch(() => {}),
    caches.open(LIB_CACHE).then((c) => Promise.all(
      LIB_FILES.map((u) => fetch(u, { mode: "cors" }).then((r) => r.ok && c.put(u, r)).catch(() => {}))
    )),
  ]));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k !== APP_CACHE && k !== LIB_CACHE && k !== "nexa-fonts").map((k) => caches.delete(k))
  )));
  self.clients.claim();
});

/** Erst Netzwerk (max. 3,5 s), sonst Gespeichertes – so bleibt die App aktuell und startet trotzdem offline. */
async function networkFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const res = await Promise.race([
      fetch(req),
      new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 3500)),
    ]);
    if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
    return res;
  } catch {
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    if (req.mode === "navigate") return (await cache.match("index.html")) || Response.error();
    return Response.error();
  }
}

/** Erst Gespeichertes, sonst Netzwerk – für Dateien, die sich nie ändern (Firebase-Version ist fest). */
async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone()).catch(() => {});
  return res;
}

/** Gespeichertes sofort zeigen und im Hintergrund auffrischen – für Schriftarten. */
async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  const update = fetch(req).then((res) => {
    if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone()).catch(() => {});
    return res;
  }).catch(() => hit);
  return hit || update;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === location.origin) { e.respondWith(networkFirst(req, APP_CACHE)); return; }
  if (url.href.startsWith(FIREBASE)) { e.respondWith(cacheFirst(req, LIB_CACHE)); return; }
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(staleWhileRevalidate(req, "nexa-fonts"));
  }
  // Alles andere (z. B. Firestore-Datenverbindung) läuft direkt – Firebase hat dafür einen eigenen Offline-Speicher.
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

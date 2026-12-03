// Nexa – Messenger ohne Telefonnummer/E-Mail
// Firebase: anonyme Anmeldung + Firestore. Medien werden komprimiert in Firestore gespeichert
// (kein kostenpflichtiges Firebase Storage nötig). Anrufe: WebRTC mit Firestore-Signalisierung.

import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";
import { getAuth, signInAnonymously, onAuthStateChanged, deleteUser } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";
import {
  getFirestore, doc, getDoc, getDocs, setDoc, updateDoc, addDoc, collection, query, where,
  orderBy, limit, onSnapshot, serverTimestamp, runTransaction, arrayUnion, arrayRemove, writeBatch, deleteDoc,
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";

/* ============================ Konfiguration ============================ */
const CFG = typeof firebaseConfig !== "undefined" ? firebaseConfig : null;
const TURN = typeof turnServer !== "undefined" ? turnServer : null;
const ICE = {
  iceServers: [
    { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
    ...(TURN ? [TURN] : []),
  ],
};
const ID_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MAX_VIDEO_MB = 20;
const CHUNK = 600 * 1024; // Rohbytes pro Firestore-Dokument (Base64 < 1 MB)

/* ============================ Icons ============================ */
const P = {
  call: "M6.62 10.79a15.05 15.05 0 006.59 6.59l2.2-2.2a1 1 0 011.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.45.57 3.57a1 1 0 01-.25 1.02l-2.2 2.2z",
  videocam: "M17 10.5V7a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h12a1 1 0 001-1v-3.5l4 4v-11l-4 4z",
  videoOff: "M21 6.5l-4 4V7a1 1 0 00-1-1H9.82L21 17.18V6.5zM3.27 2L2 3.27 4.73 6H4a1 1 0 00-1 1v10a1 1 0 001 1h12c.21 0 .39-.08.54-.18L19.73 21 21 19.73 3.27 2z",
  info: "M12 2a10 10 0 100 20 10 10 0 000-20zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z",
  back: "M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z",
  add: "M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z",
  send: "M2.01 21L23 12 2.01 3 2 10l15 2-15 2z",
  image: "M21 19V5a2 2 0 00-2-2H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z",
  movie: "M18 4l2 4h-3l-2-4h-2l2 4h-3l-2-4H8l2 4H7L5 4H4a2 2 0 00-2 2v12a2 2 0 002 2h16a2 2 0 002-2V4h-4z",
  search: "M15.5 14h-.79l-.28-.27A6.47 6.47 0 0016 9.5 6.5 6.5 0 109.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z",
  copy: "M16 1H4a2 2 0 00-2 2v14h2V3h12V1zm3 4H8a2 2 0 00-2 2v14a2 2 0 002 2h11a2 2 0 002-2V7a2 2 0 00-2-2zm0 16H8V7h11v14z",
  group: "M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5C15 14.17 10.33 13 8 13zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z",
  person: "M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z",
  close: "M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z",
  mic: "M12 14a3 3 0 003-3V5a3 3 0 00-6 0v6a3 3 0 003 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z",
  micOff: "M19 11h-1.7c0 .74-.16 1.43-.43 2.05l1.23 1.23c.56-.98.9-2.09.9-3.28zm-4.02.17c0-.06.02-.11.02-.17V5a3 3 0 00-6 0v.18l5.98 5.99zM4.27 3L3 4.27l6.01 6.01V11a3 3 0 003 3c.22 0 .44-.03.65-.08l1.66 1.66c-.71.33-1.5.52-2.31.52-2.76 0-5.3-2.1-5.3-5.1H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28a6.9 6.9 0 002.54-.9L19.73 21 21 19.73 4.27 3z",
  hangup: "M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08a.956.956 0 01-.29-.7c0-.28.11-.53.29-.71C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67c.18.18.29.43.29.71 0 .28-.11.53-.29.71l-2.48 2.48c-.18.18-.43.29-.71.29-.27 0-.52-.11-.7-.28a11.27 11.27 0 00-2.67-1.85.996.996 0 01-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z",
  flip: "M20 4h-3.17L15 2H9L7.17 4H4a2 2 0 00-2 2v12a2 2 0 002 2h16a2 2 0 002-2V6a2 2 0 00-2-2zm-5 11.5V13H9v2.5L5.5 12 9 8.5V11h6V8.5l3.5 3.5-3.5 3.5z",
  edit: "M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 000-1.41l-2.34-2.34a1 1 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z",
  logout: "M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4a2 2 0 00-2 2v14a2 2 0 002 2h8v-2H4V5z",
  shield: "M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z",
  userAdd: "M15 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm-9-2V7H4v3H1v2h3v3h2v-3h3v-2H6zm9 4c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z",
  chat: "M20 2H4a2 2 0 00-2 2v18l4-4h14a2 2 0 002-2V4a2 2 0 00-2-2z",
  play: "M8 5v14l11-7z",
  camera: "M12 15.2a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4zM9 2L7.17 4H4a2 2 0 00-2 2v12a2 2 0 002 2h16a2 2 0 002-2V6a2 2 0 00-2-2h-3.17L15 2H9z",
  check: "M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z",
  download: "M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z",
  trash: "M6 19a2 2 0 002 2h8a2 2 0 002-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z",
  pip: "M19 11h-8v6h8v-6zm4 8V4.98C23 3.88 22.1 3 21 3H3c-1.1 0-2 .88-2 1.98V19c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2zm-2 .02H3V4.97h18v14.05z",
};
const ic = (n) => `<svg class="ic" viewBox="0 0 24 24"><path d="${P[n] || ""}"/></svg>`;
function paintIcons(root = document) {
  root.querySelectorAll("[data-icon]").forEach((el) => { el.innerHTML = ic(el.dataset.icon); });
}

/* ============================ Hilfsfunktionen ============================ */
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safeImg = (u) => (typeof u === "string" && u.startsWith("data:image/") ? u : "");
const toDate = (t) => (t && typeof t.toDate === "function" ? t.toDate() : null);
const pad = (n) => String(n).padStart(2, "0");
const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const sameDay = (a, b) => a.toDateString() === b.toDateString();

function chatTime(d) {
  if (!d) return "";
  const now = new Date();
  if (sameDay(d, now)) return hhmm(d);
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (sameDay(d, y)) return "Gestern";
  const diff = (now - d) / 86400000;
  if (diff < 7) return ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][d.getDay()];
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${String(d.getFullYear()).slice(2)}`;
}
function dayLabel(d) {
  const now = new Date();
  if (sameDay(d, now)) return "Heute";
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (sameDay(d, y)) return "Gestern";
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}
function lastSeenText(u) {
  if (!u) return "";
  if (u.online) return "online";
  const d = toDate(u.lastSeen);
  if (!d) return "offline";
  return `zuletzt ${sameDay(d, new Date()) ? "heute" : chatTime(d)} um ${hhmm(d)}`;
}
function initials(name) {
  const p = String(name || "").trim().split(/\s+/).filter(Boolean);
  return p.length ? p.slice(0, 2).map((x) => x[0].toUpperCase()).join("") : "?";
}
function avatarHtml(photo, name, size = "m", { online = false, group = false } = {}) {
  const img = safeImg(photo);
  const inner = img ? "" : group ? ic("group") : esc(initials(name));
  return `<div class="avatar size-${size} ${img ? "has-img" : ""}" ${img ? `style="--img:url('${img}')"` : ""}>${inner}${online ? '<span class="dot"></span>' : ""}</div>`;
}
function idBadge(id, large = false) {
  return `<span class="id-badge ${large ? "large" : ""}" data-copy="${esc(id)}"><b>${esc(id)}</b>${ic("copy")}</span>`;
}
let toastTimer;
function toast(msg, err = false) {
  const t = $("#toast");
  t.textContent = msg;
  t.className = "toast show" + (err ? " err" : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.className = "toast"), 2800);
}
function showView(id) {
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === id));
}
function normalizeId(s) {
  const c = String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
}
function genId() {
  const a = new Uint32Array(8);
  crypto.getRandomValues(a);
  const s = [...a].map((n) => ID_ALPHABET[n % ID_ALPHABET.length]).join("");
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}
function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}
/** Bild verkleinern und als JPEG-Data-URL zurückgeben. */
async function compressImage(file, maxSide = 1280, maxChars = 900000, square = false) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    let side = maxSide;
    for (let tries = 0; tries < 6; tries++) {
      const c = document.createElement("canvas");
      let sx = 0, sy = 0, sw = img.width, sh = img.height;
      if (square) { const m = Math.min(sw, sh); sx = (sw - m) / 2; sy = (sh - m) / 2; sw = sh = m; }
      const r = Math.min(1, side / Math.max(sw, sh));
      c.width = Math.round(sw * r); c.height = Math.round(sh * r);
      c.getContext("2d").drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
      for (let q = 0.85; q >= 0.45; q -= 0.1) {
        const data = c.toDataURL("image/jpeg", q);
        if (data.length <= maxChars) return data;
      }
      side = Math.round(side * 0.75);
    }
    throw new Error("Bild ist zu groß");
  } finally { URL.revokeObjectURL(url); }
}
function blobToBase64(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(",")[1]);
    r.onerror = rej;
    r.readAsDataURL(blob);
  });
}
function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/* ============================ Zustand ============================ */
const S = {
  uid: null, me: null, chats: [], activeId: null, activeChat: null,
  unsubChat: null, unsubMsgs: null, users: new Map(), userSubs: new Map(),
  creating: false, started: false, firstMsgLoad: true, lastMsgId: null,
};
let app, auth, db;

/* ============================ Start ============================ */
paintIcons();
if (!CFG || !CFG.apiKey || CFG.apiKey.includes("HIER")) {
  showView("setup");
} else {
  try {
    app = initializeApp(CFG);
    auth = getAuth(app);
    db = getFirestore(app);
    boot();
  } catch (e) {
    console.error(e);
    showView("setup");
  }
}
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});

/* ---------- Als App installieren (Web-App / PWA) ---------- */
let installPrompt = null;
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installPrompt = e;
  $("#installBtn").hidden = false;
});
window.addEventListener("appinstalled", () => { $("#installBtn").hidden = true; toast("Nexa wurde installiert"); });
if (!isStandalone() && isIOS()) $("#installBtn").hidden = false;
$("#installBtn").addEventListener("click", async () => {
  if (installPrompt) {
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => {});
    installPrompt = null;
    $("#installBtn").hidden = true;
  } else if (isIOS()) {
    openSheet(`<h2>Nexa installieren</h2>
      <p class="muted">1. Unten bzw. oben auf das Teilen-Symbol tippen.<br>2. „Zum Home-Bildschirm“ wählen.<br>3. „Hinzufügen“ tippen.</p>
      <button class="btn-primary" data-close>Verstanden</button>`);
  }
});

function boot() {
  bindOnboarding();
  bindMain();
  bindCall();
  onAuthStateChanged(auth, async (user) => {
    if (S.creating) return;
    if (!user) { showView("onboarding"); return; }
    S.uid = user.uid;
    try {
      const snap = await getDoc(doc(db, "users", user.uid));
      if (!snap.exists()) { showView("onboarding"); return; }
      startApp();
    } catch (e) {
      console.error(e);
      toast("Verbindung zu Firebase fehlgeschlagen. Sind die Regeln veröffentlicht?", true);
      showView("onboarding");
    }
  });
}

/* ============================ Onboarding ============================ */
let onbPhotoData = null;
function bindOnboarding() {
  const av = $("#onbAvatar");
  av.innerHTML = ic("person");
  $("#onbPhoto").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      onbPhotoData = await compressImage(f, 320, 120000, true);
      av.className = "avatar size-xl has-img";
      av.style.setProperty("--img", `url('${onbPhotoData}')`);
      av.innerHTML = "";
    } catch { toast("Bild konnte nicht geladen werden", true); }
  });
  $("#onbName").addEventListener("keydown", (e) => { if (e.key === "Enter") createAccount(); });
  $("#onbCreate").addEventListener("click", createAccount);
}

async function createAccount() {
  const name = $("#onbName").value.trim();
  if (name.length < 2) { toast("Bitte gib einen Namen mit mindestens 2 Zeichen ein.", true); return; }
  const btn = $("#onbCreate");
  btn.disabled = true; btn.innerHTML = '<div class="spinner"></div>';
  S.creating = true;
  try {
    const cred = auth.currentUser ? { user: auth.currentUser } : await signInAnonymously(auth);
    S.uid = cred.user.uid;
    let id = null;
    for (let i = 0; i < 8 && !id; i++) {
      const candidate = genId();
      const ok = await runTransaction(db, async (tx) => {
        const idRef = doc(db, "publicIds", candidate);
        if ((await tx.get(idRef)).exists()) return false;
        tx.set(idRef, { uid: S.uid });
        tx.set(doc(db, "users", S.uid), {
          publicId: candidate, name, photo: onbPhotoData || null,
          online: true, lastSeen: serverTimestamp(), createdAt: serverTimestamp(),
        });
        return true;
      });
      if (ok) id = candidate;
    }
    if (!id) throw new Error("Keine freie ID gefunden – bitte erneut versuchen.");
    S.creating = false;
    startApp();
    setTimeout(() => showWelcome(id), 300);
  } catch (e) {
    console.error(e);
    S.creating = false;
    toast("Fehler: " + (e.message || e), true);
  } finally {
    btn.disabled = false; btn.textContent = "Nexa-ID erstellen";
  }
}

function showWelcome(id) {
  openSheet(`
    <div class="center-col">
      <div class="empty-icon" style="background:var(--grad);color:#fff">${ic("shield")}</div>
      <h2>Willkommen bei Nexa</h2>
      <p class="muted">Das ist deine persönliche ID. Teile sie, damit andere dich finden können.</p>
      <div style="margin:18px 0 6px">${idBadge(id, true)}</div>
      <button class="btn-primary" data-close>Los geht's</button>
    </div>`);
}

/* ============================ App-Start ============================ */
function startApp() {
  if (S.started) return;
  S.started = true;
  showView("main");
  watchUser(S.uid);
  onSnapshot(doc(db, "users", S.uid), (s) => {
    S.me = s.data();
    $("#meBtn").innerHTML = avatarHtml(S.me?.photo, S.me?.name, "s");
    renderChatList();
  });
  onSnapshot(query(collection(db, "chats"), where("members", "array-contains", S.uid)), (snap) => {
    S.chats = snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }));
    S.chats.sort((a, b) => (toDate(b.lastMessageAt)?.getTime() || Date.now()) - (toDate(a.lastMessageAt)?.getTime() || Date.now()));
    S.chats.forEach((c) => { if (c.type !== "group") watchUser(otherMember(c)); });
    renderChatList();
  }, (e) => { console.error(e); toast("Chats konnten nicht geladen werden: " + e.code, true); });
  listenIncomingCalls();
  setOnline(true);
  document.addEventListener("visibilitychange", () => setOnline(document.visibilityState === "visible"));
  window.addEventListener("pagehide", () => setOnline(false));
}

function setOnline(on) {
  if (!S.uid) return;
  updateDoc(doc(db, "users", S.uid), { online: on, lastSeen: serverTimestamp() }).catch(() => {});
}

function watchUser(uid) {
  if (!uid || S.userSubs.has(uid)) return;
  S.userSubs.set(uid, onSnapshot(doc(db, "users", uid), (s) => {
    if (s.exists()) S.users.set(uid, { uid, ...s.data() });
    else S.users.set(uid, { uid, deleted: true, name: "Gelöschtes Konto", publicId: "" });
    renderChatList();
    if (S.activeChat) { renderChatHead(); if (S.activeChat.type === "group") rerenderMessages(); }
  }));
}
// Bei Einzelchats steht der Partner auch in der Chat-ID ("uidA_uidB") – so bleibt er sichtbar, selbst wenn er sein Konto gelöscht hat.
const otherMember = (c) =>
  c.members.find((m) => m !== S.uid) ||
  (c.type !== "group" ? String(c.id || "").split("_").find((m) => m && m !== S.uid) : null) ||
  S.uid;

function chatDisplay(c) {
  if (c.type === "group") return { title: c.name || "Gruppe", photo: c.photo, group: true, online: false };
  const u = S.users.get(otherMember(c));
  return { title: u?.name || "…", photo: u?.deleted ? null : u?.photo, group: false, online: !!u?.online && !u?.deleted, user: u };
}
function isUnread(c) {
  if (!c.lastSenderId || c.lastSenderId === S.uid) return false;
  const at = toDate(c.lastMessageAt);
  const read = toDate(c.lastRead?.[S.uid]);
  return !!at && (!read || at > read);
}

/* ============================ Chatliste ============================ */
function renderChatList() {
  const list = $("#chatList");
  if (!list) return;
  const q = $("#search").value.trim().toLowerCase();
  if (!S.chats.length) {
    list.innerHTML = `
      <div class="list-empty">
        <div class="empty-icon">${ic("chat")}</div>
        <h3>Noch keine Unterhaltungen</h3>
        <p class="muted">Teile deine ID oder starte einen Chat über die ID eines Kontakts.</p>
        ${S.me ? idBadge(S.me.publicId) : ""}
      </div>`;
    return;
  }
  list.innerHTML = S.chats.map((c) => {
    const d = chatDisplay(c);
    if (q && !d.title.toLowerCase().includes(q)) return "";
    const unread = isUnread(c);
    const prefix = c.lastSenderId === S.uid && c.lastMessage ? "Du: " : "";
    return `
      <div class="chat-item ${c.id === S.activeId ? "active" : ""}" data-chat="${c.id}">
        ${avatarHtml(d.photo, d.title, "m", { online: d.online, group: d.group })}
        <div class="meta">
          <div class="row">
            ${d.group ? `<span class="group-ic">${ic("group")}</span>` : ""}
            <span class="title">${esc(d.title)}</span>
            <span class="time ${unread ? "unread" : ""}">${chatTime(toDate(c.lastMessageAt))}</span>
          </div>
          <div class="row">
            <span class="preview ${unread ? "unread" : ""}">${esc(c.lastMessage ? prefix + c.lastMessage : "Sag Hallo 👋")}</span>
            ${unread ? '<span class="unread-dot"></span>' : ""}
          </div>
        </div>
      </div>`;
  }).join("");
}

/* ============================ Hauptansicht ============================ */
function bindMain() {
  $("#search").addEventListener("input", renderChatList);
  $("#chatList").addEventListener("click", (e) => {
    const item = e.target.closest("[data-chat]");
    if (item) openChat(item.dataset.chat);
  });
  $("#fab").addEventListener("click", openNewMenu);
  $("#meBtn").addEventListener("click", openProfile);
  $("#backBtn").addEventListener("click", () => history.back());
  window.addEventListener("popstate", () => { if (S.activeId) closeChat(); });

  const input = $("#msgInput");
  input.addEventListener("input", () => {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 140) + "px";
    $("#sendBtn").disabled = !input.value.trim();
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer: fine)").matches) {
      e.preventDefault(); sendText();
    }
  });
  $("#sendBtn").addEventListener("click", sendText);
  $("#attachBtn").addEventListener("click", openAttachMenu);
  $("#imgInput").addEventListener("change", (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) sendImage(f); });
  $("#vidInput").addEventListener("change", (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) sendVideo(f); });
  $("#infoBtn").addEventListener("click", openGroupInfo);
  $("#chatHeadInfo").addEventListener("click", () => { if (S.activeChat?.type === "group") openGroupInfo(); });
  $("#audioCallBtn").addEventListener("click", () => startCall(false));
  $("#videoCallBtn").addEventListener("click", () => startCall(true));

  const box = $("#messages");
  box.addEventListener("click", (e) => {
    const img = e.target.closest("[data-img]");
    if (img) return openViewer(`<img src="${safeImg(img.getAttribute("src"))}" alt="">`);
    const v = e.target.closest("[data-video]");
    if (v) playVideo(v.dataset.video, Number(v.dataset.chunks), v.dataset.mime);
  });
  box.addEventListener("load", () => { if (S.stickBottom) box.scrollTop = box.scrollHeight; }, true);
  box.addEventListener("scroll", () => { S.stickBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 140; });

  // Kopieren von IDs überall
  document.addEventListener("click", (e) => {
    const c = e.target.closest("[data-copy]");
    if (!c) return;
    navigator.clipboard?.writeText(c.dataset.copy).then(() => toast("ID kopiert"), () => toast(c.dataset.copy));
  });
  $("#viewerClose").addEventListener("click", closeViewer);
  $("#viewer").addEventListener("click", (e) => { if (e.target.id === "viewer") closeViewer(); });
  $("#sheet").addEventListener("click", (e) => {
    if (e.target.id === "sheet" || e.target.closest("[data-close]")) closeSheet();
  });
}

/* ============================ Chat ============================ */
function openChat(id, push = true) {
  if (S.activeId === id) return;
  const wasOpen = !!S.activeId;
  closeChatSubs();
  S.activeId = id;
  S.firstMsgLoad = true; S.stickBottom = true; S.lastMsgId = null; S.msgs = []; S.renderedLast = null;
  $("#chatEmpty").hidden = true;
  $("#chatView").hidden = false;
  $("#main").classList.add("show-chat");
  $("#messages").innerHTML = "";
  if (push) wasOpen ? history.replaceState({ chat: id }, "") : history.pushState({ chat: id }, "");
  renderChatList();

  S.unsubChat = onSnapshot(doc(db, "chats", id), (s) => {
    if (!s.exists()) return;
    S.activeChat = { id, ...s.data({ serverTimestamps: "estimate" }) };
    if (!S.activeChat.members.includes(S.uid)) { closeChat(); return; }
    S.activeChat.members.forEach(watchUser);
    renderChatHead();
  }, () => closeChat());

  const q = query(collection(db, "chats", id, "messages"), orderBy("createdAt", "desc"), limit(200));
  S.unsubMsgs = onSnapshot(q, (snap) => {
    S.msgs = snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) })).reverse();
    rerenderMessages();
    const last = S.msgs[S.msgs.length - 1];
    if (last && last.id !== S.lastMsgId) {
      S.lastMsgId = last.id;
      if (last.senderId !== S.uid && document.visibilityState === "visible") markRead();
    }
  });
  markRead();
  setTimeout(() => { if (window.matchMedia("(pointer: fine)").matches) $("#msgInput").focus(); }, 50);
}

function markRead() {
  if (!S.activeId) return;
  updateDoc(doc(db, "chats", S.activeId), { [`lastRead.${S.uid}`]: serverTimestamp() }).catch(() => {});
}
function closeChatSubs() {
  S.unsubChat?.(); S.unsubMsgs?.();
  S.unsubChat = S.unsubMsgs = null;
}
function closeChat() {
  closeChatSubs();
  S.activeId = null; S.activeChat = null;
  $("#chatView").hidden = true;
  $("#chatEmpty").hidden = false;
  $("#main").classList.remove("show-chat");
  renderChatList();
}

function renderChatHead() {
  const c = S.activeChat;
  if (!c) return;
  const d = chatDisplay(c);
  const sub = d.group ? `${c.members.length} Mitglieder` : lastSeenText(d.user);
  const head = $("#chatHeadInfo");
  head.classList.toggle("clickable", d.group);
  head.innerHTML = `
    ${avatarHtml(d.photo, d.title, "s", { online: d.online, group: d.group })}
    <div style="min-width:0">
      <div class="title">${esc(d.title)}</div>
      <div class="status ${d.online ? "on" : ""}">${esc(sub)}</div>
    </div>`;
  const gone = !d.group && !!d.user?.deleted;
  $("#audioCallBtn").hidden = d.group || gone;
  $("#videoCallBtn").hidden = d.group || gone;
  $("#msgInput").disabled = gone;
  $("#msgInput").placeholder = gone ? "Dieses Konto wurde gelöscht" : "Nachricht";
  $("#attachBtn").disabled = gone;
  $("#infoBtn").hidden = !d.group;
}

function rerenderMessages() {
  const box = $("#messages");
  const msgs = S.msgs || [];
  const group = S.activeChat?.type === "group";
  if (!msgs.length) {
    box.innerHTML = '<div class="no-msgs">Noch keine Nachrichten.<br>Schreib die erste! ✨</div>';
    return;
  }
  const lastId = msgs[msgs.length - 1].id;
  const freshId = S.renderedLast && lastId !== S.renderedLast ? lastId : null;
  S.renderedLast = lastId;
  let html = "", lastDay = null, lastSender = null;
  for (const m of msgs) {
    const d = toDate(m.createdAt) || new Date();
    if (!lastDay || !sameDay(lastDay, d)) {
      html += `<div class="day-chip">${dayLabel(d)}</div>`;
      lastDay = d; lastSender = null;
    }
    const mine = m.senderId === S.uid;
    const showSender = group && !mine && m.senderId !== lastSender;
    lastSender = m.senderId;
    html += `<div class="msg ${mine ? "mine" : "theirs"}${m.id === freshId ? " fresh" : ""}">
      ${showSender ? `<div class="sender">${esc(S.users.get(m.senderId)?.name || "…")}</div>` : ""}
      <div class="bubble">${bubbleContent(m, d)}</div>
    </div>`;
  }
  box.innerHTML = html;
  if (S.firstMsgLoad || S.stickBottom) box.scrollTop = box.scrollHeight;
  S.firstMsgLoad = false;
}

function bubbleContent(m, d) {
  const t = hhmm(d);
  if (m.type === "image" && safeImg(m.image)) {
    return `<img data-img src="${safeImg(m.image)}" alt="Foto" loading="lazy"><span class="media-time">${t}</span>`;
  }
  if (m.type === "video") {
    return `<div class="video-tile" data-video="${esc(m.id)}" data-chunks="${Number(m.chunks) || 0}" data-mime="${esc(m.mime || "video/mp4")}">
      <div class="play">${ic("play")}</div>
      <span class="vlabel">${ic("videocam")} Video · ${((m.size || 0) / 1048576).toFixed(1)} MB</span>
      <span class="media-time">${t}</span></div>`;
  }
  return `<div class="text">${esc(m.text)}</div><span class="t">${t}</span>`;
}

/* ============================ Senden ============================ */
async function writeMessage(cid, data, preview, msgRef = null) {
  const batch = writeBatch(db);
  const ref = msgRef || doc(collection(db, "chats", cid, "messages"));
  batch.set(ref, { ...data, senderId: S.uid, createdAt: serverTimestamp() });
  batch.update(doc(db, "chats", cid), {
    lastMessage: preview, lastSenderId: S.uid, lastMessageAt: serverTimestamp(),
    [`lastRead.${S.uid}`]: serverTimestamp(),
  });
  await batch.commit();
}

async function sendText() {
  const input = $("#msgInput");
  const text = input.value.trim();
  if (!text || !S.activeId) return;
  input.value = ""; input.style.height = "auto"; $("#sendBtn").disabled = true;
  S.stickBottom = true;
  try { await writeMessage(S.activeId, { type: "text", text: text.slice(0, 4000) }, text.slice(0, 120)); }
  catch (e) { toast("Senden fehlgeschlagen: " + (e.code || e.message), true); input.value = text; }
}

function setProgress(p) {
  const bar = $("#uploadBar");
  if (p == null) { bar.hidden = true; return; }
  bar.hidden = false;
  bar.firstElementChild.style.width = Math.round(p * 100) + "%";
}

async function sendImage(file) {
  if (!S.activeId) return;
  const cid = S.activeId;
  setProgress(0.2);
  try {
    const data = await compressImage(file);
    setProgress(0.6);
    S.stickBottom = true;
    await writeMessage(cid, { type: "image", image: data }, "📷 Foto");
  } catch (e) { toast("Foto konnte nicht gesendet werden: " + (e.code || e.message), true); }
  finally { setProgress(null); }
}

async function sendVideo(file) {
  if (!S.activeId) return;
  if (file.size > MAX_VIDEO_MB * 1048576) { toast(`Video ist zu groß (max. ${MAX_VIDEO_MB} MB).`, true); return; }
  const cid = S.activeId;
  const msgRef = doc(collection(db, "chats", cid, "messages"));
  const count = Math.ceil(file.size / CHUNK);
  setProgress(0);
  try {
    for (let i = 0; i < count; i++) {
      const b64 = await blobToBase64(file.slice(i * CHUNK, (i + 1) * CHUNK));
      await setDoc(doc(db, "chats", cid, "videos", msgRef.id, "chunks", String(i).padStart(4, "0")), { data: b64 });
      setProgress((i + 1) / count);
    }
    S.stickBottom = true;
    await writeMessage(cid, { type: "video", chunks: count, size: file.size, mime: file.type || "video/mp4" }, "🎬 Video", msgRef);
  } catch (e) { toast("Video konnte nicht gesendet werden: " + (e.code || e.message), true); }
  finally { setProgress(null); }
}

const videoCache = new Map();
async function playVideo(msgId, chunks, mime) {
  openViewer('<div class="spinner"></div>');
  try {
    let url = videoCache.get(msgId);
    if (!url) {
      const snap = await getDocs(collection(db, "chats", S.activeId, "videos", msgId, "chunks"));
      const parts = snap.docs.sort((a, b) => a.id.localeCompare(b.id)).map((d) => base64ToBytes(d.data().data));
      if (!parts.length || (chunks && parts.length < chunks)) throw new Error("Video unvollständig");
      url = URL.createObjectURL(new Blob(parts, { type: mime || "video/mp4" }));
      videoCache.set(msgId, url);
    }
    if (!$("#viewer").hidden) $("#viewerBody").innerHTML = `<video src="${url}" controls autoplay playsinline></video>`;
  } catch (e) {
    closeViewer();
    toast("Video konnte nicht geladen werden", true);
  }
}

function openAttachMenu() {
  openSheet(`
    <h2>Anhang senden</h2>
    <p class="muted" style="margin-top:0">Fotos werden automatisch verkleinert. Videos bis ${MAX_VIDEO_MB} MB.</p>
    <div class="attach-grid">
      <button id="pickImg"><div class="ic-box" style="background:rgba(91,124,255,.15);color:var(--primary)">${ic("image")}</div>Foto</button>
      <button id="pickVid"><div class="ic-box" style="background:rgba(60,200,216,.15);color:var(--accent)">${ic("movie")}</div>Video</button>
    </div>`);
  $("#pickImg").onclick = () => { closeSheet(); $("#imgInput").click(); };
  $("#pickVid").onclick = () => { closeSheet(); $("#vidInput").click(); };
}

/* ============================ Sheets ============================ */
function openSheet(html) {
  $("#sheetBody").innerHTML = html;
  $("#sheet").hidden = false;
}
function closeSheet() { $("#sheet").hidden = true; $("#sheetBody").innerHTML = ""; }
function openViewer(html) { $("#viewerBody").innerHTML = html; $("#viewer").hidden = false; }
function closeViewer() { $("#viewer").hidden = true; $("#viewerBody").innerHTML = ""; }

async function findUser(raw) {
  const id = normalizeId(raw);
  if (id.length !== 9) return { error: "Eine Nexa-ID hat 8 Zeichen, z. B. K7QF-29MX." };
  const s = await getDoc(doc(db, "publicIds", id));
  if (!s.exists()) return { error: "Keine Person mit dieser ID gefunden." };
  const uid = s.data().uid;
  if (uid === S.uid) return { error: "Das ist deine eigene ID." };
  const u = await getDoc(doc(db, "users", uid));
  if (!u.exists()) return { error: "Profil nicht gefunden." };
  return { user: { uid, ...u.data() } };
}

/** Sheet: Nutzer per ID suchen. onPick(user) wird mit dem Ergebnis aufgerufen. */
function openFindUser({ title, button, onPick }) {
  openSheet(`
    <h2>${esc(title)}</h2>
    <p class="muted" style="margin-top:0">Gib die Nexa-ID deines Kontakts ein.</p>
    <div class="inline-row">
      <input id="findInput" class="input id-input" placeholder="XXXX-XXXX" maxlength="9" autocomplete="off" autocapitalize="characters">
      <button id="findBtn" class="square-btn">${ic("search")}</button>
    </div>
    <div id="findResult"></div>`);
  const input = $("#findInput");
  setTimeout(() => input.focus(), 100);
  const search = async () => {
    const out = $("#findResult");
    out.innerHTML = '<div style="margin-top:16px" class="muted">Suche …</div>';
    try {
      const r = await findUser(input.value);
      if (r.error) { out.innerHTML = `<div class="error">${esc(r.error)}</div>`; return; }
      const u = r.user;
      out.innerHTML = `
        <div class="user-card">${avatarHtml(u.photo, u.name, "m")}
          <div><div class="title">${esc(u.name)}</div><div class="muted">${esc(u.publicId)}</div></div>
        </div>
        <button id="pickBtn" class="btn-primary">${esc(button)}</button>`;
      $("#pickBtn").onclick = () => onPick(u);
    } catch (e) { out.innerHTML = `<div class="error">Fehler: ${esc(e.code || e.message)}</div>`; }
  };
  $("#findBtn").onclick = search;
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") search(); });
}

function openNewMenu() {
  openSheet(`
    <button class="action-tile" id="newDirect"><div class="ic-box">${ic("userAdd")}</div>
      <div><b>Neuer Chat</b><span>Kontakt über seine Nexa-ID finden</span></div></button>
    <button class="action-tile" id="newGroup"><div class="ic-box">${ic("group")}</div>
      <div><b>Neue Gruppe</b><span>Mehrere Personen in einem Chat</span></div></button>`);
  $("#newDirect").onclick = () => openFindUser({
    title: "Neuer Chat", button: "Chat starten",
    onPick: async (u) => {
      try {
        const id = await openDirectChat(u.uid);
        closeSheet(); openChat(id);
      } catch (e) { toast("Fehler: " + (e.code || e.message), true); }
    },
  });
  $("#newGroup").onclick = openNewGroup;
}

async function openDirectChat(other) {
  const id = [S.uid, other].sort().join("_");
  const ref = doc(db, "chats", id);
  const s = await getDoc(ref);
  if (!s.exists()) {
    await setDoc(ref, {
      type: "direct", members: [S.uid, other], createdBy: S.uid, createdAt: serverTimestamp(),
      lastMessage: "", lastMessageAt: serverTimestamp(),
    });
  }
  return id;
}

function openNewGroup() {
  const members = [];
  let photo = null;
  openSheet(`
    <h2>Neue Gruppe</h2>
    <div class="center-col" style="margin:16px 0">
      <label style="cursor:pointer">
        <div id="grpAvatar" class="avatar size-l placeholder">${ic("camera")}</div>
        <input type="file" id="grpPhoto" accept="image/*" hidden>
      </label>
    </div>
    <label class="label">Gruppenname</label>
    <input id="grpName" class="input" maxlength="40" placeholder="z. B. Projektteam">
    <label class="label">Mitglieder per ID hinzufügen</label>
    <div class="inline-row">
      <input id="grpId" class="input id-input" placeholder="XXXX-XXXX" maxlength="9" autocomplete="off">
      <button id="grpAdd" class="square-btn">${ic("add")}</button>
    </div>
    <div id="grpErr"></div>
    <div id="grpMembers" style="margin-top:10px"></div>
    <button id="grpCreate" class="btn-primary">${ic("check")} Gruppe erstellen</button>`);

  const renderMembers = () => {
    $("#grpMembers").innerHTML = members.length
      ? members.map((m, i) => `<div class="member">${avatarHtml(m.photo, m.name, "s")}
          <div class="meta"><div>${esc(m.name)}</div><div class="sub">${esc(m.publicId)}</div></div>
          <button class="icon-btn" data-rm="${i}">${ic("close")}</button></div>`).join("")
      : '<p class="muted small">Du kannst Mitglieder auch später hinzufügen.</p>';
  };
  renderMembers();
  $("#grpMembers").onclick = (e) => {
    const b = e.target.closest("[data-rm]");
    if (b) { members.splice(Number(b.dataset.rm), 1); renderMembers(); }
  };
  $("#grpPhoto").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    photo = await compressImage(f, 320, 120000, true);
    const a = $("#grpAvatar");
    a.className = "avatar size-l has-img"; a.style.setProperty("--img", `url('${photo}')`); a.innerHTML = "";
  };
  const add = async () => {
    $("#grpErr").innerHTML = "";
    const r = await findUser($("#grpId").value).catch((e) => ({ error: e.message }));
    if (r.error) { $("#grpErr").innerHTML = `<div class="error">${esc(r.error)}</div>`; return; }
    if (!members.some((m) => m.uid === r.user.uid)) members.push(r.user);
    $("#grpId").value = "";
    renderMembers();
  };
  $("#grpAdd").onclick = add;
  $("#grpId").addEventListener("keydown", (e) => { if (e.key === "Enter") add(); });
  $("#grpCreate").onclick = async () => {
    const name = $("#grpName").value.trim();
    if (!name) { toast("Bitte gib der Gruppe einen Namen.", true); return; }
    const btn = $("#grpCreate"); btn.disabled = true;
    try {
      const ref = doc(collection(db, "chats"));
      await setDoc(ref, {
        type: "group", name, photo, members: [S.uid, ...members.map((m) => m.uid)],
        createdBy: S.uid, createdAt: serverTimestamp(),
        lastMessage: "Gruppe erstellt", lastSenderId: S.uid, lastMessageAt: serverTimestamp(),
      });
      closeSheet(); openChat(ref.id);
    } catch (e) { toast("Fehler: " + (e.code || e.message), true); btn.disabled = false; }
  };
}

function openGroupInfo() {
  const c = S.activeChat;
  if (!c || c.type !== "group") return;
  const membersHtml = c.members.map((uid) => {
    const u = S.users.get(uid);
    return `<div class="member">${avatarHtml(u?.photo, u?.name, "s", { online: !!u?.online })}
      <div class="meta"><div>${esc(u?.name || "…")}${uid === S.uid ? " (Du)" : ""}</div><div class="sub">${esc(u?.publicId || "")}</div></div>
      ${uid === c.createdBy ? '<span class="badge">Admin</span>' : ""}</div>`;
  }).join("");
  openSheet(`
    <div class="center-col">
      <label style="cursor:pointer">${avatarHtml(c.photo, c.name, "l", { group: true })}
        <input type="file" id="giPhoto" accept="image/*" hidden></label>
      <button class="name-edit" id="giRename">${esc(c.name || "Gruppe")} ${ic("edit")}</button>
      <div class="muted">${c.members.length} Mitglieder</div>
    </div>
    <div class="row" style="margin-top:22px">
      <span class="label" style="margin:0;flex:1">Mitglieder</span>
      <button class="btn-ghost" id="giAdd">${ic("userAdd")} Hinzufügen</button>
    </div>
    ${membersHtml}
    <button class="btn-danger" id="giLeave">${ic("logout")} Gruppe verlassen</button>`);
  $("#giAdd").onclick = () => openFindUser({
    title: "Mitglied hinzufügen", button: "Hinzufügen",
    onPick: async (u) => {
      await updateDoc(doc(db, "chats", c.id), { members: arrayUnion(u.uid) });
      toast(`${u.name} hinzugefügt`); closeSheet();
    },
  });
  $("#giRename").onclick = async () => {
    const name = prompt("Neuer Gruppenname", c.name || "");
    if (name && name.trim()) { await updateDoc(doc(db, "chats", c.id), { name: name.trim().slice(0, 40) }); closeSheet(); }
  };
  $("#giPhoto").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const photo = await compressImage(f, 320, 120000, true);
    await updateDoc(doc(db, "chats", c.id), { photo }); closeSheet();
  };
  $("#giLeave").onclick = async () => {
    if (!confirm("Gruppe wirklich verlassen?")) return;
    await updateDoc(doc(db, "chats", c.id), { members: arrayRemove(S.uid) });
    closeSheet(); history.back();
  };
}

function openProfile() {
  const me = S.me;
  if (!me) return;
  openSheet(`
    <div class="center-col">
      <label style="cursor:pointer;position:relative">
        <div class="avatar-ring">${avatarHtml(me.photo, me.name, "xl")}</div>
        <span class="cam-badge">${ic("camera")}</span>
        <input type="file" id="pfPhoto" accept="image/*" hidden>
      </label>
      <button class="name-edit" id="pfName">${esc(me.name)} ${ic("edit")}</button>
      <span class="label" style="margin:24px 0 10px">Deine Nexa-ID</span>
      ${idBadge(me.publicId, true)}
      <p class="muted small" style="margin-top:12px">Andere finden dich ausschließlich über diese ID. Tippen zum Kopieren.</p>
    </div>
    <button class="setting" id="pfPip">
      <div class="ic-box" style="color:var(--accent)">${ic("pip")}</div>
      <div class="txt"><b>Bild-in-Bild erlauben</b><span>${pipSupported() ? "Videoanrufe laufen in einem kleinen Fenster weiter, wenn du die App verlässt." : "Dieser Browser unterstützt Bild-in-Bild leider nicht."}</span></div>
      <div class="switch ${pipAllowed() ? "on" : ""}"></div>
    </button>
    <div class="info-box">${ic("info")}<div>Dein Konto ist an dieses Gerät und diesen Browser gebunden. Wenn du die Browserdaten löschst, geht der Zugang verloren.</div></div>
    <button class="btn-danger" id="pfDelete">${ic("trash")} Konto endgültig löschen</button>`);
  $("#pfDelete").onclick = openDeleteAccount;
  $("#pfPip").onclick = () => {
    if (!pipSupported()) { toast("Bild-in-Bild wird von diesem Browser nicht unterstützt", true); return; }
    setPipAllowed(!pipAllowed());
    try { NATIVE?.setPipAllowed(pipAllowed()); } catch {}
    $("#pfPip .switch").classList.toggle("on", pipAllowed());
    toast(pipAllowed() ? "Bild-in-Bild erlaubt" : "Bild-in-Bild ausgeschaltet");
    updateCallButtons();
  };
  $("#pfPhoto").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const photo = await compressImage(f, 320, 120000, true);
      await updateDoc(doc(db, "users", S.uid), { photo });
      closeSheet(); toast("Profilbild aktualisiert");
    } catch (er) { toast("Fehler beim Speichern", true); }
  };
  $("#pfName").onclick = async () => {
    const name = prompt("Dein Name", me.name);
    if (name && name.trim().length >= 2) {
      await updateDoc(doc(db, "users", S.uid), { name: name.trim().slice(0, 32) });
      closeSheet(); toast("Name gespeichert");
    }
  };
}

/* ============================ Konto löschen ============================ */
function openDeleteAccount() {
  openSheet(`
    <div class="center-col">
      <div class="empty-icon" style="background:rgba(255,84,112,.14);color:var(--danger)">${ic("trash")}</div>
      <h2>Konto endgültig löschen?</h2>
    </div>
    <p class="muted">Das wird gelöscht und kann nicht rückgängig gemacht werden:</p>
    <ul class="del-list">
      <li>dein Profil mit Name und Profilbild</li>
      <li>deine Nexa-ID <b>${esc(S.me?.publicId || "")}</b></li>
      <li>alle Nachrichten, Fotos und Videos, die du gesendet hast</li>
      <li>deine Mitgliedschaft in allen Chats und Gruppen</li>
    </ul>
    <p class="muted small">Nachrichten, die andere dir geschickt haben, bleiben bei ihnen sichtbar.</p>
    <label class="label" for="delConfirm">Zum Bestätigen LÖSCHEN eintippen</label>
    <input id="delConfirm" class="input" autocomplete="off" autocapitalize="characters" placeholder="LÖSCHEN">
    <div id="delStatus" class="muted small" style="margin-top:12px"></div>
    <button id="delGo" class="btn-primary danger" disabled>${ic("trash")} Endgültig löschen</button>
    <button class="btn-ghost" data-close style="width:100%;justify-content:center;margin-top:10px">Abbrechen</button>`);
  const input = $("#delConfirm"), go = $("#delGo");
  input.addEventListener("input", () => {
    go.disabled = input.value.trim().toUpperCase().replace("OE", "Ö") !== "LÖSCHEN";
  });
  go.onclick = async () => {
    go.disabled = true; input.disabled = true;
    try {
      await deleteAccount((t) => { $("#delStatus").textContent = t; });
    } catch (e) {
      console.error(e);
      $("#delStatus").innerHTML = `<span class="error">Löschen fehlgeschlagen: ${esc(e.code || e.message)}. Bitte erneut versuchen.</span>`;
      go.disabled = false; input.disabled = false;
    }
  };
}

async function deleteAccount(status) {
  const uid = S.uid;
  if (!uid) return;
  if (C.active) await hangUp();
  const chats = [...S.chats];

  // 1. Eigene Nachrichten (inkl. Video-Teile) in allen Chats löschen
  let i = 0;
  for (const c of chats) {
    i++;
    status(`Lösche deine Nachrichten … (${i}/${chats.length})`);
    const mine = await getDocs(query(collection(db, "chats", c.id, "messages"), where("senderId", "==", uid)));
    for (const m of mine.docs) {
      if (m.data().type === "video") {
        const parts = await getDocs(collection(db, "chats", c.id, "videos", m.id, "chunks"));
        await Promise.all(parts.docs.map((p) => deleteDoc(p.ref)));
      }
    }
    for (let k = 0; k < mine.docs.length; k += 400) {
      const batch = writeBatch(db);
      mine.docs.slice(k, k + 400).forEach((m) => batch.delete(m.ref));
      await batch.commit();
    }
  }

  // 2. Aus allen Chats und Gruppen austreten
  status("Verlasse Chats und Gruppen …");
  S.unsubChat?.(); S.unsubMsgs?.();
  for (const c of chats) {
    const update = { members: arrayRemove(uid) };
    if (c.lastSenderId === uid) Object.assign(update, { lastMessage: "Konto gelöscht", lastSenderId: null });
    await updateDoc(doc(db, "chats", c.id), update).catch(() => {});
  }

  // 3. ID und Profil löschen
  status("Lösche Profil und Nexa-ID …");
  if (S.me?.publicId) await deleteDoc(doc(db, "publicIds", S.me.publicId)).catch(() => {});
  S.userSubs.forEach((unsub) => unsub());
  S.userSubs.clear();
  await deleteDoc(doc(db, "users", uid));

  // 4. Anmeldung entfernen und lokale Daten leeren
  status("Melde ab …");
  if (auth.currentUser) await deleteUser(auth.currentUser).catch(() => auth.signOut());
  try { localStorage.clear(); sessionStorage.clear(); } catch {}
  try { NATIVE?.accountDeleted(); } catch {}
  try { (await caches.keys()).forEach((k) => caches.delete(k)); } catch {}
  status("Fertig. Dein Konto wurde gelöscht.");
  setTimeout(() => location.reload(), 1200);
}

/* ============================ Anrufe (WebRTC) ============================ */
const C = {};
function resetCall() {
  Object.assign(C, {
    active: false, pc: null, local: null, ref: null, unsubs: [], pending: [], remoteSet: false,
    video: false, muted: false, camOff: false, facing: "user", status: "", timer: null,
    started: 0, ringTimeout: null, peer: null, ended: false,
  });
}
resetCall();

function bindCall() {
  $("#hangupBtn").onclick = hangUp;
  $("#muteBtn").onclick = () => {
    C.muted = !C.muted;
    C.local?.getAudioTracks().forEach((t) => (t.enabled = !C.muted));
    updateCallButtons();
  };
  $("#camBtn").onclick = () => {
    C.camOff = !C.camOff;
    C.local?.getVideoTracks().forEach((t) => (t.enabled = !C.camOff));
    updateCallButtons();
  };
  $("#flipBtn").onclick = flipCamera;
  $("#pipBtn").onclick = togglePip;
  // Automatisch Bild-in-Bild, wenn die App während eines Videoanrufs verlassen wird
  document.addEventListener("visibilitychange", () => {
    if (!NATIVE && document.visibilityState === "hidden" && C.active && C.video && pipAllowed()) enterPip(true);
  });
  // Android-App: echtes Bild-in-Bild-Fenster -> nur das Video zeigen
  window.addEventListener("nexa-native-pip", (e) => $("#call").classList.toggle("native-pip", !!e.detail));
  ["#remoteVideo", "#localVideo"].forEach((s) => {
    $(s).addEventListener("enterpictureinpicture", () => $("#call").classList.add("in-pip"));
    $(s).addEventListener("leavepictureinpicture", () => { $("#call").classList.remove("in-pip"); updateCallButtons(); });
  });
  $("#acceptBtn").onclick = acceptIncoming;
  $("#declineBtn").onclick = declineIncoming;
}

function updateCallButtons() {
  const m = $("#muteBtn"); m.classList.toggle("on", C.muted); m.innerHTML = ic(C.muted ? "micOff" : "mic");
  const c = $("#camBtn"); c.classList.toggle("on", C.camOff); c.innerHTML = ic(C.camOff ? "videoOff" : "videocam");
  c.hidden = !C.video; $("#flipBtn").hidden = !C.video;
  const p = $("#pipBtn");
  p.hidden = !C.video || !pipSupported() || !pipAllowed();
  p.classList.toggle("on", !!document.pictureInPictureElement);
  $("#call").classList.toggle("cam-off", C.camOff);
}

function showCallUI(peer) {
  try { NATIVE?.setCall(true, !!C.video, pipAllowed()); } catch {}
  const el = $("#call");
  el.hidden = false;
  el.className = "call" + (C.video ? " video-call" : "");
  $("#callAvatar").innerHTML = avatarHtml(peer?.photo, peer?.name, "xxl");
  $("#callAvatar").classList.remove("calm");
  $("#callName").textContent = peer?.name || "";
  paintIcons(el);
  updateCallButtons();
}
function setCallStatus(st) {
  C.status = st;
  const label = C.video ? "Videoanruf" : "Sprachanruf";
  const txt = { ringing: "Klingelt …", connecting: "Verbinde …", connected: "00:00" }[st] || st;
  $("#callStatus").textContent = `${label} · ${txt}`;
  if (st === "connected" && !C.timer) {
    C.started = Date.now();
    clearTimeout(C.ringTimeout);
    $("#callAvatar").classList.add("calm");
    C.timer = setInterval(() => {
      const s = Math.floor((Date.now() - C.started) / 1000);
      const h = Math.floor(s / 3600);
      const t = `${h ? h + ":" : ""}${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
      $("#callStatus").textContent = `${label} · ${t}`;
    }, 1000);
  }
}

async function openMedia() {
  C.local = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true },
    video: C.video ? { facingMode: C.facing, width: { ideal: 1280 }, height: { ideal: 720 } } : false,
  });
  $("#localVideo").srcObject = C.local;
  setAutoPipHandler(C.video);
}

/* ---------- Bild-in-Bild ---------- */
const NATIVE = typeof window.NexaAndroid !== "undefined" ? window.NexaAndroid : null;
function pipSupported() {
  if (NATIVE) { try { return !!NATIVE.pipSupported(); } catch { return false; } }
  return !!document.pictureInPictureEnabled && typeof HTMLVideoElement.prototype.requestPictureInPicture === "function";
}
function pipAllowed() {
  try { return localStorage.getItem("nexa-pip") !== "off"; } catch { return true; }
}
function setPipAllowed(on) {
  try { localStorage.setItem("nexa-pip", on ? "on" : "off"); } catch {}
}
function pipTarget() {
  const rv = $("#remoteVideo");
  if (rv.srcObject && $("#call").classList.contains("has-video") && rv.readyState >= 1) return rv;
  const lv = $("#localVideo");
  return lv.srcObject ? lv : null;
}
async function enterPip(silent = false) {
  if (NATIVE) { if (pipAllowed() && C.active && C.video) NATIVE.enterPip(); return; }
  if (!pipSupported() || !pipAllowed() || document.pictureInPictureElement) return;
  const v = pipTarget();
  if (!v) { if (!silent) toast("Bild-in-Bild ist verfügbar, sobald Video läuft"); return; }
  try {
    await v.requestPictureInPicture();
    updateCallButtons();
  } catch (e) {
    if (!silent) toast("Bild-in-Bild konnte nicht gestartet werden", true);
  }
}
async function exitPip() {
  if (document.pictureInPictureElement) await document.exitPictureInPicture().catch(() => {});
}
function togglePip() {
  if (document.pictureInPictureElement) exitPip().then(updateCallButtons);
  else enterPip();
}
/** Chrome/Android: automatische Bild-in-Bild-Anfrage für Videoanrufe. */
function setAutoPipHandler(on) {
  if (!("mediaSession" in navigator)) return;
  try {
    navigator.mediaSession.setActionHandler("enterpictureinpicture", on && pipAllowed() ? () => enterPip(true) : null);
  } catch {}
}

function makePeer(myCandidates) {
  const pc = new RTCPeerConnection(ICE);
  C.local.getTracks().forEach((t) => pc.addTrack(t, C.local));
  pc.ontrack = (e) => {
    const rv = $("#remoteVideo");
    if (e.streams[0] && rv.srcObject !== e.streams[0]) rv.srcObject = e.streams[0];
    rv.play?.().catch(() => {});
    if (e.track.kind === "video") $("#call").classList.add("has-video");
  };
  pc.onicecandidate = (e) => {
    if (e.candidate && C.ref) addDoc(collection(C.ref, myCandidates), e.candidate.toJSON()).catch(() => {});
  };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === "connected") setCallStatus("connected");
    if (pc.connectionState === "failed") finishCall("Verbindung fehlgeschlagen");
  };
  return pc;
}

async function addRemoteCandidate(data) {
  if (C.remoteSet) await C.pc?.addIceCandidate(new RTCIceCandidate(data)).catch(() => {});
  else C.pending.push(data);
}
async function flushCandidates() {
  C.remoteSet = true;
  for (const d of C.pending) await C.pc?.addIceCandidate(new RTCIceCandidate(d)).catch(() => {});
  C.pending = [];
}
function listenCandidates(col) {
  C.unsubs.push(onSnapshot(collection(C.ref, col), (snap) => {
    snap.docChanges().forEach((ch) => { if (ch.type === "added") addRemoteCandidate(ch.doc.data()); });
  }));
}
function listenCallDoc() {
  C.unsubs.push(onSnapshot(C.ref, async (s) => {
    const d = s.data();
    if (!d) return;
    if (["ended", "declined", "missed"].includes(d.status)) {
      finishCall(d.status === "declined" ? "Abgelehnt" : d.status === "missed" ? "Keine Antwort" : "Anruf beendet");
      return;
    }
    if (d.answer && !C.remoteSet && C.pc) {
      await C.pc.setRemoteDescription(new RTCSessionDescription(d.answer));
      await flushCandidates();
      if (C.status === "ringing") setCallStatus("connecting");
    }
  }));
}

async function startCall(video) {
  const chat = S.activeChat;
  if (!chat || chat.type === "group" || C.active) return;
  const peerUid = otherMember(chat);
  resetCall();
  Object.assign(C, { active: true, video, peer: peerUid });
  showCallUI(S.users.get(peerUid));
  setCallStatus("ringing");
  try {
    await openMedia();
  } catch (e) {
    toast("Kein Zugriff auf Mikrofon/Kamera. Bitte im Browser erlauben.", true);
    finishCall("Abgebrochen", 0);
    return;
  }
  try {
    C.ref = doc(collection(db, "calls"));
    C.pc = makePeer("callerCandidates");
    const offer = await C.pc.createOffer();
    await setDoc(C.ref, {
      callerId: S.uid, calleeId: peerUid, chatId: chat.id, video, status: "ringing",
      offer: { type: offer.type, sdp: offer.sdp }, createdAt: serverTimestamp(),
    });
    await C.pc.setLocalDescription(offer);
    listenCallDoc();
    listenCandidates("calleeCandidates");
    C.ringTimeout = setTimeout(() => {
      if (C.status === "ringing") { updateDoc(C.ref, { status: "missed" }).catch(() => {}); finishCall("Keine Antwort"); }
    }, 45000);
  } catch (e) {
    console.error(e);
    toast("Anruf fehlgeschlagen: " + (e.code || e.message), true);
    finishCall("Fehler", 0);
  }
}

async function hangUp() {
  if (C.ref) updateDoc(C.ref, { status: "ended" }).catch(() => {});
  finishCall("Anruf beendet");
}

function finishCall(msg, delay = 1000) {
  if (C.ended) return;
  C.ended = true;
  clearInterval(C.timer); clearTimeout(C.ringTimeout);
  C.unsubs.forEach((u) => u());
  C.local?.getTracks().forEach((t) => t.stop());
  try { C.pc?.close(); } catch {}
  exitPip();
  setAutoPipHandler(false);
  try { NATIVE?.setCall(false, false, pipAllowed()); } catch {}
  $("#callStatus").textContent = msg;
  setTimeout(() => {
    $("#call").hidden = true;
    $("#remoteVideo").srcObject = null;
    $("#localVideo").srcObject = null;
    C.active = false;
  }, delay);
}

async function flipCamera() {
  if (!C.video || !C.local) return;
  try {
    C.facing = C.facing === "user" ? "environment" : "user";
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: C.facing } });
    const newTrack = s.getVideoTracks()[0];
    const sender = C.pc?.getSenders().find((x) => x.track?.kind === "video");
    await sender?.replaceTrack(newTrack);
    C.local.getVideoTracks().forEach((t) => { t.stop(); C.local.removeTrack(t); });
    C.local.addTrack(newTrack);
    $("#localVideo").srcObject = C.local;
    $("#localVideo").style.transform = C.facing === "user" ? "scaleX(-1)" : "none";
  } catch { toast("Kamera konnte nicht gewechselt werden", true); }
}

/* ---------- Eingehende Anrufe ---------- */
let incoming = null;
let ring = null;
const handledCalls = new Set();

function listenIncomingCalls() {
  const q = query(collection(db, "calls"), where("calleeId", "==", S.uid), where("status", "==", "ringing"));
  onSnapshot(q, (snap) => {
    snap.docChanges().forEach(async (ch) => {
      if (ch.type !== "added" || handledCalls.has(ch.doc.id)) return;
      const d = ch.doc.data();
      const created = toDate(d.createdAt);
      if (created && Date.now() - created.getTime() > 50000) return;
      handledCalls.add(ch.doc.id);
      if (C.active || incoming) { updateDoc(ch.doc.ref, { status: "declined" }).catch(() => {}); return; }
      showIncoming(ch.doc.id, d);
    });
  });
}

async function showIncoming(id, data) {
  let caller = S.users.get(data.callerId);
  if (!caller) {
    const s = await getDoc(doc(db, "users", data.callerId));
    caller = s.exists() ? { uid: data.callerId, ...s.data() } : { name: "Unbekannt" };
  }
  incoming = { id, data, caller };
  $("#inAvatar").innerHTML = avatarHtml(caller.photo, caller.name, "xxl");
  $("#inName").textContent = caller.name;
  $("#inType").textContent = data.video ? "Eingehender Videoanruf" : "Eingehender Sprachanruf";
  $("#incoming").hidden = false;
  paintIcons($("#incoming"));
  startRing();
  incoming.unsub = onSnapshot(doc(db, "calls", id), (s) => {
    if (s.data()?.status !== "ringing" && incoming?.id === id && !incoming.accepting) hideIncoming();
  });
  if (document.visibilityState !== "visible" && "Notification" in window && Notification.permission === "granted") {
    try { new Notification("Nexa", { body: `${caller.name} ruft an`, icon: "icon-192.png" }); } catch {}
  }
}
function hideIncoming() {
  stopRing();
  incoming?.unsub?.();
  incoming = null;
  $("#incoming").hidden = true;
}
async function declineIncoming() {
  if (!incoming) return;
  updateDoc(doc(db, "calls", incoming.id), { status: "declined" }).catch(() => {});
  hideIncoming();
}
async function acceptIncoming() {
  if (!incoming) return;
  const { id, data, caller } = incoming;
  incoming.accepting = true;
  hideIncoming();
  resetCall();
  Object.assign(C, { active: true, video: !!data.video, peer: data.callerId });
  C.ref = doc(db, "calls", id);
  showCallUI(caller);
  setCallStatus("connecting");
  try {
    await openMedia();
  } catch {
    toast("Kein Zugriff auf Mikrofon/Kamera.", true);
    updateDoc(C.ref, { status: "declined" }).catch(() => {});
    finishCall("Abgebrochen", 0);
    return;
  }
  try {
    C.pc = makePeer("calleeCandidates");
    await C.pc.setRemoteDescription(new RTCSessionDescription(data.offer));
    await flushCandidates();
    const answer = await C.pc.createAnswer();
    await C.pc.setLocalDescription(answer);
    await updateDoc(C.ref, { answer: { type: answer.type, sdp: answer.sdp }, status: "accepted" });
    listenCallDoc();
    listenCandidates("callerCandidates");
  } catch (e) {
    console.error(e);
    hangUp();
  }
}

/* ---------- Klingelton (ohne Audiodatei) ---------- */
function startRing() {
  stopRing();
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const beep = () => {
      [0, 0.35].forEach((off) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sine"; o.frequency.value = 880;
        g.gain.setValueAtTime(0.0001, ctx.currentTime + off);
        g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + off + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + off + 0.3);
        o.connect(g).connect(ctx.destination);
        o.start(ctx.currentTime + off); o.stop(ctx.currentTime + off + 0.32);
      });
      navigator.vibrate?.([300, 150, 300]);
    };
    beep();
    ring = { ctx, iv: setInterval(beep, 2000) };
  } catch {}
}
function stopRing() {
  if (!ring) return;
  clearInterval(ring.iv);
  ring.ctx.close().catch(() => {});
  ring = null;
  navigator.vibrate?.(0);
}

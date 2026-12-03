// =====================================================================
//  Nexa 2.0 – Messenger ohne Telefonnummer/E-Mail
//  Firebase: Anmeldung (anonym oder ID + Passwort) + Firestore.
//  Medien werden komprimiert/zerteilt in Firestore gespeichert (kein
//  kostenpflichtiges Firebase Storage nötig). Anrufe: WebRTC.
// =====================================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";
import {
  getAuth, signInAnonymously, onAuthStateChanged, deleteUser, signInWithEmailAndPassword,
  EmailAuthProvider, linkWithCredential, reauthenticateWithCredential, updatePassword, signOut,
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";
import {
  getFirestore, doc, getDoc, getDocs, setDoc, updateDoc, addDoc, deleteDoc, collection, query, where,
  orderBy, limit, onSnapshot, serverTimestamp, runTransaction, arrayUnion, arrayRemove, writeBatch,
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
const VERSION = "2.0";
const ID_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ID_MAIL_DOMAIN = "nexa-id.app"; // interne Login-Adresse: k7qf29mx@nexa-id.app
const MAX_VIDEO_MB = 20;
const MAX_VOICE_SEC = 300;
const CHUNK = 600 * 1024; // Rohbytes pro Firestore-Dokument (Base64 < 1 MB)
const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];
const NATIVE = typeof window.NexaAndroid !== "undefined" ? window.NexaAndroid : null; // Android-App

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
  pause: "M6 19h4V5H6v14zm8-14v14h4V5h-4z",
  camera: "M12 15.2a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4zM9 2L7.17 4H4a2 2 0 00-2 2v12a2 2 0 002 2h16a2 2 0 002-2V6a2 2 0 00-2-2h-3.17L15 2H9z",
  check: "M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z",
  doneAll: "M18 7l-1.41-1.41-6.34 6.34 1.41 1.41L18 7zm4.24-1.41L11.66 16.17 7.48 12l-1.41 1.41L11.66 19l12-12-1.42-1.41zM.41 13.41L6 19l1.41-1.41L1.83 12 .41 13.41z",
  clock: "M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z",
  pip: "M19 11h-8v6h8v-6zm4 8V4.98C23 3.88 22.1 3 21 3H3c-1.1 0-2 .88-2 1.98V19c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2zm-2 .02H3V4.97h18v14.05z",
  download: "M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z",
  trash: "M6 19a2 2 0 002 2h8a2 2 0 002-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z",
  reply: "M10 9V5l-7 7 7 7v-4.1c5 0 8.5 1.6 11 5.1-1-5-4-10-11-11z",
  more: "M12 8a2 2 0 100-4 2 2 0 000 4zm0 2a2 2 0 100 4 2 2 0 000-4zm0 6a2 2 0 100 4 2 2 0 000-4z",
  block: "M12 2a10 10 0 100 20 10 10 0 000-20zM4 12c0-4.42 3.58-8 8-8 1.85 0 3.55.63 4.9 1.69L5.69 16.9A7.902 7.902 0 014 12zm8 8c-1.85 0-3.55-.63-4.9-1.69L18.31 7.1A7.902 7.902 0 0120 12c0 4.42-3.58 8-8 8z",
  bell: "M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z",
  bellOff: "M20 18.69L7.84 6.14 5.27 3.49 4 4.76l2.8 2.8v.01c-.52.99-.8 2.16-.8 3.42v5l-2 2v1h13.73l2 2L21 19.72l-1-1.03zM12 22c1.11 0 2-.89 2-2h-4c0 1.11.89 2 2 2zm6-7.32V11c0-3.08-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68c-.15.03-.29.08-.42.12-.1.03-.2.07-.3.11h-.01c-.01 0-.01 0-.02.01-.23.09-.46.2-.68.31 0 0-.01 0-.01.01L18 14.68z",
  lock: "M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z",
  key: "M12.65 10A5.99 5.99 0 007 6c-3.31 0-6 2.69-6 6s2.69 6 6 6a5.99 5.99 0 005.65-4H17v4h4v-4h2v-4H12.65zM7 14c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2z",
  settings: "M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 00.12-.61l-1.92-3.32a.488.488 0 00-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 00-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 00-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z",
  callOut: "M9 5v2h6.59L4 18.59 5.41 20 17 8.41V15h2V5z",
  callIn: "M20 5.41L18.59 4 7 15.59V9H5v10h10v-2H8.41z",
  callMissed: "M19.59 7L12 14.59 6.41 9H11V7H3v8h2v-4.59l7 7 9-9z",
  share: "M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11A2.99 2.99 0 0021 5a3 3 0 10-5.91.7L8.04 9.81A2.99 2.99 0 003 12a3 3 0 005.04 2.19l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z",
  chevron: "M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z",
  backspace: "M22 3H7c-.69 0-1.23.35-1.59.88L0 12l5.41 8.11c.36.53.9.89 1.59.89h15c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-3 12.59L17.59 17 14 13.41 10.41 17 9 15.59 12.59 12 9 8.41 10.41 7 14 10.59 17.59 7 19 8.41 15.41 12 19 15.59z",
  smile: "M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm3.5-9c.83 0 1.5-.67 1.5-1.5S16.33 8 15.5 8 14 8.67 14 9.5s.67 1.5 1.5 1.5zm-7 0c.83 0 1.5-.67 1.5-1.5S9.33 8 8.5 8 7 8.67 7 9.5 7.67 11 8.5 11zm3.5 6.5c2.33 0 4.31-1.46 5.11-3.5H6.89c.8 2.04 2.78 3.5 5.11 3.5z",
};
const ic = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n] || ""}"/></svg>`;
function paintIcons(root = document) {
  root.querySelectorAll("[data-icon]").forEach((el) => { el.innerHTML = ic(el.dataset.icon); });
}

/* ============================ Hilfsfunktionen ============================ */
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safeImg = (u) => (typeof u === "string" && u.startsWith("data:image/") ? u : "");
const toDate = (t) => (t && typeof t.toDate === "function" ? t.toDate() : null);
const ms = (t) => toDate(t)?.getTime() || 0;
const pad = (n) => String(n).padStart(2, "0");
const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const sameDay = (a, b) => a.toDateString() === b.toDateString();
const fmtDur = (s) => { s = Math.max(0, Math.round(s || 0)); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };

function chatTime(d) {
  if (!d) return "";
  const now = new Date();
  if (sameDay(d, now)) return hhmm(d);
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (sameDay(d, y)) return "Gestern";
  if ((now - d) / 86400000 < 7) return ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][d.getDay()];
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
  if (u.deleted) return "Konto gelöscht";
  if (u.online) return "online";
  const d = toDate(u.lastSeen);
  if (!d) return "offline";
  return `zuletzt ${sameDay(d, new Date()) ? "heute" : chatTime(d)} um ${hhmm(d)}`;
}
function initials(name) {
  const p = String(name || "").trim().split(/\s+/).filter(Boolean);
  return p.length ? p.slice(0, 2).map((x) => x[0].toUpperCase()).join("") : "?";
}
function avatarHtml(photo, name, size = "m", { online = false, group = false, gone = false } = {}) {
  const img = gone ? "" : safeImg(photo);
  const inner = img ? "" : gone ? ic("person") : group ? ic("group") : esc(initials(name));
  return `<span class="avatar size-${size} ${img ? "has-img" : ""} ${gone ? "gone" : ""}" ${img ? `style="--img:url('${img}')"` : ""}>${inner}${online ? '<span class="dot"></span>' : ""}</span>`;
}
const idBadge = (id, large = false) => `<span class="id-badge ${large ? "large" : ""}" data-copy="${esc(id)}"><b>${esc(id)}</b>${ic("copy")}</span>`;

let toastTimer;
function toast(msg, err = false) {
  const t = $("#toast");
  t.textContent = msg;
  t.className = "toast show" + (err ? " err" : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.className = "toast"), 3000);
}
function showView(id) { document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === id)); }
function normalizeId(s) {
  const c = String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
}
const idEmail = (id) => `${normalizeId(id).replace("-", "").toLowerCase()}@${ID_MAIL_DOMAIN}`;
function genId() {
  const a = new Uint32Array(8);
  crypto.getRandomValues(a);
  const s = [...a].map((n) => ID_ALPHABET[n % ID_ALPHABET.length]).join("");
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}
async function sha256(text) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
const randomSalt = () => [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, "0")).join("");

// Lokale Einstellungen (pro Gerät)
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};
const prefs = () => ({ notify: true, sound: true, pip: true, ...LS.get("nexa-prefs", {}) });
const setPref = (k, v) => LS.set("nexa-prefs", { ...prefs(), [k]: v });
const mutedSet = () => new Set(LS.get("nexa-muted", []));
const isMuted = (chatId) => mutedSet().has(chatId);
function toggleMute(chatId) {
  const s = mutedSet();
  s.has(chatId) ? s.delete(chatId) : s.add(chatId);
  LS.set("nexa-muted", [...s]);
  return s.has(chatId);
}
const hiddenMsgs = () => new Set(LS.get("nexa-hidden", []));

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
const compressAvatar = (f) => compressImage(f, 320, 120000, true);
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
function errText(e) {
  const map = {
    "auth/invalid-credential": "ID oder Passwort ist falsch.",
    "auth/wrong-password": "Passwort ist falsch.",
    "auth/user-not-found": "Zu dieser ID gibt es kein Passwort-Konto.",
    "auth/too-many-requests": "Zu viele Versuche. Bitte kurz warten.",
    "auth/operation-not-allowed": "In Firebase ist „E-Mail/Passwort“ noch nicht aktiviert (Authentication → Anmeldemethode).",
    "auth/admin-restricted-operation": "In Firebase ist die anonyme Anmeldung nicht aktiviert (Authentication → Anmeldemethode).",
    "auth/weak-password": "Das Passwort ist zu schwach (mindestens 8 Zeichen).",
    "auth/requires-recent-login": "Bitte bestätige zuerst dein aktuelles Passwort.",
    "auth/network-request-failed": "Keine Internetverbindung.",
    "permission-denied": "Keine Berechtigung – sind die neuen Firestore-Regeln veröffentlicht?",
  };
  return map[e?.code] || e?.message || String(e);
}

/* ============================ Zustand ============================ */
const S = {
  uid: null, me: null, started: false, creating: false, startedAt: Date.now(),
  tab: "chats", chats: [], activeId: null, activeChat: null, msgs: [],
  unsubChat: null, unsubMsgs: null, users: new Map(), userSubs: new Map(),
  firstMsgLoad: true, stickBottom: true, renderedLast: null, lastMsgId: null,
  reply: null, edit: null, callLog: { in: [], out: [] }, pendingOpen: null,
};
let app, auth, db;

/* ============================ Start ============================ */
// init() wird ganz am Ende der Datei aufgerufen, wenn alle Funktionen bereitstehen.
function init() {
  paintIcons();
  // Chat aus einer Benachrichtigung öffnen (Web: ?chat=…, Android: nexaOpenChat)
  const startChatParam = new URLSearchParams(location.search).get("chat");
  if (startChatParam) { S.pendingOpen = startChatParam; history.replaceState(null, "", location.pathname); }
  window.nexaOpenChat = (id) => openChatWhenReady(id);
  if ("serviceWorker" in navigator && !NATIVE) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
    navigator.serviceWorker.addEventListener("message", (e) => {
      if (e.data?.type === "open-chat") openChatWhenReady(e.data.chatId);
    });
  }
  if (!CFG || !CFG.apiKey || String(CFG.apiKey).includes("HIER")) {
    startError("In der Datei <b>config.js</b> fehlen noch deine Firebase-Daten. Öffne config.js auf GitHub und füge deinen Block <code>const firebaseConfig = {…};</code> ein.");
    return;
  }
  if (!$("#tabChats") || !$("#onbLogin")) {
    startError("Die Datei <b>index.html</b> ist noch die alte Version. Bitte die neue index.html auf GitHub hochladen und die Seite nach 2 Minuten neu laden.");
    return;
  }
  try {
    app = initializeApp(CFG);
    auth = getAuth(app);
    db = getFirestore(app);
    boot();
  } catch (e) {
    console.error(e);
    startError("Nexa konnte nicht starten: " + esc(e?.message || e) + "<br><br>Bitte prüfen, ob index.html, style.css, app.js und config.js alle hochgeladen sind.");
  }
}

function startError(html) {
  showView("setup");
  const card = document.querySelector("#setup .card");
  if (card) card.innerHTML = `<div class="logo">nexa</div><h2>Fast geschafft</h2><p class="muted">${html}</p>`;
}

function boot() {
  bindOnboarding();
  bindMain();
  bindCall();
  bindInstall();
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
      toast("Verbindung zu Firebase fehlgeschlagen: " + errText(e), true);
      showView("onboarding");
    }
  });
}

/* ============================ Onboarding & Anmeldung ============================ */
let onbPhotoData = null;
function bindOnboarding() {
  const av = $("#onbAvatar");
  av.innerHTML = ic("person");
  $("#onbPhoto").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      onbPhotoData = await compressAvatar(f);
      av.className = "avatar size-xl has-img";
      av.style.setProperty("--img", `url('${onbPhotoData}')`);
      av.innerHTML = "";
    } catch { toast("Bild konnte nicht geladen werden", true); }
  });
  $("#onbName").addEventListener("keydown", (e) => { if (e.key === "Enter") createAccount(); });
  $("#onbCreate").addEventListener("click", createAccount);
  $("#onbLogin").addEventListener("click", openLoginSheet);
}

async function createAccount() {
  const name = $("#onbName").value.trim();
  if (name.length < 2) { toast("Bitte gib einen Namen mit mindestens 2 Zeichen ein.", true); return; }
  const btn = $("#onbCreate");
  btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>';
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
          publicId: candidate, name, about: "", photo: onbPhotoData || null, online: true,
          readReceipts: true, hasPassword: false, blocked: [],
          lastSeen: serverTimestamp(), createdAt: serverTimestamp(),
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
    toast("Fehler: " + errText(e), true);
  } finally {
    btn.disabled = false; btn.textContent = "Nexa-ID erstellen";
  }
}

function openLoginSheet() {
  openSheet(`
    <h2>Mit Nexa-ID anmelden</h2>
    <p class="muted" style="margin-top:0">Funktioniert, wenn du in deinem Konto ein Passwort festgelegt hast (Einstellungen → Konto-Passwort).</p>
    <label class="label">Nexa-ID</label>
    <input id="liId" class="input id-input" placeholder="XXXX-XXXX" maxlength="9" autocomplete="username">
    <label class="label">Passwort</label>
    <input id="liPw" class="input" type="password" autocomplete="current-password" placeholder="Dein Konto-Passwort">
    <div id="liErr"></div>
    <button id="liGo" class="btn-primary">Anmelden</button>`);
  const go = async () => {
    const id = normalizeId($("#liId").value);
    const pw = $("#liPw").value;
    if (id.length !== 9 || !pw) { $("#liErr").innerHTML = '<div class="error">Bitte ID und Passwort eingeben.</div>'; return; }
    const btn = $("#liGo");
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>';
    try {
      await signInWithEmailAndPassword(auth, idEmail(id), pw);
      closeSheet();
      toast("Willkommen zurück!");
    } catch (e) {
      $("#liErr").innerHTML = `<div class="error">${esc(errText(e))}</div>`;
      btn.disabled = false; btn.textContent = "Anmelden";
    }
  };
  $("#liGo").onclick = go;
  $("#liPw").addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
  setTimeout(() => $("#liId")?.focus(), 120);
}

function showWelcome(id) {
  openSheet(`
    <div class="center-col">
      <div class="empty-icon" style="background:var(--grad);color:#fff">${ic("shield")}</div>
      <h2>Willkommen bei Nexa</h2>
      <p class="muted">Das ist deine persönliche ID. Teile sie, damit andere dich finden können.</p>
      <div style="margin:16px 0 4px">${idBadge(id, true)}</div>
      <div class="info-box" style="text-align:left">${ic("key")}<div><b>Tipp:</b> Lege in den Einstellungen ein Konto-Passwort fest. Dann kannst du dich auch auf anderen Geräten mit ID und Passwort anmelden.</div></div>
      <button class="btn-primary" data-close>Los geht's</button>
    </div>`);
}

/* ============================ App-Start ============================ */
function startApp() {
  if (S.started) return;
  S.started = true;
  S.startedAt = Date.now();
  showView("main");
  if (lockCfg()) showLock();
  watchUser(S.uid);
  onSnapshot(doc(db, "users", S.uid), (s) => {
    if (!s.exists()) return;
    S.me = { uid: S.uid, ...s.data() };
    $("#meBtn").innerHTML = avatarHtml(S.me.photo, S.me.name, "s");
    renderChatList();
    if (S.tab === "settings") renderSettings();
    if (S.activeChat) renderChatHead();
  });
  listenChats();
  listenCallLog();
  listenIncomingCalls();
  setOnline(true);
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", () => setOnline(false));
  setInterval(refreshTyping, 2500);
  if (prefs().notify && NATIVE) { try { NATIVE.requestNotifications(); } catch {} }
}

function onVisibility() {
  const visible = document.visibilityState === "visible";
  setOnline(visible);
  if (!visible) { S.hiddenAt = Date.now(); sendTyping(false); return; }
  if (lockCfg() && S.hiddenAt && Date.now() - S.hiddenAt > 30000) showLock();
  if (S.activeId) markRead();
}

function setOnline(on) {
  if (!S.uid || !S.started) return;
  updateDoc(doc(db, "users", S.uid), { online: on, lastSeen: serverTimestamp() }).catch(() => {});
}

function watchUser(uid) {
  if (!uid || S.userSubs.has(uid)) return;
  S.userSubs.set(uid, onSnapshot(doc(db, "users", uid), (s) => {
    if (s.exists()) S.users.set(uid, { uid, ...s.data() });
    else S.users.set(uid, { uid, deleted: true, name: "Gelöschtes Konto", publicId: "" });
    renderChatList();
    if (S.tab === "calls") renderCalls();
    if (S.activeChat) { renderChatHead(); rerenderMessages(); }
  }, () => {}));
}
const nameOf = (uid) => (uid === S.uid ? "Du" : S.users.get(uid)?.name || "…");
const blockedSet = () => new Set(S.me?.blocked || []);
const isBlocked = (uid) => blockedSet().has(uid);

// Einzelchat-IDs bestehen aus beiden Nutzer-IDs ("uidA_uidB") – so bleibt der Partner
// erkennbar, auch wenn er sein Konto gelöscht hat.
const otherMember = (c) =>
  c.members.find((m) => m !== S.uid) ||
  (c.type !== "group" ? String(c.id || "").split("_").find((m) => m && m !== S.uid) : null) ||
  S.uid;

function chatDisplay(c) {
  if (c.type === "group") return { title: c.name || "Gruppe", photo: c.photo, group: true, online: false };
  const u = S.users.get(otherMember(c));
  return { title: u?.name || "…", photo: u?.photo, group: false, online: !!u?.online && !u?.deleted, user: u, gone: !!u?.deleted };
}
function isUnread(c) {
  if (!c.lastSenderId || c.lastSenderId === S.uid) return false;
  const at = ms(c.lastMessageAt);
  return !!at && at > ms(c.lastRead?.[S.uid]);
}
function typingUids(c) {
  return Object.entries(c?.typing || {})
    .filter(([u, t]) => u !== S.uid && t && c.members.includes(u) && Date.now() - ms(t) < 8000)
    .map(([u]) => u);
}
function typingText(c) {
  const t = typingUids(c);
  if (!t.length) return "";
  if (c.type !== "group") return "schreibt …";
  return t.length === 1 ? `${nameOf(t[0])} schreibt …` : `${t.length} Personen schreiben …`;
}
function refreshTyping() {
  const any = S.chats.some((c) => Object.keys(c.typing || {}).length);
  if (!any) return;
  renderChatList();
  if (S.activeChat) renderChatHead();
}

/* ============================ Navigation ============================ */
function setTab(tab) {
  S.tab = tab;
  document.querySelectorAll(".bottom-nav button").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  $("#tabChats").classList.toggle("active", tab === "chats");
  $("#tabCalls").classList.toggle("active", tab === "calls");
  $("#tabSettings").classList.toggle("active", tab === "settings");
  const title = $("#tabTitle");
  title.textContent = { chats: "nexa", calls: "Anrufe", settings: "Einstellungen" }[tab];
  title.classList.toggle("plain", tab !== "chats");
  if (tab === "calls") { LS.set("nexa-calls-seen", Date.now()); renderCalls(); }
  if (tab === "settings") renderSettings();
}

function updateBadges() {
  const unread = S.chats.filter((c) => isUnread(c) && !isMuted(c.id)).length;
  const b1 = $("#badgeChats");
  b1.hidden = !unread; b1.textContent = unread > 99 ? "99+" : unread;
  const seen = LS.get("nexa-calls-seen", 0);
  const missed = S.callLog.in.filter((c) => callKind(c) === "missed" && ms(c.createdAt) > seen).length;
  const b2 = $("#badgeCalls");
  b2.hidden = !missed || S.tab === "calls"; b2.textContent = missed;
  if ("setAppBadge" in navigator) { (unread ? navigator.setAppBadge(unread) : navigator.clearAppBadge()).catch?.(() => {}); }
}

/* ============================ Chatliste ============================ */
const lastMsgSeen = new Map();
let chatsLoaded = false;

function listenChats() {
  onSnapshot(query(collection(db, "chats"), where("members", "array-contains", S.uid)), (snap) => {
    S.chats = snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }));
    S.chats.sort((a, b) => (ms(b.lastMessageAt) || Date.now()) - (ms(a.lastMessageAt) || Date.now()));
    for (const c of S.chats) {
      if (c.type !== "group") watchUser(otherMember(c));
      const t = ms(c.lastMessageAt);
      const prev = lastMsgSeen.get(c.id);
      lastMsgSeen.set(c.id, t);
      if (!chatsLoaded) continue;
      if (prev !== undefined && t <= prev) continue;
      if (prev === undefined && t < S.startedAt) continue;
      if (c.lastSenderId && c.lastSenderId !== S.uid) onIncomingMessage(c);
    }
    chatsLoaded = true;
    renderChatList();
    if (S.pendingOpen && S.chats.some((c) => c.id === S.pendingOpen)) { const id = S.pendingOpen; S.pendingOpen = null; openChat(id); }
  }, (e) => { console.error(e); toast("Chats konnten nicht geladen werden: " + errText(e), true); });
}

function renderChatList() {
  const list = $("#chatList");
  if (!list || !S.started) return;
  updateBadges();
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
  const muted = mutedSet();
  const html = S.chats.map((c) => {
    const d = chatDisplay(c);
    if (q && !d.title.toLowerCase().includes(q)) return "";
    const unread = isUnread(c);
    const typing = typingText(c);
    const prefix = c.lastSenderId === S.uid && c.lastMessage ? "Du: " : "";
    const preview = typing || (c.lastMessage ? prefix + c.lastMessage : "Sag Hallo 👋");
    return `
      <div class="item ${c.id === S.activeId ? "active" : ""}" data-chat="${esc(c.id)}">
        ${avatarHtml(d.photo, d.title, "m", { online: d.online, group: d.group, gone: d.gone })}
        <div class="meta">
          <div class="row">
            ${d.group ? `<span class="mini-ic">${ic("group")}</span>` : ""}
            <span class="title">${esc(d.title)}</span>
            <span class="time ${unread ? "unread" : ""}">${chatTime(toDate(c.lastMessageAt))}</span>
          </div>
          <div class="row">
            <span class="preview ${typing ? "typing" : unread ? "unread" : ""}">${esc(preview)}</span>
            ${muted.has(c.id) ? `<span class="mini-ic">${ic("bellOff")}</span>` : ""}
            ${!d.group && isBlocked(otherMember(c)) ? `<span class="mini-ic">${ic("block")}</span>` : ""}
            ${unread ? '<span class="unread-dot"></span>' : ""}
          </div>
        </div>
      </div>`;
  }).join("");
  list.innerHTML = html || '<p class="muted center" style="padding:30px">Kein Chat gefunden.</p>';
}

/* ============================ Bedienung Hauptansicht ============================ */
function bindMain() {
  document.querySelectorAll(".bottom-nav button").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
  $("#meBtn").addEventListener("click", () => setTab("settings"));
  $("#search").addEventListener("input", renderChatList);
  $("#chatList").addEventListener("click", (e) => {
    const item = e.target.closest("[data-chat]");
    if (item) openChat(item.dataset.chat);
  });
  $("#fab").addEventListener("click", openNewMenu);
  $("#backBtn").addEventListener("click", () => history.back());
  window.addEventListener("popstate", () => { if (S.activeId) closeChat(); });

  const input = $("#msgInput");
  input.addEventListener("input", () => {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 140) + "px";
    updateComposerButtons();
    if (input.value.trim()) sendTyping(true);
  });
  input.addEventListener("blur", () => sendTyping(false));
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer: fine)").matches) { e.preventDefault(); sendText(); }
    if (e.key === "Escape") clearReplyEdit();
  });
  $("#sendBtn").addEventListener("click", sendText);
  $("#micBtn").addEventListener("click", startRecording);
  $("#recCancel").addEventListener("click", () => stopRecording(true));
  $("#recSend").addEventListener("click", () => stopRecording(false));
  $("#attachBtn").addEventListener("click", openAttachMenu);
  $("#imgInput").addEventListener("change", (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) sendImage(f); });
  $("#vidInput").addEventListener("change", (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) sendVideo(f); });
  $("#replyClose").addEventListener("click", clearReplyEdit);
  $("#menuBtn").addEventListener("click", openChatMenu);
  $("#chatHeadInfo").addEventListener("click", openChatInfo);
  $("#audioCallBtn").addEventListener("click", () => callActiveChat(false));
  $("#videoCallBtn").addEventListener("click", () => callActiveChat(true));
  $("#blockedBar").addEventListener("click", async (e) => {
    if (e.target.closest("[data-unblock]")) { await setBlocked(e.target.closest("[data-unblock]").dataset.unblock, false); }
  });

  // Nachrichten: Tippen, langes Drücken, Rechtsklick
  const box = $("#messages");
  let lp = null;
  const openMenuFor = (el) => { S.menuAt = Date.now(); navigator.vibrate?.(15); openMsgMenu(el.dataset.mid); };
  box.addEventListener("contextmenu", (e) => {
    const m = e.target.closest("[data-mid]");
    if (!m) return;
    e.preventDefault();
    if (Date.now() - (S.menuAt || 0) > 700) openMenuFor(m);
  });
  box.addEventListener("touchstart", (e) => {
    const m = e.target.closest("[data-mid]");
    if (!m) return;
    const t = e.touches[0];
    lp = { x: t.clientX, y: t.clientY, timer: setTimeout(() => { lp = null; openMenuFor(m); }, 480) };
  }, { passive: true });
  box.addEventListener("touchmove", (e) => {
    if (!lp) return;
    const t = e.touches[0];
    if (Math.abs(t.clientX - lp.x) > 10 || Math.abs(t.clientY - lp.y) > 10) { clearTimeout(lp.timer); lp = null; }
  }, { passive: true });
  box.addEventListener("touchend", () => { if (lp) { clearTimeout(lp.timer); lp = null; } });
  box.addEventListener("click", (e) => {
    if (Date.now() - (S.menuAt || 0) < 700) return; // Klick direkt nach langem Drücken ignorieren
    const react = e.target.closest("[data-react-toggle]");
    if (react) return toggleReaction(react.closest("[data-mid]").dataset.mid, react.dataset.reactToggle);
    const jump = e.target.closest("[data-jump]");
    if (jump) return jumpTo(jump.dataset.jump);
    const img = e.target.closest("[data-img]");
    if (img) return openViewer(`<img src="${safeImg(img.getAttribute("src"))}" alt="">`);
    const v = e.target.closest("[data-video]");
    if (v) return playVideo(v.dataset.video, Number(v.dataset.chunks), v.dataset.mime);
    const a = e.target.closest("[data-audio]");
    if (a && e.target.closest(".aplay")) return toggleAudio(a);
  });
  box.addEventListener("load", () => { if (S.stickBottom) box.scrollTop = box.scrollHeight; }, true);
  box.addEventListener("scroll", () => { S.stickBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 140; });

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
  $("#banner").addEventListener("click", () => {
    const id = $("#banner").dataset.chat;
    $("#banner").hidden = true;
    if (id) { setTab("chats"); openChat(id); }
  });
  $("#settingsBody").addEventListener("click", onSettingsClick);
  $("#callList").addEventListener("click", onCallListClick);
}

/* ============================ Chat öffnen ============================ */
function openChatWhenReady(id) {
  if (!id) return;
  if (S.chats.some((c) => c.id === id)) { setTab("chats"); openChat(id); }
  else S.pendingOpen = id;
}

function openChat(id, push = true) {
  if (S.activeId === id) return;
  const wasOpen = !!S.activeId;
  closeChatSubs();
  stopAudio();
  S.activeId = id;
  S.activeChat = S.chats.find((c) => c.id === id) || null;
  Object.assign(S, { firstMsgLoad: true, stickBottom: true, lastMsgId: null, msgs: [], renderedLast: null });
  clearReplyEdit();
  $("#chatEmpty").hidden = true;
  $("#chatView").hidden = false;
  $("#main").classList.add("show-chat");
  $("#messages").innerHTML = "";
  $("#msgInput").value = "";
  updateComposerButtons();
  if (push) wasOpen ? history.replaceState({ chat: id }, "") : history.pushState({ chat: id }, "");
  renderChatList();
  if (S.activeChat) renderChatHead();
  NATIVE?.cancelNotification?.(id);

  S.unsubChat = onSnapshot(doc(db, "chats", id), (s) => {
    if (!s.exists()) return;
    S.activeChat = { id, ...s.data({ serverTimestamps: "estimate" }) };
    if (!S.activeChat.members.includes(S.uid)) { closeChat(); return; }
    S.activeChat.members.forEach(watchUser);
    renderChatHead();
    rerenderMessages(); // Lesebestätigungen aktualisieren
  }, () => closeChat());

  const q = query(collection(db, "chats", id, "messages"), orderBy("createdAt", "desc"), limit(250));
  S.unsubMsgs = onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
    S.msgs = snap.docs.map((d) => ({ id: d.id, pending: d.metadata.hasPendingWrites, ...d.data({ serverTimestamps: "estimate" }) })).reverse();
    rerenderMessages();
    const last = S.msgs[S.msgs.length - 1];
    if (last && last.id !== S.lastMsgId) {
      S.lastMsgId = last.id;
      if (last.senderId !== S.uid && document.visibilityState === "visible") markRead();
    }
  });
  markRead();
  setTimeout(() => { if (window.matchMedia("(pointer: fine)").matches) $("#msgInput").focus(); }, 60);
}

function markRead() {
  if (!S.activeId) return;
  updateDoc(doc(db, "chats", S.activeId), { [`lastRead.${S.uid}`]: serverTimestamp() }).catch(() => {});
}
function closeChatSubs() {
  S.unsubChat?.(); S.unsubMsgs?.();
  S.unsubChat = S.unsubMsgs = null;
  sendTyping(false);
}
function closeChat() {
  closeChatSubs();
  stopAudio();
  S.activeId = null; S.activeChat = null; S.msgs = [];
  $("#chatView").hidden = true;
  $("#chatEmpty").hidden = false;
  $("#main").classList.remove("show-chat");
  renderChatList();
}

function renderChatHead() {
  const c = S.activeChat;
  if (!c) return;
  const d = chatDisplay(c);
  const typing = typingText(c);
  const sub = typing || (d.group ? `${c.members.length} Mitglieder` : lastSeenText(d.user));
  $("#chatHeadInfo").innerHTML = `
    ${avatarHtml(d.photo, d.title, "s", { online: d.online, group: d.group, gone: d.gone })}
    <div style="min-width:0">
      <div class="title">${esc(d.title)}</div>
      <div class="status ${typing ? "typing" : d.online ? "on" : ""}">${esc(sub)}</div>
    </div>`;

  const peer = d.group ? null : otherMember(c);
  const blocked = peer && isBlocked(peer);
  const gone = !!d.gone;
  $("#audioCallBtn").hidden = d.group || gone;
  $("#videoCallBtn").hidden = d.group || gone;
  $("#audioCallBtn").disabled = $("#videoCallBtn").disabled = !!blocked;

  const bar = $("#blockedBar");
  if (gone) {
    bar.hidden = false; bar.innerHTML = "Dieses Konto wurde gelöscht. Du kannst hier keine Nachrichten mehr senden.";
  } else if (blocked) {
    bar.hidden = false; bar.innerHTML = `Du hast ${esc(d.title)} blockiert. <button class="btn-ghost" data-unblock="${esc(peer)}">Freigeben</button>`;
  } else bar.hidden = true;
  const locked = gone || blocked;
  if (locked) { if (!$("#recBar").hidden) stopRecording(true); clearReplyEdit(); }
  $("#composer").hidden = locked || !$("#recBar").hidden;
}

/* ============================ Nachrichten anzeigen ============================ */
function rerenderMessages() {
  const box = $("#messages");
  const hidden = hiddenMsgs();
  const msgs = (S.msgs || []).filter((m) => !hidden.has(m.id));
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
    html += `<div class="msg ${mine ? "mine" : "theirs"}${m.id === freshId ? " fresh" : ""}" id="m-${esc(m.id)}" data-mid="${esc(m.id)}">
      ${showSender ? `<div class="sender">${esc(nameOf(m.senderId))}</div>` : ""}
      <div class="bubble">${bubbleContent(m, d, mine)}</div>
      ${reactionsHtml(m)}
    </div>`;
  }
  box.innerHTML = html;
  syncAudioUI();
  if (S.firstMsgLoad || S.stickBottom) box.scrollTop = box.scrollHeight;
  S.firstMsgLoad = false;
}

function tickHtml(m) {
  if (m.pending) return `<span class="tick">${ic("clock")}</span>`;
  const c = S.activeChat;
  if (!c) return "";
  const t = ms(m.createdAt);
  const others = c.members.filter((u) => u !== S.uid);
  const privacyOk = S.me?.readReceipts !== false;
  const read = privacyOk && others.length > 0 && others.every((u) =>
    ms(c.lastRead?.[u]) >= t && S.users.get(u)?.readReceipts !== false);
  return `<span class="tick ${read ? "read" : ""}" title="${read ? "Gelesen" : "Gesendet"}">${ic(read ? "doneAll" : "check")}</span>`;
}

function bubbleContent(m, d, mine) {
  const t = hhmm(d);
  const metaInner = `${m.edited && !m.deleted ? "bearbeitet · " : ""}${t}${mine && !m.deleted ? tickHtml(m) : ""}`;
  const meta = `<span class="meta">${metaInner}</span>`;
  if (m.deleted) return `<div class="text deleted">${ic("block")} Diese Nachricht wurde gelöscht</div>${meta}`;
  const quote = m.replyTo
    ? `<div class="quote" data-jump="${esc(m.replyTo.id)}"><b>${esc(nameOf(m.replyTo.senderId))}</b><span>${esc(m.replyTo.text || "")}</span></div>`
    : "";
  if (m.type === "image" && safeImg(m.image)) {
    return `${quote}<img data-img src="${safeImg(m.image)}" alt="Foto" loading="lazy"><span class="meta overlay">${metaInner}</span>`;
  }
  if (m.type === "video") {
    return `${quote}<div class="video-tile" data-video="${esc(m.id)}" data-chunks="${Number(m.chunks) || 0}" data-mime="${esc(m.mime || "video/mp4")}">
      <div class="play">${ic("play")}</div>
      <span class="vlabel">${ic("videocam")} Video · ${((m.size || 0) / 1048576).toFixed(1)} MB</span>
      <span class="meta overlay">${metaInner}</span></div>`;
  }
  if (m.type === "audio") {
    return `${quote}<div class="audio" data-audio="${esc(m.id)}" data-mime="${esc(m.mime || "audio/webm")}" data-dur="${Number(m.duration) || 0}">
      <button class="aplay" aria-label="Abspielen">${ic("play")}</button>
      <div class="abar"><div class="afill"></div></div>
      <span class="adur">${fmtDur(m.duration)}</span>
    </div>${meta}`;
  }
  return `${quote}<div class="text">${esc(m.text)}</div>${meta}`;
}

function reactionsHtml(m) {
  const r = Object.entries(m.reactions || {}).filter(([, e]) => e);
  if (!r.length || m.deleted) return "";
  const counts = {};
  r.forEach(([, e]) => { counts[e] = (counts[e] || 0) + 1; });
  const mineE = m.reactions?.[S.uid];
  return `<div class="reacts">${Object.entries(counts).map(([e, n]) =>
    `<button data-react-toggle="${esc(e)}" class="${e === mineE ? "mine" : ""}">${esc(e)}${n > 1 ? " " + n : ""}</button>`).join("")}</div>`;
}

function jumpTo(id) {
  const el = document.getElementById("m-" + id);
  if (!el) { toast("Nachricht ist nicht mehr geladen"); return; }
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
}

/* ============================ Nachrichten-Menü ============================ */
function msgPreview(m) {
  if (!m) return "";
  if (m.deleted) return "Gelöschte Nachricht";
  return { image: "📷 Foto", video: "🎬 Video", audio: "🎤 Sprachnachricht" }[m.type] || m.text || "";
}

function openMsgMenu(id) {
  const m = S.msgs.find((x) => x.id === id);
  if (!m) return;
  const mine = m.senderId === S.uid;
  const age = Date.now() - ms(m.createdAt);
  const canEdit = mine && m.type === "text" && !m.deleted && age < 48 * 3600 * 1000;
  const locked = !$("#composer").hidden ? false : true;
  const actions = [];
  if (!m.deleted && !locked) actions.push(`<button data-act="reply">${ic("reply")} Antworten</button>`);
  if (!m.deleted && m.type === "text") actions.push(`<button data-act="copy">${ic("copy")} Text kopieren</button>`);
  if (canEdit) actions.push(`<button data-act="edit">${ic("edit")} Bearbeiten</button>`);
  if (mine && !m.deleted) actions.push(`<button data-act="delall" class="danger">${ic("trash")} Für alle löschen</button>`);
  actions.push(`<button data-act="delme" class="danger">${ic("trash")} Für mich löschen</button>`);
  openSheet(`
    ${!m.deleted && !locked ? `<div class="react-row">${REACTIONS.map((e) => `<button data-react="${e}" class="${m.reactions?.[S.uid] === e ? "on" : ""}">${e}</button>`).join("")}</div>` : ""}
    <div class="menu-preview">${esc(msgPreview(m))}</div>
    <div class="menu-list">${actions.join("")}</div>`);
  $("#sheetBody").onclick = async (e) => {
    const r = e.target.closest("[data-react]");
    if (r) { closeSheet(); toggleReaction(id, r.dataset.react); return; }
    const a = e.target.closest("[data-act]");
    if (!a) return;
    closeSheet();
    const act = a.dataset.act;
    if (act === "reply") setReply(m);
    if (act === "copy") navigator.clipboard?.writeText(m.text || "").then(() => toast("Kopiert"));
    if (act === "edit") setEdit(m);
    if (act === "delall") deleteForAll(m);
    if (act === "delme") { LS.set("nexa-hidden", [...hiddenMsgs(), m.id].slice(-2000)); rerenderMessages(); }
  };
}

async function toggleReaction(id, emoji) {
  const m = S.msgs.find((x) => x.id === id);
  if (!m || !S.activeId) return;
  const same = m.reactions?.[S.uid] === emoji;
  try {
    await updateDoc(doc(db, "chats", S.activeId, "messages", id), { [`reactions.${S.uid}`]: same ? null : emoji });
  } catch (e) { toast("Reaktion fehlgeschlagen: " + errText(e), true); }
}

async function deleteForAll(m) {
  const cid = S.activeId;
  try {
    if ((m.type === "video" || m.type === "audio") && m.chunks) {
      const parts = await getDocs(collection(db, "chats", cid, "videos", m.id, "chunks"));
      await Promise.all(parts.docs.map((p) => deleteDoc(p.ref)));
    }
    await updateDoc(doc(db, "chats", cid, "messages", m.id), {
      deleted: true, text: "", image: null, chunks: 0, replyTo: null, reactions: {},
    });
    if (S.msgs[S.msgs.length - 1]?.id === m.id) {
      await updateDoc(doc(db, "chats", cid), { lastMessage: "Nachricht gelöscht" }).catch(() => {});
    }
  } catch (e) { toast("Löschen fehlgeschlagen: " + errText(e), true); }
}

function setReply(m) {
  S.edit = null; S.reply = m;
  $("#replyBar").hidden = false;
  $("#replyIcon").innerHTML = ic("reply");
  $("#replyTitle").textContent = m.senderId === S.uid ? "Antwort an dich" : `Antwort an ${nameOf(m.senderId)}`;
  $("#replyText").textContent = msgPreview(m);
  $("#msgInput").focus();
}
function setEdit(m) {
  S.reply = null; S.edit = m;
  $("#replyBar").hidden = false;
  $("#replyIcon").innerHTML = ic("edit");
  $("#replyTitle").textContent = "Nachricht bearbeiten";
  $("#replyText").textContent = m.text;
  const input = $("#msgInput");
  input.value = m.text;
  input.dispatchEvent(new Event("input"));
  input.focus();
}
function clearReplyEdit() {
  const wasEdit = !!S.edit;
  S.reply = null; S.edit = null;
  $("#replyBar").hidden = true;
  if (wasEdit) { $("#msgInput").value = ""; updateComposerButtons(); }
}
function updateComposerButtons() {
  const has = !!$("#msgInput").value.trim();
  $("#sendBtn").hidden = !has && !S.edit;
  $("#micBtn").hidden = has || !!S.edit;
}

/* ============================ Senden ============================ */
async function writeMessage(cid, data, preview, msgRef = null) {
  const batch = writeBatch(db);
  const ref = msgRef || doc(collection(db, "chats", cid, "messages"));
  const replyTo = S.reply && S.activeId === cid
    ? { id: S.reply.id, senderId: S.reply.senderId, text: msgPreview(S.reply).slice(0, 140) }
    : null;
  batch.set(ref, { ...data, senderId: S.uid, createdAt: serverTimestamp(), ...(replyTo ? { replyTo } : {}) });
  batch.update(doc(db, "chats", cid), {
    lastMessage: preview, lastSenderId: S.uid, lastMessageAt: serverTimestamp(),
    [`lastRead.${S.uid}`]: serverTimestamp(), [`typing.${S.uid}`]: null,
  });
  if (replyTo) clearReplyEdit();
  await batch.commit();
}

function sendFailed(e) {
  if (e?.code === "permission-denied") toast("Nachricht konnte nicht zugestellt werden.", true);
  else toast("Senden fehlgeschlagen: " + errText(e), true);
}

async function sendText() {
  const input = $("#msgInput");
  const text = input.value.trim();
  if (!text || !S.activeId) return;
  const cid = S.activeId;
  if (S.edit) {
    const m = S.edit;
    clearReplyEdit();
    if (text !== m.text) {
      updateDoc(doc(db, "chats", cid, "messages", m.id), { text: text.slice(0, 4000), edited: true })
        .catch((e) => toast("Bearbeiten fehlgeschlagen: " + errText(e), true));
    }
    return;
  }
  input.value = ""; input.style.height = "auto";
  updateComposerButtons();
  S.stickBottom = true;
  typingSentAt = 0;
  try { await writeMessage(cid, { type: "text", text: text.slice(0, 4000) }, text.slice(0, 120)); }
  catch (e) { sendFailed(e); input.value = text; updateComposerButtons(); }
}

let typingSentAt = 0;
function sendTyping(on) {
  if (!S.activeId || !S.uid) return;
  const now = Date.now();
  if (on && now - typingSentAt < 4000) return;
  if (!on && !typingSentAt) return;
  typingSentAt = on ? now : 0;
  updateDoc(doc(db, "chats", S.activeId), { [`typing.${S.uid}`]: on ? serverTimestamp() : null }).catch(() => {});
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
  } catch (e) { sendFailed(e); }
  finally { setProgress(null); }
}

async function uploadChunks(cid, msgId, blob) {
  const count = Math.ceil(blob.size / CHUNK);
  for (let i = 0; i < count; i++) {
    const b64 = await blobToBase64(blob.slice(i * CHUNK, (i + 1) * CHUNK));
    await setDoc(doc(db, "chats", cid, "videos", msgId, "chunks", String(i).padStart(4, "0")), { data: b64 });
    setProgress((i + 1) / count);
  }
  return count;
}

async function sendVideo(file) {
  if (!S.activeId) return;
  if (file.size > MAX_VIDEO_MB * 1048576) { toast(`Video ist zu groß (max. ${MAX_VIDEO_MB} MB).`, true); return; }
  const cid = S.activeId;
  const msgRef = doc(collection(db, "chats", cid, "messages"));
  setProgress(0);
  try {
    const count = await uploadChunks(cid, msgRef.id, file);
    S.stickBottom = true;
    await writeMessage(cid, { type: "video", chunks: count, size: file.size, mime: file.type || "video/mp4" }, "🎬 Video", msgRef);
  } catch (e) { sendFailed(e); }
  finally { setProgress(null); }
}

async function sendAudio(blob, duration) {
  if (!S.activeId) return;
  const cid = S.activeId;
  const msgRef = doc(collection(db, "chats", cid, "messages"));
  setProgress(0);
  try {
    const count = await uploadChunks(cid, msgRef.id, blob);
    S.stickBottom = true;
    await writeMessage(cid, { type: "audio", chunks: count, size: blob.size, mime: blob.type || "audio/webm", duration: Math.round(duration) }, `🎤 Sprachnachricht (${fmtDur(duration)})`, msgRef);
  } catch (e) { sendFailed(e); }
  finally { setProgress(null); }
}

const mediaCache = new Map();
async function loadMedia(cid, msgId, mime) {
  const key = cid + "/" + msgId;
  if (mediaCache.has(key)) return mediaCache.get(key);
  const snap = await getDocs(collection(db, "chats", cid, "videos", msgId, "chunks"));
  const parts = snap.docs.sort((a, b) => a.id.localeCompare(b.id)).map((d) => base64ToBytes(d.data().data));
  if (!parts.length) throw new Error("Datei nicht gefunden");
  const url = URL.createObjectURL(new Blob(parts, { type: mime }));
  mediaCache.set(key, url);
  return url;
}

async function playVideo(msgId, chunks, mime) {
  openViewer('<div class="spinner"></div>');
  try {
    const url = await loadMedia(S.activeId, msgId, mime || "video/mp4");
    if (!$("#viewer").hidden) $("#viewerBody").innerHTML = `<video src="${url}" controls autoplay playsinline></video>`;
  } catch {
    closeViewer();
    toast("Video konnte nicht geladen werden", true);
  }
}

function openAttachMenu() {
  openSheet(`
    <h2>Anhang senden</h2>
    <p class="muted" style="margin-top:0">Fotos werden automatisch verkleinert. Videos bis ${MAX_VIDEO_MB} MB.</p>
    <div class="attach-grid">
      <button id="pickImg"><span class="ic-box">${ic("image")}</span>Foto</button>
      <button id="pickVid"><span class="ic-box" style="background:rgba(60,200,216,.15);color:var(--accent)">${ic("movie")}</span>Video</button>
    </div>`);
  $("#pickImg").onclick = () => { closeSheet(); $("#imgInput").click(); };
  $("#pickVid").onclick = () => { closeSheet(); $("#vidInput").click(); };
}

/* ============================ Sprachnachrichten ============================ */
const R = { rec: null, chunks: [], stream: null, start: 0, timer: null, cancel: false };

async function startRecording() {
  if (!S.activeId) return;
  if (!window.MediaRecorder) { toast("Sprachaufnahmen werden in diesem Browser nicht unterstützt.", true); return; }
  try {
    R.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch { toast("Kein Zugriff auf das Mikrofon. Bitte erlauben.", true); return; }
  const types = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"];
  const mimeType = types.find((t) => MediaRecorder.isTypeSupported?.(t)) || "";
  try {
    R.rec = new MediaRecorder(R.stream, mimeType ? { mimeType, audioBitsPerSecond: 32000 } : undefined);
  } catch { R.rec = new MediaRecorder(R.stream); }
  Object.assign(R, { chunks: [], cancel: false, start: Date.now() });
  R.rec.ondataavailable = (e) => { if (e.data?.size) R.chunks.push(e.data); };
  R.rec.onstop = async () => {
    R.stream?.getTracks().forEach((t) => t.stop());
    clearInterval(R.timer);
    $("#recBar").hidden = true;
    renderChatHead();
    if (R.cancel || !R.chunks.length) return;
    const dur = (Date.now() - R.start) / 1000;
    if (dur < 1) { toast("Zu kurz – zum Senden ➤ antippen."); return; }
    const blob = new Blob(R.chunks, { type: R.rec.mimeType || R.chunks[0].type || "audio/webm" });
    await sendAudio(blob, dur);
  };
  R.rec.start(1000);
  $("#composer").hidden = true;
  $("#recBar").hidden = false;
  $("#recTime").textContent = "0:00";
  R.timer = setInterval(() => {
    const s = (Date.now() - R.start) / 1000;
    $("#recTime").textContent = fmtDur(s);
    if (s >= MAX_VOICE_SEC) stopRecording(false);
  }, 250);
}
function stopRecording(cancel) {
  R.cancel = cancel;
  if (R.rec && R.rec.state !== "inactive") R.rec.stop();
  else { $("#recBar").hidden = true; renderChatHead(); }
}

const AP = { id: null, el: null };
async function toggleAudio(node) {
  const id = node.dataset.audio;
  if (AP.id === id && AP.el) { AP.el.paused ? AP.el.play() : AP.el.pause(); return; }
  stopAudio();
  AP.id = id;
  try {
    const url = await loadMedia(S.activeId, id, node.dataset.mime);
    if (AP.id !== id) return;
    AP.el = new Audio(url);
    ["timeupdate", "play", "pause"].forEach((ev) => AP.el.addEventListener(ev, syncAudioUI));
    AP.el.addEventListener("ended", () => { AP.el.currentTime = 0; syncAudioUI(); });
    await AP.el.play();
  } catch { AP.id = null; toast("Sprachnachricht konnte nicht abgespielt werden", true); }
  syncAudioUI();
}
function stopAudio() { AP.el?.pause(); AP.el = null; AP.id = null; }
function syncAudioUI() {
  document.querySelectorAll("[data-audio]").forEach((n) => {
    const active = n.dataset.audio === AP.id && AP.el;
    const playing = active && !AP.el.paused;
    const dur = Number(n.dataset.dur) || 0;
    const total = active && isFinite(AP.el.duration) && AP.el.duration > 0 ? AP.el.duration : dur;
    n.querySelector(".aplay").innerHTML = ic(playing ? "pause" : "play");
    n.querySelector(".afill").style.width = (active && total ? Math.min(1, AP.el.currentTime / total) * 100 : 0) + "%";
    n.querySelector(".adur").textContent = fmtDur(active && AP.el.currentTime > 0 ? AP.el.currentTime : dur);
  });
}

/* ============================ Sheets & Dialoge ============================ */
function openSheet(html) {
  $("#sheetBody").onclick = null;
  $("#sheetBody").innerHTML = html;
  $("#sheet").hidden = false;
}
function closeSheet() { $("#sheet").hidden = true; $("#sheetBody").innerHTML = ""; $("#sheetBody").onclick = null; }
function openViewer(html) { $("#viewerBody").innerHTML = html; $("#viewer").hidden = false; }
function closeViewer() { $("#viewer").hidden = true; $("#viewerBody").innerHTML = ""; }

/** Eigenes Eingabefeld statt prompt() – funktioniert überall (auch in der Android-App). */
function askText({ title, value = "", placeholder = "", max = 40, button = "Speichern", hint = "" }) {
  return new Promise((resolve) => {
    openSheet(`
      <h2>${esc(title)}</h2>
      ${hint ? `<p class="muted" style="margin-top:0">${esc(hint)}</p>` : ""}
      <input id="askInput" class="input" maxlength="${max}" value="${esc(value)}" placeholder="${esc(placeholder)}">
      <button id="askOk" class="btn-primary">${esc(button)}</button>
      <button class="btn-ghost full" data-close>Abbrechen</button>`);
    const input = $("#askInput");
    setTimeout(() => { input.focus(); input.select(); }, 100);
    const done = (v) => { closeSheet(); resolve(v); };
    $("#askOk").onclick = () => done(input.value.trim());
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") done(input.value.trim()); });
    const obs = new MutationObserver(() => { if ($("#sheet").hidden) { obs.disconnect(); resolve(null); } });
    obs.observe($("#sheet"), { attributes: true, attributeFilter: ["hidden"] });
  });
}
function askConfirm({ title, text, button = "OK", danger = false }) {
  return new Promise((resolve) => {
    openSheet(`
      <h2>${esc(title)}</h2>
      <p class="muted">${esc(text)}</p>
      <button id="cfOk" class="btn-primary" ${danger ? 'style="background:var(--danger);box-shadow:none"' : ""}>${esc(button)}</button>
      <button class="btn-ghost full" data-close>Abbrechen</button>`);
    $("#cfOk").onclick = () => { closeSheet(); resolve(true); };
    const obs = new MutationObserver(() => { if ($("#sheet").hidden) { obs.disconnect(); resolve(false); } });
    obs.observe($("#sheet"), { attributes: true, attributeFilter: ["hidden"] });
  });
}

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
          <div style="min-width:0"><div class="title">${esc(u.name)}</div><div class="muted">${esc(u.about || u.publicId)}</div></div>
        </div>
        <button id="pickBtn" class="btn-primary">${esc(button)}</button>`;
      $("#pickBtn").onclick = () => onPick(u);
    } catch (e) { out.innerHTML = `<div class="error">Fehler: ${esc(errText(e))}</div>`; }
  };
  $("#findBtn").onclick = search;
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") search(); });
}

function openNewMenu() {
  openSheet(`
    <button class="action-tile" id="newDirect"><span class="ic-box">${ic("userAdd")}</span>
      <span><b>Neuer Chat</b><span>Kontakt über seine Nexa-ID finden</span></span></button>
    <button class="action-tile" id="newGroup"><span class="ic-box">${ic("group")}</span>
      <span><b>Neue Gruppe</b><span>Mehrere Personen in einem Chat</span></span></button>`);
  $("#newDirect").onclick = () => openFindUser({
    title: "Neuer Chat", button: "Chat starten",
    onPick: async (u) => {
      try { const id = await openDirectChat(u.uid); closeSheet(); openChat(id); }
      catch (e) { toast("Fehler: " + errText(e), true); }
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
  } else if (!s.data().members.includes(S.uid)) {
    throw new Error("Dieser Chat ist nicht mehr verfügbar.");
  }
  return id;
}

function openNewGroup() {
  const members = [];
  let photo = null;
  openSheet(`
    <h2>Neue Gruppe</h2>
    <div class="center-col" style="margin:14px 0">
      <label style="cursor:pointer">
        <span id="grpAvatar" class="avatar size-l placeholder">${ic("camera")}</span>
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
    photo = await compressAvatar(f);
    const a = $("#grpAvatar");
    a.className = "avatar size-l has-img"; a.style.setProperty("--img", `url('${photo}')`); a.innerHTML = "";
  };
  const add = async () => {
    $("#grpErr").innerHTML = "";
    const r = await findUser($("#grpId").value).catch((e) => ({ error: errText(e) }));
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
    } catch (e) { toast("Fehler: " + errText(e), true); btn.disabled = false; }
  };
}

/* ---------- Chat-Menü, Kontakt- und Gruppeninfo ---------- */
function openChatMenu() {
  const c = S.activeChat;
  if (!c) return;
  const group = c.type === "group";
  const peer = group ? null : otherMember(c);
  const muted = isMuted(c.id);
  const gone = !group && S.users.get(peer)?.deleted;
  openSheet(`<div class="menu-list">
    <button data-act="info">${ic("info")} ${group ? "Gruppeninfo" : "Kontaktinfo"}</button>
    <button data-act="mute">${ic(muted ? "bell" : "bellOff")} ${muted ? "Benachrichtigungen einschalten" : "Stummschalten"}</button>
    ${!group && !gone ? `<button data-act="block" class="danger">${ic("block")} ${isBlocked(peer) ? "Freigeben" : "Blockieren"}</button>` : ""}
    ${group ? `<button data-act="leave" class="danger">${ic("logout")} Gruppe verlassen</button>` : ""}
  </div>`);
  $("#sheetBody").onclick = async (e) => {
    const a = e.target.closest("[data-act]");
    if (!a) return;
    closeSheet();
    if (a.dataset.act === "info") openChatInfo();
    if (a.dataset.act === "mute") { const now = toggleMute(c.id); toast(now ? "Chat stummgeschaltet" : "Benachrichtigungen an"); renderChatList(); }
    if (a.dataset.act === "block") await setBlocked(peer, !isBlocked(peer));
    if (a.dataset.act === "leave") leaveGroup(c);
  };
}

function openChatInfo() {
  const c = S.activeChat;
  if (!c) return;
  if (c.type === "group") openGroupInfo();
  else openContactInfo(otherMember(c));
}

function openContactInfo(uid) {
  const u = S.users.get(uid);
  if (!u) return;
  const blocked = isBlocked(uid);
  openSheet(`
    <div class="center-col">
      ${avatarHtml(u.photo, u.name, "l", { gone: u.deleted })}
      <h2 style="margin-top:12px">${esc(u.name)}</h2>
      ${u.about ? `<p class="muted" style="margin:0">${esc(u.about)}</p>` : ""}
      <p class="muted small">${esc(lastSeenText(u))}</p>
      ${u.publicId ? idBadge(u.publicId) : ""}
      ${u.deleted ? "" : `<div class="contact-actions">
        <button data-act="audio" ${blocked ? "disabled" : ""}>${ic("call")} Anrufen</button>
        <button data-act="video" ${blocked ? "disabled" : ""}>${ic("videocam")} Video</button>
        <button data-act="block" class="danger">${ic("block")} ${blocked ? "Freigeben" : "Blockieren"}</button>
      </div>`}
    </div>`);
  $("#sheetBody").onclick = async (e) => {
    const a = e.target.closest("[data-act]");
    if (!a) return;
    closeSheet();
    if (a.dataset.act === "audio") callActiveChat(false);
    if (a.dataset.act === "video") callActiveChat(true);
    if (a.dataset.act === "block") await setBlocked(uid, !blocked);
  };
}

async function setBlocked(uid, block) {
  if (!uid) return;
  if (block) {
    const ok = await askConfirm({
      title: `${nameOf(uid)} blockieren?`,
      text: "Blockierte Kontakte können dir keine Nachrichten mehr senden und dich nicht anrufen. Sie erfahren nicht, dass du sie blockiert hast.",
      button: "Blockieren", danger: true,
    });
    if (!ok) return;
  }
  try {
    await updateDoc(doc(db, "users", S.uid), { blocked: block ? arrayUnion(uid) : arrayRemove(uid) });
    toast(block ? "Kontakt blockiert" : "Kontakt freigegeben");
  } catch (e) { toast("Fehler: " + errText(e), true); }
}

function openGroupInfo() {
  const c = S.activeChat;
  if (!c || c.type !== "group") return;
  const membersHtml = c.members.map((uid) => {
    const u = S.users.get(uid);
    return `<div class="member">${avatarHtml(u?.photo, u?.name, "s", { online: !!u?.online })}
      <div class="meta"><div>${esc(u?.name || "…")}${uid === S.uid ? " (Du)" : ""}</div><div class="sub">${esc(u?.about || u?.publicId || "")}</div></div>
      ${uid === c.createdBy ? '<span class="badge">Admin</span>' : ""}</div>`;
  }).join("");
  openSheet(`
    <div class="center-col">
      <label style="cursor:pointer">${avatarHtml(c.photo, c.name, "l", { group: true })}
        <input type="file" id="giPhoto" accept="image/*" hidden></label>
      <button class="name-edit" id="giRename">${esc(c.name || "Gruppe")} ${ic("edit")}</button>
      <div class="muted">${c.members.length} Mitglieder</div>
    </div>
    <div class="row" style="margin-top:20px">
      <span class="label" style="margin:0;flex:1">Mitglieder</span>
      <button class="btn-ghost" id="giAdd">${ic("userAdd")} Hinzufügen</button>
    </div>
    ${membersHtml}
    <button class="btn-ghost full" id="giMute">${ic(isMuted(c.id) ? "bell" : "bellOff")} ${isMuted(c.id) ? "Benachrichtigungen einschalten" : "Stummschalten"}</button>
    <button class="btn-ghost full" id="giLeave" style="color:var(--danger)">${ic("logout")} Gruppe verlassen</button>`);
  $("#giAdd").onclick = () => openFindUser({
    title: "Mitglied hinzufügen", button: "Hinzufügen",
    onPick: async (u) => {
      await updateDoc(doc(db, "chats", c.id), { members: arrayUnion(u.uid) });
      toast(`${u.name} hinzugefügt`); closeSheet();
    },
  });
  $("#giRename").onclick = async () => {
    const name = await askText({ title: "Gruppenname", value: c.name || "" });
    if (name) await updateDoc(doc(db, "chats", c.id), { name: name.slice(0, 40) });
  };
  $("#giPhoto").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const photo = await compressAvatar(f);
    await updateDoc(doc(db, "chats", c.id), { photo }); closeSheet();
  };
  $("#giMute").onclick = () => { const now = toggleMute(c.id); toast(now ? "Gruppe stummgeschaltet" : "Benachrichtigungen an"); closeSheet(); renderChatList(); };
  $("#giLeave").onclick = () => leaveGroup(c);
}

async function leaveGroup(c) {
  const ok = await askConfirm({ title: "Gruppe verlassen?", text: "Du erhältst danach keine Nachrichten mehr aus dieser Gruppe.", button: "Verlassen", danger: true });
  if (!ok) return;
  await updateDoc(doc(db, "chats", c.id), { members: arrayRemove(S.uid) });
  history.back();
}

/* ============================ Einstellungen ============================ */
function renderSettings() {
  const me = S.me;
  if (!me) return;
  const p = prefs();
  const lock = lockCfg();
  const notifState = notificationState();
  const blockedCount = (me.blocked || []).length;
  const row = (key, icon, title, sub, right = ic("chevron"), cls = "") =>
    `<button class="set-row ${cls}" data-set="${key}"><span class="sic">${ic(icon)}</span><span class="stxt"><b>${title}</b>${sub ? `<span>${sub}</span>` : ""}</span>${right ? `<span class="chev">${right}</span>` : ""}</button>`;
  const sw = (on) => `<span class="switch ${on ? "on" : ""}"></span>`;
  $("#settingsBody").innerHTML = `
    <div class="set-profile">
      <label class="photo-pick">
        <span class="avatar-ring">${avatarHtml(me.photo, me.name, "l")}</span>
        <span class="cam-badge">${ic("camera")}</span>
        <input type="file" id="setPhoto" accept="image/*" hidden>
      </label>
      <button class="name-edit" data-set="name">${esc(me.name)} ${ic("edit")}</button>
      <button class="about-edit" data-set="about">${esc(me.about || "Info hinzufügen …")}</button>
      <div class="id-row">${idBadge(me.publicId)}<button class="icon-btn" data-set="share" title="ID teilen">${ic("share")}</button></div>
    </div>

    <div class="set-title">Sicherheit</div>
    <div class="set-group">
      ${row("password", "key", "Konto-Passwort", me.hasPassword ? "Aktiv – Anmeldung mit ID + Passwort möglich" : "Nicht festgelegt – Konto ist an dieses Gerät gebunden")}
      ${row("lock", "lock", "App-Sperre", lock ? (lock.type === "pin" ? `PIN (${lock.len} Ziffern)` : "Passwort") : "Aus")}
    </div>

    <div class="set-title">Benachrichtigungen</div>
    <div class="set-group">
      ${row("notify", "bell", "Benachrichtigungen", notifState.text, sw(p.notify && notifState.ok))}
      ${row("sound", "bell", "Töne in der App", "Kurzer Ton bei neuen Nachrichten", sw(p.sound))}
    </div>

    <div class="set-title">Privatsphäre</div>
    <div class="set-group">
      ${row("receipts", "doneAll", "Lesebestätigungen", "Wenn aus, siehst du auch keine Lesebestätigungen anderer", sw(me.readReceipts !== false))}
      ${row("blocked", "block", "Blockierte Kontakte", blockedCount ? `${blockedCount} blockiert` : "Niemand blockiert")}
    </div>

    <div class="set-title">Anrufe</div>
    <div class="set-group">
      ${row("pip", "pip", "Bild-in-Bild erlauben", pipSupported() ? "Videoanruf läuft im kleinen Fenster weiter" : "Wird hier nicht unterstützt", sw(p.pip))}
    </div>

    ${installPrompt || (isIOS() && !isStandalone()) || me.hasPassword ? `<div class="set-title">App</div><div class="set-group">
      ${installPrompt || (isIOS() && !isStandalone()) ? row("install", "download", "App installieren", "Nexa auf den Startbildschirm legen") : ""}
      ${me.hasPassword ? row("logout", "logout", "Abmelden", "Später mit ID + Passwort wieder anmelden") : ""}
    </div>` : ""}

    <div class="set-title">Gefahrenzone</div>
    <div class="set-group">
      ${row("delete", "trash", "Konto löschen", "Löscht dein Konto und alle deine Daten", ic("chevron"), "danger")}
    </div>
    <p class="version">Nexa ${VERSION}</p>`;
  $("#setPhoto").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const photo = await compressAvatar(f); await updateDoc(doc(db, "users", S.uid), { photo }); toast("Profilbild aktualisiert"); }
    catch (er) { toast("Fehler: " + errText(er), true); }
  };
}

async function onSettingsClick(e) {
  const el = e.target.closest("[data-set]");
  if (!el) return;
  const k = el.dataset.set;
  const me = S.me;
  if (k === "name") {
    const name = await askText({ title: "Dein Name", value: me.name, max: 32 });
    if (name && name.length >= 2) await updateDoc(doc(db, "users", S.uid), { name });
  }
  if (k === "about") {
    const about = await askText({ title: "Info", value: me.about || "", max: 120, placeholder: "z. B. Gerade beschäftigt", hint: "Ein kurzer Satz, den deine Kontakte sehen." });
    if (about !== null) await updateDoc(doc(db, "users", S.uid), { about });
  }
  if (k === "share") shareId();
  if (k === "password") openPasswordSheet();
  if (k === "lock") openLockSheet();
  if (k === "notify") toggleNotifications();
  if (k === "sound") { setPref("sound", !prefs().sound); renderSettings(); }
  if (k === "receipts") await updateDoc(doc(db, "users", S.uid), { readReceipts: me.readReceipts === false });
  if (k === "blocked") openBlockedList();
  if (k === "pip") { setPref("pip", !prefs().pip); try { NATIVE?.setPipAllowed(prefs().pip); } catch {} renderSettings(); }
  if (k === "install") doInstall();
  if (k === "logout") logout();
  if (k === "delete") openDeleteAccount();
}

function shareId() {
  const id = S.me?.publicId;
  const text = `Schreib mir auf Nexa! Meine ID: ${id}\n${location.origin}${location.pathname}`;
  if (navigator.share) navigator.share({ title: "Nexa", text }).catch(() => {});
  else navigator.clipboard?.writeText(text).then(() => toast("Einladung kopiert"));
}

function openBlockedList() {
  const list = S.me?.blocked || [];
  list.forEach(watchUser);
  openSheet(`
    <h2>Blockierte Kontakte</h2>
    ${list.length ? list.map((uid) => {
      const u = S.users.get(uid);
      return `<div class="member">${avatarHtml(u?.photo, u?.name, "s", { gone: u?.deleted })}
        <div class="meta"><div>${esc(u?.name || "…")}</div><div class="sub">${esc(u?.publicId || "")}</div></div>
        <button class="btn-ghost" data-unblock="${esc(uid)}">Freigeben</button></div>`;
    }).join("") : '<p class="muted">Du hast niemanden blockiert.</p>'}`);
  $("#sheetBody").onclick = async (e) => {
    const b = e.target.closest("[data-unblock]");
    if (!b) return;
    await updateDoc(doc(db, "users", S.uid), { blocked: arrayRemove(b.dataset.unblock) });
    closeSheet(); toast("Kontakt freigegeben");
  };
}

/* ---------- Konto-Passwort ---------- */
function openPasswordSheet() {
  const has = !!S.me?.hasPassword;
  openSheet(`
    <h2>${has ? "Passwort ändern" : "Konto-Passwort festlegen"}</h2>
    <p class="muted" style="margin-top:0">Mit Nexa-ID <b>${esc(S.me.publicId)}</b> und diesem Passwort meldest du dich auf jedem Gerät an – auch wenn dieses Gerät verloren geht.</p>
    ${has ? `<label class="label">Aktuelles Passwort</label><input id="pwOld" class="input" type="password" autocomplete="current-password">` : ""}
    <label class="label">Neues Passwort</label>
    <input id="pwNew" class="input" type="password" autocomplete="new-password" placeholder="Mindestens 8 Zeichen">
    <div class="field-gap" style="height:10px"></div>
    <input id="pwNew2" class="input" type="password" autocomplete="new-password" placeholder="Passwort wiederholen">
    <div id="pwErr"></div>
    <button id="pwGo" class="btn-primary">${ic("key")} Speichern</button>`);
  $("#pwGo").onclick = async () => {
    const err = (t) => { $("#pwErr").innerHTML = `<div class="error">${esc(t)}</div>`; };
    const pw = $("#pwNew").value, pw2 = $("#pwNew2").value;
    if (pw.length < 8) return err("Das Passwort braucht mindestens 8 Zeichen.");
    if (pw !== pw2) return err("Die Passwörter stimmen nicht überein.");
    const btn = $("#pwGo"); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>';
    try {
      const email = idEmail(S.me.publicId);
      if (!has) {
        await linkWithCredential(auth.currentUser, EmailAuthProvider.credential(email, pw));
      } else {
        await reauthenticateWithCredential(auth.currentUser, EmailAuthProvider.credential(email, $("#pwOld").value));
        await updatePassword(auth.currentUser, pw);
      }
      await updateDoc(doc(db, "users", S.uid), { hasPassword: true });
      closeSheet();
      toast(has ? "Passwort geändert" : "Passwort festgelegt – du kannst dich jetzt mit ID + Passwort anmelden");
    } catch (e) {
      err(errText(e));
      btn.disabled = false; btn.innerHTML = `${ic("key")} Speichern`;
    }
  };
}

async function logout() {
  const ok = await askConfirm({ title: "Abmelden?", text: `Du kannst dich jederzeit mit deiner ID ${S.me.publicId} und deinem Passwort wieder anmelden.`, button: "Abmelden" });
  if (!ok) return;
  setOnline(false);
  await signOut(auth).catch(() => {});
  location.reload();
}

/* ============================ App-Sperre ============================ */
const lockCfg = () => LS.get("nexa-lock", null);
let lockTries = 0, lockUntil = 0;

async function checkCode(cfg, code) { return (await sha256(cfg.salt + code)) === cfg.hash; }

function showLock() {
  const cfg = lockCfg();
  if (!cfg) return;
  $("#lock").hidden = false;
  $("#lockHint").textContent = cfg.type === "pin" ? "Gib deine PIN ein" : "Gib dein App-Passwort ein";
  const body = $("#lockBody");
  if (cfg.type === "pin") {
    let entry = "";
    body.innerHTML = `<div class="pin-dots" id="pinDots"></div>
      <div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-k="${n}">${n}</button>`).join("")}<span></span><button data-k="0">0</button><button data-k="del" aria-label="Löschen">${ic("backspace")}</button></div>`;
    const dots = () => { $("#pinDots").innerHTML = Array.from({ length: cfg.len }, (_, i) => `<i class="${i < entry.length ? "on" : ""}"></i>`).join(""); };
    dots();
    body.querySelector(".keypad").onclick = async (e) => {
      const b = e.target.closest("[data-k]");
      if (!b) return;
      if (Date.now() < lockUntil) return lockWait();
      const k = b.dataset.k;
      if (k === "del") entry = entry.slice(0, -1);
      else if (entry.length < cfg.len) entry += k;
      dots();
      if (entry.length === cfg.len) {
        if (await checkCode(cfg, entry)) unlock();
        else { entry = ""; lockFail(); dots(); }
      }
    };
  } else {
    body.innerHTML = `<input id="lockPw" class="input" type="password" placeholder="App-Passwort" autocomplete="current-password">
      <button id="lockGo" class="btn-primary">Entsperren</button>`;
    const go = async () => {
      if (Date.now() < lockUntil) return lockWait();
      if (await checkCode(cfg, $("#lockPw").value)) unlock();
      else { $("#lockPw").value = ""; lockFail(); }
    };
    $("#lockGo").onclick = go;
    $("#lockPw").addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
    setTimeout(() => $("#lockPw")?.focus(), 150);
  }
  body.insertAdjacentHTML("beforeend", '<button id="lockForgot" class="link-btn">Vergessen?</button>');
  $("#lockForgot").onclick = lockForgot;
}
function unlock() { lockTries = 0; $("#lock").hidden = true; $("#lockBody").innerHTML = ""; }
function lockFail() {
  lockTries++;
  const inner = $("#lock .lock-inner");
  inner.classList.remove("shake"); void inner.offsetWidth; inner.classList.add("shake");
  navigator.vibrate?.(200);
  if (lockTries >= 5) { lockUntil = Date.now() + 30000; lockTries = 0; lockWait(); }
  else $("#lockHint").textContent = `Falsch – noch ${5 - lockTries} Versuche`;
}
function lockWait() {
  const s = Math.ceil((lockUntil - Date.now()) / 1000);
  $("#lockHint").textContent = `Zu viele Versuche. Bitte ${s} Sekunden warten.`;
}
function lockForgot() {
  const hasPw = !!S.me?.hasPassword;
  $("#lockHint").innerHTML = hasPw
    ? `Du kannst die Sperre entfernen, indem du dich abmeldest und mit ID + Konto-Passwort neu anmeldest. <button id="lockReset" class="link-btn">Abmelden &amp; Sperre entfernen</button>`
    : "Ohne Code kommst du nicht in die App. Da kein Konto-Passwort festgelegt ist, lässt sich das Konto nicht wiederherstellen.";
  $("#lockReset")?.addEventListener("click", async () => {
    LS.del("nexa-lock");
    await signOut(auth).catch(() => {});
    location.reload();
  });
}

function openLockSheet() {
  const cur = lockCfg();
  let type = cur?.type || "pin";
  const render = () => {
    openSheet(`
      <h2>App-Sperre</h2>
      <p class="muted" style="margin-top:0">Schützt Nexa auf diesem Gerät. Die Sperre greift beim Öffnen und nach 30 Sekunden im Hintergrund.</p>
      ${cur ? `<label class="label">Aktueller Code</label><input id="lkOld" class="input" type="password" ${cur.type === "pin" ? 'inputmode="numeric"' : ""} autocomplete="off">` : ""}
      <label class="label">Art der Sperre</label>
      <div class="seg">
        <button data-type="off" class="${cur && type === "off" ? "on" : ""}" ${cur ? "" : "hidden"}>Aus</button>
        <button data-type="pin" class="${type === "pin" ? "on" : ""}">PIN</button>
        <button data-type="password" class="${type === "password" ? "on" : ""}">Passwort</button>
      </div>
      <div ${type === "off" ? "hidden" : ""}>
        <label class="label">${type === "pin" ? "Neue PIN (4–6 Ziffern)" : "Neues App-Passwort (mind. 6 Zeichen)"}</label>
        <input id="lkNew" class="input" type="password" ${type === "pin" ? 'inputmode="numeric" maxlength="6"' : ""} autocomplete="off">
        <div style="height:10px"></div>
        <input id="lkNew2" class="input" type="password" ${type === "pin" ? 'inputmode="numeric" maxlength="6"' : ""} autocomplete="off" placeholder="Wiederholen">
      </div>
      <div id="lkErr"></div>
      <button id="lkGo" class="btn-primary">${ic("lock")} ${type === "off" ? "Sperre ausschalten" : "Speichern"}</button>`);
    $("#sheetBody").querySelectorAll("[data-type]").forEach((b) => { b.onclick = () => { type = b.dataset.type; render(); }; });
    $("#lkGo").onclick = async () => {
      const err = (t) => { $("#lkErr").innerHTML = `<div class="error">${esc(t)}</div>`; };
      if (cur && !(await checkCode(cur, $("#lkOld").value))) return err("Der aktuelle Code ist falsch.");
      if (type === "off") { LS.del("nexa-lock"); closeSheet(); toast("App-Sperre ausgeschaltet"); renderSettings(); return; }
      const a = $("#lkNew").value, b = $("#lkNew2").value;
      if (type === "pin" && !/^\d{4,6}$/.test(a)) return err("Die PIN muss aus 4 bis 6 Ziffern bestehen.");
      if (type === "password" && a.length < 6) return err("Das Passwort braucht mindestens 6 Zeichen.");
      if (a !== b) return err("Die Eingaben stimmen nicht überein.");
      const salt = randomSalt();
      LS.set("nexa-lock", { type, salt, hash: await sha256(salt + a), len: a.length });
      closeSheet(); toast("App-Sperre gespeichert"); renderSettings();
    };
  };
  render();
}

/* ============================ Benachrichtigungen ============================ */
function notificationState() {
  if (NATIVE) {
    let ok = true;
    try { ok = NATIVE.notificationsAllowed(); } catch {}
    return { ok, text: ok ? "Bei neuen Nachrichten und Anrufen" : "In den Android-Einstellungen erlauben" };
  }
  if (!("Notification" in window)) return { ok: false, text: isIOS() ? "Erst Nexa zum Home-Bildschirm hinzufügen" : "Von diesem Browser nicht unterstützt" };
  if (Notification.permission === "denied") return { ok: false, text: "Im Browser blockiert – in den Website-Einstellungen erlauben" };
  if (Notification.permission === "default") return { ok: false, text: "Antippen, um Benachrichtigungen zu erlauben" };
  return { ok: true, text: "Bei neuen Nachrichten und Anrufen, solange Nexa im Hintergrund läuft" };
}

async function toggleNotifications() {
  const p = prefs();
  const st = notificationState();
  if (p.notify && st.ok) { setPref("notify", false); renderSettings(); return; }
  setPref("notify", true);
  if (NATIVE) { try { NATIVE.requestNotifications(); } catch {} setTimeout(renderSettings, 1500); renderSettings(); return; }
  if ("Notification" in window && Notification.permission === "default") {
    const r = await Notification.requestPermission();
    if (r === "granted") notify({ title: "Nexa", body: "Benachrichtigungen sind eingeschaltet ✓", tag: "test" });
  }
  renderSettings();
}

function onIncomingMessage(c) {
  if (isMuted(c.id)) return;
  if (c.type !== "group" && isBlocked(c.lastSenderId)) return;
  const visible = document.visibilityState === "visible";
  if (visible && S.activeId === c.id) return;
  const d = chatDisplay(c);
  const body = c.type === "group" ? `${nameOf(c.lastSenderId)}: ${c.lastMessage}` : c.lastMessage;
  if (visible) {
    showBanner(c.id, d, body);
    if (prefs().sound) beep();
  } else {
    notify({ title: d.title, body, tag: c.id, chatId: c.id });
  }
}

async function notify({ title, body, tag = "", chatId = "", call = false }) {
  if (!prefs().notify) return;
  if (NATIVE) { try { NATIVE.notify(title, body, tag, chatId, call); } catch {} return; }
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const opts = { body, tag, icon: "icon-192.png", badge: "icon-192.png", data: { chatId }, renotify: !!tag, requireInteraction: call };
    if (reg) await reg.showNotification(title, opts);
    else new Notification(title, opts);
  } catch {}
}

let bannerTimer;
function showBanner(chatId, d, body) {
  const b = $("#banner");
  b.dataset.chat = chatId;
  b.innerHTML = `${avatarHtml(d.photo, d.title, "s", { group: d.group })}<span class="meta"><span class="title" style="display:block">${esc(d.title)}</span><span class="preview" style="display:block">${esc(body)}</span></span>`;
  b.hidden = false;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => (b.hidden = true), 4000);
}

let audioCtx;
function beep(freq = 880, dur = 0.12) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = freq; o.type = "sine";
    g.gain.setValueAtTime(0.0001, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.18, audioCtx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + dur + 0.02);
  } catch {}
}

/* ============================ Anrufliste ============================ */
function listenCallLog() {
  const handle = (key) => (snap) => {
    S.callLog[key] = snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }));
    S.callLog[key].forEach((c) => watchUser(key === "in" ? c.callerId : c.calleeId));
    if (S.tab === "calls") renderCalls();
    updateBadges();
  };
  onSnapshot(query(collection(db, "calls"), where("callerId", "==", S.uid)), handle("out"), () => {});
  onSnapshot(query(collection(db, "calls"), where("calleeId", "==", S.uid)), handle("in"), () => {});
}

function callKind(c) {
  const incoming = c.calleeId === S.uid;
  const stale = c.status === "ringing" && Date.now() - ms(c.createdAt) > 60000;
  if (c.answeredAt || c.status === "accepted") return incoming ? "in" : "out";
  if (incoming) return c.status === "declined" ? "declined" : (c.status === "missed" || c.status === "ended" || stale) ? "missed" : "ringing";
  return c.status === "declined" ? "refused" : "noanswer";
}

function renderCalls() {
  const list = $("#callList");
  const all = [...S.callLog.in, ...S.callLog.out].sort((a, b) => ms(b.createdAt) - ms(a.createdAt)).slice(0, 150);
  if (!all.length) {
    list.innerHTML = `<div class="list-empty"><div class="empty-icon">${ic("call")}</div><h3>Noch keine Anrufe</h3><p class="muted">Starte einen Anruf über das Hörer-Symbol in einem Chat.</p></div>`;
    return;
  }
  const label = {
    in: ["callIn", "Eingehend"], out: ["callOut", "Ausgehend"], missed: ["callMissed", "Verpasst"],
    declined: ["callIn", "Abgelehnt"], refused: ["callOut", "Abgelehnt"], noanswer: ["callOut", "Nicht angenommen"], ringing: ["callIn", "Klingelt …"],
  };
  list.innerHTML = all.map((c) => {
    const peer = c.calleeId === S.uid ? c.callerId : c.calleeId;
    const u = S.users.get(peer);
    const kind = callKind(c);
    const [icon, text] = label[kind];
    const d = toDate(c.createdAt);
    const dur = c.answeredAt && c.endedAt ? ` · ${fmtDur((ms(c.endedAt) - ms(c.answeredAt)) / 1000)}` : "";
    const missed = kind === "missed";
    return `<div class="item" data-call-peer="${esc(peer)}" data-chat-id="${esc(c.chatId || "")}">
      ${avatarHtml(u?.photo, u?.name, "m", { gone: u?.deleted })}
      <div class="meta" data-open-chat>
        <div class="title ${missed ? "missed" : ""}">${esc(u?.name || "…")}</div>
        <div class="call-sub ${missed ? "missed" : ""}">${ic(icon)} ${text}${c.video ? " · Video" : ""}${dur} · ${d ? chatTime(d) + (sameDay(d, new Date()) ? "" : " " + hhmm(d)) : ""}</div>
      </div>
      ${u?.deleted || isBlocked(peer) ? "" : `<button class="icon-btn callback" data-callback="${c.video ? "video" : "audio"}" title="Zurückrufen">${ic(c.video ? "videocam" : "call")}</button>`}
    </div>`;
  }).join("");
}

async function onCallListClick(e) {
  const item = e.target.closest("[data-call-peer]");
  if (!item) return;
  const peer = item.dataset.callPeer;
  const cb = e.target.closest("[data-callback]");
  if (cb) { const chatId = await openDirectChat(peer).catch(() => item.dataset.chatId); startCallTo(peer, cb.dataset.callback === "video", chatId); return; }
  if (e.target.closest("[data-open-chat]")) {
    try { const id = await openDirectChat(peer); setTab("chats"); openChat(id); } catch (er) { toast(errText(er), true); }
  }
}

/* ============================ Anrufe (WebRTC) ============================ */
const C = {};
function resetCall() {
  Object.assign(C, {
    active: false, pc: null, local: null, ref: null, unsubs: [], pending: [], remoteSet: false,
    video: false, muted: false, camOff: false, facing: "user", status: "", timer: null,
    started: 0, ringTimeout: null, peer: null, ended: false, caller: false,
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
  $("#acceptBtn").onclick = acceptIncoming;
  $("#declineBtn").onclick = declineIncoming;
  document.addEventListener("visibilitychange", () => {
    if (!NATIVE && document.visibilityState === "hidden" && C.active && C.video && prefs().pip) enterPip(true);
  });
  ["#remoteVideo", "#localVideo"].forEach((s) => {
    $(s).addEventListener("leavepictureinpicture", updateCallButtons);
    $(s).addEventListener("enterpictureinpicture", updateCallButtons);
  });
  window.addEventListener("nexa-native-pip", (e) => $("#call").classList.toggle("native-pip", !!e.detail));
}

function updateCallButtons() {
  const m = $("#muteBtn"); m.classList.toggle("on", C.muted); m.innerHTML = ic(C.muted ? "micOff" : "mic");
  const c = $("#camBtn"); c.classList.toggle("on", C.camOff); c.innerHTML = ic(C.camOff ? "videoOff" : "videocam");
  c.hidden = !C.video; $("#flipBtn").hidden = !C.video;
  const p = $("#pipBtn");
  p.hidden = !C.video || !pipSupported() || !prefs().pip;
  p.classList.toggle("on", !!document.pictureInPictureElement);
  $("#call").classList.toggle("cam-off", C.camOff);
}

function showCallUI(peer) {
  try { NATIVE?.setCall(true, !!C.video, prefs().pip); } catch {}
  const el = $("#call");
  el.hidden = false;
  el.className = "call" + (C.video ? " video-call" : "");
  $("#callAvatar").innerHTML = avatarHtml(peer?.photo, peer?.name, "xxl");
  $("#callAvatar").classList.remove("calm");
  $("#callName").textContent = peer?.name || "";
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
      $("#callStatus").textContent = `${label} · ${h ? h + ":" : ""}${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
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
    if (pc.connectionState === "failed") hangUp("Verbindung fehlgeschlagen");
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

function callActiveChat(video) {
  const c = S.activeChat;
  if (!c || c.type === "group") return;
  startCallTo(otherMember(c), video, c.id);
}

async function startCallTo(peerUid, video, chatId) {
  if (C.active) return;
  if (isBlocked(peerUid)) { toast("Du hast diesen Kontakt blockiert.", true); return; }
  resetCall();
  Object.assign(C, { active: true, video, peer: peerUid, caller: true });
  watchUser(peerUid);
  showCallUI(S.users.get(peerUid));
  setCallStatus("ringing");
  try {
    await openMedia();
  } catch {
    toast("Kein Zugriff auf Mikrofon/Kamera. Bitte erlauben.", true);
    finishCall("Abgebrochen", 0);
    return;
  }
  try {
    C.ref = doc(collection(db, "calls"));
    C.pc = makePeer("callerCandidates");
    const offer = await C.pc.createOffer();
    await setDoc(C.ref, {
      callerId: S.uid, calleeId: peerUid, chatId: chatId || "", video, status: "ringing",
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
    toast(e?.code === "permission-denied" ? "Anruf nicht möglich." : "Anruf fehlgeschlagen: " + errText(e), true);
    C.ref = null;
    finishCall("Fehler", 0);
  }
}

async function hangUp(msg) {
  if (C.ref) {
    const upd = { status: "ended" };
    if (C.status === "connected") upd.endedAt = serverTimestamp();
    updateDoc(C.ref, upd).catch(() => {});
  }
  finishCall(typeof msg === "string" ? msg : "Anruf beendet");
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
  try { NATIVE?.setCall(false, false, prefs().pip); } catch {}
  $("#callStatus").textContent = msg;
  setTimeout(() => {
    $("#call").hidden = true;
    $("#call").classList.remove("native-pip");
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
    snap.docChanges().forEach((ch) => {
      if (ch.type !== "added" || handledCalls.has(ch.doc.id)) return;
      const d = ch.doc.data();
      const created = toDate(d.createdAt);
      if (created && Date.now() - created.getTime() > 50000) return;
      handledCalls.add(ch.doc.id);
      if (isBlocked(d.callerId) || C.active || incoming) { updateDoc(ch.doc.ref, { status: "declined" }).catch(() => {}); return; }
      showIncoming(ch.doc.id, d);
    });
  }, () => {});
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
  $("#acceptBtn").innerHTML = ic(data.video ? "videocam" : "call");
  $("#incoming").hidden = false;
  startRing();
  if (document.visibilityState !== "visible") {
    notify({ title: caller.name, body: data.video ? "Eingehender Videoanruf" : "Eingehender Anruf", tag: "call-" + id, call: true });
  }
  incoming.unsub = onSnapshot(doc(db, "calls", id), (s) => {
    const st = s.data()?.status;
    if (st !== "ringing" && incoming?.id === id && !incoming.accepting) {
      if (st === "missed" || st === "ended") notify({ title: "Verpasster Anruf", body: caller.name, tag: "call-" + id });
      hideIncoming();
    }
  });
}
function hideIncoming() {
  stopRing();
  incoming?.unsub?.();
  incoming = null;
  $("#incoming").hidden = true;
}
function declineIncoming() {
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
    await updateDoc(C.ref, { answer: { type: answer.type, sdp: answer.sdp }, status: "accepted", answeredAt: serverTimestamp() });
    listenCallDoc();
    listenCandidates("callerCandidates");
  } catch (e) {
    console.error(e);
    hangUp("Verbindung fehlgeschlagen");
  }
}

function startRing() {
  stopRing();
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const tone = () => {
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
    tone();
    ring = { ctx, iv: setInterval(tone, 2000) };
  } catch {}
}
function stopRing() {
  if (!ring) return;
  clearInterval(ring.iv);
  ring.ctx.close().catch(() => {});
  ring = null;
  navigator.vibrate?.(0);
}

/* ============================ Bild-in-Bild ============================ */
function pipSupported() {
  if (NATIVE) { try { return !!NATIVE.pipSupported(); } catch { return false; } }
  return !!document.pictureInPictureEnabled && typeof HTMLVideoElement.prototype.requestPictureInPicture === "function";
}
function pipTarget() {
  const rv = $("#remoteVideo");
  if (rv.srcObject && $("#call").classList.contains("has-video") && rv.readyState >= 1) return rv;
  const lv = $("#localVideo");
  return lv.srcObject ? lv : null;
}
async function enterPip(silent = false) {
  if (NATIVE) { if (prefs().pip && C.active && C.video) NATIVE.enterPip(); return; }
  if (!pipSupported() || !prefs().pip || document.pictureInPictureElement) return;
  const v = pipTarget();
  if (!v) { if (!silent) toast("Bild-in-Bild ist verfügbar, sobald Video läuft"); return; }
  try { await v.requestPictureInPicture(); updateCallButtons(); }
  catch { if (!silent) toast("Bild-in-Bild konnte nicht gestartet werden", true); }
}
async function exitPip() { if (document.pictureInPictureElement) await document.exitPictureInPicture().catch(() => {}); }
function togglePip() { document.pictureInPictureElement ? exitPip().then(updateCallButtons) : enterPip(); }
function setAutoPipHandler(on) {
  if (!("mediaSession" in navigator)) return;
  try { navigator.mediaSession.setActionHandler("enterpictureinpicture", on && prefs().pip ? () => enterPip(true) : null); } catch {}
}

/* ============================ App installieren ============================ */
let installPrompt = null;
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
function bindInstall() {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installPrompt = e;
    $("#installBtn").hidden = false;
  });
  window.addEventListener("appinstalled", () => { $("#installBtn").hidden = true; installPrompt = null; toast("Nexa wurde installiert"); });
  if (!NATIVE && !isStandalone() && isIOS()) $("#installBtn").hidden = false;
  $("#installBtn").addEventListener("click", doInstall);
}
async function doInstall() {
  if (installPrompt) {
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => {});
    installPrompt = null;
    $("#installBtn").hidden = true;
  } else if (isIOS()) {
    openSheet(`<h2>Nexa installieren</h2>
      <p class="muted">1. Auf das Teilen-Symbol tippen.<br>2. „Zum Home-Bildschirm“ wählen.<br>3. „Hinzufügen“ tippen.</p>
      <button class="btn-primary" data-close>Verstanden</button>`);
  }
}

/* ============================ Konto löschen ============================ */
function openDeleteAccount() {
  const hasPw = !!S.me?.hasPassword;
  openSheet(`
    <div class="center-col">
      <div class="empty-icon red">${ic("trash")}</div>
      <h2>Konto endgültig löschen</h2>
    </div>
    <p class="muted">Folgendes wird sofort und unwiderruflich gelöscht:</p>
    <ul class="del-list">
      <li>dein Profil mit Name, Info und Profilbild</li>
      <li>deine Nexa-ID <b>${esc(S.me?.publicId || "")}</b> und dein Passwort</li>
      <li>alle Nachrichten, Fotos, Videos und Sprachnachrichten, die du gesendet hast</li>
      <li>deine Mitgliedschaft in allen Chats und Gruppen</li>
      <li>alle Daten von Nexa auf diesem Gerät</li>
    </ul>
    ${hasPw ? `<label class="label">Zur Sicherheit: dein Konto-Passwort</label><input id="delPw" class="input" type="password" autocomplete="current-password">` : ""}
    <div id="delStatus" class="muted small" style="margin-top:12px"></div>
    <button id="holdDel" class="hold-btn"><span class="hold-fill"></span><span class="hold-label">${ic("trash")} 3 Sekunden gedrückt halten</span></button>
    <button class="btn-ghost full" data-close>Abbrechen</button>`);

  const btn = $("#holdDel");
  let timer = null;
  const cancel = () => {
    if (!timer) return;
    clearTimeout(timer); timer = null;
    btn.classList.remove("holding");
  };
  const start = (e) => {
    e.preventDefault();
    if (btn.disabled || timer) return;
    if (hasPw && !$("#delPw").value) { $("#delStatus").innerHTML = '<span class="error">Bitte zuerst dein Passwort eingeben.</span>'; return; }
    btn.classList.add("holding");
    timer = setTimeout(async () => {
      timer = null;
      btn.classList.remove("holding"); btn.classList.add("done"); btn.disabled = true;
      $("#sheet").querySelectorAll("[data-close]").forEach((b) => (b.disabled = true));
      try {
        await deleteAccount((t) => { $("#delStatus").textContent = t; }, hasPw ? $("#delPw").value : null);
      } catch (er) {
        console.error(er);
        $("#delStatus").innerHTML = `<span class="error">${esc(errText(er))}</span>`;
        btn.classList.remove("done"); btn.disabled = false;
        $("#sheet").querySelectorAll("[data-close]").forEach((b) => (b.disabled = false));
      }
    }, 3000);
  };
  btn.addEventListener("pointerdown", start);
  ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => btn.addEventListener(ev, cancel));
  btn.addEventListener("contextmenu", (e) => e.preventDefault());
  btn.addEventListener("keydown", (e) => e.preventDefault()); // nicht per Tastatur auslösbar – kein Versehen
}

async function deleteAccount(status, password) {
  const uid = S.uid;
  const user = auth.currentUser;
  if (!uid || !user) return;

  // 0. Bei Passwort-Konten zuerst bestätigen – sonst würde Firebase das Löschen am Ende verweigern
  if (password) {
    status("Prüfe Passwort …");
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(idEmail(S.me.publicId), password));
  }
  if (C.active) await hangUp();
  const chats = [...S.chats];

  // 1. Eigene Nachrichten (inkl. Medien) in allen Chats löschen
  let i = 0;
  for (const c of chats) {
    i++;
    status(`Lösche deine Nachrichten … (${i}/${chats.length})`);
    const mine = await getDocs(query(collection(db, "chats", c.id, "messages"), where("senderId", "==", uid)));
    for (const m of mine.docs) {
      if (m.data().chunks) {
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
  closeChatSubs();
  for (const c of chats) {
    const upd = { members: arrayRemove(uid), [`typing.${uid}`]: null, [`lastRead.${uid}`]: null };
    if (c.lastSenderId === uid) Object.assign(upd, { lastMessage: "Konto gelöscht", lastSenderId: null });
    await updateDoc(doc(db, "chats", c.id), upd).catch(() => {});
  }

  // 3. ID und Profil löschen
  status("Lösche Profil und Nexa-ID …");
  if (S.me?.publicId) await deleteDoc(doc(db, "publicIds", S.me.publicId)).catch(() => {});
  S.userSubs.forEach((unsub) => unsub());
  S.userSubs.clear();
  await deleteDoc(doc(db, "users", uid));

  // 4. Anmeldung entfernen und alle lokalen Daten leeren
  status("Entferne Anmeldung …");
  await deleteUser(user).catch(() => signOut(auth));
  try { localStorage.clear(); sessionStorage.clear(); } catch {}
  try { (await caches.keys()).forEach((k) => caches.delete(k)); } catch {}
  try { NATIVE?.accountDeleted(); } catch {}
  status("Fertig. Dein Konto wurde gelöscht.");
  setTimeout(() => location.reload(), 1500);
}

/* ============================ Los geht's ============================ */
init();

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
  getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, doc, getDoc, getDocs, setDoc, updateDoc, addDoc, deleteDoc, collection, query, where,
  orderBy, limit, onSnapshot, serverTimestamp, runTransaction, arrayUnion, arrayRemove, deleteField, writeBatch, Timestamp, getCountFromServer,
  collectionGroup, getDocsFromCache,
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
const VERSION = "11.0";
const QR_LIB = "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js";
const SCAN_LIB = "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js";
const MAX_FILE_MB = 15;
const PAGE = 40; // Nachrichten pro Ladeschritt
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
  archive: "M20.54 5.23l-1.39-1.68C18.88 3.21 18.47 3 18 3H6c-.47 0-.88.21-1.16.55L3.46 5.23C3.17 5.57 3 6.02 3 6.5V19c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V6.5c0-.48-.17-.93-.46-1.27zM12 17.5L6.5 12H10v-2h4v2h3.5L12 17.5zM5.12 5l.81-1h12l.94 1H5.12z",
  pin: "M16 9V4h1c.55 0 1-.45 1-1s-.45-1-1-1H7c-.55 0-1 .45-1 1s.45 1 1 1h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3z",
  star: "M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z",
  forward: "M14 9V5l7 7-7 7v-4.1c-5 0-8.5 1.6-11 5.1 1-5 4-10 11-11z",
  palette: "M12 3a9 9 0 000 18c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8zm-5.5 9c-.83 0-1.5-.67-1.5-1.5S5.67 9 6.5 9 8 9.67 8 10.5 7.33 12 6.5 12zm3-4C8.67 8 8 7.33 8 6.5S8.67 5 9.5 5s1.5.67 1.5 1.5S10.33 8 9.5 8zm5 0c-.83 0-1.5-.67-1.5-1.5S13.67 5 14.5 5s1.5.67 1.5 1.5S15.33 8 14.5 8zm3 4c-.83 0-1.5-.67-1.5-1.5S16.67 9 17.5 9s1.5.67 1.5 1.5-.67 1.5-1.5 1.5z",
  brush: "M7 14c-1.66 0-3 1.34-3 3 0 1.31-1.16 2-2 2 .92 1.22 2.49 2 4 2 2.21 0 4-1.79 4-4 0-1.66-1.34-3-3-3zm13.71-9.37l-1.34-1.34a.996.996 0 00-1.41 0L9 12.25 11.75 15l8.96-8.96a.996.996 0 000-1.41z",
  text: "M2.5 4v3h5v12h3V7h5V4h-13zm19 5h-9v3h3v7h3v-7h3V9z",
  radioOn: "M12 7a5 5 0 100 10 5 5 0 000-10zm0-5a10 10 0 100 20 10 10 0 000-20zm0 18a8 8 0 110-16 8 8 0 010 16z",
  radioOff: "M12 2a10 10 0 100 20 10 10 0 000-20zm0 18a8 8 0 110-16 8 8 0 010 16z",
  up: "M7.41 15.41L12 10.83l4.59 4.58L18 14l-6-6-6 6z",
  down: "M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z",
  bookmark: "M17 3H7c-1.1 0-2 .9-2 2v16l7-3 7 3V5c0-1.1-.9-2-2-2z",
  timer: "M15 1H9v2h6V1zm-4 13h2V8h-2v6zm8.03-6.61l1.42-1.42c-.43-.51-.9-.99-1.41-1.41l-1.42 1.42A8.962 8.962 0 0012 4c-4.97 0-9 4.03-9 9s4.02 9 9 9 9-4.03 9-9c0-2.12-.74-4.07-1.97-5.61zM12 20c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z",
  poll: "M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM9 17H7v-7h2v7zm4 0h-2V7h2v10zm4 0h-2v-4h2v4z",
  emoji: "M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm3.5-9c.83 0 1.5-.67 1.5-1.5S16.33 8 15.5 8 14 8.67 14 9.5s.67 1.5 1.5 1.5zm-7 0c.83 0 1.5-.67 1.5-1.5S9.33 8 8.5 8 7 8.67 7 9.5 7.67 11 8.5 11zm3.5 6.5c2.33 0 4.31-1.46 5.11-3.5H6.89c.8 2.04 2.78 3.5 5.11 3.5z",
  fingerprint: "M17.81 4.47c-.08 0-.16-.02-.23-.06C15.66 3.42 14 3 12.01 3c-1.98 0-3.86.47-5.57 1.41-.24.13-.54.04-.68-.2-.13-.24-.04-.55.2-.68C7.82 2.52 9.86 2 12.01 2c2.13 0 3.99.47 6.03 1.52.25.13.34.43.21.67-.09.18-.26.28-.44.28zM3.5 9.72c-.1 0-.2-.03-.29-.09-.23-.16-.28-.47-.12-.7.99-1.4 2.25-2.5 3.75-3.27C9.98 4.04 14 4.03 17.15 5.65c1.5.77 2.76 1.86 3.75 3.25.16.22.11.54-.12.7-.23.16-.54.11-.7-.12-.9-1.26-2.04-2.25-3.39-2.94-2.87-1.47-6.54-1.47-9.4.01-1.36.7-2.5 1.7-3.4 2.96-.08.14-.23.21-.39.21zm6.25 12.07c-.13 0-.26-.05-.35-.15-.87-.87-1.34-1.43-2.01-2.64-.69-1.23-1.05-2.73-1.05-4.34 0-2.97 2.54-5.39 5.66-5.39s5.66 2.42 5.66 5.39c0 .28-.22.5-.5.5s-.5-.22-.5-.5c0-2.42-2.09-4.39-4.66-4.39-2.57 0-4.66 1.97-4.66 4.39 0 1.44.32 2.77.93 3.85.64 1.15 1.08 1.64 1.85 2.42.19.2.19.51 0 .71-.11.1-.24.15-.37.15zm7.17-1.85c-1.19 0-2.24-.3-3.1-.89-1.49-1.01-2.38-2.65-2.38-4.39 0-.28.22-.5.5-.5s.5.22.5.5c0 1.41.72 2.74 1.94 3.56.71.48 1.54.71 2.54.71.24 0 .64-.03 1.04-.1.27-.05.53.13.58.41.05.27-.13.53-.41.58-.57.11-1.07.12-1.21.12zM14.91 22c-.04 0-.09-.01-.13-.02-1.59-.44-2.63-1.03-3.72-2.1-1.4-1.39-2.17-3.24-2.17-5.22 0-1.62 1.38-2.94 3.08-2.94 1.7 0 3.08 1.32 3.08 2.94 0 1.07.93 1.94 2.08 1.94s2.08-.87 2.08-1.94c0-3.77-3.25-6.83-7.25-6.83-2.84 0-5.44 1.58-6.61 4.03-.39.81-.59 1.76-.59 2.8 0 .78.07 2.01.67 3.61.1.26-.03.55-.29.64-.26.1-.55-.04-.64-.29-.49-1.31-.73-2.61-.73-3.96 0-1.2.23-2.29.68-3.24 1.33-2.79 4.28-4.6 7.51-4.6 4.55 0 8.25 3.51 8.25 7.83 0 1.62-1.38 2.94-3.08 2.94s-3.08-1.32-3.08-2.94c0-1.07-.93-1.94-2.08-1.94s-2.08.87-2.08 1.94c0 1.71.66 3.31 1.87 4.51.95.94 1.86 1.46 3.27 1.85.27.07.42.35.35.61-.05.23-.26.38-.47.38z",
  bolt: "M11 21h-1l1-7H7.5c-.58 0-.57-.32-.38-.66.19-.34.05-.08.07-.12C8.48 10.94 10.42 7.54 13 3h1l-1 7h3.5c.49 0 .56.33.47.51l-.07.15C12.96 17.55 11 21 11 21z",
  sparkle: "M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4z",
  schedule: "M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z",
  dictate: "M12 15c1.66 0 2.99-1.34 2.99-3L15 6c0-1.66-1.34-3-3-3S9 4.34 9 6v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 15 6.7 12H5c0 3.42 2.72 6.23 6 6.72V22h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z",
  eye: "M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z",
  once: "M12 2a10 10 0 100 20 10 10 0 000-20zm1 15h-2v-6H9.5V9.2L12.6 7H13v10z",
  undo: "M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z",
  brush: "M7 14c-1.66 0-3 1.34-3 3 0 1.31-1.16 2-2 2 .92 1.22 2.49 2 4 2 2.21 0 4-1.79 4-4 0-1.66-1.34-3-3-3zm13.71-9.37l-1.34-1.34a.996.996 0 00-1.41 0L9 12.25 11.75 15l8.96-8.96a.996.996 0 000-1.41z",
  alarm: "M22 5.72l-4.6-3.86-1.29 1.53 4.6 3.86L22 5.72zM7.88 3.39L6.6 1.86 2 5.71l1.29 1.53 4.59-3.85zM12.5 8H11v6l4.75 2.85.75-1.23-4-2.37V8zM12 4c-4.97 0-9 4.03-9 9s4.02 9 9 9a9 9 0 000-18zm0 16c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z",
  shield: "M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm0 10.99h7c-.53 4.12-3.28 7.79-7 8.94V12H5V6.3l7-3.11v8.8z",
  eyeOff: "M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46A11.804 11.804 0 001 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2z",
  flip: "M9 12c0 1.66 1.34 3 3 3s3-1.34 3-3-1.34-3-3-3-3 1.34-3 3zm8-8h-2.17L13 2H9L7.17 4H5c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h4v-2H5V6h4.05l1.83-2h2.24l1.83 2H19v12h-4v2h4c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm-5 13l3-3h-2V9h-2v5h-2l3 3z",
  dice: "M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM7.5 18c-.83 0-1.5-.67-1.5-1.5S6.67 15 7.5 15s1.5.67 1.5 1.5S8.33 18 7.5 18zm0-9C6.67 9 6 8.33 6 7.5S6.67 6 7.5 6 9 6.67 9 7.5 8.33 9 7.5 9zm4.5 4.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm4.5 4.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm0-9c-.83 0-1.5-.67-1.5-1.5S15.67 6 16.5 6s1.5.67 1.5 1.5S17.33 9 16.5 9z",
  speak: "M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0014 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z",
  stats: "M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM9 17H7v-7h2v7zm4 0h-2V7h2v10zm4 0h-2v-4h2v4z",
  note: "M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM21 5.59L18.41 3 15 6.41 18.59 10 21 7.59z",
  checkBox: "M19 3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.11 0 2-.9 2-2V5c0-1.1-.89-2-2-2zm-9 14l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z",
  bolt2: "M7 2v11h3v9l7-12h-4l4-8z",
  stopIc: "M6 6h12v12H6z",
  hand: "M21 7c0-1.38-1.12-2.5-2.5-2.5-.17 0-.34.02-.5.05V4c0-1.38-1.12-2.5-2.5-2.5-.23 0-.46.03-.67.09C14.46.66 13.56 0 12.5 0c-1.23 0-2.25.89-2.46 2.06C9.87 2.02 9.69 2 9.5 2 8.12 2 7 3.12 7 4.5v5.89c-.34-.31-.76-.54-1.22-.66L5 9.52c-.83-.23-1.7.09-2.19.83-.38.57-.4 1.31-.05 1.9l3.32 5.6C7.6 21.07 10.43 24 14 24c3.87 0 7-3.13 7-7V7z",
  cc: "M19 4H5a2 2 0 00-2 2v12a2 2 0 002 2h14c1.1 0 2-.9 2-2V6a2 2 0 00-2-2zm-8 7H9.5v-.5h-2v3h2V13H11v1c0 .55-.45 1-1 1H7c-.55 0-1-.45-1-1v-4c0-.55.45-1 1-1h3c.55 0 1 .45 1 1v1zm7 0h-1.5v-.5h-2v3h2V13H18v1c0 .55-.45 1-1 1h-3c-.55 0-1-.45-1-1v-4c0-.55.45-1 1-1h3c.55 0 1 .45 1 1v1z",
  holdIc: "M6 19h4V5H6v14zm8-14v14h4V5h-4z",
  blurIc: "M6 13c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1zm0 4c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1zm0-8c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1zm-3 .5c-.28 0-.5.22-.5.5s.22.5.5.5.5-.22.5-.5-.22-.5-.5-.5zM6 5c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1zm15 5.5c.28 0 .5-.22.5-.5s-.22-.5-.5-.5-.5.22-.5.5.22.5.5.5zM14 7c.55 0 1-.45 1-1s-.45-1-1-1-1 .45-1 1 .45 1 1 1zm0-3.5c.28 0 .5-.22.5-.5s-.22-.5-.5-.5-.5.22-.5.5.22.5.5.5zm-11 10c-.28 0-.5.22-.5.5s.22.5.5.5.5-.22.5-.5-.22-.5-.5-.5zm7 7c-.28 0-.5.22-.5.5s.22.5.5.5.5-.22.5-.5-.22-.5-.5-.5zm0-17c.28 0 .5-.22.5-.5s-.22-.5-.5-.5-.5.22-.5.5.22.5.5.5zM10 7c.55 0 1-.45 1-1s-.45-1-1-1-1 .45-1 1 .45 1 1 1zm0 5.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5zm8 .5c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1zm0 4c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1zm0-8c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1zm0-4c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1zm3 8.5c-.28 0-.5.22-.5.5s.22.5.5.5.5-.22.5-.5-.22-.5-.5-.5zM14 17c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1zm0 3.5c-.28 0-.5.22-.5.5s.22.5.5.5.5-.22.5-.5-.22-.5-.5-.5zm-4-12c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5zm0 8.5c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1zm4-4.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5zm0-4c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5z",
  radio: "M3.24 6.15C2.51 6.43 2 7.17 2 8v12a2 2 0 002 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2H8.3l8.26-3.34L15.88 1 3.24 6.15zM7 20c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3zm13-8h-2v-2h-2v2H4V8h16v4z",
  list: "M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z",
  crop: "M17 15h2V7c0-1.1-.9-2-2-2H9v2h8v8zM7 17V1H5v4H1v2h4v10c0 1.1.9 2 2 2h10v4h2v-4h4v-2H7z",
  rotate: "M15.55 5.55L11 1v3.07C7.06 4.56 4 7.92 4 12s3.05 7.44 7 7.93v-2.02c-2.84-.48-5-2.94-5-5.91s2.16-5.43 5-5.91V10l4.55-4.45zM19.93 11a7.906 7.906 0 00-1.62-3.89l-1.42 1.42c.54.75.88 1.6 1.02 2.47h2.02zM13 17.9v2.02c1.39-.17 2.74-.71 3.9-1.61l-1.44-1.44c-.75.54-1.59.89-2.46 1.03zm3.89-2.42l1.42 1.41c.9-1.16 1.45-2.5 1.62-3.89h-2.02c-.14.87-.48 1.72-1.02 2.48z",
  filterIc: "M19.02 10v9H5V5h9V3H5.02c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2v-9h-2zM17 10l.94-2.06L20 7l-2.06-.94L17 4l-.94 2.06L14 7l2.06.94zm-3.75.75L12 8l-1.25 2.75L8 12l2.75 1.25L12 16l1.25-2.75L16 12z",
  pixel: "M3 3h4v4H3V3zm6 0h4v4H9V3zm6 0h4v4h-4V3zM3 9h4v4H3V9zm12 0h4v4h-4V9zM3 15h4v4H3v-4zm6 0h4v4H9v-4zm6 0h4v4h-4v-4zm-6-6h4v4H9V9z",
  cutout: "M9.64 7.64c.23-.5.36-1.05.36-1.64 0-2.21-1.79-4-4-4S2 3.79 2 6s1.79 4 4 4c.59 0 1.14-.13 1.64-.36L10 12l-2.36 2.36C7.14 14.13 6.59 14 6 14c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4c0-.59-.13-1.14-.36-1.64L12 14l7 7h3v-1L9.64 7.64zM6 8a2 2 0 110-4 2 2 0 010 4zm0 12a2 2 0 110-4 2 2 0 010 4zm6-7.5a.5.5 0 110-1 .5.5 0 010 1zM19 3l-6 6 2 2 7-7V3h-3z",
  altIc: "M21 3H3c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM8 15H6.5v-1.5h-2V15H3V10.5C3 9.67 3.67 9 4.5 9h2c.83 0 1.5.67 1.5 1.5V15zm-1.5-3v-1.5h-2V12h2zM13 15H9V9h1.5v4.5H13V15zm6-4.5h-2V15h-1.5v-4.5h-2V9H19v1.5z",
  scan: "M3 5v4h2V5h4V3H5c-1.1 0-2 .9-2 2zm2 10H3v4c0 1.1.9 2 2 2h4v-2H5v-4zm14 4h-4v2h4c1.1 0 2-.9 2-2v-4h-2v4zm0-16h-4v2h4v4h2V5c0-1.1-.9-2-2-2zM7 11h10v2H7z",
  grid: "M20 2H4c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM8 20H4v-4h4v4zm0-6H4v-4h4v4zm0-6H4V4h4v4zm6 12h-4v-4h4v4zm0-6h-4v-4h4v4zm0-6h-4V4h4v4zm6 12h-4v-4h4v4zm0-6h-4v-4h4v4zm0-6h-4V4h4v4z",
  collage: "M3 3h8v10H3V3zm10 0h8v6h-8V3zM3 15h8v6H3v-6zm10-4h8v10h-8V11z",
  anim: "M18 4l2 4h-3l-2-4h-2l2 4h-3l-2-4H8l2 4H7L5 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V4h-4z",
  vault: "M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z",
  language: "M12.87 15.07l-2.54-2.51.03-.03A17.52 17.52 0 0014.07 6H17V4h-7V2H8v2H1v1.99h11.17C11.5 7.92 10.44 9.75 9 11.35 8.07 10.32 7.3 9.19 6.69 8h-2c.73 1.63 1.73 3.17 2.98 4.56l-5.09 5.02L4 19l5-5 3.11 3.11.76-2.04zM18.5 10h-2L12 22h2l1.12-3h4.75L21 22h2l-4.5-12zm-2.62 7l1.62-4.33L19.12 17h-3.24z",
  swipe: "M18.89 6.46A10.1 10.1 0 0012 3.95c-2.63 0-5.04 1.02-6.89 2.51L3.5 4.85V10h5.15L6.53 7.88A7.95 7.95 0 0112 5.95c2.08 0 3.97.8 5.39 2.1l1.5-1.59zM20.5 14h-5.15l2.12 2.12A7.95 7.95 0 0112 18.05c-2.08 0-3.97-.8-5.39-2.1l-1.5 1.59A10.1 10.1 0 0012 20.05c2.63 0 5.04-1.02 6.89-2.51l1.61 1.61V14z",
  a11y: "M12 2c1.1 0 2 .9 2 2s-.9 2-2 2-2-.9-2-2 .9-2 2-2zm9 7h-6v13h-2v-6h-2v6H9V9H3V7h18v2z",
  storage: "M2 20h20v-4H2v4zm2-3h2v2H4v-2zM2 4v4h20V4H2zm4 3H4V5h2v2zm-4 7h20v-4H2v4zm2-3h2v2H4v-2z",
  wifiOff: "M23.64 7c-.45-.34-4.93-4-11.64-4-1.5 0-2.89.19-4.15.48L18.18 13.8 23.64 7zm-6.6 8.22L3.27 1.44 2 2.72l2.05 2.06C1.91 5.76.59 6.82.36 7l11.63 14.49.01.01.01-.01 3.9-4.86 3.32 3.32 1.27-1.27-3.46-3.46z",
  sparkle: "M19 9l1.25-2.75L23 5l-2.75-1.25L19 1l-1.25 2.75L15 5l2.75 1.25L19 9zm-7.5.5L9 4 6.5 9.5 1 12l5.5 2.5L9 20l2.5-5.5L17 12l-5.5-2.5zM19 15l-1.25 2.75L15 19l2.75 1.25L19 23l1.25-2.75L23 19l-2.75-1.25L19 15z",
  shieldAlert: "M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-1 6h2v6h-2V7zm0 8h2v2h-2v-2z",
  today: "M19 3h-1V1h-2v2H8V1H6v2H5c-1.11 0-2 .9-2 2v14a2 2 0 002 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11zM7 10h5v5H7z",
  contacts: "M20 0H4v2h16V0zM4 24h16v-2H4v2zM20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm-8 2.75c1.24 0 2.25 1.01 2.25 2.25s-1.01 2.25-2.25 2.25S9.75 10.24 9.75 9 10.76 6.75 12 6.75zM17 17H7v-1.5c0-1.67 3.33-2.5 5-2.5s5 .83 5 2.5V17z",
  bookmark: "M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2z",
  focus: "M12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4zm-7 7H3v4c0 1.1.9 2 2 2h4v-2H5v-4zM5 5h4V3H5c-1.1 0-2 .9-2 2v4h2V5zm14-2h-4v2h4v4h2V5c0-1.1-.9-2-2-2zm0 16h-4v2h4c1.1 0 2-.9 2-2v-4h-2v4z",
  favorite: "M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z",
  formatIc: "M5 17v2h14v-2H5zm4.5-4.2h5l.9 2.2h2.1L12.75 4h-1.5L6.5 15h2.1l.9-2.2zM12 5.98L13.87 11h-3.74L12 5.98z",
  atIc: "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10h5v-2h-5c-4.34 0-8-3.66-8-8s3.66-8 8-8 8 3.66 8 8v1.43c0 .79-.71 1.57-1.5 1.57s-1.5-.78-1.5-1.57V12c0-2.76-2.24-5-5-5s-5 2.24-5 5 2.24 5 5 5c1.38 0 2.64-.56 3.54-1.47.65.89 1.77 1.47 2.96 1.47 1.97 0 3.5-1.6 3.5-3.57V12c0-5.52-4.48-10-10-10zm0 13c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3z",
  people: "M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5z",
  screen: "M20 18c1.1 0 1.99-.9 1.99-2L22 6c0-1.11-.9-2-2-2H4c-1.11 0-2 .89-2 2v10c0 1.1.89 2 2 2H0v2h24v-2h-4zm-7-3.53v-2.19c-2.78 0-4.61.85-6 2.72.56-2.67 2.11-5.33 6-5.87V7l4 3.73-4 3.74z",
  music: "M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z",
  away: "M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z",
  groupCall: "M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z",
  verified: "M23 12l-2.44-2.79.34-3.69-3.61-.82-1.89-3.2L12 2.96 8.6 1.5 6.71 4.69 3.1 5.5l.34 3.7L1 12l2.44 2.79-.34 3.7 3.61.82L8.6 22.5l3.4-1.47 3.4 1.46 1.89-3.19 3.61-.82-.34-3.69L23 12zm-12.91 4.72l-3.8-3.81 1.48-1.48 2.32 2.33 5.85-5.87 1.48 1.48-7.33 7.35z",
  refresh: "M17.65 6.35A7.958 7.958 0 0012 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0112 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z",
  event: "M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20a2 2 0 002 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zM9 14H7v-2h2v2zm4 0h-2v-2h2v2zm4 0h-2v-2h2v2zm-8 4H7v-2h2v2zm4 0h-2v-2h2v2zm4 0h-2v-2h2v2z",
  todo: "M22 7h-9v2h9V7zm0 8h-9v2h9v-2zM5.54 11L2 7.46l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41L5.54 11zm0 8L2 15.46l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41L5.54 19z",
  thread: "M21 6h-2v9H6v2c0 .55.45 1 1 1h11l4 4V7c0-.55-.45-1-1-1zm-4 6V3c0-.55-.45-1-1-1H3c-.55 0-1 .45-1 1v14l4-4h10c.55 0 1-.45 1-1z",
  link: "M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z",
  megaphone: "M18 11v2h4v-2h-4zm-2 6.61c.96.71 2.21 1.65 3.2 2.39.4-.53.8-1.07 1.2-1.6-.99-.74-2.24-1.68-3.2-2.4-.4.54-.8 1.08-1.2 1.61zM20.4 5.6c-.4-.53-.8-1.07-1.2-1.6-.99.74-2.24 1.68-3.2 2.4.4.53.8 1.07 1.2 1.6.96-.72 2.21-1.65 3.2-2.4zM4 9c-1.1 0-2 .9-2 2v2c0 1.1.9 2 2 2h1v4h2v-4h1l5 3V6L8 9H4zm11.5 3c0-1.33-.58-2.53-1.5-3.35v6.69c.92-.81 1.5-2.01 1.5-3.34z",
  history: "M13 3a9 9 0 00-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.954 8.954 0 0013 21a9 9 0 000-18zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z",
  upload: "M5 20h14v-2H5v2zm0-10h4v6h6v-6h4l-7-7-7 7z",
  folder: "M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z",
  sticker: "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10c.34 0 .67-.02 1-.05V20.4c-.33.04-.66.06-1 .06-4.66 0-8.45-3.79-8.45-8.46S7.34 3.55 12 3.55s8.45 3.79 8.45 8.45c0 .34-.02.67-.06 1h1.56c.03-.33.05-.66.05-1 0-5.52-4.48-10-10-10zm-3.5 9a1.5 1.5 0 100-3 1.5 1.5 0 000 3zm7 0a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM12 17.5c2.33 0 4.31-1.46 5.11-3.5H6.89c.8 2.04 2.78 3.5 5.11 3.5zM15 22l7-7h-5c-1.1 0-2 .9-2 2v5z",
  save: "M17 3H5a2 2 0 00-2 2v14a2 2 0 002 2h14c1.1 0 2-.9 2-2V7l-4-4zm-5 16c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3zm3-10H5V5h10v4z",
  statusIc: "M12 2C6.47 2 2 6.47 2 12s4.47 10 10 10 10-4.47 10-10S17.53 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-13a5 5 0 100 10 5 5 0 000-10z",
  qr: "M3 11h8V3H3v8zm2-6h4v4H5V5zM3 21h8v-8H3v8zm2-6h4v4H5v-4zM13 3v8h8V3h-8zm6 6h-4V5h4v4zM13 13h2v2h-2zM15 15h2v2h-2zM13 17h2v2h-2zM17 17h2v2h-2zM19 19h2v2h-2zM15 19h2v2h-2zM17 13h2v2h-2zM19 15h2v2h-2z",
  file: "M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z",
  place: "M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z",
  moon: "M12 3a9 9 0 109 9c0-.46-.04-.92-.1-1.36a5.389 5.389 0 01-4.4 2.26 5.403 5.403 0 01-3.14-9.8c-.44-.06-.9-.1-1.36-.1z",
  exportIc: "M19 12v7H5v-7H3v7c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2v-7h-2zm-6 .67l2.59-2.58L17 11.5l-5 5-5-5 1.41-1.41L11 12.67V3h2z",
  tag: "M21.41 11.58l-9-9C12.05 2.22 11.55 2 11 2H4c-1.1 0-2 .9-2 2v7c0 .55.22 1.05.59 1.42l9 9c.36.36.86.58 1.41.58.55 0 1.05-.22 1.41-.59l7-7c.37-.36.59-.86.59-1.41 0-.55-.23-1.06-.59-1.42zM5.5 7C4.67 7 4 6.33 4 5.5S4.67 4 5.5 4 7 4.67 7 5.5 6.33 7 5.5 7z",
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
  if (!presenceVisible(u)) return "";
  if (u.online) return "online";
  const d = toDate(u.lastSeen);
  if (!d) return "offline";
  return `zuletzt ${sameDay(d, new Date()) ? "heute" : chatTime(d)} um ${hhmm(d)}`;
}
function initials(name) {
  // Nur Buchstaben/Ziffern berücksichtigen – Emojis würden sonst als halbes Zeichen erscheinen
  const p = String(name || "").trim().split(/\s+/).map((w) => (w.match(/[\p{L}\p{N}]/u) || [""])[0]).filter(Boolean);
  return p.length ? p.slice(0, 2).join("").toUpperCase() : "?";
}
function avatarHtml(photo, name, size = "m", { online = false, group = false, gone = false, icon = "" } = {}) {
  const img = gone || icon ? "" : safeImg(photo);
  const inner = img ? "" : icon ? ic(icon) : gone ? ic("person") : group ? ic("group") : esc(initials(name));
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
const prefs = () => ({ notify: true, sound: true, pip: true, theme: "dark", accent: "mist", style: "calm", bgMode: "live", wallpaper: "none", fontSize: "m", dnd: false, dndFrom: "22:00", dndTo: "07:00", dndCalls: true, ...LS.get("nexa-prefs", {}) });
const setPref = (k, v) => { LS.set("nexa-prefs", { ...prefs(), [k]: v }); syncNative(); };
const muteUntil = () => LS.get("nexa-mute-until", {});
const mutedSet = () => {
  const until = muteUntil(), now = Date.now();
  return new Set(LS.get("nexa-muted", []).filter((id) => !until[id] || until[id] > now));
};
const isMuted = (chatId) => mutedSet().has(chatId);
/** Stumm schalten (optional für eine Dauer in ms) oder wieder einschalten. */
function toggleMute(chatId, duration = 0) {
  const all = new Set(LS.get("nexa-muted", []));
  const until = muteUntil();
  const now = isMuted(chatId);
  if (now) { all.delete(chatId); delete until[chatId]; }
  else { all.add(chatId); if (duration) until[chatId] = Date.now() + duration; else delete until[chatId]; }
  LS.set("nexa-muted", [...all]);
  LS.set("nexa-mute-until", until);
  syncNative();
  return !now;
}
/** Fragt nach der Dauer, wenn ein Chat stummgeschaltet werden soll. */
function muteFlow(chatId, after) {
  if (isMuted(chatId)) { toggleMute(chatId); toast("Benachrichtigungen an"); after?.(); return; }
  openSheet(`<h2>Stummschalten</h2>
    <div class="menu-list">
      <button data-mute="${8 * 3600e3}">${ic("bellOff")} 8 Stunden</button>
      <button data-mute="${7 * 86400e3}">${ic("bellOff")} 1 Woche</button>
      <button data-mute="0">${ic("bellOff")} Immer</button>
    </div>`);
  $("#sheetBody").onclick = (e) => {
    const b = e.target.closest("[data-mute]");
    if (!b) return;
    closeSheet();
    const d = Number(b.dataset.mute);
    toggleMute(chatId, d);
    toast(d ? `Stumm bis ${chatTime(new Date(Date.now() + d))} ${hhmm(new Date(Date.now() + d))}` : "Chat stummgeschaltet");
    after?.();
  };
}
const hiddenMsgs = () => new Set(LS.get("nexa-hidden", []));
const pinnedList = () => LS.get("nexa-pinned", []);
const archivedSet = () => new Set(LS.get("nexa-archived", []));
const starredMap = () => LS.get("nexa-starred", {});
const drafts = () => LS.get("nexa-drafts", {});
function setDraft(chatId, text) {
  const d = drafts();
  if (text && text.trim()) d[chatId] = text; else delete d[chatId];
  LS.set("nexa-drafts", d);
}

/* ---------- Erscheinungsbild ---------- */
const ACCENTS = {
  mist: ["#7c8db5", "#8fb0c2", "Nebelblau"], sage: ["#7fa58f", "#a3bfa6", "Salbei"], sand: ["#b59a7c", "#c9b49a", "Sand"],
  lavender: ["#9a8fc4", "#b7aed6", "Lavendel"],
  blue: ["#5b7cff", "#3cc8d8", "Blau"], violet: ["#8b5cf6", "#d16bff", "Violett"], teal: ["#14b8a6", "#22d3ee", "Türkis"],
  green: ["#22c55e", "#a3e635", "Grün"], orange: ["#f97316", "#facc15", "Orange"], pink: ["#ec4899", "#f472b6", "Rosa"],
};
const WALLPAPERS = { none: "Keiner", dots: "Punkte", grid: "Raster", glow: "Leuchten", waves: "Wellen", drift: "Farbverlauf (animiert)", stars: "Sterne (animiert)" };
const FONT_SIZES = { s: ["14px", "Klein"], m: ["15px", "Normal"], l: ["17px", "Groß"] };
function applyAppearance() {
  const p = prefs();
  const root = document.documentElement;
  const sysLight = window.matchMedia?.("(prefers-color-scheme: light)").matches;
  const theme = p.theme === "system" ? (sysLight ? "light" : "dark") : p.theme;
  root.dataset.theme = theme;
  root.dataset.wallpaper = p.wallpaper;
  root.dataset.style = p.style === "future" ? "future" : "calm";
  const [a, b] = p.accent === "custom" && p.customA ? [p.customA, p.customB || p.customA] : ACCENTS[p.accent] || ACCENTS.blue;
  root.classList.toggle("compact", !!p.compact);
  root.classList.toggle("lefty", !!p.lefty);
  root.classList.toggle("a11y-cb", !!p.a11yCb);
  root.classList.toggle("a11y-font", !!p.a11yFont);
  root.classList.toggle("a11y-big", !!p.bigTargets);
  root.classList.toggle("no-motion", !!p.noMotion);
  root.classList.toggle("blur-media", !!p.blurMedia);
  if (p.radius) { root.dataset.radius = "1"; root.style.setProperty("--bubble-radius", p.radius + "px"); } else delete root.dataset.radius;
  root.dataset.font = p.font || "";
  root.style.setProperty("--primary", a);
  root.style.setProperty("--accent", b);
  const calm = p.style !== "future";
  root.style.setProperty("--grad", calm ? `linear-gradient(135deg, ${a}, color-mix(in srgb, ${a} 70%, ${b}))` : `linear-gradient(135deg, ${a}, ${b})`);
  root.style.setProperty("--bubble", calm ? a : `linear-gradient(135deg, ${a}, ${b})`);
  root.style.setProperty("--base-size", (FONT_SIZES[p.fontSize] || FONT_SIZES.m)[0]);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "light" ? (calm ? "#f4f3ef" : "#f4f6fb") : (calm ? "#14161b" : "#090C13"));
}

function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}
/** Bild verkleinern und als JPEG-Data-URL zurückgeben. */
async function compressImage(file, maxSide = dataSaving() ? 960 : 1280, maxChars = dataSaving() ? 450000 : 900000, square = false) {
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
  applyAppearance();
  window.matchMedia?.("(prefers-color-scheme: light)").addEventListener?.("change", applyAppearance);
  paintIcons();
  // Chat aus einer Benachrichtigung öffnen (Web: ?chat=…, Android: nexaOpenChat)
  const startChatParam = new URLSearchParams(location.search).get("chat");
  if (startChatParam) { S.pendingOpen = startChatParam; history.replaceState(null, "", location.pathname); }
  window.nexaOpenChat = (id) => openChatWhenReady(id);
  const addParam = new URLSearchParams(location.search).get("add");
  if (addParam) { S.pendingAdd = normalizeId(addParam); history.replaceState(null, "", location.pathname); }
  const sp0 = new URLSearchParams(location.search);
  if (sp0.has("sx") || sp0.has("su") || sp0.has("st")) {
    S.pendingShare = { text: [sp0.get("st"), sp0.get("sx"), sp0.get("su")].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join("\n") };
    history.replaceState(null, "", location.pathname);
  }
  const joinParam = new URLSearchParams(location.search).get("join");
  if (joinParam && /^[A-Za-z0-9]{6,24}$/.test(joinParam)) { S.pendingJoin = joinParam; history.replaceState(null, "", location.pathname); }
  // Offline-Hinweis
  const net = () => document.documentElement.classList.toggle("offline", !navigator.onLine);
  window.addEventListener("offline", () => { net(); toast("Offline – Nachrichten werden gesendet, sobald du wieder online bist."); });
  window.addEventListener("online", () => { net(); toast("Wieder online ✓"); });
  net();
  // Service Worker auch in der Android-App: speichert App + Firebase für den Offline-Start
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
    navigator.serviceWorker.addEventListener("message", (e) => {
      if (e.data?.type === "open-chat") openChatWhenReady(e.data.chatId);
    });
  }
  if (!CFG || !CFG.apiKey || String(CFG.apiKey).includes("HIER")) {
    startError("In der Datei <b>config.js</b> fehlen noch deine Firebase-Daten. Öffne config.js auf GitHub und füge deinen Block <code>const firebaseConfig = {…};</code> ein.");
    return;
  }
  // Passt index.html zur app.js? (Alle Bausteine, die app.js braucht, müssen vorhanden sein)
  const needed = ["#tabChats", "#onbLogin", "#searchBar", "#mentionBox", "#smartBar", "#emojiPanel", "#emojiBtn", "#lock", "#recBar", "#palette", "#storyRow", "#filterChips", "#storyViewer", "#pinBar", "#fileInput"];
  if (needed.some((sel) => !$(sel))) {
    startError("Die Datei <b>index.html</b> ist noch die alte Version. Bitte die neue index.html auf GitHub hochladen und die Seite nach 2 Minuten neu laden.");
    return;
  }
  try {
    app = initializeApp(CFG);
    auth = getAuth(app);
    try {
      // Lokaler Zwischenspeicher: Chats erscheinen sofort, auch offline
      db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
    } catch { db = getFirestore(app); }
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
    // Bekanntes Konto auf diesem Gerät: sofort starten, Prüfung läuft im Hintergrund
    if (LS.get("nexa-uid", null) === user.uid) { startApp(); return; }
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
    <button id="liGo" class="btn-primary">Anmelden</button>
    <button id="liRec" class="btn-ghost full">Passwort vergessen? Mit Wiederherstellungscode</button>`);
  $("#liRec").onclick = () => openRecoveryLogin();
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
  setTimeout(syncNative, 1500);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") syncNative(true); });
  S.startedAt = Date.now();
  LS.set("nexa-uid", S.uid);
  showView("main");
  if (lockCfg()) showLock();
  watchUser(S.uid);
  onSnapshot(doc(db, "users", S.uid), (s) => {
    if (!s.exists()) {
      if (!s.metadata.fromCache) { LS.del("nexa-uid"); S.started = false; showView("onboarding"); }
      return;
    }
    S.me = { uid: S.uid, ...s.data(), ...(s.data().contactsOnly ? S.privProfiles.get(S.uid) || {} : {}) };
    if (S.me.contactsOnly) watchPrivateProfile(S.uid);
    $("#meBtn").innerHTML = avatarHtml(S.me.photo, S.me.name, "s");
    renderChatList();
    if (S.tab === "settings") renderSettings();
    if (S.activeChat) renderChatHead();
  });
  listenChats();
  listenCallLog();
  setInterval(processScheduled, 20000);
  setInterval(processReminders, 15000);
  setTimeout(resumeLive, 4000);
  setTimeout(startExtras, 600);
  if (prefs().startTab && prefs().startTab !== "chats") setTimeout(() => { if (!S.activeId) setTab(prefs().startTab); }, 300);
  setTimeout(() => e2eInit().catch(() => {}), 1500);
  setTimeout(() => window.nexaCheckShare(), 2200);
  setTimeout(checkAppUpdate, 6000);
  setTimeout(processReminders, 3000);
  try { if (prefs().secure) NATIVE?.setSecure?.(true); } catch {}
  setTimeout(processScheduled, 4000);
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
  if (lockCfg() && S.hiddenAt && Date.now() - S.hiddenAt >= Number(prefs().lockAfter ?? 30) * 1000) showLock();
  if (S.activeId) markRead();
}

function setOnline(on) {
  if (!S.uid || !S.started) return;
  const hidden = !!S.me?.hidePresence;
  updateDoc(doc(db, "users", S.uid), hidden ? { online: false, lastSeen: null } : { online: on, lastSeen: serverTimestamp() }).catch(() => {});
}

function watchUser(uid) {
  if (!uid || S.userSubs.has(uid)) return;
  S.userSubs.set(uid, onSnapshot(doc(db, "users", uid), (s) => {
    if (s.exists()) {
      const data = s.data();
      S.users.set(uid, { uid, ...data, ...(data.contactsOnly ? S.privProfiles.get(uid) || {} : {}) });
      if (data.contactsOnly) watchPrivateProfile(uid);
    }
    else S.users.set(uid, { uid, deleted: true, name: "Gelöschtes Konto", publicId: "" });
    renderChatList();
    if (S.tab === "calls") renderCalls();
    if (S.activeChat) { renderChatHead(); rerenderMessages(); }
  }, () => {}));
}
const nicks = () => LS.get("nexa-nicks", {});
const displayName = (uid) => nicks()[uid] || S.users.get(uid)?.name || "…";
const nameOf = (uid) => (uid === S.uid ? "Du" : displayName(uid));
const blockedSet = () => new Set(S.me?.blocked || []);
const isBlocked = (uid) => blockedSet().has(uid);

// Einzelchat-IDs bestehen aus beiden Nutzer-IDs ("uidA_uidB") – so bleibt der Partner
// erkennbar, auch wenn er sein Konto gelöscht hat.
const otherMember = (c) =>
  c.members.find((m) => m !== S.uid) ||
  (c.type !== "group" ? String(c.id || "").split("_").find((m) => m && m !== S.uid) : null) ||
  S.uid;

const isNotes = (c) => c?.type === "notes";
function chatDisplay(c) {
  if (isNotes(c)) return { title: "Eigene Notizen", photo: null, group: false, online: false, notes: true, icon: "bookmark" };
  if (c.type === "group") return { title: c.name || "Gruppe", photo: c.photo, group: true, online: false };
  const u = S.users.get(otherMember(c));
  return { title: u?.deleted ? u.name : displayName(otherMember(c)), photo: u?.photo, group: false, online: !!u?.online && !u?.deleted && presenceVisible(u), user: u, gone: !!u?.deleted };
}
const unreadMarks = () => new Set(LS.get("nexa-unread-marks", []));
function setUnreadMark(id, on) {
  const s = unreadMarks();
  on ? s.add(id) : s.delete(id);
  LS.set("nexa-unread-marks", [...s]);
}
function isUnread(c) {
  if (unreadMarks().has(c.id)) return true;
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
  $("#tabToday").classList.toggle("active", tab === "today");
  const title = $("#tabTitle");
  title.textContent = { chats: "nexa", calls: "Anrufe", settings: "Einstellungen", today: "Heute" }[tab];
  if (tab === "today") renderToday();
  title.classList.toggle("plain", tab !== "chats");
  if (tab === "calls") { LS.set("nexa-calls-seen", Date.now()); renderCalls(); }
  if (tab === "settings") renderSettings();
}

function updateBadges() {
  const unread = S.chats.filter((c) => isUnread(c) && (!isMuted(c.id) || mentionsMe(c))).length;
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
      if (c.type === "direct") watchUser(otherMember(c));
      const t = ms(c.lastMessageAt);
      const prev = lastMsgSeen.get(c.id);
      lastMsgSeen.set(c.id, t);
      if (!chatsLoaded) continue;
      if (prev !== undefined && t <= prev) continue;
      if (prev === undefined && t < S.startedAt) continue;
      if (c.lastSenderId && c.lastSenderId !== S.uid) onIncomingMessage(c);
    }
    if (!chatsLoaded && S.pendingJoin) { const code = S.pendingJoin; S.pendingJoin = null; setTimeout(() => openJoin(code), 500); }
    if (!chatsLoaded && S.pendingAdd) {
      S.prefillId = S.pendingAdd; S.pendingAdd = null;
      setTimeout(() => openFindUser({ title: "Kontakt hinzufügen", button: "Chat starten", onPick: async (u) => { try { const id = await openDirectChat(u.uid); closeSheet(); openChat(id); } catch (e) { toast(errText(e), true); } } }), 400);
    }
    chatsLoaded = true;
    listenStories();
    renderChatList();
    if (S.pendingOpen && S.chats.some((c) => c.id === S.pendingOpen)) { const id = S.pendingOpen; S.pendingOpen = null; openChat(id); }
  }, (e) => { console.error(e); toast("Chats konnten nicht geladen werden: " + errText(e), true); });
}

let listFrame = 0;
function renderChatList() {
  if (listFrame) return;
  listFrame = requestAnimationFrame(() => { listFrame = 0; renderChatListNow(); });
}
const mentionsMe = (c) => (c.lastMentions || []).includes(S.uid);

function renderChatListNow() {
  if (S.decoy) { $("#chatList").innerHTML = `<div class="empty-state"><p class="muted center" style="padding:60px 20px">Noch keine Chats.<br>Tippe auf „Neu“, um jemandem zu schreiben.</p></div>`; renderFilterChips(true); $("#storyRow") && ($("#storyRow").innerHTML = ""); return; }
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
  const archived = archivedSet();
  const pinned = pinnedList();
  const draftMap = drafts();
  const inArchive = !!S.showArchive && !q;
  autoArchive();
  const reqs = S.chats.filter((c) => isRequest(c) && !declinedSet().has(c.id));
  if (S.showRequests && !reqs.length) S.showRequests = false;
  let chats = S.chats.filter((c) => !declinedSet().has(c.id) && (S.showRequests ? isRequest(c) : q ? true : !isRequest(c) && (inArchive ? archived.has(c.id) : !archived.has(c.id))));
  renderFilterChips(inArchive);
  renderStoryRow(inArchive || !!q);
  const f = S.filter || "all";
  if (!inArchive && !q && f !== "all") {
    const fo = f.startsWith("f:") ? folders().find((x) => "f:" + x.id === f) : null;
    chats = chats.filter((c) => fo ? fo.chats.includes(c.id) : f === "unread" ? isUnread(c) : f === "groups" ? c.type === "group" : f === "pinned" ? pinned.includes(c.id)
      : f === "mentions" ? mentionsMe(c) && isUnread(c) : f === "favs" ? c.type !== "group" && favs().has(otherMember(c)) : true);
  }
  if (!inArchive) {
    chats.sort((a, b) => {
      const pa = pinned.indexOf(a.id), pb = pinned.indexOf(b.id);
      if (pa !== pb) return (pa < 0 ? 99 : pa) - (pb < 0 ? 99 : pb);
      return 0;
    });
  }
  const archUnread = S.chats.filter((c) => archived.has(c.id) && isUnread(c)).length;
  const head = inArchive
    ? `<button class="arch-row" data-archive="close">${ic("back")} <b>Archivierte Chats</b></button>`
    : archived.size && !q ? `<button class="arch-row" data-archive="open">${ic("archive")} <b>Archiviert</b><span class="muted">${archived.size}</span>${archUnread ? `<span class="count">${archUnread}</span>` : ""}</button>` : "";
  const html = chats.map((c) => {
    const d = chatDisplay(c);
    d.icon = d.icon || "";
    if (q && !d.title.toLowerCase().includes(q)) return "";
    const unread = isUnread(c);
    const typing = typingText(c);
    const draft = c.id !== S.activeId ? draftMap[c.id] : "";
    const prefix = c.lastSenderId === S.uid && c.lastMessage ? "Du: " : "";
    const preview = typing || (draft ? "" : c.lastMessage ? prefix + lastText(c) : "Sag Hallo 👋");
    const previewHtml = typing || !draft ? esc(preview) : `<span class="draft">Entwurf:</span> ${esc(draft)}`;
    return `
      <div class="item ${c.id === S.activeId ? "active" : ""}" data-chat="${esc(c.id)}">
        ${avatarHtml(d.photo, d.title, "m", { online: d.online, group: d.group, gone: d.gone, icon: d.icon })}
        <div class="meta">
          <div class="row">
            ${d.group ? `<span class="mini-ic">${ic("group")}</span>` : ""}
            <span class="title">${esc(d.title)}</span>
            <span class="time ${unread ? "unread" : ""}">${chatTime(toDate(c.lastMessageAt))}</span>
          </div>
          <div class="row">
            <span class="preview ${typing ? "typing" : unread ? "unread" : ""}">${lockedChats().has(c.id) ? `${ic("lock")} Gesperrter Chat` : previewHtml}</span>
            ${unread && mentionsMe(c) ? '<span class="at-badge">@</span>' : ""}
            ${pinned.includes(c.id) ? `<span class="mini-ic">${ic("pin")}</span>` : ""}
            ${muted.has(c.id) ? `<span class="mini-ic">${ic("bellOff")}</span>` : ""}
            ${!d.group && isBlocked(otherMember(c)) ? `<span class="mini-ic">${ic("block")}</span>` : ""}
            ${unread ? '<span class="unread-dot"></span>' : ""}
          </div>
        </div>
      </div>`;
  }).join("");
  const emptyText = inArchive ? "Keine archivierten Chats." : f === "unread" && !q ? "Alles gelesen ✨" : f === "groups" && !q ? "Noch keine Gruppen." : f === "pinned" && !q ? "Halte einen Chat gedrückt, um ihn anzuheften." : "Kein Chat gefunden.";
  const reqHead = S.showRequests
    ? `<button class="arch-row" data-requests="close">${ic("back")} <b>Nachrichtenanfragen</b><span class="muted">${reqs.length}</span></button><p class="muted small" style="padding:0 16px">Diese Personen möchten dir schreiben. Sie sehen nicht, ob du ihre Nachrichten gelesen hast, bis du annimmst.</p>`
    : reqs.length && !q ? `<button class="arch-row req-row" data-requests="open">${ic("userAdd")} <b>Nachrichtenanfragen</b><span class="count">${reqs.length}</span></button>` : "";
  list.innerHTML = reqHead + (S.showRequests ? "" : head) + (html || (q ? "" : `<p class="muted center" style="padding:30px">${emptyText}</p>`));
  updateWidgetSoon();
  if (q.length >= 2) searchAllMessages(q);
  else if (!html) list.innerHTML = head + `<p class="muted center" style="padding:30px">${emptyText}</p>`;
}

/* ============================ Bedienung Hauptansicht ============================ */
function bindMain() {
  document.querySelectorAll(".bottom-nav button").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
  $("#meBtn").addEventListener("click", () => setTab("settings"));
  $("#search").addEventListener("input", renderChatList);
  $("#chatList").addEventListener("click", (e) => {
    if (Date.now() - (S.menuAt || 0) < 700) return;
    const rq = e.target.closest("[data-requests]");
    if (rq) { S.showRequests = rq.dataset.requests === "open"; renderChatListNow(); return; }
    const hit = e.target.closest("[data-hit]");
    if (hit) { S.pendingJump = hit.dataset.hit; openChat(hit.dataset.hitChat); if (S.activeId === hit.dataset.hitChat) tryPendingJump(); return; }
    const arch = e.target.closest("[data-archive]");
    if (arch) { S.showArchive = arch.dataset.archive === "open"; renderChatListNow(); return; }
    const item = e.target.closest("[data-chat]");
    if (item) openChat(item.dataset.chat);
  });
  onLongPress($("#chatList"), "[data-chat]", (el) => openChatItemMenu(el.dataset.chat));
  $("#fab").addEventListener("click", openNewMenu);
  $("#paletteBtn").addEventListener("click", openPalette);
  $("#palette").addEventListener("click", (e) => { if (e.target.id === "palette") closePalette(); });
  $("#paletteInput").addEventListener("input", renderPalette);
  $("#paletteInput").addEventListener("keydown", onPaletteKey);
  $("#paletteResults").addEventListener("click", (e) => { const b = e.target.closest("[data-pi]"); if (b) runPaletteItem(Number(b.dataset.pi)); });
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); $("#palette").hidden ? openPalette() : closePalette(); }
    if (e.key === "Escape" && !$("#palette").hidden) closePalette();
  });
  $("#filterChips").addEventListener("click", (e) => { const b = e.target.closest("[data-filter]"); if (b) { S.filter = b.dataset.filter; renderChatListNow(); } });
  $("#storyRow").addEventListener("click", (e) => {
    const b = e.target.closest("[data-story]");
    if (!b) return;
    if (b.dataset.story === "new") openStoryComposer();
    else openStoryViewer(b.dataset.story);
  });
  bindStoryViewer();
  // Senden-Knopf gedrückt halten / Rechtsklick = später senden
  onLongPress($("#composer"), "#sendBtn", () => openSendOptions());
  $("#backBtn").addEventListener("click", () => history.back());
  window.addEventListener("popstate", () => { if (S.activeId) closeChat(); });

  const input = $("#msgInput");
  input.addEventListener("input", (e) => {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 140) + "px";
    updateComposerButtons();
    if (input.value.trim()) sendTyping(true);
    if (S.activeId && !S.edit) { clearTimeout(S.draftTimer); S.draftTimer = setTimeout(() => setDraft(S.activeId, input.value), 400); }
    autoReplace(input, e);
    updateMentionBox();
    updateSnippetBox();
    updateEmojiSuggest();
    $("#smartBar").hidden = !!input.value.trim() || !S.smart?.length;
  });
  input.addEventListener("blur", () => sendTyping(false));
  input.addEventListener("keydown", (e) => {
    const es = prefs().enterSend || "auto";
    if (e.key === "Enter" && !e.shiftKey && (es === "on" || (es === "auto" && window.matchMedia("(pointer: fine)").matches))) { e.preventDefault(); sendText(); }
    if (e.key === "Escape") clearReplyEdit();
  });
  $("#sendBtn").addEventListener("click", sendText);
  setupFormatBar(input);
  input.setAttribute("spellcheck", prefs().spell === false ? "false" : "true");
  input.setAttribute("lang", "de");
  $("#micBtn").addEventListener("click", startRecording);
  $("#recCancel").addEventListener("click", () => stopRecording(true));
  $("#recSend").addEventListener("click", () => stopRecording(false));
  $("#recStop").addEventListener("click", () => stopRecording(false, true));
  $("#recPause").addEventListener("click", togglePauseRecording);
  $("#attachBtn").addEventListener("click", openAttachMenu);
  $("#imgInput").addEventListener("change", (e) => {
    const files = [...e.target.files].filter((f) => f.type.startsWith("image/"));
    e.target.value = "";
    if (files.length === 1) openImageEditor(files[0]);
    else if (files.length > 1) sendAlbum(files);
  });
  $("#vidInput").addEventListener("change", (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) openVideoPrep(f); });
  $("#fileInput").addEventListener("change", (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) sendFile(f); });
  $("#pinBar").addEventListener("click", (e) => {
    if (e.target.closest("[data-unpin]")) { unpinMessage(); return; }
    const pins = chatPins(S.activeChat);
    if (!pins.length) return;
    const i = Math.min(S.pinIdx ?? pins.length - 1, pins.length - 1);
    S.pendingJump = pins[i].id; tryPendingJump();
    S.pinIdx = (i - 1 + pins.length) % pins.length; renderPinBar();
  });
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
  onLongPress(box, "[data-mid]", (el) => openMsgMenu(el.dataset.mid));
  box.addEventListener("click", (e) => {
    if (Date.now() - (S.menuAt || 0) < 700) return; // Klick direkt nach langem Drücken ignorieren
    if (S.select) { const el = e.target.closest("[data-mid]"); if (el) toggleSelect(el.dataset.mid); return; }
    const react = e.target.closest("[data-react-toggle]");
    if (react) return toggleReaction(react.closest("[data-mid]").dataset.mid, react.dataset.reactToggle);
    const jump = e.target.closest("[data-jump]");
    if (jump) return jumpTo(jump.dataset.jump);
    const img = e.target.closest("[data-img]");
    if (img && prefs().blurMedia && !img.classList.contains("revealed")) { img.classList.add("revealed"); return; }
    if (img) return openGallery(img.dataset.gid, { src: img.getAttribute("src") });
    const v = e.target.closest("[data-video]");
    if (v) return playVideo(v.dataset.video, Number(v.dataset.chunks), v.dataset.mime, !!v.dataset.round, !!v.dataset.anim);
    const once = e.target.closest("[data-once]");
    if (once) return openOncePhoto(once.dataset.once);
    const ct = e.target.closest("[data-contact]");
    if (ct) return openDirectChat(ct.dataset.contact).then((id) => openChat(id)).catch((err) => toast(errText(err), true));
    const a = e.target.closest("[data-audio]");
    if (a && e.target.closest(".aspeed")) return cycleAudioRate();
    if (a && e.target.closest(".aplay")) return toggleAudio(a);
    const gm = e.target.closest("[data-gmove]");
    if (gm) return gameMove(gm.dataset.gmove, Number(gm.dataset.cell));
    const gw = e.target.closest("[data-gword]");
    if (gw) return askText({ title: "Dein Wort", max: 30, placeholder: "Wort" }).then((w) => w && gameMove(gw.dataset.gword, 0, w));
    const gq = e.target.closest("[data-gquit]");
    if (gq) { if (confirm("Wirklich aufgeben?")) gameMove(gq.dataset.gquit, 0, null, true); return; }
    const bd = e.target.closest("[data-board]");
    if (bd) return openBoard(bd.dataset.board);
    if (e.target.closest("[data-welcomed]")) { LS.set("nexa-welcomed", [...LS.get("nexa-welcomed", []), S.activeId]); rerenderMessages(); return; }
    const cme = e.target.closest("[data-callme]");
    if (cme) return callActiveChat(cme.dataset.callme === "video");
    const exa = e.target.closest("[data-exadd]");
    if (exa) return openExpenseAdd(exa.dataset.exadd);
    const exd = e.target.closest("[data-exdel]");
    if (exd) { const k = Number(exd.dataset.k); if (confirm("Diese Ausgabe löschen?")) changeTodo(exd.dataset.exdel, (items) => { if (items[k]?.by === S.uid) items.splice(k, 1); return items; }); return; }
    const ch = e.target.closest("[data-chore]");
    if (ch) { const cm = S.msgs.find((x) => x.id === ch.dataset.chore); const p = choresPeriod(cm || {}), ti = Number(ch.dataset.ti); return changeTodo(ch.dataset.chore, (items) => { const i = items.findIndex((x) => x.p === p && x.t === ti); if (i >= 0) items.splice(i, 1); else items.push({ p, t: ti, by: S.uid }); return items.filter((x) => x.p >= p - 4); }); }
    const cj = e.target.closest("[data-chorejoin]");
    if (cj) return toast("Bitte den Ersteller, dich in einem neuen Plan einzutragen.");
    const ci = e.target.closest("[data-checkin]");
    if (ci) return changeTodo(ci.dataset.checkin, (items) => (items.some((x) => x.by === S.uid) ? items : [...items, { by: S.uid, at: Date.now() }]));
    const dpf = e.target.closest("[data-dpfix]");
    if (dpf) { const pm = S.msgs.find((x) => x.id === dpf.dataset.dpfix); if (pm) openEventCreator({ title: pm.question, at: Number(dpf.dataset.at) }); return; }
    const ak = e.target.closest("[data-ack]");
    if (ak) return ackMessage(ak.dataset.ack);
    const aks = e.target.closest("[data-acks]");
    if (aks) return openAcks(aks.dataset.acks);
    const tl = e.target.closest("[data-tally]");
    if (tl) return openTally(tl.dataset.tally);
    const fc = e.target.closest("[data-file]");
    if (fc) { const m = S.msgs.find((x) => x.id === fc.dataset.file); if (m) (isPdf(m) ? openPdf(m) : isMusic(m) ? playMusic(m) : saveFileMessage(m)); return; }
    const un = e.target.closest("[data-unsched]");
    if (un) { LS.set("nexa-scheduled", scheduled().filter((x) => x.id !== un.dataset.unsched)); toast("Geplante Nachricht gelöscht"); rerenderMessages(); return; }
    const opt = e.target.closest("[data-vote]");
    if (opt) return votePoll(opt.closest("[data-mid]").dataset.mid, Number(opt.dataset.vote));
    const ed = e.target.closest("[data-edits]");
    if (ed) return openEditHistory(ed.dataset.edits);
    const pv = e.target.closest("[data-pollvoters]");
    if (pv) return openPollVoters(pv.dataset.pollvoters);
    const th = e.target.closest("[data-thread]");
    if (th) return openThread(th.dataset.thread);
    const rs = e.target.closest("[data-rsvp]");
    if (rs) return setRsvp(rs.closest("[data-mid]").dataset.mid, rs.dataset.rsvp);
    const ics = e.target.closest("[data-ics]");
    if (ics) { const m = S.msgs.find((x) => x.id === ics.dataset.ics); if (m) exportIcs(m); return; }
    const td = e.target.closest("[data-todo-i]");
    if (td) return toggleTodo(td.closest("[data-mid]").dataset.mid, Number(td.dataset.todoI));
    const ta = e.target.closest("[data-todo-add]");
    if (ta) return addTodoItem(ta.closest("[data-mid]").dataset.mid);
    const ls = e.target.closest("[data-livestop]");
    if (ls) return stopLive(ls.dataset.livestop);
    const sp = e.target.closest("[data-spoiler]");
    if (sp && !sp.classList.contains("open")) { sp.classList.add("open"); return; }
    const cc = e.target.closest("[data-copycode]");
    if (cc) { navigator.clipboard?.writeText(cc.closest(".codeblk").querySelector("code").innerText).then(() => toast("Code kopiert")); return; }
    const otp = e.target.closest("[data-otp]");
    if (otp) { navigator.clipboard?.writeText(otp.dataset.otp).then(() => toast(`${otp.dataset.otp} kopiert`)); return; }
    const sd = e.target.closest("[data-when]");
    if (sd) { const m = S.msgs.find((x) => x.id === sd.closest("[data-mid]")?.dataset.mid); openEventCreator({ at: Number(sd.dataset.when), title: smartTitle(m?.text || "") }); return; }
    const more = e.target.closest("[data-more]");
    if (more) { S.expanded ||= new Set(); S.expanded.has(more.dataset.more) ? S.expanded.delete(more.dataset.more) : S.expanded.add(more.dataset.more); rerenderMessages(); return; }
    const link = e.target.closest("a[href]");
    if (link && /^https?:/i.test(link.getAttribute("href"))) {
      const why = linkRisk(link.href);
      if (why) { e.preventDefault(); warnLink(link.href, why); return; }
    }
    // Doppeltippen auf eine Nachricht = ❤️
    const bubble = e.target.closest(".bubble");
    if (bubble && !e.target.closest("a, button, [data-img], [data-video]")) {
      const mid = bubble.closest("[data-mid]").dataset.mid;
      if (S.lastTap?.id === mid && Date.now() - S.lastTap.t < 320) { S.lastTap = null; heartBurst(bubble, prefs().dblReact || "❤️"); toggleReaction(mid, prefs().dblReact || "❤️"); }
      else S.lastTap = { id: mid, t: Date.now() };
    }
  });
  box.addEventListener("load", () => { if (S.stickBottom) box.scrollTop = box.scrollHeight; }, true);
  box.addEventListener("scroll", () => {
    S.stickBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 140;
    if (box.scrollTop < 120) loadOlder();
  }, { passive: true });

  // Suche im Chat
  $("#msgSearch").addEventListener("input", () => { S.search.q = $("#msgSearch").value.trim(); S.search.pos = -1; rerenderMessages(); searchStep(1); });
  $("#msgSearch").addEventListener("keydown", (e) => { if (e.key === "Enter") searchStep(e.shiftKey ? 1 : -1); if (e.key === "Escape") closeSearch(); });
  $("#searchUp").addEventListener("click", () => searchStep(-1));
  $("#searchDown").addEventListener("click", () => searchStep(1));
  $("#searchClose").addEventListener("click", closeSearch);
  // @Erwähnungen
  $("#mentionBox").addEventListener("click", (e) => {
    const em = e.target.closest("[data-emo]");
    if (em) return applyEmojiSuggest(em.dataset.emo);
    const sn = e.target.closest("[data-snippet]");
    if (sn) return insertSnippet(Number(sn.dataset.snippet));
    const b = e.target.closest("[data-mention]"); if (b) insertMention(b.dataset.mention);
  });
  $("#smartBar").addEventListener("click", (e) => { const b = e.target.closest("[data-smart]"); if (b) sendSmartReply(b.dataset.smart); });
  $("#emojiBtn").addEventListener("click", () => toggleEmojiPanel());
  $("#emojiPanel").addEventListener("click", onEmojiClick);
  bindSwipeReply(box);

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
  if (S.decoy) return;
  if (lockedChats().has(id) && !S.chatUnlocked.has(id) && lockCfg()) {
    S.afterUnlock = () => { S.chatUnlocked.add(id); openChat(id, push); };
    showLock();
    return;
  }
  const wasOpen = !!S.activeId;
  closeChatSubs();
  stopAudio();
  S.activeId = id;
  S.activeChat = S.chats.find((c) => c.id === id) || null;
  if (unreadMarks().has(id)) setUnreadMark(id, false);
  watchGroupCall(id);
  applyChatWallpaper(id);
  applySecureFor(id);
  exitSelect();
  // Ab hier ist ungelesen → Trennlinie „Neue Nachrichten“
  S.unreadFrom = S.activeChat && isUnread(S.activeChat) ? ms(S.activeChat.lastRead?.[S.uid]) || 1 : 0;
  Object.assign(S, { firstMsgLoad: true, stickBottom: true, lastMsgId: null, msgs: [], renderedLast: null, msgLimit: PAGE, hasMore: false, loadingOlder: false });
  clearReplyEdit();
  closeSearch(true);
  $("#mentionBox").hidden = true;
  toggleEmojiPanel(false);
  S.smart = [];
  $("#chatEmpty").hidden = true;
  $("#chatView").hidden = false;
  $("#main").classList.add("show-chat");
  $("#messages").innerHTML = "";
  const draft = drafts()[id] || "";
  $("#msgInput").value = draft;
  $("#msgInput").style.height = "auto";
  if (draft) $("#msgInput").style.height = Math.min($("#msgInput").scrollHeight, 140) + "px";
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

  subscribeMessages();
  markRead();
  setTimeout(() => { if (window.matchMedia("(pointer: fine)").matches) $("#msgInput").focus(); }, 60);
}

/** Abonniert die neuesten S.msgLimit Nachrichten. Beim Hochscrollen wird das Limit erhöht. */
function subscribeMessages() {
  const id = S.activeId;
  S.unsubMsgs?.();
  const q = query(collection(db, "chats", id, "messages"), orderBy("createdAt", "desc"), limit(S.msgLimit));
  S.unsubMsgs = onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
    if (S.activeId !== id) return;
    S.msgs = snap.docs.map((d) => ({ id: d.id, pending: d.metadata.hasPendingWrites, ...d.data({ serverTimestamps: "estimate" }) })).reverse();
    applyDecrypted(S.msgs);
    autoSaveGallery(S.msgs);
    checkEffects(S.msgs);
    S.hasMore = snap.docs.length >= S.msgLimit;
    rerenderMessages();
    S.loadingOlder = false;
    const last = S.msgs[S.msgs.length - 1];
    if (last && last.id !== S.lastMsgId) {
      S.lastMsgId = last.id;
      if (last.senderId !== S.uid && document.visibilityState === "visible") markRead();
    }
    if (S.pendingJump) tryPendingJump();
  });
}

function loadOlder(force = false) {
  if (!S.activeId || S.loadingOlder || (!S.hasMore && !force) || S.firstMsgLoad) return;
  S.loadingOlder = true;
  const box = $("#messages");
  S.anchor = { h: box.scrollHeight, top: box.scrollTop };
  S.msgLimit += PAGE;
  subscribeMessages();
}

function markRead() {
  if (!S.activeId || isRequest(S.activeChat)) return;
  updateDoc(doc(db, "chats", S.activeId), { [`lastRead.${S.uid}`]: serverTimestamp() }).catch(() => {});
}
function closeChatSubs() {
  S.unsubChat?.(); S.unsubMsgs?.();
  S.unsubChat = S.unsubMsgs = null;
  sendTyping(false);
}
function closeChat() {
  exitSelect();
  applySecureFor(null);
  if (S.activeId && !S.edit) setDraft(S.activeId, $("#msgInput").value);
  closeSearch(true);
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
  const st = !d.group && !d.notes ? statusOf(d.user) : "";
  const base = d.notes ? "Nur für dich sichtbar" : d.group ? `${c.members.length} Mitglieder` : lastSeenText(d.user);
  const sub = typing || (st ? [st, base].filter(Boolean).join(" · ") : base);
  $("#chatHeadInfo").innerHTML = `
    ${avatarHtml(d.photo, d.title, "s", { online: d.online, group: d.group, gone: d.gone, icon: d.icon })}
    <div style="min-width:0">
      <div class="title">${esc(d.title)}${c.ttl ? ` <span class="ttl-ic" title="Verschwindende Nachrichten">${ic("timer")}</span>` : ""}</div>
      <div class="status ${typing ? "typing" : d.online ? "on" : ""}">${esc(sub)}</div>
    </div>`;

  const peer = d.group || d.notes ? null : otherMember(c);
  const blocked = peer && isBlocked(peer);
  const gone = !!d.gone;
  $("#audioCallBtn").hidden = gone || d.notes;
  $("#videoCallBtn").hidden = gone || d.notes;
  $("#audioCallBtn").disabled = $("#videoCallBtn").disabled = !!blocked;

  renderPinBar();
  renderChatNoteBar();
  const bar = $("#blockedBar");
  if (gone) {
    bar.hidden = false; bar.innerHTML = "Dieses Konto wurde gelöscht. Du kannst hier keine Nachrichten mehr senden.";
  } else if (blocked) {
    bar.hidden = false; bar.innerHTML = `Du hast ${esc(d.title)} blockiert. <button class="btn-ghost" data-unblock="${esc(peer)}">Freigeben</button>`;
  } else if (isRequest(c)) {
    bar.hidden = false;
    bar.innerHTML = `<div class="req-bar"><b>${esc(d.title)} möchte dir schreiben.</b><span class="muted small">Nimm an, um zu antworten. Bis dahin sieht die Person keine Lesebestätigungen.</span>
      <div class="req-btns"><button class="btn-primary" data-req="accept">Annehmen</button><button class="btn-ghost" data-req="block">Blockieren</button><button class="btn-ghost" data-req="decline">Löschen</button></div></div>`;
    bar.onclick = async (e) => {
      const b = e.target.closest("[data-req]"); if (!b) return;
      if (b.dataset.req === "accept") { await updateDoc(doc(db, "chats", c.id), { [`accepted.${S.uid}`]: true }).catch((er) => toast(errText(er), true)); toast("Angenommen ✓"); }
      if (b.dataset.req === "block") { await setBlocked(otherMember(c), true); LS.set("nexa-declined", [...declinedSet(), c.id]); history.back(); }
      if (b.dataset.req === "decline") { LS.set("nexa-declined", [...declinedSet(), c.id]); toast("Anfrage gelöscht"); history.back(); }
    };
  } else if (c?.type === "group" && c.channel && !amAdmin(c)) {
    bar.hidden = false; bar.innerHTML = `${ic("megaphone")} Kanal – nur Admins können schreiben. Reagieren geht trotzdem.`;
  } else bar.hidden = true;
  if (!gone && !blocked && !isRequest(c) && reqLimited(c)) {
    bar.hidden = false; bar.innerHTML = `${ic("shield")} Deine Anfrage ist unterwegs. Weitere Nachrichten kannst du senden, sobald ${esc(d.title)} sie annimmt.`;
  }
  S.reqLimitState = reqLimited(c);
  if (c?.type === "group" && c.e2e) {
    ensureGroupKey(c);
    const sig = c.gkid + ":" + Object.keys(c.gkeys?.[c.gkid] || {}).sort().join(",");
    if (S.gkSig !== sig) { S.gkSig = sig; if (E2E.tmp?.size) { E2E.tmp.forEach((k) => E2E.dec.delete(k)); E2E.tmp.clear(); setTimeout(() => { applyDecrypted(S.msgs); rerenderMessages(); }, 50); } }
  }
  const memMuted = c?.type === "group" && mutedUntil(c) > Date.now();
  const mustConfirm = needsConfirm(c);
  if (memMuted) { bar.hidden = false; bar.innerHTML = `${ic("bellOff")} Ein Admin hat dich bis ${chatTime(new Date(mutedUntil(c)))} ${hhmm(new Date(mutedUntil(c)))} stummgeschaltet. Mitlesen geht weiter.`; }
  else if (mustConfirm) { bar.hidden = false; bar.innerHTML = `<div class="req-bar"><b>Bitte lies zuerst die Gruppenregeln.</b><button class="btn-primary" data-rules>Regeln lesen & bestätigen</button></div>`; bar.onclick = (e) => { if (e.target.closest("[data-rules]")) openRulesConfirm(c); }; if (!LS.get("nexa-rules-shown", []).includes(c.id)) { LS.set("nexa-rules-shown", [...LS.get("nexa-rules-shown", []), c.id]); setTimeout(() => openRulesConfirm(c), 400); } }
  if (c?.type === "group" && c.slowMode && !amMod(c)) $("#msgInput").placeholder = `Nachricht · 🐢 alle ${SLOW_OPTS[c.slowMode] || c.slowMode + " s"}`;
  else $("#msgInput").placeholder = "Nachricht";
  const locked = gone || blocked || isRequest(c) || S.reqLimitState || memMuted || mustConfirm || (c?.type === "group" && c.channel && !amAdmin(c));
  if (locked) { if (!$("#recBar").hidden) stopRecording(true); clearReplyEdit(); }
  $("#composer").hidden = locked || !$("#recBar").hidden;
}

/* ============================ Nachrichten anzeigen ============================ */
function rerenderMessages() {
  const box = $("#messages");
  const hidden = hiddenMsgs();
  const now = Date.now();
  const tagF = isNotes(S.activeChat) && S.noteTag ? S.noteTag.toLowerCase() : "";
  const msgs = (S.msgs || []).filter((m) => !hidden.has(m.id) && !m.threadOf && !(m.expiresAt && ms(m.expiresAt) < now) && (!tagF || String(m.text || "").toLowerCase().includes(tagF)));
  setTimeout(updateMentionJump, 0);
  renderNoteTags();
  if (S.activeChat?.req && reqLimited(S.activeChat) !== !!S.reqLimitState) setTimeout(renderChatHead, 0);
  box.classList.toggle("nofwd", !!S.activeChat?.noForward);
  S.threadCounts = {};
  for (const m of S.msgs || []) if (m.threadOf && !m.deleted) S.threadCounts[m.threadOf] = (S.threadCounts[m.threadOf] || 0) + 1;
  cleanupExpired();
  const group = S.activeChat?.type === "group";
  if (!msgs.length) {
    box.innerHTML = isNotes(S.activeChat)
      ? `<div class="no-msgs">${ic("bookmark")}<br>Deine eigenen Notizen.<br>Nur du siehst, was du hier speicherst.</div>`
      : '<div class="no-msgs">Noch keine Nachrichten.<br>Schreib die erste! ✨</div>';
    updateSmartReplies([]);
    return;
  }
  const lastId = msgs[msgs.length - 1].id;
  const freshId = S.renderedLast && lastId !== S.renderedLast ? lastId : null;
  S.renderedLast = lastId;
  let html = "", lastDay = null, lastSender = null, dividerDone = false;
  for (let mi = 0; mi < msgs.length; mi++) {
    const m = msgs[mi];
    const d = toDate(m.createdAt) || new Date();
    if (!lastDay || !sameDay(lastDay, d)) {
      html += `<div class="day-chip">${dayLabel(d)}</div>`;
      lastDay = d; lastSender = null;
    }
    if (S.unreadFrom && !dividerDone && m.senderId !== S.uid && ms(m.createdAt) > S.unreadFrom) {
      html += '<div class="new-divider" id="newDivider"><span>Neue Nachrichten</span></div>' + catchUpHtml(msgs);
      dividerDone = true; lastSender = null;
    }
    if (m.type === "system") {
      html += `<div class="sys-note" id="m-${esc(m.id)}">${esc(m.senderId === S.uid ? "Du" : nameOf(m.senderId))} ${esc(m.text)}</div>`;
      lastSender = null;
      continue;
    }
    const mine = m.senderId === S.uid;
    const showSender = group && !mine && m.senderId !== lastSender;
    lastSender = m.senderId;
    if (albumable(m)) {
      const grp = [m];
      while (mi + grp.length < msgs.length) {
        const n = msgs[mi + grp.length];
        if (!albumable(n) || n.senderId !== m.senderId || ms(n.createdAt) - ms(grp[grp.length - 1].createdAt) > 180000 || !sameDay(d, toDate(n.createdAt) || new Date())) break;
        if (S.unreadFrom && !dividerDone && n.senderId !== S.uid && ms(n.createdAt) > S.unreadFrom) break;
        grp.push(n);
      }
      if (grp.length >= 2) { html += albumHtml(grp, mine, showSender); mi += grp.length - 1; continue; }
    }
    const hit = S.search.q && !m.deleted && m.type === "text" && m.text?.toLowerCase().includes(S.search.q.toLowerCase());
    html += `<div class="msg ${mine ? "mine" : "theirs"}${m.id === freshId ? " fresh" : ""}${hit ? " hit" : ""}${S.select?.has(m.id) ? " sel" : ""}" id="m-${esc(m.id)}" data-mid="${esc(m.id)}">
      ${showSender ? `<div class="sender">${senderLabel(m.senderId)}${groupMods(S.activeChat).includes(m.senderId) ? ' <span class="sender-real">· Mod</span>' : ""}</div>` : ""}
      <div class="bubble${m.important && !m.deleted ? " important" : ""}${m.announce && !m.deleted ? " announce" : ""}">${m.announce && !m.deleted ? `<div class="imp-label ann">${ic("megaphone")} Ankündigung</div>` : ""}${m.important && !m.deleted ? `<div class="imp-label">${ic("shieldAlert")} Wichtig</div>` : ""}${bubbleContent(m, d, mine)}${ackHtml(m, mine)}</div>
      ${S.threadCounts?.[m.id] ? `<button class="thread-chip" data-thread="${esc(m.id)}">${ic("thread")} ${S.threadCounts[m.id]} ${S.threadCounts[m.id] === 1 ? "Antwort" : "Antworten"}</button>` : ""}
      ${reactionsHtml(m)}${voteTallyHtml(m)}
    </div>`;
  }
  const loader = S.hasMore ? `<div class="load-more">${S.loadingOlder ? '<span class="spinner small"></span>' : "Ältere Nachrichten werden beim Hochscrollen geladen"}</div>` : "";
  const ttlNote = S.activeChat?.ttl ? `<div class="sys-note">${ic("timer")} Neue Nachrichten verschwinden nach ${ttlLabel(S.activeChat.ttl)}.</div>` : "";
  box.innerHTML = loader + welcomeHtml(S.activeChat) + ttlNote + html + scheduledNoteHtml();
  updateSmartReplies(msgs);
  syncAudioUI();
  if (S.anchor) {
    box.scrollTop = box.scrollHeight - S.anchor.h + S.anchor.top;
    S.anchor = null;
  } else if (S.firstMsgLoad && $("#newDivider")) {
    $("#newDivider").scrollIntoView({ block: "start" });
    S.stickBottom = false;
  } else if (S.firstMsgLoad || S.stickBottom) box.scrollTop = box.scrollHeight;
  S.firstMsgLoad = false;
  markSearchHits();
}

function tickHtml(m) {
  if (m.pending) return `<span class="tick">${ic("clock")}</span>`;
  const c = S.activeChat;
  if (!c || isNotes(c)) return "";
  const t = ms(m.createdAt);
  const others = c.members.filter((u) => u !== S.uid);
  const privacyOk = S.me?.readReceipts !== false;
  const read = privacyOk && others.length > 0 && others.every((u) =>
    ms(c.lastRead?.[u]) >= t && S.users.get(u)?.readReceipts !== false);
  return `<span class="tick ${read ? "read" : ""}" title="${read ? "Gelesen" : "Gesendet"}">${ic(read ? "doneAll" : "check")}</span>`;
}

/** Text sicher darstellen: Links anklickbar, @Erwähnungen und Suchtreffer hervorgehoben. */
function richText(m) {
  let h = esc(m.text);
  // ```Code-Blöcke``` zuerst herauslösen, damit darin nichts formatiert wird
  const blocks = [];
  h = h.replace(/```([a-zA-Z0-9+#-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
    blocks.push(`<div class="codeblk"><div class="code-top"><span>${lang || "Code"}</span><button data-copycode>${ic("copy")} Kopieren</button></div><pre><code>${highlightCode(code.replace(/\n$/, ""))}</code></pre></div>`);
    return `\u0000${blocks.length - 1}\u0000`;
  });
  // ||Spoiler||
  h = h.replace(/\|\|([^|\n][^|]*?)\|\|/g, '<span class="spoiler" data-spoiler>$1</span>');
  // *fett*  _kursiv_  ~durchgestrichen~  `code`
  h = h.replace(/`([^`\n]+)`/g, "<code>$1</code>")
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, "$1<b>$2</b>")
    .replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?:;]|$)/g, "$1<i>$2</i>")
    .replace(/(^|[\s(])~([^~\n]+)~(?=[\s).,!?:;]|$)/g, "$1<s>$2</s>");
  h = h.replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer"${linkRisk(u.replace(/&amp;/g, "&")) ? ' class="risky"' : ""}>${u}</a>`);
  if (prefs().smartDetect !== false) h = smartDetect(h, m);
  h = h.replace(/(^|\s)(#[A-Za-zÄÖÜäöüß0-9_]{2,30})(?![^<]*>)/g, '$1<span class="hashtag">$2</span>');
  if (m.mentionAll) h = h.replace(/(^|\s)@alle\b/g, `$1<span class="mention me">@alle</span>`);
  for (const uid of m.mentions || []) {
    const n = esc(uid === S.uid ? S.me?.name : S.users.get(uid)?.name || "");
    if (n) h = h.split("@" + n).join(`<span class="mention ${uid === S.uid ? "me" : ""}">@${n}</span>`);
  }
  const q = S.search.q;
  if (q) {
    const eq = esc(q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    h = h.replace(new RegExp(`(${eq})(?![^<]*>)`, "gi"), "<mark>$1</mark>");
  }
  h = h.replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[Number(i)]);
  return h;
}

function bubbleContent(m, d, mine) {
  const t = hhmm(d);
  const star = starredMap()[m.id] ? `<span class="star">${ic("star")}</span>` : "";
  const metaInner = `${star}${m.edited && !m.deleted ? (Array.isArray(m.history) && m.history.length ? `<span class="edited-link" data-edits="${esc(m.id)}">bearbeitet</span> · ` : "bearbeitet · ") : ""}${t}${mine && !m.deleted ? tickHtml(m) : ""}`;
  const meta = `<span class="meta">${metaInner}</span>`;
  if (m.deleted) return `<div class="text deleted">${ic("block")} Diese Nachricht wurde gelöscht</div>${meta}`;
  const quote = (m.forwarded ? `<div class="fwd">${ic("forward")} Weitergeleitet</div>` : "") + (m.replyTo
    ? `<div class="quote" data-jump="${esc(m.replyTo.id)}"><b>${esc(nameOf(m.replyTo.senderId))}</b><span>${esc(m.replyTo.text || "")}</span></div>`
    : "");
  if (m.type === "image" && m.once) {
    const state = m.viewed ? "Geöffnet" : mine ? "Noch nicht geöffnet" : "Antippen zum Ansehen";
    const can = !mine && !m.viewed;
    return `${quote}<${can ? `button data-once="${esc(m.id)}"` : "div"} class="once-card ${m.viewed ? "seen" : ""}">
      <span class="once-ic">${ic("once")}</span><span><b>Foto · einmal ansehen</b><span>${state}</span></span></${can ? "button" : "div"}>${meta}`;
  }
  if (m.type === "image" && m.sticker && safeImg(m.image)) return `<img class="sticker" src="${safeImg(m.image)}" alt="Sticker" loading="lazy">${meta}`;
  if (m.type === "image" && safeImg(m.image)) {
    const imgTag = `<img data-img data-gid="${esc(m.id)}" ${m.hd ? `data-hd="${esc(m.id)}"` : ""} src="${safeImg(m.image)}" alt="${esc(m.alt || "Foto")}" loading="lazy">${m.hd ? '<span class="hd-badge">HD</span>' : ""}`;
    if (m.text) return `${quote}${imgTag}<div class="text caption">${richText(m)}</div>${meta}`;
    return `${quote}${imgTag}<span class="meta overlay">${metaInner}</span>`;
  }
  if (m.type === "video" && m.round) {
    return `${quote}<div class="video-tile round" data-video="${esc(m.id)}" data-round="1" data-chunks="${Number(m.chunks) || 0}" data-mime="${esc(m.mime || "video/webm")}">
      <div class="play">${ic("play")}</div><span class="vlabel">${fmtDur(m.duration)}</span></div>${meta}`;
  }
  if (m.type === "dice") return `${quote}${diceHtml(m)}${meta}`;
  if (m.type === "game") return `${quote}${gameHtml(m)}${meta}`;
  if (m.type === "board") return `${quote}<button class="board-card" data-board="${esc(m.id)}">${boardSvg(m.strokes)}<span class="board-lbl">🖍️ ${esc(m.text || "Whiteboard")} · Antippen zum Mitzeichnen</span></button>${meta}`;
  if (m.type === "countdown") return `${quote}${countdownHtml(m)}${meta}`;
  if (m.type === "expense") return `${quote}${expenseHtml(m)}${meta}`;
  if (m.type === "chores") return `${quote}${choresHtml(m)}${meta}`;
  if (m.type === "checkin") return `${quote}${checkinHtml(m)}${meta}`;
  if (m.type === "callme") return `${quote}${callMeHtml(m, mine)}${meta}`;
  if (m.type === "event") return `${quote}${eventHtml(m)}${meta}`;
  if (m.type === "todo") return `${quote}${todoHtml(m)}${meta}`;
  if (m.type === "liveloc") return `${quote}${liveHtml(m, mine)}${meta}`;
  if (m.type === "text" && !m.replyTo && isEmojiOnly(m.text)) return `<div class="text jumbo">${esc(m.text)}</div>${meta}`;
  if (m.type === "contact") {
    const self = m.uid === S.uid;
    return `${quote}<div class="contact-card">
      <div class="contact-top">${avatarHtml(null, m.name, "m")}<span><b>${esc(m.name || "Kontakt")}</b><span class="mono">${esc(m.publicId || "")}</span></span></div>
      ${self ? `<span class="contact-btn muted">Das bist du</span>` : `<button class="contact-btn" data-contact="${esc(m.uid)}">${ic("chat")} Nachricht schreiben</button>`}
    </div>${meta}`;
  }
  if (m.type === "video" && m.anim) {
    return `${quote}<div class="video-tile anim" data-video="${esc(m.id)}" data-anim="1" data-chunks="${Number(m.chunks) || 0}" data-mime="${esc(m.mime || "video/webm")}">
      <div class="play">${ic("play")}</div><span class="vlabel">${ic("anim")} Animation</span><span class="meta overlay">${metaInner}</span></div>`;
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
      ${Array.isArray(m.wave) && m.wave.length ? `<div class="wave">${m.wave.map((v) => `<i style="height:${Math.max(12, Math.min(100, v * 10))}%"></i>`).join("")}</div>` : '<div class="abar"><div class="afill"></div></div>'}
      <span class="adur">${fmtDur(m.duration)}</span>
      <button class="aspeed" aria-label="Tempo">${audioRate()}×</button>
    </div>${S.transcribing === m.id ? `<div class="transcript muted"><span class="spinner small"></span> Wird in Text umgewandelt …</div>` : transcripts()[m.id] ? `<div class="transcript">${esc(transcripts()[m.id])}</div>` : ""}${meta}`;
  }
  if (m.type === "poll") return `${quote}${pollHtml(m)}${meta}`;
  if (m.type === "file") return `${quote}<button class="file-card" data-file="${esc(m.id)}">
      <span class="file-ic">${ic(isMusic(m) ? "music" : "file")}<b>${esc(fileExt(m.name))}</b></span>
      <span class="file-meta"><b>${esc(m.name || "Datei")}</b><span>${fmtSize(m.size)} · ${isPdf(m) ? "Antippen zum Ansehen" : isMusic(m) ? "Antippen zum Abspielen" : "Antippen zum Speichern"}</span></span>
      <span class="file-dl">${ic("download")}</span></button>${meta}`;
  if (m.type === "location") return `${quote}${locationHtml(m)}<span class="meta overlay">${metaInner}</span>`;
  const long = (m.text || "").length > 700 || (m.text || "").split("\n").length > 14;
  if (long && !S.expanded?.has(m.id)) return `${quote}<div class="text clamp">${richText(m)}</div><button class="more-btn" data-more="${esc(m.id)}">Mehr anzeigen</button>${meta}`;
  return `${quote}<div class="text">${richText(m)}</div>${long ? `<button class="more-btn" data-more="${esc(m.id)}">Weniger anzeigen</button>` : ""}${meta}`;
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
  if (m.type === "poll") return "📊 " + (m.question || "Umfrage");
  if (m.type === "file") return "📎 " + (m.name || "Datei");
  if (m.type === "location") return "📍 Standort";
  if (m.type === "contact") return "👤 Kontakt: " + (m.name || "");
  if (m.type === "dice") return diceLabel(m);
  if (m.type === "game") return "🎮 " + (GAME_NAMES[m.game] || "Spiel");
  if (m.type === "board") return "🖍️ " + (m.text || "Whiteboard");
  if (m.type === "countdown") return "⏳ " + (m.text || "Countdown");
  if (m.type === "expense") return "💶 " + (m.text || "Ausgaben");
  if (m.type === "chores") return "🧹 " + (m.text || "Aufgabenplan");
  if (m.type === "checkin") return "✅ Bin da" + (m.text ? `: ${m.text}` : "");
  if (m.type === "callme") return "📞 Bitte ruf mich an" + (m.text ? ` (${m.text})` : "");
  if (m.type === "event") return "📅 " + (m.title || "Termin");
  if (m.type === "todo") return "☑️ " + (m.title || "Liste");
  if (m.type === "liveloc") return "📍 Live-Standort";
  if (m.type === "image" && m.once) return "📸 Foto (einmal ansehen)";
  if (m.type === "image" && m.sticker) return "✨ Sticker";
  if (m.type === "image" && m.text) return "📷 " + m.text;
  if (m.type === "video" && m.round) return "🎥 Videonachricht";
  return { image: "📷 Foto", video: "🎬 Video", audio: "🎤 Sprachnachricht" }[m.type] || m.text || "";
}

function openMsgMenu(id) {
  if (S.select) { toggleSelect(id); return; }
  const m = S.msgs.find((x) => x.id === id);
  if (!m) return;
  const mine = m.senderId === S.uid;
  const age = Date.now() - ms(m.createdAt);
  const canEdit = mine && m.type === "text" && !m.deleted && age < 48 * 3600 * 1000;
  const locked = !$("#composer").hidden ? false : true;
  const actions = [];
  if (!m.deleted && !locked) actions.push(`<button data-act="reply">${ic("reply")} Antworten</button>`);
  if (!m.deleted && S.activeChat?.type === "group" && !m.threadOf && m.type !== "system") actions.push(`<button data-act="thread">${ic("thread")} Im Thread antworten</button>`);
  if (!m.deleted && m.type === "text" && (m.text || "").length > 40) actions.push(`<button data-act="partquote">${ic("reply")} Teil zitieren</button>`);
  if (Object.values(m.reactions || {}).some(Boolean)) actions.push(`<button data-act="reactors">${ic("people")} Wer hat reagiert?</button>`);
  if (!m.deleted && m.type === "text") actions.push(`<button data-act="copy">${ic("copy")} Text kopieren</button>`);
  if (!m.deleted && m.type === "text" && "speechSynthesis" in window) actions.push(`<button data-act="speak">${ic("speak")} Vorlesen</button>`);
  if (!m.deleted && m.type === "text") actions.push(`<button data-act="translate">${ic("language")} Übersetzen</button>`);
  if (!m.deleted && m.type === "text" && (m.text || "").trim()) actions.push(`<button data-act="quoteimg">${ic("image")} Als Bild teilen</button>`);
  if (!m.deleted && m.type === "audio") actions.push(`<button data-act="transcribe">${ic("text")} ${transcripts()[m.id] ? "Text ausblenden" : "In Text umwandeln"}</button>`);
  if (!m.deleted && m.type === "image" && !m.once && safeImg(m.image)) actions.push(`<button data-act="ocr">${ic("text")} Text im Bild kopieren</button>`);
  if (!m.deleted && m.type === "image" && m.alt) actions.push(`<button data-act="alt">${ic("altIc")} Bildbeschreibung</button>`);
  actions.push(`<button data-act="select">${ic("checkBox")} Auswählen</button>`);
  actions.push(`<button data-act="bookmark">${ic("bookmark")} ${bookmarks()[S.activeId] === m.id ? "Lesezeichen entfernen" : "Lesezeichen hier setzen"}</button>`);
  const reminded = reminders().find((r) => r.msgId === m.id);
  if (!m.deleted) actions.push(`<button data-act="remind">${ic("alarm")} ${reminded ? "Erinnerung löschen" : "Erinnere mich"}</button>`);
  if (m.type === "image" && !m.once && safeImg(m.image)) actions.push(`<button data-act="mksticker">${ic("sticker")} ${m.sticker ? "Sticker speichern" : "Als Sticker speichern"}</button>`);
  if (!m.deleted && !m.once) actions.push(`<button data-act="forward">${ic("forward")} Weiterleiten</button>`);
  if (!m.deleted) actions.push(`<button data-act="star">${ic("star")} ${starredMap()[m.id] ? "Markierung entfernen" : "Markieren"}</button>`);
  if (canEdit) actions.push(`<button data-act="edit">${ic("edit")} Bearbeiten</button>`);
  if (!m.deleted) actions.push(`<button data-act="pin">${ic("pin")} ${chatPins(S.activeChat).some((p) => p.id === m.id) ? "Nicht mehr anheften" : "Im Chat anheften"}</button>`);
  if (!m.deleted && m.type !== "system" && !isNotes(S.activeChat)) actions.push(`<button data-act="remindother">${ic("alarm")} Jemanden daran erinnern</button>`);
  if (!m.deleted && S.activeChat?.type === "group" && Object.values(m.reactions || {}).some((e) => e === "👍" || e === "👎")) actions.push(`<button data-act="tally">${ic("poll")} Zustimmung auswerten</button>`);
  if (!m.deleted && S.activeChat?.type === "group" && m.type !== "system") actions.push(`<button data-act="split">${ic("thread")} Ab hier in neue Gruppe abspalten</button>`);
  if (!mine && !m.deleted && S.activeChat?.type === "group" && amMod(S.activeChat)) actions.push(`<button data-act="delall" class="danger">${ic("trash")} Für alle löschen (Moderation)</button>`);
  if (fwdBlocked(m)) for (let i = actions.length - 1; i >= 0; i--) if (/data-act="(forward|copy|quoteimg|mksticker|ocr)"/.test(actions[i])) actions.splice(i, 1);
  if (mine && !m.deleted && !isNotes(S.activeChat)) actions.push(`<button data-act="info">${ic("info")} Info – gelesen von</button>`);
  if (mine && !m.deleted) actions.push(`<button data-act="delall" class="danger">${ic("trash")} Für alle löschen</button>`);
  actions.push(`<button data-act="delme" class="danger">${ic("trash")} Für mich löschen</button>`);
  openSheet(`
    ${!m.deleted && !locked ? `<div class="react-row">${[...new Set([...REACTIONS, ...(m.reactions?.[S.uid] && !REACTIONS.includes(m.reactions[S.uid]) ? [m.reactions[S.uid]] : [])])].map((e) => `<button data-react="${e}" class="${m.reactions?.[S.uid] === e ? "on" : ""}">${e}</button>`).join("")}<button data-react-more title="Anderes Emoji">${ic("add")}</button></div>` : ""}
    <div class="menu-preview">${esc(msgPreview(m))}</div>
    <div class="menu-list">${actions.join("")}</div>`);
  $("#sheetBody").onclick = async (e) => {
    const r = e.target.closest("[data-react]");
    if (r) { closeSheet(); toggleReaction(id, r.dataset.react); return; }
    if (e.target.closest("[data-react-more]")) { openReactionPicker(id); return; }
    const a = e.target.closest("[data-act]");
    if (!a) return;
    closeSheet();
    const act = a.dataset.act;
    if (act === "reply") setReply(m);
    if (act === "copy") navigator.clipboard?.writeText(m.text || "").then(() => toast("Kopiert"));
    if (act === "speak") speakMessage(m);
    if (act === "translate") translateMessage(m);
    if (act === "remindother") openRemindOthers(m);
    if (act === "split") splitConversation(m);
    if (act === "tally") openTally(m.id);
    if (act === "quoteimg") quoteAsImage(m);
    if (act === "transcribe") transcribeMessage(m);
    if (act === "ocr") ocrImage(safeImg(m.image));
    if (act === "alt") openSheet(`<h2>${ic("altIc")} Bildbeschreibung</h2><p>${esc(m.alt)}</p>`);
    if (act === "partquote") openPartQuote(m);
    if (act === "bookmark") { const b = bookmarks(); if (b[S.activeId] === m.id) delete b[S.activeId]; else b[S.activeId] = m.id; LS.set("nexa-bookmarks", b); toast(b[S.activeId] ? "🔖 Lesezeichen gesetzt – über ⋮ springst du zurück" : "Lesezeichen entfernt"); }
    if (act === "reactors") openReactors(m);
    if (act === "thread") openThread(m.id);
    if (act === "mksticker") saveStickerFrom(m.image, !!m.sticker);
    if (act === "select") enterSelect(m.id);
    if (act === "edit") setEdit(m);
    if (act === "forward") openForward(m);
    if (act === "star") toggleStar(m);
    if (act === "info") openMsgInfo(m);
    if (act === "pin") pinMessage(m);
    if (act === "remind") {
      if (reminded) { LS.set("nexa-reminders", reminders().filter((r) => r.id !== reminded.id)); toast("Erinnerung gelöscht"); }
      else openReminderSheet(m);
    }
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
    if (m.chunks) {
      const parts = await getDocs(collection(db, "chats", cid, "videos", m.id, "chunks"));
      await Promise.all(parts.docs.map((p) => deleteDoc(p.ref)));
    }
    await updateDoc(doc(db, "chats", cid, "messages", m.id), {
      deleted: true, text: "", image: null, chunks: 0, replyTo: null, reactions: {}, ...(m.enc ? { enc: null } : {}),
    });
    if (S.msgs[S.msgs.length - 1]?.id === m.id) {
      await updateDoc(doc(db, "chats", cid), { lastMessage: "Nachricht gelöscht" }).catch(() => {});
    }
  } catch (e) { toast("Löschen fehlgeschlagen: " + errText(e), true); }
}

function setReply(m, part = "") {
  S.edit = null; S.reply = m; S.replyPart = part;
  $("#replyBar").hidden = false;
  $("#replyIcon").innerHTML = ic("reply");
  $("#replyTitle").textContent = m.senderId === S.uid ? "Antwort an dich" : `Antwort an ${nameOf(m.senderId)}`;
  $("#replyText").textContent = part ? `„${part}“` : msgPreview(m);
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
async function writeMessage(cid, data, preview, msgRef = null, { withReply = true } = {}) {
  if (S.nextOpts && cid === S.activeId) { data = { ...data, ...S.nextOpts }; S.nextOpts = null; }
  const chat0 = S.chats.find((x) => x.id === cid);
  const flags = {};
  if (data.silent || chat0?.lastSilent) flags.lastSilent = !!data.silent;
  if (data.important || chat0?.lastImportant) flags.lastImportant = !!data.important;
  const batch = writeBatch(db);
  const ref = msgRef || doc(collection(db, "chats", cid, "messages"));
  let replyTo = withReply && S.reply && S.activeId === cid
    ? { id: S.reply.id, senderId: S.reply.senderId, text: (S.replyPart || msgPreview(S.reply)).slice(0, 140) }
    : null;
  // Ende-zu-Ende-Verschlüsselung (Einzelchats)
  let lastEnc = null;
  const key = data.type !== "system" ? await chatKey(S.chats.find((x) => x.id === cid)).catch(() => null) : null;
  if (key) {
    const secret = {};
    if (data.text) secret.text = data.text;
    if (data.image) secret.image = data.image;
    if (replyTo?.text) secret.reply = replyTo.text;
    if (Object.keys(secret).length) {
      data = { ...data, enc: { ...(await encFields(key, secret)), ...(E2E.kidOf.get(key) ? { kid: E2E.kidOf.get(key) } : {}) } };
      if ("text" in data) data.text = "";
      if ("image" in data) data.image = null;
      if (replyTo) replyTo = { ...replyTo, text: "🔒" };
    }
    if (E2E.media.has(ref.id)) { data = { ...data, encMedia: E2E.kidOf.get(key) || true }; E2E.media.delete(ref.id); }
    lastEnc = { ...(await encFields(key, { p: preview })), ...(E2E.kidOf.get(key) ? { kid: E2E.kidOf.get(key) } : {}) };
    preview = "🔒 Nachricht";
  }
  const ttl = S.chats.find((c) => c.id === cid)?.ttl || 0;
  const expires = ttl ? { expiresAt: Timestamp.fromMillis(Date.now() + ttl * 1000) } : {};
  batch.set(ref, { ...data, senderId: S.uid, createdAt: serverTimestamp(), ...expires, ...(replyTo ? { replyTo } : {}) });
  batch.update(doc(db, "chats", cid), {
    lastMessage: preview, lastSenderId: S.uid, lastMessageAt: serverTimestamp(), ...(key || S.chats.find((x) => x.id === cid)?.lastEnc ? { lastEnc } : {}),
    [`lastRead.${S.uid}`]: serverTimestamp(), [`typing.${S.uid}`]: null,
    lastMentions: data.mentions || [], ...flags,
  });
  if (replyTo) clearReplyEdit();
  S.queue = (S.queue || 0) + 1; updateNetBar();
  try { await batch.commit(); } finally { S.queue = Math.max(0, S.queue - 1); updateNetBar(); }
}

function sendFailed(e) {
  if (e?.code === "permission-denied") toast("Nachricht konnte nicht zugestellt werden.", true);
  else toast("Senden fehlgeschlagen: " + errText(e), true);
}

async function sendText() {
  if (Date.now() - (S.menuAt || 0) < 700) return; // nach langem Drücken (Später senden) nicht sofort senden
  const input = $("#msgInput");
  const text = input.value.trim();
  if (!text || !S.activeId) return;
  const cid = S.activeId;
  const wait = !S.edit ? slowWait(S.activeChat) : 0;
  if (wait) { toast(`🐢 Langsamer Modus: noch ${wait} s`, true); return; }
  if (!S.edit && mutedUntil(S.activeChat) > Date.now()) { toast("Du bist in dieser Gruppe gerade stummgeschaltet.", true); return; }
  if (S.edit) {
    const m = S.edit;
    clearReplyEdit();
    if (text !== m.text && m.enc) {
      chatKey(S.activeChat).then(async (key) => {
        if (!key) throw new Error("Schlüssel fehlt");
        await updateDoc(doc(db, "chats", cid, "messages", m.id), { enc: await encFields(key, { text: text.slice(0, 4000) }), edited: true });
      }).catch((e) => toast("Bearbeiten fehlgeschlagen: " + errText(e), true));
    } else if (text !== m.text) {
      updateDoc(doc(db, "chats", cid, "messages", m.id), { text: text.slice(0, 4000), edited: true, history: arrayUnion({ t: String(m.text || "").slice(0, 4000), at: Date.now() }) })
        .catch((e) => toast("Bearbeiten fehlgeschlagen: " + errText(e), true));
    }
    return;
  }
  input.value = ""; input.style.height = "auto";
  setDraft(cid, "");
  S.unreadFrom = 0;
  $("#mentionBox").hidden = true;
  updateComposerButtons();
  S.stickBottom = true;
  typingSentAt = 0;
  const mentions = findMentions(text);
  const all = S.activeChat?.type === "group" && /(^|\s)@alle\b/.test(text);
  const ref = doc(collection(db, "chats", cid, "messages"));
  try {
    await writeMessage(cid, { type: "text", text: text.slice(0, 4000), ...(mentions.length ? { mentions } : {}), ...(all ? { mentionAll: true } : {}) }, text.slice(0, 120), ref);
    if (prefs().undoSend !== false) showUndoSend(cid, ref.id, text);
  }
  catch (e) { sendFailed(e); input.value = text; updateComposerButtons(); }
}

let typingSentAt = 0;
function sendTyping(on) {
  if (!S.activeId || !S.uid) return;
  if (prefs().noTyping && on) return;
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
  const key = await chatKey(S.chats.find((x) => x.id === cid)).catch(() => null);
  if (key) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, await blob.arrayBuffer());
    blob = new Blob([iv, new Uint8Array(ct)]);
    E2E.media.add(msgId);
  }
  const count = Math.ceil(blob.size / CHUNK);
  for (let i = 0; i < count; i++) {
    const b64 = await blobToBase64(blob.slice(i * CHUNK, (i + 1) * CHUNK));
    await setDoc(doc(db, "chats", cid, "videos", msgId, "chunks", String(i).padStart(4, "0")), { data: b64 });
    setProgress((i + 1) / count);
  }
  return count;
}

async function sendVideo(file, skipAsk = false) {
  if (!S.activeId) return;
  if (!skipAsk && dataSaving() && file.size > 2 * 1048576 && window.MediaRecorder && HTMLCanvasElement.prototype.captureStream) {
    try { toast("Datensparmodus: Video wird verkleinert …"); const small = await compressVideo(file, (p) => setProgress(p * 0.5)); setProgress(null); return sendVideo(small.size < file.size ? small : file, true); } catch { setProgress(null); }
  }
  if (!skipAsk && file.size > 4 * 1048576 && window.MediaRecorder && HTMLCanvasElement.prototype.captureStream) {
    openSheet(`<h2>Video senden</h2><p class="muted" style="margin-top:0">${fmtSize(file.size)} – verkleinert kommt es schneller an und spart Speicher.</p>
      <div class="menu-list"><button data-v="small">${ic("videocam")} Verkleinern (empfohlen)</button>
      ${file.size <= MAX_VIDEO_MB * 1048576 ? `<button data-v="orig">${ic("videocam")} Original senden</button>` : ""}</div>
      <p class="muted small">Das Verkleinern dauert ungefähr so lange wie das Video.</p>`);
    $("#sheetBody").onclick = async (e) => {
      const b = e.target.closest("[data-v]"); if (!b) return;
      closeSheet();
      if (b.dataset.v === "orig") return sendVideo(file, true);
      try {
        toast("Video wird verkleinert …");
        const small = await compressVideo(file, (p) => setProgress(p * 0.5));
        setProgress(null);
        toast(`Verkleinert: ${fmtSize(file.size)} → ${fmtSize(small.size)}`);
        sendVideo(small.size < file.size ? small : file, true);
      } catch { setProgress(null); toast("Verkleinern nicht möglich – sende Original.", true); if (file.size <= MAX_VIDEO_MB * 1048576) sendVideo(file, true); }
    };
    return;
  }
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

/** 40 Balken (1–10) aus den Lautstärkewerten der Aufnahme. */
function waveFrom(levels = []) {
  if (levels.length < 4) return [];
  const n = 40, out = [];
  const max = Math.max(...levels, 1);
  for (let i = 0; i < n; i++) {
    const a = Math.floor((i / n) * levels.length), b = Math.max(a + 1, Math.floor(((i + 1) / n) * levels.length));
    const slice = levels.slice(a, b);
    out.push(Math.max(1, Math.round((Math.max(...slice) / max) * 10)));
  }
  return out;
}
async function sendAudio(blob, duration, wave = []) {
  if (!S.activeId) return;
  const cid = S.activeId;
  const msgRef = doc(collection(db, "chats", cid, "messages"));
  setProgress(0);
  try {
    const count = await uploadChunks(cid, msgRef.id, blob);
    S.stickBottom = true;
    await writeMessage(cid, { type: "audio", chunks: count, size: blob.size, mime: blob.type || "audio/webm", duration: Math.round(duration), ...(wave.length ? { wave } : {}) }, `🎤 Sprachnachricht (${fmtDur(duration)})`, msgRef);
  } catch (e) { sendFailed(e); }
  finally { setProgress(null); }
}

const mediaCache = new Map();
async function loadMedia(cid, msgId, mime) {
  const key = cid + "/" + msgId;
  if (mediaCache.has(key)) return mediaCache.get(key);
  const snap = await getDocs(collection(db, "chats", cid, "videos", msgId, "chunks"));
  let parts = snap.docs.sort((a, b) => a.id.localeCompare(b.id)).map((d) => base64ToBytes(d.data().data));
  if (!parts.length) throw new Error("Datei nicht gefunden");
  const em = S.msgs.find((x) => x.id === msgId)?.encMedia;
  if (em) parts = [await decryptBytes(cid, parts, typeof em === "string" ? em : undefined)];
  const url = URL.createObjectURL(new Blob(parts, { type: mime }));
  mediaCache.set(key, url);
  return url;
}

async function playVideo(msgId, chunks, mime, round = false, loop = false) {
  openViewer('<div class="spinner"></div>');
  try {
    const url = await loadMedia(S.activeId, msgId, mime || "video/mp4");
    if (!$("#viewer").hidden) $("#viewerBody").innerHTML = `<video class="${round ? "vn-play" : ""}" src="${url}" ${round || loop ? "" : "controls"} ${loop ? "loop muted" : ""} autoplay playsinline></video>`;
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
      <button id="pickExp"><span class="ic-box" style="background:rgba(16,185,129,.14);color:#059669">💶</span>Ausgaben</button>
      ${S.activeChat?.type === "group" ? `<button id="pickChores"><span class="ic-box" style="background:rgba(14,165,233,.14);color:#0284c7">🧹</span>Aufgaben&shy;plan</button>
      <button id="pickDatePoll"><span class="ic-box" style="background:rgba(244,114,182,.14);color:#db2777">🗓️</span>Termin&shy;findung</button>` : ""}
      ${S.activeChat?.type !== "group" && !isNotes(S.activeChat) ? `<button id="pickCallMe"><span class="ic-box" style="background:rgba(34,197,94,.14);color:#16a34a">${ic("call")}</span>Ruf mich an</button>` : ""}
      <button id="pickCheckin"><span class="ic-box" style="background:rgba(34,197,94,.14);color:#16a34a">✅</span>Bin da</button>
      <button id="pickGame"><span class="ic-box" style="background:rgba(34,197,94,.14);color:#16a34a">${ic("dice")}</span>Spiele</button>
      <button id="pickBoard"><span class="ic-box" style="background:rgba(236,72,153,.14);color:#db2777">${ic("brush")}</span>White&shy;board</button>
      <button id="pickCd"><span class="ic-box" style="background:rgba(234,88,12,.14);color:#ea580c">${ic("timer")}</span>Countdown</button>
      <button id="pickCam"><span class="ic-box" style="background:rgba(14,165,233,.14);color:#0ea5e9">${ic("camera")}</span>Kamera</button>
      <button id="pickScan"><span class="ic-box" style="background:rgba(100,116,139,.18);color:#64748b">${ic("scan")}</span>Scannen</button>
      <button id="pickCollage"><span class="ic-box" style="background:rgba(249,115,22,.14);color:#f97316">${ic("collage")}</span>Collage</button>
      <button id="pickAnim"><span class="ic-box" style="background:rgba(168,85,247,.14);color:#a855f7">${ic("anim")}</span>Animation</button>
      <button id="pickPoll"><span class="ic-box" style="background:rgba(251,191,36,.15);color:#f59e0b">${ic("poll")}</span>Umfrage</button>
      <button id="pickEmoji"><span class="ic-box" style="background:rgba(236,72,153,.14);color:#ec4899">${ic("emoji")}</span>Emoji</button>
      ${speechSupported() ? `<button id="pickDictate"><span class="ic-box" style="background:rgba(34,197,94,.14);color:#22c55e">${ic("dictate")}</span>Diktieren</button>` : ""}
      <button id="pickVnote"><span class="ic-box" style="background:rgba(20,184,166,.15);color:#14b8a6">${ic("videocam")}</span>Video&shy;nachricht</button>
      <button id="pickContact"><span class="ic-box" style="background:rgba(99,102,241,.15);color:#6366f1">${ic("person")}</span>Kontakt</button>
      <button id="pickEvent"><span class="ic-box" style="background:rgba(244,114,182,.14);color:#db2777">${ic("event")}</span>Termin</button>
      <button id="pickTodo"><span class="ic-box" style="background:rgba(16,185,129,.14);color:#059669">${ic("todo")}</span>Liste</button>
      <button id="pickDice"><span class="ic-box" style="background:rgba(234,179,8,.14);color:#ca8a04">${ic("dice")}</span>Würfeln</button>
      <button id="pickFile"><span class="ic-box" style="background:rgba(59,130,246,.14);color:#3b82f6">${ic("file")}</span>Datei</button>
      <button id="pickPlace"><span class="ic-box" style="background:rgba(239,68,68,.13);color:#ef4444">${ic("place")}</span>Standort</button>
      <button id="pickLater"><span class="ic-box" style="background:rgba(139,92,246,.15);color:#8b5cf6">${ic("schedule")}</span>Später senden</button>
    </div>`);
  $("#pickPoll").onclick = openPollCreator;
  $("#pickDictate")?.addEventListener("click", () => { closeSheet(); startDictation(); });
  $("#pickLater").onclick = () => openScheduleSheet();
  $("#pickFile").onclick = () => { closeSheet(); $("#fileInput").click(); };
  $("#pickPlace").onclick = () => openLocationSheet();
  $("#pickVnote").onclick = () => { closeSheet(); openVideoNote(); };
  $("#pickContact").onclick = () => openContactPicker();
  $("#pickDice").onclick = () => openDiceSheet();
  $("#pickEvent").onclick = () => openEventCreator();
  $("#pickTodo").onclick = () => openTodoCreator();
  $("#pickEmoji").onclick = () => { closeSheet(); toggleEmojiPanel(true); };
  $("#pickImg").onclick = () => { closeSheet(); $("#imgInput").click(); };
  $("#pickVid").onclick = () => { closeSheet(); $("#vidInput").click(); };
  $("#pickCam").onclick = () => { closeSheet(); openCamera(); };
  $("#pickGame").onclick = () => openGamePicker();
  $("#pickExp").onclick = () => { closeSheet(); openExpenseCreator(); };
  $("#pickChores")?.addEventListener("click", () => openChoresCreator());
  $("#pickDatePoll")?.addEventListener("click", () => openDatePoll());
  $("#pickCheckin").onclick = () => { closeSheet(); sendCheckin(); };
  $("#pickCallMe")?.addEventListener("click", () => { closeSheet(); sendCallMe(); });
  $("#pickBoard").onclick = () => { closeSheet(); createBoard(); };
  $("#pickCd").onclick = () => openCountdownCreator();
  $("#pickScan").onclick = () => { closeSheet(); openScanner(); };
  $("#pickCollage").onclick = () => { closeSheet(); openCollage(); };
  $("#pickAnim").onclick = () => { closeSheet(); openAnimMaker(); };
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
  Object.assign(R, { chunks: [], cancel: false, start: Date.now(), paused: false, pausedAt: 0, pausedTotal: 0 });
  $("#recPause").innerHTML = ic("pause"); $("#recBar").classList.remove("paused");
  R.rec.ondataavailable = (e) => { if (e.data?.size) R.chunks.push(e.data); };
  R.rec.onstop = async () => {
    R.stream?.getTracks().forEach((t) => t.stop());
    clearInterval(R.levelTimer); R.ctx?.close().catch(() => {});
    clearInterval(R.timer);
    $("#recBar").hidden = true;
    renderChatHead();
    if (R.cancel || !R.chunks.length) return;
    const dur = recElapsed();
    if (dur < 1) { toast("Zu kurz – zum Senden ➤ antippen."); return; }
    const blob = new Blob(R.chunks, { type: R.rec.mimeType || R.chunks[0].type || "audio/webm" });
    if (R.preview) { showVoicePreview(blob, dur, waveFrom(R.levels)); return; }
    await sendAudio(blob, dur, waveFrom(R.levels));
  };
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const an = ctx.createAnalyser(); an.fftSize = 512;
    ctx.createMediaStreamSource(R.stream).connect(an);
    const buf = new Uint8Array(an.fftSize);
    R.levels = []; R.ctx = ctx;
    R.levelTimer = setInterval(() => {
      if (R.paused) return;
      an.getByteTimeDomainData(buf);
      let sum = 0; for (const v of buf) sum += (v - 128) ** 2;
      R.levels.push(Math.sqrt(sum / buf.length));
    }, 100);
  } catch { R.levels = []; }
  R.rec.start(1000);
  $("#composer").hidden = true;
  $("#recBar").hidden = false;
  $("#recTime").textContent = "0:00";
  R.timer = setInterval(() => {
    const s = recElapsed();
    $("#recTime").textContent = fmtDur(s);
    if (s >= MAX_VOICE_SEC) stopRecording(false);
  }, 250);
}
function recElapsed() { return (Date.now() - R.start - (R.pausedTotal || 0) - (R.paused ? Date.now() - R.pausedAt : 0)) / 1000; }
function togglePauseRecording() {
  if (!R.rec || R.rec.state === "inactive" || !R.rec.pause) return;
  if (R.paused) { R.rec.resume(); R.pausedTotal += Date.now() - R.pausedAt; R.paused = false; }
  else { R.rec.pause(); R.pausedAt = Date.now(); R.paused = true; }
  $("#recPause").innerHTML = ic(R.paused ? "mic" : "pause");
  $("#recBar").classList.toggle("paused", R.paused);
  $(".rec-label").textContent = R.paused ? "Pausiert" : "Aufnahme läuft …";
}
function stopRecording(cancel, preview = false) {
  if (R.paused) { try { R.rec.resume(); } catch {} R.pausedTotal += Date.now() - R.pausedAt; R.paused = false; }
  R.cancel = cancel;
  R.preview = preview;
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
    AP.el.playbackRate = audioRate();
    ["timeupdate", "play", "pause"].forEach((ev) => AP.el.addEventListener(ev, syncAudioUI));
    AP.el.addEventListener("ended", () => { AP.el.currentTime = 0; syncAudioUI(); playNextAudio(id); });
    if (prefs().skipSilence) {
      const el = AP.el;
      silenceRanges(id, url).then((ranges) => {
        if (!ranges.length) return;
        el.addEventListener("timeupdate", () => { const t = el.currentTime; const r = ranges.find(([a, b]) => t >= a && t < b - 0.05); if (r) el.currentTime = r[1]; });
      });
    }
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
    const prog = active && total ? Math.min(1, AP.el.currentTime / total) : 0;
    const fill = n.querySelector(".afill");
    if (fill) fill.style.width = prog * 100 + "%";
    const bars = n.querySelectorAll(".wave i");
    bars.forEach((b, i) => b.classList.toggle("on", i / bars.length < prog));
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
function closeViewer() {
  try { S.viewerCleanup?.(); } catch {}
  S.viewerCleanup = null;
  $("#viewer").hidden = true; $("#viewerBody").innerHTML = "";
}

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
function askConfirm({ title, text, button = "OK", danger = false, cancel = "" }) {
  return new Promise((resolve) => {
    openSheet(`
      <h2>${esc(title)}</h2>
      <p class="muted">${esc(text)}</p>
      <button id="cfOk" class="btn-primary" ${danger ? 'style="background:var(--danger);box-shadow:none"' : ""}>${esc(button)}</button>
      ${cancel ? `<button class="btn-ghost full" id="cfNo">${esc(cancel)}</button>` : '<button class="btn-ghost full" data-close>Abbrechen</button>'}`);
    $("#cfOk").onclick = () => { resolve(true); closeSheet(); };
    $("#cfNo")?.addEventListener("click", () => { resolve(false); closeSheet(); });
    const obs = new MutationObserver(() => { if ($("#sheet").hidden) { obs.disconnect(); resolve(cancel ? null : false); } });
    obs.observe($("#sheet"), { attributes: true, attributeFilter: ["hidden"] });
  });
}

async function findUser(raw) {
  const id = normalizeId(raw);
  if (id.length !== 9) return { error: "Eine Nexa-ID hat 8 Zeichen, z. B. K7QF-29MX." };
  let s = null;
  try { s = await getDoc(doc(db, "publicIds", id)); }
  catch (e) { if (!String(e?.code || "").includes("permission")) throw e; }
  let uid;
  if (!s || s.data()?.pin) {
    if (s && !s.exists()) return { error: "Keine Person mit dieser ID gefunden." };
    if (s?.data()?.uid === S.uid) return { error: "Das ist deine eigene ID." };
    const r = await lookupWithPin(id);
    if (r.error) return r;
    uid = r.uid;
  } else {
    if (!s.exists()) return { error: "Keine Person mit dieser ID gefunden." };
    uid = s.data().uid;
  }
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
    <button class="btn-ghost full" id="scanBtn">${ic("qr")} QR-Code scannen</button>
    <div id="scanBox"></div>
    <div id="findResult"></div>`);
  $("#scanBtn").onclick = () => startQrScan((id) => { input.value = id; search(); });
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
  if (S.prefillId) { input.value = S.prefillId; S.prefillId = null; setTimeout(search, 50); }
}

function openNewMenu() {
  openSheet(`
    <button class="action-tile" id="newDirect"><span class="ic-box">${ic("userAdd")}</span>
      <span><b>Neuer Chat</b><span>Kontakt über seine Nexa-ID finden</span></span></button>
    <button class="action-tile" id="newGroup"><span class="ic-box">${ic("group")}</span>
      <span><b>Neue Gruppe</b><span>Mehrere Personen in einem Chat</span></span></button>
    <button class="action-tile" id="newCommunity"><span class="ic-box">${ic("people")}</span>
      <span><b>Neue Community</b><span>Mehrere Gruppen unter einem Dach mit Ankündigungen</span></span></button>
    <button class="action-tile" id="newBroadcast"><span class="ic-box">${ic("megaphone")}</span>
      <span><b>An mehrere senden</b><span>Eine Nachricht einzeln an mehrere Kontakte</span></span></button>
    <button class="action-tile" id="newStory"><span class="ic-box">${ic("sparkle")}</span>
      <span><b>Moment teilen</b><span>Text oder Foto – verschwindet nach 24 Stunden</span></span></button>
    <button class="action-tile" id="newNotes"><span class="ic-box">${ic("bookmark")}</span>
      <span><b>Eigene Notizen</b><span>Ein Chat nur für dich – für Ideen, Links und Erinnerungen</span></span></button>`);
  $("#newStory").onclick = () => openStoryComposer();
  $("#newBroadcast").onclick = () => openBroadcast();
  $("#newCommunity").onclick = () => createCommunity();
  $("#newNotes").onclick = async () => {
    const id = `${S.uid}_${S.uid}`;
    try {
      const ref = doc(db, "chats", id);
      const snap = await getDoc(ref);
      if (!snap.exists()) await setDoc(ref, { type: "notes", members: [S.uid], createdBy: S.uid, createdAt: serverTimestamp(), lastMessage: "", lastMessageAt: serverTimestamp() });
      closeSheet(); openChat(id);
    } catch (e) { toast("Fehler: " + errText(e), true); }
  };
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
      lastMessage: "", lastMessageAt: serverTimestamp(), req: true, accepted: { [S.uid]: true },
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
    <label class="label">Vorlage</label>
    <div class="chip-row" id="grpTpl"><button class="chip on" data-tpl="">Leer</button>${Object.entries(GROUP_TEMPLATES).map(([k, t]) => `<button class="chip" data-tpl="${k}">${t.l}</button>`).join("")}</div>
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
  let tpl = "";
  $("#grpTpl").onclick = (e) => { const b = e.target.closest("[data-tpl]"); if (!b) return; tpl = b.dataset.tpl; document.querySelectorAll("#grpTpl .chip").forEach((x) => x.classList.toggle("on", x === b)); if (tpl && !$("#grpName").value.trim()) $("#grpName").value = GROUP_TEMPLATES[tpl].name; };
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
        type: "group", name, photo, members: [S.uid, ...members.map((m) => m.uid)], admins: [S.uid],
        createdBy: S.uid, createdAt: serverTimestamp(),
        lastMessage: "Gruppe erstellt", lastSenderId: S.uid, lastMessageAt: serverTimestamp(),
      });
      closeSheet(); openChat(ref.id);
      if (tpl) setTimeout(() => applyGroupTemplate(ref.id, tpl), 900);
    } catch (e) { toast("Fehler: " + errText(e), true); btn.disabled = false; }
  };
}

/* ---------- Chat-Menü, Kontakt- und Gruppeninfo ---------- */
function openChatMenu() {
  const c = S.activeChat;
  if (!c) return;
  const group = c.type === "group";
  const notes = isNotes(c);
  const peer = group || notes ? null : otherMember(c);
  const muted = isMuted(c.id);
  const gone = !group && !notes && S.users.get(peer)?.deleted;
  openSheet(`<div class="menu-list">
    ${notes ? "" : `<button data-act="info">${ic("info")} ${group ? "Gruppeninfo" : "Kontaktinfo"}</button>`}
    <button data-act="search">${ic("search")} Im Chat suchen</button>
    <button data-act="media">${ic("image")} Medien</button>
    <button data-act="export">${ic("exportIc")} Chat exportieren</button>
    <button data-act="stats">${ic("stats")} Statistik</button>
    <button data-act="godate">${ic("event")} Gehe zu Datum</button>
    <button data-act="library">${ic("link")} Links & Dateien</button>
    <button data-act="cnote2">${ic("note")} ${chatNotes()[c.id] ? "Notiz zum Chat bearbeiten" : "Notiz zum Chat"}</button>
    ${bookmarks()[c.id] ? `<button data-act="gobm">${ic("bookmark")} Zum Lesezeichen springen</button>` : ""}
    <button data-act="wp">${ic("image")} Hintergrund für diesen Chat</button>
    <button data-act="bubble">${ic("palette")} Blasenfarbe für diesen Chat</button>
    <button data-act="slideshow">${ic("play")} Diashow aller Fotos</button>
    ${group ? `<button data-act="gwall">${ic("note")} Pinnwand</button>` : ""}
    ${group && !c.channel ? `<button data-act="vroom">${ic("mic")} Sprachraum öffnen</button><button data-act="ptt">${ic("radio")} Walkie-Talkie</button>` : ""}
    ${!group && !notes ? `<button data-act="ringt">${ic("call")} Klingelton für Anrufe</button>` : ""}
    ${c.community ? `<button data-act="comm">${ic("people")} Gruppen der Community</button>` : ""}
    ${!isNotes(c) ? `<button data-act="nofwd">${ic("block")} Weiterleiten-Schutz: ${c.noForward ? "an" : "aus"}</button>` : ""}
    <button data-act="lockchat">${ic("lock")} ${lockedChats().has(c.id) ? "Chat-Sperre aufheben" : "Chat sperren"}</button>
    <button data-act="folder">${ic("folder")} Zu Ordner hinzufügen</button>
    ${NATIVE?.pinShortcut && !notes ? `<button data-act="pinsc">${ic("add")} Zum Startbildschirm hinzufügen</button>` : ""}
    ${NATIVE?.setSecure ? `<button data-act="chatsecure">${ic("shield")} ${secureChats().has(c.id) ? "Screenshot-Schutz aus" : "Screenshot-Schutz für diesen Chat"}</button>` : ""}
    ${!notes ? `<button data-act="tone">${ic("music")} Benachrichtigungston${chatTones()[c.id] ? `: ${TONES[chatTones()[c.id]]?.name || "eigener"}` : ""}</button>` : ""}
    ${!group && !notes && !gone ? `<button data-act="safety">${ic("verified")} Verschlüsselung & Sicherheitscode</button>` : ""}
    ${group ? `<button data-act="gcall">${ic("groupCall")} Gruppenanruf starten</button>` : ""}
    ${!isNotes(c) ? `<button data-act="ttl">${ic("timer")} Verschwindende Nachrichten: ${c.ttl ? ttlLabel(c.ttl) : "Aus"}</button>` : ""}
    <button data-act="pin">${ic("pin")} ${pinnedList().includes(c.id) ? "Loslösen" : "Anheften"}</button>
    <button data-act="archive">${ic("archive")} ${archivedSet().has(c.id) ? "Aus Archiv holen" : "Archivieren"}</button>
    <button data-act="mute">${ic(muted ? "bell" : "bellOff")} ${muted ? "Benachrichtigungen einschalten" : "Stummschalten"}</button>
    ${!group && !notes && !gone ? `<button data-act="block" class="danger">${ic("block")} ${isBlocked(peer) ? "Freigeben" : "Blockieren"}</button>` : ""}
    ${group ? `<button data-act="leave" class="danger">${ic("logout")} Gruppe verlassen</button>` : ""}
  </div>`);
  $("#sheetBody").onclick = async (e) => {
    const a = e.target.closest("[data-act]");
    if (!a) return;
    closeSheet();
    if (a.dataset.act === "info") openChatInfo();
    if (a.dataset.act === "search") openSearch();
    if (a.dataset.act === "media") openMediaGallery(c.id);
    if (a.dataset.act === "ttl") openTtlSheet(c);
    if (a.dataset.act === "export") exportChat(c);
    if (a.dataset.act === "stats") openChatStats(c);
    if (a.dataset.act === "godate") openGoToDate(c);
    if (a.dataset.act === "library") openChatLibrary(c);
    if (a.dataset.act === "cnote2") editChatNote(c);
    if (a.dataset.act === "gobm") { S.pendingJump = bookmarks()[c.id]; tryPendingJump(); }
    if (a.dataset.act === "wp") openChatWallpaper(c.id);
    if (a.dataset.act === "bubble") openBubbleColor(c.id);
    if (a.dataset.act === "slideshow") openGallery(null, { play: true });
    if (a.dataset.act === "nofwd") toggleNoForward(c);
    if (a.dataset.act === "gwall") openWall(c);
    if (a.dataset.act === "vroom") openVoiceRoom(c, false);
    if (a.dataset.act === "ptt") openVoiceRoom(c, true);
    if (a.dataset.act === "ringt") openRingtoneSheet(otherMember(c));
    if (a.dataset.act === "comm") openCommunity(c);
    if (a.dataset.act === "lockchat") toggleChatLock(c.id);
    if (a.dataset.act === "folder") openFolderPicker(c.id);
    if (a.dataset.act === "tone") openToneSheet(c);
    if (a.dataset.act === "pinsc") { try { toast(NATIVE.pinShortcut(c.id, chatDisplay(c).title) ? "Bestätige die Verknüpfung auf deinem Handy" : "Dein Startbildschirm unterstützt das leider nicht", false); } catch {} }
    if (a.dataset.act === "chatsecure") { const set = secureChats(); set.has(c.id) ? set.delete(c.id) : set.add(c.id); LS.set("nexa-secure-chats", [...set]); applySecureFor(c.id); toast(set.has(c.id) ? "🛡️ In diesem Chat sind keine Screenshots möglich" : "Screenshot-Schutz für diesen Chat aus"); }
    if (a.dataset.act === "safety") openSafetyCode(peer);
    if (a.dataset.act === "gcall") startGroupCall(c, false);
    if (a.dataset.act === "pin") togglePin(c.id);
    if (a.dataset.act === "archive") { const now = toggleArchive(c.id); if (now) history.back(); }
    if (a.dataset.act === "mute") muteFlow(c.id, renderChatList);
    if (a.dataset.act === "block") await setBlocked(peer, !isBlocked(peer));
    if (a.dataset.act === "leave") leaveGroup(c);
  };
}

function openChatInfo() {
  const c = S.activeChat;
  if (!c || isNotes(c)) return;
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
      <h2 style="margin-top:12px">${esc(displayName(uid))}</h2>
      ${nicks()[uid] ? `<p class="muted small" style="margin:0">Eigentlicher Name: ${esc(u.name)}</p>` : ""}
      ${u.about ? `<p class="muted" style="margin:0">${esc(u.about)}</p>` : ""}
      ${statusOf(u) ? `<p class="status-pill">${ic("statusIc")} ${esc(statusOf(u))} · ${statusLeft(u)}</p>` : ""}
      <p class="muted small">${esc(lastSeenText(u))}</p>
      ${u.publicId ? idBadge(u.publicId) : ""}
      ${u.deleted ? "" : `<div class="contact-actions">
        <button data-act="audio" ${blocked ? "disabled" : ""}>${ic("call")} Anrufen</button>
        <button data-act="video" ${blocked ? "disabled" : ""}>${ic("videocam")} Video</button>
        <button data-act="block" class="danger">${ic("block")} ${blocked ? "Freigeben" : "Blockieren"}</button>
      </div>
      <button class="btn-ghost full" data-act="fav">${ic("star")} ${favs().has(uid) ? "Aus Favoriten entfernen" : "Zu Favoriten"}</button>
      ${commonGroups(uid).length ? `<div class="label">Gemeinsame Gruppen · ${commonGroups(uid).length}</div><div class="menu-list">${commonGroups(uid).map((g) => `<button data-act="opengroup" data-gid="${esc(g.id)}">${avatarHtml(g.photo, g.name, "s", { group: true })} ${esc(g.name || "Gruppe")}</button>`).join("")}</div>` : ""}
      <button class="btn-ghost full" data-act="nick">${ic("tag")} ${nicks()[uid] ? "Spitznamen ändern" : "Spitznamen vergeben"}</button>
      ${contactNotes()[uid] ? `<div class="contact-note"><b>${ic("note")} Deine Notiz</b><p>${esc(contactNotes()[uid])}</p></div>` : ""}
      ${E2E.priv && u.pubKey ? `<button class="btn-ghost full" data-act="safety">${ic(verifiedState(uid) === "ok" ? "verified" : "lock")} ${verifiedState(uid) === "ok" ? "Verschlüsselt · verifiziert" : verifiedState(uid) === "changed" ? "⚠️ Sicherheitscode hat sich geändert" : "Ende-zu-Ende-verschlüsselt · Code prüfen"}</button>` : ""}
      <button class="btn-ghost full" data-act="cnote">${ic("note")} ${contactNotes()[uid] ? "Notiz bearbeiten" : "Private Notiz hinzufügen"}</button>`}
    </div>
    <div class="label">Medien</div>
    <div id="infoMedia" class="media-grid"><span class="muted small">Wird geladen …</span></div>`);
  if (S.activeId) fillMediaGrid(S.activeId, $("#infoMedia"), 9);
  $("#sheetBody").onclick = async (e) => {
    const a = e.target.closest("[data-act]");
    if (!a) return;
    closeSheet();
    if (a.dataset.act === "audio") callActiveChat(false);
    if (a.dataset.act === "video") callActiveChat(true);
    if (a.dataset.act === "block") await setBlocked(uid, !blocked);
    if (a.dataset.act === "safety") { openSafetyCode(uid); return; }
    if (a.dataset.act === "fav") { const f = favs(); f.has(uid) ? f.delete(uid) : f.add(uid); LS.set("nexa-favs", [...f]); toast(f.has(uid) ? "★ Zu Favoriten hinzugefügt" : "Aus Favoriten entfernt"); renderChatList(); openContactInfo(uid); return; }
    if (a.dataset.act === "opengroup") { closeSheet(); openChat(a.dataset.gid); return; }
    if (a.dataset.act === "cnote") {
      const t = await askText({ title: "Private Notiz", value: contactNotes()[uid] || "", max: 300, placeholder: "z. B. Kennengelernt beim Sport", hint: "Nur für dich sichtbar und nur auf diesem Gerät gespeichert." });
      if (t === null) return;
      const map = contactNotes();
      if (t) map[uid] = t; else delete map[uid];
      LS.set("nexa-contact-notes", map);
      toast(t ? "Notiz gespeichert" : "Notiz gelöscht");
      openContactInfo(uid);
      return;
    }
    if (a.dataset.act === "nick") {
      const nick = await askText({ title: "Spitzname", value: nicks()[uid] || "", max: 32, placeholder: u.name, hint: "Nur für dich sichtbar. Leer lassen, um den echten Namen zu zeigen." });
      if (nick === null) return;
      const map = nicks();
      if (nick) map[uid] = nick; else delete map[uid];
      LS.set("nexa-nicks", map); syncNative();
      renderChatList(); renderChatHead(); rerenderMessages();
      toast(nick ? "Spitzname gespeichert" : "Spitzname entfernt");
    }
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

const groupAdmins = (c) => c.admins || (c.createdBy ? [c.createdBy] : []);
const amAdmin = (c) => groupAdmins(c).includes(S.uid);

function openGroupInfo() {
  const c = S.activeChat;
  if (!c || c.type !== "group") return;
  const admin = amAdmin(c);
  const admins = groupAdmins(c);
  const sorted = [...c.members].sort((a, b) => (admins.includes(b) - admins.includes(a)) || nameOf(a).localeCompare(nameOf(b)));
  const membersHtml = sorted.map((uid) => {
    const u = S.users.get(uid);
    const gp = c.profiles?.[uid] || {};
    return `<div class="member ${amMod(c) && uid !== S.uid ? "tap" : ""}" data-member="${esc(uid)}">${avatarHtml(u?.photo, u?.name, "s", { online: !!u?.online })}
      <div class="meta"><div>${esc(gp.nick ? `${gp.nick} (${u?.name || "…"})` : u?.name || "…")}${uid === S.uid ? " (Du)" : ""}${mutedUntil(c, uid) > Date.now() ? " 🔇" : ""}</div><div class="sub">${esc(gp.bio || u?.about || (showIdOf(uid) ? u?.publicId : "") || "")}</div></div>
      ${admins.includes(uid) ? '<span class="badge">Admin</span>' : groupMods(c).includes(uid) ? '<span class="badge">Mod</span>' : ""}</div>`;
  }).join("");
  openSheet(`
    <div class="center-col">
      <label style="cursor:${admin ? "pointer" : "default"}">${avatarHtml(c.photo, c.name, "l", { group: true })}
        ${admin ? '<input type="file" id="giPhoto" accept="image/*" hidden>' : ""}</label>
      <button class="name-edit" id="giRename" ${admin ? "" : "disabled"}>${esc(c.name || "Gruppe")} ${admin ? ic("edit") : ""}</button>
      <div class="muted">${c.channel ? "📢 Kanal · " : ""}${c.members.length} Mitglieder · ${admins.length} Admin${admins.length === 1 ? "" : "s"}</div>
    </div>
    ${c.description || admin ? `<div class="group-desc ${admin ? "tap" : ""}" id="giDesc"><b>Beschreibung & Regeln</b><p>${c.description ? esc(c.description) : '<span class="muted">Tippe, um eine Beschreibung oder Regeln hinzuzufügen …</span>'}</p></div>` : ""}
    <div class="menu-list" style="margin-top:8px">
      ${c.community ? `<button id="giComm">${ic("people")} Gruppen der Community (${(c.groups || []).length})</button>` : ""}
      ${c.communityId ? `<button id="giCommOf">${ic("people")} Teil der Community „${esc(c.communityName || "Community")}“</button>` : ""}
      <button id="giWall">${ic("note")} Pinnwand${c.wall?.text ? "" : " (leer)"}</button>
      <button id="giAnn">${ic("megaphone")} Ankündigungen</button>
      <button id="giAlbum">${ic("image")} Gruppen-Album</button>
      <button id="giMe">${ic("person")} Mein Spitzname & Steckbrief</button>
      ${admin ? `<button id="giSettings">${ic("settings")} Gruppeneinstellungen${c.slowMode ? " · 🐢" : ""}${c.maxMembers ? ` · max. ${c.maxMembers}` : ""}${(c.waitlist || []).length ? ` · ${c.waitlist.length} warten` : ""}</button>` : ""}
    </div>
    ${admin ? `<div class="menu-list" style="margin-top:8px">
      <button id="giInvite">${ic("link")} Einladungslink ${c.inviteCode ? "teilen" : "erstellen"}</button>
      <button id="giApproval" class="set-row" style="border:0">${ic("shield")} <span class="stxt"><b>Beitritt muss bestätigt werden</b></span><span class="switch ${c.approval ? "on" : ""}"></span></button>
      <button id="giChannel" class="set-row" style="border:0">${ic("megaphone")} <span class="stxt"><b>Kanal-Modus</b><span>Nur Admins schreiben</span></span><span class="switch ${c.channel ? "on" : ""}"></span></button>
    </div>` : ""}
    ${admin && (c.requests || []).length ? `<div class="label">Beitrittsanfragen</div>${c.requests.map((u) => `<div class="member"><span>${esc(S.users.get(u)?.name || "…")}</span>
      <button class="btn-ghost small" data-req-ok="${esc(u)}">Annehmen</button><button class="btn-ghost small" data-req-no="${esc(u)}">Ablehnen</button></div>`).join("")}` : ""}
    <div class="label">Medien</div>
    <div id="infoMedia" class="media-grid"><span class="muted small">Wird geladen …</span></div>
    <div class="row" style="margin-top:20px">
      <span class="label" style="margin:0;flex:1">Mitglieder</span>
      ${admin ? `<button class="btn-ghost" id="giAdd">${ic("userAdd")} Hinzufügen</button>` : ""}
    </div>
    ${!admin ? '<p class="muted small" style="margin:4px 0 8px">Nur Admins können die Gruppe bearbeiten und Mitglieder verwalten.</p>' : ""}
    ${membersHtml}
    <button class="btn-ghost full" id="giMute">${ic(isMuted(c.id) ? "bell" : "bellOff")} ${isMuted(c.id) ? "Benachrichtigungen einschalten" : "Stummschalten"}</button>
    <button class="btn-ghost full" id="giLeave" style="color:var(--danger)">${ic("logout")} Gruppe verlassen</button>`);
  fillMediaGrid(c.id, $("#infoMedia"), 9);
  if (admin) {
    $("#giAdd").onclick = () => openFindUser({
      title: "Mitglied hinzufügen", button: "Hinzufügen",
      onPick: async (u) => {
        try { await updateDoc(doc(db, "chats", c.id), { members: arrayUnion(u.uid) }); toast(`${u.name} hinzugefügt`); closeSheet(); }
        catch (e) { toast("Fehler: " + errText(e), true); }
      },
    });
    $("#giRename").onclick = async () => {
      const name = await askText({ title: "Gruppenname", value: c.name || "" });
      if (name) await updateDoc(doc(db, "chats", c.id), { name: name.slice(0, 40) }).catch((e) => toast(errText(e), true));
    };
    $("#giPhoto").onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      const photo = await compressAvatar(f);
      await updateDoc(doc(db, "chats", c.id), { photo }).catch((er) => toast(errText(er), true)); closeSheet();
    };
  }
  (c.requests || []).forEach((u) => { if (!S.users.has(u)) watchUser?.(u); });
  $("#sheetBody").onclick = async (e) => {
    const ok = e.target.closest("[data-req-ok]"), no = e.target.closest("[data-req-no]");
    if (ok || no) {
      const u = (ok || no).dataset.reqOk || (ok || no).dataset.reqNo;
      try {
        await updateDoc(doc(db, "chats", c.id), ok ? { members: arrayUnion(u), requests: arrayRemove(u) } : { requests: arrayRemove(u) });
        toast(ok ? "Angenommen" : "Abgelehnt"); closeSheet();
      } catch (er) { toast(errText(er), true); }
      return;
    }
    const m = e.target.closest("[data-member]");
    if (m && amMod(c) && m.dataset.member !== S.uid) openMemberMenu(c, m.dataset.member);
  };
  $("#giWall").onclick = () => openWall(c);
  $("#giAnn").onclick = () => openAnnouncements(c);
  $("#giAlbum").onclick = () => openGroupAlbum(c);
  $("#giMe").onclick = () => openGroupProfile(c);
  $("#giSettings")?.addEventListener("click", () => openGroupSettings(c));
  $("#giComm")?.addEventListener("click", () => openCommunity(c));
  $("#giCommOf")?.addEventListener("click", () => { const comm = S.chats.find((x) => x.id === c.communityId); if (comm) { closeSheet(); openChat(comm.id); } else toast("Du bist (noch) nicht in der Community-Ankündigungsgruppe."); });
  if (admin) {
    $("#giDesc")?.addEventListener("click", async () => {
      const t = await askText({ title: "Beschreibung & Regeln", value: c.description || "", max: 400, placeholder: "Worum geht es? Was gilt hier?" });
      if (t !== null) await updateDoc(doc(db, "chats", c.id), { description: t }).catch((er) => toast(errText(er), true));
    });
    $("#giInvite").onclick = () => shareGroupInvite(c);
    $("#giApproval").onclick = async () => { await updateDoc(doc(db, "chats", c.id), { approval: !c.approval }).catch((er) => toast(errText(er), true)); if (c.inviteCode) await refreshInvite(c, c.inviteCode, !c.approval); closeSheet(); toast(!c.approval ? "Neue Mitglieder müssen bestätigt werden" : "Beitritt ohne Bestätigung"); };
    $("#giChannel").onclick = async () => { await updateDoc(doc(db, "chats", c.id), { channel: !c.channel }).catch((er) => toast(errText(er), true)); closeSheet(); toast(!c.channel ? "📢 Kanal-Modus an – nur Admins schreiben" : "Alle können wieder schreiben"); };
  }
  $("#giMute").onclick = () => { const now = toggleMute(c.id); toast(now ? "Gruppe stummgeschaltet" : "Benachrichtigungen an"); closeSheet(); renderChatList(); };
  $("#giLeave").onclick = () => leaveGroup(c);
}

function openMemberMenu(c, uid) {
  const isAdm = groupAdmins(c).includes(uid);
  const admin = amAdmin(c);
  openSheet(`
    <div class="center-col">${avatarHtml(S.users.get(uid)?.photo, nameOf(uid), "m")}<h2 style="margin-top:10px">${esc(nameOf(uid))}</h2>${c.profiles?.[uid]?.bio ? `<p class="muted">${esc(c.profiles[uid].bio)}</p>` : ""}</div>
    <div class="menu-list">
      <button data-act="msg">${ic("chat")} Nachricht schreiben</button>
      ${!isAdm ? memberModActions(c, uid) : ""}
      ${admin ? `<button data-act="admin">${ic("shield")} ${isAdm ? "Admin-Rechte entziehen" : "Zum Admin machen"}</button>
      <button data-act="remove" class="danger">${ic("logout")} Aus Gruppe entfernen</button>` : ""}
    </div>`);
  $("#sheetBody").onclick = async (e) => {
    const a = e.target.closest("[data-act]");
    if (!a) return;
    closeSheet();
    if (["unmute", "mod", "mutemem"].includes(a.dataset.act)) return handleMemberModAction(c, uid, a.dataset.act);
    try {
      if (a.dataset.act === "msg") { const id = await openDirectChat(uid); openChat(id); }
      if (a.dataset.act === "admin") {
        await updateDoc(doc(db, "chats", c.id), { admins: isAdm ? arrayRemove(uid) : arrayUnion(uid) });
        toast(isAdm ? "Admin-Rechte entzogen" : `${nameOf(uid)} ist jetzt Admin`);
      }
      if (a.dataset.act === "remove") {
        const ok = await askConfirm({ title: `${nameOf(uid)} entfernen?`, text: "Die Person erhält danach keine Nachrichten mehr aus dieser Gruppe.", button: "Entfernen", danger: true });
        if (ok) await updateDoc(doc(db, "chats", c.id), { members: arrayRemove(uid), admins: arrayRemove(uid) });
      }
    } catch (er) { toast("Fehler: " + errText(er), true); }
  };
}

async function leaveGroup(c) {
  const ok = await askConfirm({ title: "Gruppe verlassen?", text: "Du erhältst danach keine Nachrichten mehr aus dieser Gruppe.", button: "Verlassen", danger: true });
  if (!ok) return;
  const rest = c.members.filter((u) => u !== S.uid);
  const admins = groupAdmins(c).filter((u) => u !== S.uid);
  const upd = { members: arrayRemove(S.uid), [`typing.${S.uid}`]: null };
  // Letzter Admin geht: das nächste Mitglied wird automatisch Admin
  if (amAdmin(c)) upd.admins = admins.length || !rest.length ? admins : [rest[0]];
  try { await updateDoc(doc(db, "chats", c.id), upd); history.back(); }
  catch (e) { toast("Fehler: " + errText(e), true); }
}

/* ============================ Einstellungen ============================ */
function renderSettings() {
  if (S.decoy) { $("#settingsBody").innerHTML = `<div class="set-title">Erscheinungsbild</div><div class="set-group"><button class="set-row" data-set="theme"><span class="stxt"><b>Design</b></span></button></div><p class="muted small center" style="padding:20px">Nexa ${VERSION}</p>`; $("#settingsBody").onclick = (e) => { if (e.target.closest("[data-set=theme]")) pickOption("Design", { dark: "Dunkel", light: "Hell", system: "Wie Gerät" }, "theme"); }; return; }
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
      <button class="status-edit" data-set="status">${ic("statusIc")} ${statusOf(me) ? `${esc(statusOf(me))} <span class="muted">· ${statusLeft(me)}</span>` : "Status festlegen …"}</button>
      <div class="id-row">${idBadge(me.publicId)}<button class="icon-btn" data-set="qr" title="QR-Code">${ic("qr")}</button><button class="icon-btn" data-set="share" title="ID teilen">${ic("share")}</button></div>
    </div>

    <div class="set-title">Erscheinungsbild</div>
    <div class="set-group">
      ${row("design", "sparkle", "Eigenes Design", p.accent === "custom" ? "Aktiv" : "Farben, Rundung & Schrift selbst wählen")}
      ${row("compact", "list", "Kompakte Ansicht", "", sw(!!p.compact))}
      ${row("lefty", "swipe", "Linkshänder-Modus", "", sw(!!p.lefty))}
      ${row("effects", "sparkle", "Effekte", "Konfetti, Herzen, Schnee bei passenden Nachrichten", sw(p.effects !== false))}
      ${row("a11y", "a11y", "Barrierefreiheit", [p.a11yCb && "Farbenblind", p.a11yFont && "Leseschrift", p.bigTargets && "Große Tasten", p.noMotion && "Wenig Bewegung"].filter(Boolean).join(", ") || "Aus")}
      ${row("lang", "language", "Sprache", LANGS[p.lang || "de"])}
      ${row("style", "palette", "Stil", p.style === "future" ? "Future – leuchtend, Polarlicht" : "Ruhig – gedämpft und unaufdringlich")}
      ${row("theme", "palette", "Design", { dark: "Dunkel", light: "Hell", system: "Wie Gerät" }[p.theme])}
      ${row("accent", "brush", "Akzentfarbe", (ACCENTS[p.accent] || ACCENTS.blue)[2], `<span class="swatch" style="background:var(--grad)"></span>${ic("chevron")}`)}
      ${row("wallpaper", "image", "Chat-Hintergrund", WALLPAPERS[p.wallpaper] || "Keiner")}
      ${row("fontsize", "text", "Schriftgröße", (FONT_SIZES[p.fontSize] || FONT_SIZES.m)[1])}
    </div>

    <div class="set-title">Nachrichten</div>
    <div class="set-group">
      ${row("starred", "star", "Markierte Nachrichten", `${Object.keys(starredMap()).length} markiert`)}
      ${row("swipes", "swipe", "Wischgesten in der Chatliste", `← ${SWIPE_ACTS[p.swipeL || "archive"]} · → ${SWIPE_ACTS[p.swipeR || "read"]}`)}
      ${row("datasaver", "wifiOff", "Datensparmodus", { off: "Aus", auto: "Automatisch im Mobilfunk", on: "Immer an" }[p.dataSaver || "off"])}
      ${row("blurmedia", "eyeOff", "Bilder verschwommen anzeigen", "Erst beim Antippen scharf", sw(!!p.blurMedia))}
      ${row("skipsilence", "mic", "Stille in Sprachnachrichten überspringen", "", sw(!!p.skipSilence))}
      ${row("ringtone", "call", "Klingelton für Anrufe", RINGTONES[p.ringtone || "classic"])}
      ${row("callsaver", "wifiOff", "Datensparmodus für Anrufe", "Weniger Daten, etwas geringere Qualität", sw(!!p.callSaver))}
      ${row("calltest", "call", "Verbindungstest", "Kamera, Mikrofon, Lautsprecher und Netz prüfen")}
      ${row("avatargen", "smile", "Avatar erstellen", "Profilbild ohne echtes Foto")}
      ${row("storage", "storage", "Speicher aufräumen", "Zwischenspeicher & eigene alte Medien")}
      ${row("tour", "info", "Rundgang & Was ist neu", `Version ${VERSION}`)}
      ${row("contacts", "contacts", "Kontakte", `${allContacts().length} Kontakte · ${favs().size} Favoriten`)}
      ${row("focus", "focus", "Fokus-Profile", activeFocus() ? `Aktiv: ${activeFocus().name}` : focusProfiles().length ? `${focusProfiles().length} Profile` : "Nur ausgewählte Chats benachrichtigen")}
      ${row("autoarch", "archive", "Automatisch archivieren", Number(p.autoArchive) ? `Nach ${p.autoArchive} Tagen ohne Nachricht` : "Aus")}
      ${row("starttab", "today", "Startseite", { chats: "Chats", today: "Heute", calls: "Anrufe" }[p.startTab || "chats"])}
      ${row("folders", "folder", "Chat-Ordner", folders().length ? folders().map((f) => f.name).join(", ") : "Eigene Kategorien wie Familie oder Arbeit")}
      ${row("backup", "save", "Sicherung & Wiederherstellung", "Einstellungen, Notizen, Sticker … als Datei sichern")}
      ${row("cloudbackup", "upload", "Verschlüsselte Cloud-Sicherung", "Inklusive Schlüssel – mit eigenem Passwort")}
      ${row("exportall", "exportIc", "Alle Daten exportieren", "Profil, Chats und Medien als ZIP")}
      ${NATIVE?.setAppIcon ? row("appicon", "palette", "App-Symbol", APP_ICONS[NATIVE.appIcon?.() || "default"]) : ""}
      ${NATIVE?.saveToGallery ? row("gallery", "image", "Fotos automatisch in Galerie speichern", "Empfangene Fotos landen in „Bilder/Nexa“", sw(!!prefs().gallery)) : ""}
      ${row("devices", "screen", "Geräte", `${(S.devices || []).length || 1} angemeldet`)}
      ${row("recovery", "key", "Wiederherstellungscode", me.recId ? "Eingerichtet" : "Konto ohne E-Mail zurückholen")}
      ${row("newid", "refresh", "Neue ID anfordern", me.loginId && me.loginId !== me.publicId ? `Anmelden weiter mit ${me.loginId}` : "Alte ID wird ungültig")}
      ${row("dblreact", "favorite", "Doppeltippen reagiert mit", p.dblReact || "❤️")}
      ${row("enter", "send", "Enter-Taste", { auto: "Senden am Computer, neue Zeile am Handy", on: "Immer senden", off: "Immer neue Zeile" }[p.enterSend || "auto"])}
      ${row("undosend", "undo", "Senden rückgängig", "5 Sekunden zum Zurückholen nach dem Senden", sw(p.undoSend !== false))}
      ${row("replace", "bolt2", "Textersetzung & Korrektur", p.autoReplace === false ? "Aus" : `An – z. B. „mfg“ → „Mit freundlichen Grüßen“`)}
      ${row("smartdetect", "event", "Termine, Adressen & Codes erkennen", "", sw(p.smartDetect !== false))}
      ${row("emosugg", "smile", "Emoji-Vorschläge beim Tippen", "", sw(p.emojiSuggest !== false))}
      ${row("snippets", "bolt2", "Textbausteine", snippets().length ? `${snippets().length} gespeichert – im Chat „/“ tippen` : "Häufige Texte mit „/kürzel“ einfügen")}
      ${row("archived", "archive", "Archivierte Chats", `${archivedSet().size} archiviert`)}
    </div>

    <div class="set-title">Sicherheit</div>
    <div class="set-group">
      ${row("password", "key", "Konto-Passwort", me.hasPassword ? "Aktiv – Anmeldung mit ID + Passwort möglich" : "Nicht festgelegt – Konto ist an dieses Gerät gebunden")}
      ${row("lock", "lock", "App-Sperre", lock ? (lock.type === "pin" ? `PIN (${lock.len} Ziffern)` : "Passwort") : "Aus")}
      ${lock ? row("lockafter", "schedule", "Automatisch sperren", { 0: "Sofort", 30: "Nach 30 Sekunden", 60: "Nach 1 Minute", 300: "Nach 5 Minuten", 900: "Nach 15 Minuten" }[String(p.lockAfter ?? 30)] || "Nach 30 Sekunden") : ""}
      ${lock ? row("decoy", "shieldAlert", "Täusch-PIN", lock.decoyHash ? "Eingerichtet – öffnet ein leeres Nexa" : "Zweiter Code, der ein leeres Nexa öffnet") : ""}
      ${row("panic", "shieldAlert", "Notfall-Sperre", p.panic === false ? "Aus" : "3× auf den Titel oben tippen")}
      ${row("vault", "vault", "Tresor", LS.get("nexa-vault-meta", null) ? "Mit eigenem Passwort geschützt" : "Notizen & Fotos hinter einem eigenen Passwort")}
      ${lock ? row("bio", "fingerprint", "Mit Fingerabdruck entsperren", S.bioAvail ? (lock.bio ? "An – PIN/Passwort bleibt als Ersatz" : "Aus") : "Auf diesem Gerät nicht verfügbar", sw(!!lock.bio && S.bioAvail)) : ""}
    </div>

    <div class="set-title">Benachrichtigungen</div>
    <div class="set-group">
      ${row("notify", "bell", "Benachrichtigungen", notifState.text, sw(p.notify && notifState.ok))}
      ${row("sound", "bell", "Töne in der App", "Leiser Ton bei neuen Nachrichten", sw(p.sound))}
      ${NATIVE?.syncConfig
        ? row("bgmode", "schedule", "Wenn Nexa geschlossen ist", BG_MODES[p.bgMode] || BG_MODES.live)
        : row("bginfo", "info", "Wenn Nexa geschlossen ist", "Im Browser nur, solange Nexa offen ist – in der Android-App immer")}
      ${NATIVE?.batteryOptimized?.() && p.bgMode !== "off" ? row("battery", "bolt", "Akku-Optimierung ausschalten", "Empfohlen, sonst kommen Nachrichten im Standby verzögert") : ""}
      ${row("notifpreview", "eyeOff", "Vorschau in Benachrichtigungen", NOTIF_PREVIEW[prefs().notifPreview || "full"])}
      ${NATIVE?.pinShortcut ? row("bubbles", "chat", "Schwebende Chat-Blasen", "Einzelchats als Blase über anderen Apps (Android 11+)", sw(!!prefs().bubbles)) : ""}
      ${NATIVE?.openNotificationSettings ? row("notifsys", "settings", "Ton & Anzeige im System", "Klingelton, Vibration, Sperrbildschirm") : ""}
    </div>

    <div class="set-title">Privatsphäre</div>
    <div class="set-group">
      ${row("receipts", "doneAll", "Lesebestätigungen", "Wenn aus, siehst du auch keine Lesebestätigungen anderer", sw(me.readReceipts !== false))}
      ${row("e2e", "lock", "Ende-zu-Ende-Verschlüsselung", "Einzelchats: Texte, Fotos, Sprachnachrichten, Videos und Dateien – nur ihr beide könnt sie lesen", sw(p.e2e !== false))}
      ${row("contactsonly", "people", "Profilbild & Info nur für Kontakte", "Fremde sehen nur Namen und ID", sw(!!me.contactsOnly))}
      ${row("hideid", "fingerprint", "ID in Gruppen verbergen", "Gruppenmitglieder sehen deine Nexa-ID nicht", sw(!!me.hideId))}
      ${row("presrules", "eye", "Online-Status: Ausnahmen", { all: "Alle sehen ihn", except: `Alle außer ${(me.presenceList || []).length}`, only: `Nur ${(me.presenceList || []).length} Personen` }[me.presenceMode || "all"])}
      ${row("contactpin", "fingerprint", "Kontakt-PIN", me.contactPin ? "An – Neue brauchen ID + PIN" : "Neue brauchen nur deine ID")}
      ${row("closefriends", "favorite", "Enge Freunde (Momente)", `${closeFriends().length} Personen`)}
      ${row("storyarch", "history", "Momente-Archiv", "Frühere Momente auf diesem Gerät")}
      ${row("away", "away", "Abwesenheitsnotiz", awayActive() ? `An: „${p.away.text.slice(0, 40)}“` : "Aus")}
      ${row("presence", "eyeOff", "Online-Status verbergen", "Niemand sieht, ob und wann du online warst – du siehst es dann auch bei anderen nicht", sw(!!me.hidePresence))}
      ${row("notyping", "edit", "„Schreibt …“ nicht anzeigen", "Andere sehen nicht, wenn du tippst", sw(!!p.noTyping))}
      ${row("secure", "shield", "Bildschirmschutz", NATIVE?.setSecure ? "Verhindert Screenshots und Vorschau im App-Wechsler" : "Nur in der Android-App verfügbar", sw(!!p.secure))}
      ${row("blocked", "block", "Blockierte Kontakte", blockedCount ? `${blockedCount} blockiert` : "Niemand blockiert")}
    </div>

    <div class="set-title">Nicht stören</div>
    <div class="set-group">
      ${row("dnd", "moon", "Ruhezeit", p.dnd ? `${p.dndFrom}–${p.dndTo} Uhr · ${dndActive() ? "gerade aktiv" : "geplant"}` : "Aus – Benachrichtigungen immer", sw(!!p.dnd))}
      ${p.dnd ? row("dndtime", "schedule", "Zeitraum ändern", `${p.dndFrom} bis ${p.dndTo} Uhr`) : ""}
      ${p.dnd ? row("dndcalls", "call", "Anrufe trotzdem durchlassen", "", sw(p.dndCalls !== false)) : ""}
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
    try { const photo = await compressAvatar(f); await saveProfile({ photo }); toast("Profilbild aktualisiert"); }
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
    if (about !== null) await saveProfile({ about });
  }
  if (k === "share") shareId();
  if (k === "status") openStatusSheet();
  if (k === "folders") openFolderManager();
  if (k === "backup") openBackupSheet();
  if (k === "cloudbackup") openSheet(`<h2>${ic("upload")} Cloud-Sicherung</h2><p class="muted" style="margin-top:0">Sichert deine Einstellungen, Notizen und deinen Verschlüsselungsschlüssel – verschlüsselt mit einem Passwort, das nur du kennst. So kannst du auf einem neuen Gerät (Anmeldung mit ID + Passwort) auch alte verschlüsselte Nachrichten lesen.</p><button class="btn-primary" id="cbSave">${ic("upload")} Jetzt sichern</button><button class="btn-ghost full" id="cbLoad">${ic("download")} Sicherung einspielen</button>`), $("#cbSave").onclick = cloudBackupSave, $("#cbLoad").onclick = cloudBackupRestore;
  if (k === "exportall") exportAllData();
  if (k === "devices") openDevices();
  if (k === "notifpreview") pickOption("Vorschau in Benachrichtigungen", NOTIF_PREVIEW, "notifPreview");
  if (k === "bubbles") { setPref("bubbles", !prefs().bubbles); renderSettings(); toast(prefs().bubbles ? "Chat-Blasen an – Android fragt evtl. nach der Erlaubnis" : "Chat-Blasen aus"); }
  if (k === "appicon") openAppIconSheet();
  if (k === "gallery") { const on = !prefs().gallery; setPref("gallery", on); if (on) LS.set("nexa-gallery-since", Date.now()); renderSettings(); toast(on ? "Neue Fotos werden in „Bilder/Nexa“ gespeichert" : "Automatisches Speichern aus"); }
  if (k === "recovery") openRecoverySetup();
  if (k === "newid") requestNewId();
  if (k === "presrules") openPresenceRules();
  if (k === "contactpin") openContactPin();
  if (k === "closefriends") openCloseFriends();
  if (k === "storyarch") openStoryArchive();
  if (k === "qr") showMyQr();
  if (k === "dnd") { setPref("dnd", !prefs().dnd); renderSettings(); }
  if (k === "dndtime") pickDndTime();
  if (k === "dndcalls") { setPref("dndCalls", prefs().dndCalls === false); renderSettings(); }
  if (k === "style") pickOption("Stil", { calm: "Ruhig – gedämpft und unaufdringlich", future: "Future – leuchtend, Polarlicht" }, "style");
  if (k === "theme") pickOption("Design", { dark: "Dunkel", light: "Hell", system: "Wie Gerät" }, "theme");
  if (k === "accent") pickAccent();
  if (k === "wallpaper") pickOption("Chat-Hintergrund", WALLPAPERS, "wallpaper");
  if (k === "fontsize") pickOption("Schriftgröße", Object.fromEntries(Object.entries(FONT_SIZES).map(([k2, v]) => [k2, v[1]])), "fontSize");
  if (k === "starred") openStarred();
  if (k === "snippets") openSnippets();
  if (k === "dblreact") pickDblReact();
  if (k === "lockafter") pickOption("Automatisch sperren", { 0: "Sofort", 30: "Nach 30 Sekunden", 60: "Nach 1 Minute", 300: "Nach 5 Minuten", 900: "Nach 15 Minuten" }, "lockAfter");
  if (k === "decoy") setupDecoy();
  if (k === "panic") { setPref("panic", prefs().panic === false); renderSettings(); }
  if (k === "vault") openVault();
  if (k === "design") openDesigner();
  if (k === "compact") { setPref("compact", !prefs().compact); applyAppearance(); renderSettings(); }
  if (k === "lefty") { setPref("lefty", !prefs().lefty); applyAppearance(); renderSettings(); }
  if (k === "effects") { setPref("effects", prefs().effects === false); renderSettings(); }
  if (k === "a11y") openA11y();
  if (k === "lang") {
    openSheet(`<h2>${ic("language")} Sprache</h2><div class="menu-list">${Object.entries(LANGS).map(([c, l]) => `<button data-lg="${c}">${ic((prefs().lang || "de") === c ? "radioOn" : "radioOff")} ${l}</button>`).join("")}</div><p class="muted small">Übersetzt sind die wichtigsten Bildschirme. Nachrichten bleiben, wie sie geschrieben wurden.</p>`);
    $("#sheetBody").onclick = (e) => { const b = e.target.closest("[data-lg]"); if (!b) return; setPref("lang", b.dataset.lg); location.reload(); };
  }
  if (k === "swipes") openSwipeSheet();
  if (k === "datasaver") pickOption("Datensparmodus", { off: "Aus", auto: "Automatisch im Mobilfunk", on: "Immer an" }, "dataSaver");
  if (k === "blurmedia") { setPref("blurMedia", !prefs().blurMedia); applyAppearance(); renderSettings(); }
  if (k === "storage") openStorage();
  if (k === "ringtone") openRingtoneSheet();
  if (k === "callsaver") { setPref("callSaver", !prefs().callSaver); renderSettings(); }
  if (k === "calltest") openCallTest();
  if (k === "skipsilence") { setPref("skipSilence", !prefs().skipSilence); renderSettings(); }
  if (k === "avatargen") openAvatarGen();
  if (k === "tour") openTourMenu();
  if (k === "contacts") openContacts();
  if (k === "focus") openFocusSheet();
  if (k === "autoarch") pickOption("Automatisch archivieren", { 0: "Aus", 30: "Nach 30 Tagen", 60: "Nach 60 Tagen", 90: "Nach 90 Tagen" }, "autoArchive");
  if (k === "starttab") pickOption("Startseite", { chats: "Chats", today: "Heute", calls: "Anrufe" }, "startTab");
  if (k === "enter") pickOption("Enter-Taste", { auto: "Senden am Computer, neue Zeile am Handy", on: "Immer senden", off: "Immer neue Zeile" }, "enterSend");
  if (k === "undosend") { setPref("undoSend", prefs().undoSend === false); renderSettings(); }
  if (k === "replace") openReplaceSheet();
  if (k === "smartdetect") { setPref("smartDetect", prefs().smartDetect === false); renderSettings(); }
  if (k === "emosugg") { setPref("emojiSuggest", prefs().emojiSuggest === false); renderSettings(); }
  if (k === "archived") { S.showArchive = true; setTab("chats"); renderChatListNow(); }
  if (k === "password") openPasswordSheet();
  if (k === "lock") openLockSheet();
  if (k === "bio") toggleBiometric();
  if (k === "notify") toggleNotifications();
  if (k === "sound") { setPref("sound", !prefs().sound); renderSettings(); }
  if (k === "bgmode") pickOption("Wenn Nexa geschlossen ist", BG_MODES, "bgMode");
  if (k === "bginfo") toast("Für Benachrichtigungen bei geschlossener App: installiere die Nexa-App (APK).");
  if (k === "battery") { NATIVE?.openBatterySettings?.(); setTimeout(renderSettings, 4000); }
  if (k === "notifsys") NATIVE?.openNotificationSettings?.();
  if (k === "receipts") await updateDoc(doc(db, "users", S.uid), { readReceipts: me.readReceipts === false });
  if (k === "presence") {
    const hide = !me.hidePresence;
    await updateDoc(doc(db, "users", S.uid), hide ? { hidePresence: true, online: false, lastSeen: null } : { hidePresence: false, online: true, lastSeen: serverTimestamp() });
    toast(hide ? "Online-Status verborgen" : "Online-Status sichtbar");
  }
  if (k === "e2e") { setPref("e2e", prefs().e2e === false); E2E.keys.clear(); renderSettings(); toast(prefs().e2e === false ? "Neue Nachrichten werden nicht mehr verschlüsselt" : "🔒 Verschlüsselung an"); }
  if (k === "contactsonly") await toggleContactsOnly();
  if (k === "hideid") { try { await updateDoc(doc(db, "users", S.uid), { hideId: !S.me?.hideId }); S.me = { ...S.me, hideId: !S.me?.hideId }; renderSettings(); toast(S.me.hideId ? "Deine ID wird in Gruppen nicht mehr angezeigt" : "ID wird wieder angezeigt"); } catch (e) { toast(errText(e), true); } }
  if (k === "away") openAwaySheet();
  if (k === "notyping") { setPref("noTyping", !prefs().noTyping); renderSettings(); }
  if (k === "secure") {
    if (!NATIVE?.setSecure) { toast("Bildschirmschutz gibt es nur in der Android-App.", true); return; }
    setPref("secure", !prefs().secure); try { NATIVE.setSecure(prefs().secure); } catch {} renderSettings();
  }
  if (k === "blocked") openBlockedList();
  if (k === "pip") { setPref("pip", !prefs().pip); try { NATIVE?.setPipAllowed(prefs().pip); } catch {} renderSettings(); }
  if (k === "install") doInstall();
  if (k === "logout") logout();
  if (k === "delete") openDeleteAccount();
}

function shareId() {
  const id = S.me?.publicId;
  const text = `Schreib mir auf Nexa! Meine ID: ${id}\n${inviteLink()}`;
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
    ${has ? `<label class="label">Aktuelles Passwort</label><input id="pwOld" class="input" type="password" autocomplete="current-password" value="${esc((() => { try { return sessionStorage.getItem("nexa-rec-pw") || ""; } catch { return ""; } })())}">` : ""}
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
      const email = idEmail(S.me.loginId || S.me.publicId);
      if (!has) {
        await linkWithCredential(auth.currentUser, EmailAuthProvider.credential(email, pw));
      } else {
        await reauthenticateWithCredential(auth.currentUser, EmailAuthProvider.credential(email, $("#pwOld").value));
        await updatePassword(auth.currentUser, pw);
      }
      await updateDoc(doc(db, "users", S.uid), { hasPassword: true });
      try { sessionStorage.removeItem("nexa-rec-pw"); } catch {}
      closeSheet();
      toast(has ? "Passwort geändert" : "Passwort festgelegt – du kannst dich jetzt mit ID + Passwort anmelden");
      if (has && S.me?.recId) {
        await deleteDoc(doc(db, "recovery", S.me.recId)).catch(() => {});
        await updateDoc(doc(db, "users", S.uid), { recId: null }).catch(() => {});
        S.me = { ...S.me, recId: null };
        setTimeout(() => toast("Dein alter Wiederherstellungscode gilt nicht mehr – erstelle einen neuen in den Einstellungen."), 2500);
      }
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
  try { NATIVE?.syncConfig?.("{}"); } catch {}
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
        if (await checkCode(cfg, entry)) { S.decoy = false; unlock(); }
        else if (await isDecoy(cfg, entry)) enterDecoy();
        else { entry = ""; lockFail(); dots(); }
      }
    };
  } else {
    body.innerHTML = `<input id="lockPw" class="input" type="password" placeholder="App-Passwort" autocomplete="current-password">
      <button id="lockGo" class="btn-primary">Entsperren</button>`;
    const go = async () => {
      if (Date.now() < lockUntil) return lockWait();
      if (await checkCode(cfg, $("#lockPw").value)) { S.decoy = false; unlock(); }
      else if (await isDecoy(cfg, $("#lockPw").value)) enterDecoy();
      else { $("#lockPw").value = ""; lockFail(); }
    };
    $("#lockGo").onclick = go;
    $("#lockPw").addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
    setTimeout(() => $("#lockPw")?.focus(), 150);
  }
  if (cfg.bio) {
    body.insertAdjacentHTML("beforeend", `<button id="lockBio" class="bio-btn">${ic("fingerprint")}<span>Mit Fingerabdruck entsperren</span></button>`);
    $("#lockBio").onclick = () => unlockWithBiometric(cfg);
    // In der Android-App direkt anzeigen; im Browser braucht es einen Fingertipp
    if (NATIVE) setTimeout(() => { if (!$("#lock").hidden) unlockWithBiometric(cfg); }, 350);
  }
  if (S.afterUnlock) {
    $("#lockHint").textContent = "Gesperrter Chat – " + $("#lockHint").textContent;
    body.insertAdjacentHTML("beforeend", '<button id="lockCancel" class="link-btn">Abbrechen</button>');
    $("#lockCancel").onclick = () => { S.afterUnlock = null; $("#lock").hidden = true; $("#lockBody").innerHTML = ""; };
    return;
  }
  body.insertAdjacentHTML("beforeend", '<button id="lockForgot" class="link-btn">Vergessen?</button>');
  $("#lockForgot").onclick = lockForgot;
}
function unlock() {
  lockTries = 0; $("#lock").hidden = true; $("#lockBody").innerHTML = "";
  document.documentElement.classList.remove("panic");
  renderChatList(); if (S.tab === "settings") renderSettings();
  const cb = S.afterUnlock; S.afterUnlock = null; cb?.();
}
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
    try { NATIVE?.syncConfig?.("{}"); } catch {}
    await signOut(auth).catch(() => {});
    location.reload();
  });
}

/* ---------- Fingerabdruck / Geräte-Biometrie ---------- */
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
let bioWaiter = null;
window.nexaBioResult = (ok, msg) => { const w = bioWaiter; bioWaiter = null; w?.(!!ok, msg || ""); };

async function biometricAvailable() {
  if (NATIVE) { try { return !!NATIVE.biometricAvailable(); } catch { return false; } }
  try {
    return !!(window.PublicKeyCredential && window.isSecureContext &&
      await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch { return false; }
}
biometricAvailable().then((v) => { S.bioAvail = v; if (S.tab === "settings") renderSettings(); });

/** Fragt den Fingerabdruck ab. Android-App: nativer Dialog. Browser: WebAuthn mit Gerätebiometrie. */
async function biometricCheck(reason, cfg = null, register = false) {
  if (NATIVE) {
    return new Promise((resolve) => {
      bioWaiter = (ok, msg) => resolve({ ok, msg });
      try { NATIVE.authenticate(reason); } catch { bioWaiter = null; resolve({ ok: false, msg: "Nicht verfügbar" }); }
    });
  }
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  try {
    if (register) {
      const cred = await navigator.credentials.create({ publicKey: {
        challenge, rp: { name: "Nexa", id: location.hostname },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: S.me?.publicId || "nexa", displayName: S.me?.name || "Nexa" },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
        timeout: 60000, attestation: "none",
      } });
      return { ok: !!cred, credId: cred ? b64u(cred.rawId) : null };
    }
    const res = await navigator.credentials.get({ publicKey: {
      challenge, rpId: location.hostname, userVerification: "required", timeout: 60000,
      allowCredentials: cfg?.credId ? [{ type: "public-key", id: unb64u(cfg.credId), transports: ["internal"] }] : [],
    } });
    return { ok: !!res && (!cfg?.credId || b64u(res.rawId) === cfg.credId) };
  } catch (e) {
    return { ok: false, msg: e?.name === "NotAllowedError" ? "Abgebrochen" : (e?.message || "Fehler") };
  }
}

async function toggleBiometric() {
  const lock = lockCfg();
  if (!lock) { toast("Richte zuerst eine PIN oder ein Passwort ein.", true); return; }
  if (!S.bioAvail) { toast("Auf diesem Gerät ist kein Fingerabdruck eingerichtet.", true); return; }
  if (lock.bio) {
    delete lock.bio; delete lock.credId;
    LS.set("nexa-lock", lock);
    toast("Fingerabdruck-Entsperrung aus");
  } else {
    const r = await biometricCheck("Fingerabdruck für Nexa einrichten", lock, !NATIVE);
    if (!r.ok) { toast("Fingerabdruck nicht bestätigt" + (r.msg ? ` (${r.msg})` : ""), true); return; }
    LS.set("nexa-lock", { ...lock, bio: true, ...(r.credId ? { credId: r.credId } : {}) });
    toast("Fingerabdruck eingerichtet ✓");
  }
  renderSettings();
}

async function unlockWithBiometric(cfg) {
  if (S.bioBusy) return;
  S.bioBusy = true;
  const r = await biometricCheck("Nexa entsperren", cfg);
  S.bioBusy = false;
  if (r.ok) unlock();
  else if (r.msg && r.msg !== "Abgebrochen") $("#lockHint").textContent = "Fingerabdruck nicht erkannt – bitte PIN/Passwort verwenden.";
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
      LS.set("nexa-lock", { type, salt, hash: await sha256(salt + a), len: a.length, ...(cur?.bio ? { bio: true, credId: cur.credId } : {}) });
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

async function onIncomingMessage(c) {
  if (S.decoy) return;
  if (isRequest(c)) { renderChatList(); return; }
  if (c.lastSilent) { renderChatList(); return; }
  const imp = !!c.lastImportant;
  if (!imp && !focusAllows(c.id) && !mentionsMe(c)) { renderChatList(); return; }
  if (c.type !== "group" && !isNotes(c)) maybeAutoReply(c);
  if (c.lastEnc) c = { ...c, lastMessage: await lastTextAsync(c) };
  if (!imp && isMuted(c.id) && !mentionsMe(c)) return;
  if (!imp && dndActive()) { renderChatList(); return; }
  if (imp) c = { ...c, lastMessage: "❗ " + (c.lastMessage || "") };
  if (c.type !== "group" && isBlocked(c.lastSenderId)) return;
  const visible = document.visibilityState === "visible";
  if (visible && S.activeId === c.id) return;
  const d = chatDisplay(c);
  const body = c.type === "group" ? `${nameOf(c.lastSenderId)}: ${c.lastMessage}` : c.lastMessage;
  if (visible) {
    showBanner(c.id, lockedChats().has(c.id) ? { ...d } : d, lockedChats().has(c.id) ? "🔒 Neue Nachricht" : body);
    if (prefs().sound) playChatTone(c.id);
  } else if (NATIVE?.notifyMessage) {
    if (!prefs().notify || dndActive()) return;
    try { NATIVE.notifyMessage(c.id, d.title, c.type === "group" ? nameOf(c.lastSenderId) : d.title, c.lastMessage || "", c.type === "group"); } catch {}
  } else {
    notify({ title: c.type === "group" ? `${nameOf(c.lastSenderId)} · ${d.title}` : d.title, body: c.lastMessage || "", tag: c.id, chatId: c.id });
  }
}

async function notify({ title, body, tag = "", chatId = "", call = false }) {
  if (!prefs().notify) return;
  const pv = prefs().notifPreview || "full";
  if (!call && pv !== "full") { body = "Neue Nachricht"; if (pv === "none") title = "Nexa"; }
  if (dndActive() && !(call && prefs().dndCalls !== false)) return;
  if (NATIVE) { try { NATIVE.notify(title, body, tag, chatId, call); } catch {} return; }
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const opts = { body, tag, icon: "icon-192.png", badge: "icon-192.png", data: { chatId }, renotify: !!tag, requireInteraction: call, timestamp: Date.now(), vibrate: call ? [200, 100, 200] : [70, 60, 70] };
    if (reg) await reg.showNotification(title, opts);
    else new Notification(title, opts);
  } catch {}
}

let bannerTimer;
const BG_MODES = { live: "Sofort (empfohlen) – stille Daueranzeige", saver: "Sparsam – etwa alle 15 Minuten", off: "Aus" };
function showBanner(chatId, d, body) {
  const b = $("#banner");
  b.dataset.chat = chatId;
  b.innerHTML = `${avatarHtml(d.photo, d.title, "s", { group: d.group })}<span class="meta"><span class="title">${esc(d.title)}<span class="when">jetzt</span></span><span class="preview">${esc(body)}</span></span><span class="banner-bar"></span>`;
  b.classList.remove("out");
  b.hidden = false;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(hideBanner, 3800);
}
function hideBanner() {
  const b = $("#banner");
  if (b.hidden) return;
  b.classList.add("out");
  setTimeout(() => { b.hidden = true; b.classList.remove("out"); }, 220);
}
/** Übergibt Anmeldung und Einstellungen an die Android-App (für Benachrichtigungen bei geschlossener App). */
let syncTimer;
function syncNative(now = false) {
  if (!NATIVE?.syncConfig || !S.uid || !auth?.currentUser) return;
  clearTimeout(syncTimer);
  const run = () => {
    try {
      const p = prefs();
      NATIVE.syncConfig(JSON.stringify({
        uid: S.uid, apiKey: CFG.apiKey, projectId: CFG.projectId, refreshToken: auth.currentUser.refreshToken,
        notify: !!p.notify, mode: p.bgMode || "live", muted: [...mutedSet(), ...S.chats.filter((c) => isRequest(c) || declinedSet().has(c.id) || !focusAllows(c.id)).map((c) => c.id)], blocked: S.me?.blocked || [],
        preview: p.notifPreview || "full", bubbles: !!p.bubbles,
        silent: Object.entries(chatTones()).filter(([, t]) => t === "silent").map(([id]) => id), locked: [...lockedChats()],
        away: awayActive() ? { text: p.away.text, until: p.away.until || 0 } : null,
        nicks: nicks(), dnd: { on: !!p.dnd, from: p.dndFrom, to: p.dndTo },
      }));
    } catch {}
  };
  if (now) run(); else syncTimer = setTimeout(run, 400);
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
  $("#screenBtn").onclick = toggleScreenShare;
  $("#pipBtn").onclick = togglePip;
  $("#acceptBtn").onclick = acceptIncoming;
  $("#declineBtn").onclick = declineIncoming;
  $("#declineMsgBtn").onclick = declineWithMessage;
  $("#holdBtn").onclick = toggleHold;
  $("#ccBtn").onclick = () => (CC.on ? stopCaptions(true) : startCaptions());
  $("#reactBtn").onclick = openCallReactions;
  $("#blurBtn").onclick = toggleBlur;
  $("#callMoreBtn").onclick = openCallMore;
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
  $("#blurBtn").hidden = !C.video;
  $("#screenBtn").hidden = !C.video || !navigator.mediaDevices?.getDisplayMedia;
  $("#screenBtn").classList.toggle("on", !!C.screen);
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
    if (pc.connectionState === "connected") { setCallStatus("connected"); applyCallSaver(pc); startQualityMonitor(); }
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
      finishCall(d.status === "declined" ? (d.declineMsg ? `Abgelehnt: „${d.declineMsg}“` : "Abgelehnt") : d.status === "missed" ? "Keine Antwort" : "Anruf beendet", d.declineMsg ? 3500 : 1000);
      return;
    }
    handleCallExtras(d);
    if (d.answer && !C.remoteSet && C.pc) {
      await C.pc.setRemoteDescription(new RTCSessionDescription(d.answer));
      await flushCandidates();
      if (C.status === "ringing") setCallStatus("connecting");
    }
  }));
}

function callActiveChat(video) {
  const c = S.activeChat;
  if (c?.type === "group") { startGroupCall(c, video); return; }
  if (!c) return;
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
  clearInterval(C.timer); clearTimeout(C.ringTimeout); clearInterval(qualityTimer);
  if (CC.on) stopCaptions();
  if (BLUR.on) { BLUR.on = false; cancelAnimationFrame(BLUR.raf); BLUR.track?.stop(); BLUR.track = null; $("#blurBtn")?.classList.remove("on"); }
  $("#call").classList.remove("peer-hold", "on-hold"); $("#holdBtn")?.classList.remove("on"); $("#remoteVideo").muted = false;
  if ($("#callQuality")) $("#callQuality").hidden = true;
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
  startRing(data.callerId);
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

function startRing(uid = "") {
  stopRing();
  const pat = ringPattern(ringtoneFor(uid)) || ringPattern("classic");
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const tone = () => {
      pat.notes.forEach(([freq, off]) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sine"; o.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, ctx.currentTime + off);
        g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + off + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + off + 0.3);
        o.connect(g).connect(ctx.destination);
        o.start(ctx.currentTime + off); o.stop(ctx.currentTime + off + 0.32);
      });
      navigator.vibrate?.(pat.vib);
    };
    tone();
    ring = { ctx, iv: setInterval(tone, pat.every) };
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
    if (c.type === "group" && groupAdmins(c).includes(uid)) {
      const rest = c.members.filter((u) => u !== uid);
      const others = groupAdmins(c).filter((u) => u !== uid);
      upd.admins = others.length || !rest.length ? others : [rest[0]];
    }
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

/* ============================ Nexa 3.0: neue Funktionen ============================ */

/** Langes Drücken (Touch) oder Rechtsklick auf Elemente in einem Container. */
function onLongPress(container, selector, cb) {
  let lp = null;
  const fire = (el) => { S.menuAt = Date.now(); navigator.vibrate?.(15); cb(el); };
  container.addEventListener("contextmenu", (e) => {
    const el = e.target.closest(selector);
    if (!el) return;
    e.preventDefault();
    if (Date.now() - (S.menuAt || 0) > 700) fire(el);
  });
  container.addEventListener("touchstart", (e) => {
    const el = e.target.closest(selector);
    if (!el) return;
    const t = e.touches[0];
    lp = { x: t.clientX, y: t.clientY, timer: setTimeout(() => { lp = null; fire(el); }, 480) };
  }, { passive: true });
  container.addEventListener("touchmove", (e) => {
    if (!lp) return;
    const t = e.touches[0];
    if (Math.abs(t.clientX - lp.x) > 10 || Math.abs(t.clientY - lp.y) > 10) { clearTimeout(lp.timer); lp = null; }
  }, { passive: true });
  container.addEventListener("touchend", () => { if (lp) { clearTimeout(lp.timer); lp = null; } });
}

/* ---------- Anheften & Archivieren ---------- */
function togglePin(id) {
  let p = pinnedList();
  if (p.includes(id)) p = p.filter((x) => x !== id);
  else {
    if (p.length >= 3) { toast("Du kannst höchstens 3 Chats anheften.", true); return; }
    p = [id, ...p];
  }
  LS.set("nexa-pinned", p);
  toast(p.includes(id) ? "Chat angeheftet" : "Chat losgelöst");
  renderChatListNow();
}
function toggleArchive(id) {
  const a = archivedSet();
  const now = !a.has(id);
  now ? a.add(id) : a.delete(id);
  LS.set("nexa-archived", [...a]);
  if (now) LS.set("nexa-pinned", pinnedList().filter((x) => x !== id));
  toast(now ? "Chat archiviert" : "Chat aus dem Archiv geholt");
  renderChatListNow();
  return now;
}
function openChatItemMenu(id) {
  const c = S.chats.find((x) => x.id === id);
  if (!c) return;
  const d = chatDisplay(c);
  const unread = isUnread(c);
  openSheet(`
    <div class="row" style="gap:12px;margin-bottom:10px">${avatarHtml(d.photo, d.title, "s", { group: d.group, gone: d.gone, icon: d.icon })}<b>${esc(d.title)}</b></div>
    <div class="menu-list">
      <button data-act="pin">${ic("pin")} ${pinnedList().includes(id) ? "Loslösen" : "Anheften"}</button>
      <button data-act="archive">${ic("archive")} ${archivedSet().has(id) ? "Aus Archiv holen" : "Archivieren"}</button>
      <button data-act="mute">${ic(isMuted(id) ? "bell" : "bellOff")} ${isMuted(id) ? "Benachrichtigungen einschalten" : "Stummschalten"}</button>
      <button data-act="folder">${ic("folder")} Zu Ordner hinzufügen</button>
      ${unread ? `<button data-act="read">${ic("doneAll")} Als gelesen markieren</button>` : `<button data-act="unread">${ic("chat")} Als ungelesen markieren</button>`}
    </div>`);
  $("#sheetBody").onclick = (e) => {
    const a = e.target.closest("[data-act]");
    if (!a) return;
    closeSheet();
    if (a.dataset.act === "pin") togglePin(id);
    if (a.dataset.act === "archive") toggleArchive(id);
    if (a.dataset.act === "mute") muteFlow(id, renderChatListNow);
    if (a.dataset.act === "read") { setUnreadMark(id, false); renderChatListNow(); updateDoc(doc(db, "chats", id), { [`lastRead.${S.uid}`]: serverTimestamp() }).catch(() => {}); }
    if (a.dataset.act === "folder") openFolderPicker(id);
    if (a.dataset.act === "unread") { setUnreadMark(id, true); renderChatListNow(); toast("Als ungelesen markiert"); }
  };
}

/* ---------- Suche im Chat ---------- */
S.search = { q: "", pos: -1 };
function openSearch() {
  $("#searchBar").hidden = false;
  $("#msgSearch").value = "";
  S.search = { q: "", pos: -1 };
  $("#searchCount").textContent = "";
  setTimeout(() => $("#msgSearch").focus(), 50);
  // Für die Suche mehr Verlauf laden
  if (S.msgLimit < 400) { S.msgLimit = 400; const box = $("#messages"); S.anchor = { h: box.scrollHeight, top: box.scrollTop }; subscribeMessages(); }
}
function closeSearch(silent = false) {
  if ($("#searchBar").hidden && !S.search.q) return;
  $("#searchBar").hidden = true;
  S.search = { q: "", pos: -1 };
  if (!silent) rerenderMessages();
}
function markSearchHits() {
  const hits = [...document.querySelectorAll("#messages .msg.hit")];
  if (!S.search.q) { $("#searchCount").textContent = ""; return; }
  $("#searchCount").textContent = hits.length ? `${Math.max(0, S.search.pos) + 1}/${hits.length}` : "0 Treffer";
  hits.forEach((h, i) => h.classList.toggle("current", i === S.search.pos));
}
function searchStep(dir) {
  const hits = [...document.querySelectorAll("#messages .msg.hit")];
  if (!hits.length) { markSearchHits(); return; }
  if (S.search.pos < 0) S.search.pos = hits.length - 1; // beim neuesten Treffer beginnen
  else S.search.pos = (S.search.pos + dir + hits.length) % hits.length;
  markSearchHits();
  S.stickBottom = false;
  hits[S.search.pos].scrollIntoView({ behavior: "smooth", block: "center" });
}

/* ---------- @Erwähnungen ---------- */
function groupMembersForMention() {
  const c = S.activeChat;
  if (!c || c.type !== "group") return [];
  return c.members.filter((u) => u !== S.uid).map((u) => ({ uid: u, name: S.users.get(u)?.name || "" })).filter((m) => m.name);
}
function mentionQuery() {
  const input = $("#msgInput");
  const before = input.value.slice(0, input.selectionStart ?? input.value.length);
  const m = before.match(/(^|\s)@([^\s@]{0,24})$/);
  return m ? m[2] : null;
}
function updateMentionBox() {
  const box = $("#mentionBox");
  const q = mentionQuery();
  const list = q === null ? [] : groupMembersForMention().filter((m) => m.name.toLowerCase().startsWith(q.toLowerCase())).slice(0, 6);
  const allOpt = q !== null && "alle".startsWith(q.toLowerCase()) && S.activeChat?.type === "group";
  if (!list.length && !allOpt) { box.hidden = true; return; }
  box.innerHTML = (allOpt ? `<button data-mention="__all"><span class="avatar s" style="display:grid;place-items:center">${ic("people")}</span><span><b>@alle</b> <span class="muted small">alle Mitglieder benachrichtigen</span></span></button>` : "") +
    list.map((m) => `<button data-mention="${esc(m.uid)}">${avatarHtml(S.users.get(m.uid)?.photo, m.name, "s")}<span>${esc(m.name)}</span></button>`).join("");
  box.hidden = false;
}
function insertMention(uid) {
  const input = $("#msgInput");
  const name = uid === "__all" ? "alle" : S.users.get(uid)?.name || "";
  const pos = input.selectionStart ?? input.value.length;
  const before = input.value.slice(0, pos).replace(/@([^\s@]{0,24})$/, `@${name} `);
  input.value = before + input.value.slice(pos);
  input.focus();
  input.setSelectionRange(before.length, before.length);
  $("#mentionBox").hidden = true;
  input.dispatchEvent(new Event("input"));
}
function findMentions(text) {
  if (S.activeChat?.type === "group" && /(^|\s)@alle\b/.test(text)) return S.activeChat.members.filter((u) => u !== S.uid);
  return groupMembersForMention().filter((m) => text.includes("@" + m.name)).map((m) => m.uid);
}

/* ---------- Weiterleiten ---------- */
function openForward(m) {
  if (fwdBlocked(m)) { toast("Diese Nachricht darf nicht weitergeleitet werden.", true); return; }
  const targets = S.chats.filter((c) => {
    if (c.type === "group") return true;
    const u = S.users.get(otherMember(c));
    return !u?.deleted && !isBlocked(otherMember(c));
  });
  const picked = new Set();
  openSheet(`
    <h2>Weiterleiten an …</h2>
    <div class="menu-preview">${esc(msgPreview(m))}</div>
    <div class="fwd-list">${targets.map((c) => {
      const d = chatDisplay(c);
      return `<button class="fwd-item" data-fwd="${esc(c.id)}">${avatarHtml(d.photo, d.title, "s", { group: d.group, icon: d.icon })}<span class="title">${esc(d.title)}</span><span class="check">${ic("check")}</span></button>`;
    }).join("")}</div>
    <div id="fwdStatus" class="muted small"></div>
    <button id="fwdGo" class="btn-primary" disabled>${ic("send")} Senden</button>`);
  $("#sheetBody").onclick = (e) => {
    const b = e.target.closest("[data-fwd]");
    if (!b) return;
    const id = b.dataset.fwd;
    if (picked.has(id)) picked.delete(id);
    else if (picked.size < 5) picked.add(id);
    else toast("Höchstens 5 Chats auf einmal.");
    b.classList.toggle("on", picked.has(id));
    $("#fwdGo").disabled = !picked.size;
  };
  $("#fwdGo").onclick = async () => {
    const btn = $("#fwdGo");
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>';
    try {
      const srcChat = S.activeId;
      let blob = null;
      if (["video", "audio", "file"].includes(m.type) && m.chunks) {
        $("#fwdStatus").textContent = "Lade Datei …";
        blob = await (await fetch(await loadMedia(srcChat, m.id, m.mime))).blob();
      }
      let i = 0;
      for (const cid of picked) {
        $("#fwdStatus").textContent = `Sende … (${++i}/${picked.size})`;
        const ref = doc(collection(db, "chats", cid, "messages"));
        let data;
        if (m.type === "text") data = { type: "text", text: m.text };
        else if (m.type === "location") data = { type: "location", lat: m.lat, lng: m.lng, acc: m.acc || 0 };
        else if (m.type === "contact") data = { type: "contact", uid: m.uid, name: m.name || "", publicId: m.publicId || "" };
        else if (m.type === "image") data = { type: "image", image: m.image, ...(m.text ? { text: m.text } : {}) };
        else {
          const count = await uploadChunks(cid, ref.id, blob);
          data = { type: m.type, chunks: count, size: blob.size, mime: m.mime || "application/octet-stream", ...(m.duration ? { duration: m.duration } : {}), ...(m.name ? { name: m.name } : {}), ...(m.wave ? { wave: m.wave } : {}), ...(m.round ? { round: true } : {}) };
        }
        await writeMessage(cid, { ...data, forwarded: true }, "↪ " + msgPreview(m).slice(0, 110), ref, { withReply: false });
      }
      setProgress(null);
      closeSheet();
      toast(picked.size === 1 ? "Weitergeleitet" : `An ${picked.size} Chats weitergeleitet`);
    } catch (e) {
      setProgress(null);
      $("#fwdStatus").innerHTML = `<span class="error">${esc(errText(e))}</span>`;
      btn.disabled = false; btn.innerHTML = `${ic("send")} Senden`;
    }
  };
}

/* ---------- Markierte Nachrichten ---------- */
function toggleStar(m) {
  const map = starredMap();
  if (map[m.id]) delete map[m.id];
  else map[m.id] = { chatId: S.activeId, senderId: m.senderId, text: msgPreview(m).slice(0, 200), at: ms(m.createdAt) || Date.now() };
  LS.set("nexa-starred", map);
  toast(map[m.id] ? "Nachricht markiert ★" : "Markierung entfernt");
  rerenderMessages();
}
function openStarred(col = S.starCol || "") {
  S.starCol = col;
  const cols = collections();
  const list = Object.entries(starredMap()).filter(([, s]) => !col || s.col === col).sort((a, b) => b[1].at - a[1].at);
  openSheet(`
    <h2>Markierte Nachrichten</h2>
    <div class="chip-row" id="colChips"><button class="chip ${!col ? "on" : ""}" data-col="">Alle</button>${cols.map((c) => `<button class="chip ${col === c ? "on" : ""}" data-col="${esc(c)}">${esc(c)}</button>`).join("")}<button class="chip" data-col-new>${ic("add")} Sammlung</button></div>
    ${list.length ? `<div class="menu-list">${list.map(([id, s]) => {
      const c = S.chats.find((x) => x.id === s.chatId);
      const title = c ? chatDisplay(c).title : "Chat nicht mehr verfügbar";
      return `<button data-star="${esc(id)}" data-chat="${esc(s.chatId)}" class="star-item">
        <span class="star">${ic("star")}</span>
        <span style="min-width:0;flex:1"><b class="title" style="display:block;font-size:14px">${esc(nameOf(s.senderId))} · ${esc(title)}</b>
        <span class="preview" style="display:block">${esc(s.text)}</span></span>
        <span class="time">${chatTime(new Date(s.at))}</span><span class="col-move" data-colmove="${esc(id)}" title="In Sammlung">${ic("folder")}</span></button>`;
    }).join("")}</div>` : '<p class="muted">Noch nichts markiert. Halte eine Nachricht gedrückt und wähle „Markieren“.</p>'}`);
  $("#sheetBody").onclick = async (e) => {
    const cb = e.target.closest("[data-col]");
    if (cb) { openStarred(cb.dataset.col); return; }
    if (e.target.closest("[data-col-new]")) {
      const n = await askText({ title: "Neue Sammlung", max: 24, placeholder: "z. B. Rezepte, Wichtig, Lustig" });
      if (n) { LS.set("nexa-collections", [...new Set([...collections(), n])]); }
      openStarred(n || col); return;
    }
    const mv = e.target.closest("[data-colmove]");
    if (mv) {
      e.stopPropagation();
      const id = mv.dataset.colmove;
      openSheet(`<h2>In Sammlung verschieben</h2><div class="menu-list"><button data-to="">Keine Sammlung</button>${collections().map((c) => `<button data-to="${esc(c)}">${ic("folder")} ${esc(c)}</button>`).join("")}</div>${collections().length ? "" : '<p class="muted small">Lege zuerst eine Sammlung an.</p>'}`);
      $("#sheetBody").onclick = (ev) => { const t = ev.target.closest("[data-to]"); if (!t) return; const map = starredMap(); if (map[id]) { map[id].col = t.dataset.to || undefined; LS.set("nexa-starred", map); } openStarred(col); };
      return;
    }
    const b = e.target.closest("[data-star]");
    if (!b) return;
    if (!S.chats.some((c) => c.id === b.dataset.chat)) { toast("Dieser Chat ist nicht mehr verfügbar.", true); return; }
    closeSheet();
    setTab("chats");
    S.pendingJump = b.dataset.star;
    if (S.activeId === b.dataset.chat) tryPendingJump(); else openChat(b.dataset.chat);
  };
}
function tryPendingJump() {
  const id = S.pendingJump;
  if (!id) return;
  if (document.getElementById("m-" + id)) { S.pendingJump = null; setTimeout(() => { S.stickBottom = false; jumpTo(id); }, 80); return; }
  if (S.hasMore && S.msgLimit < 1000) loadOlder(true);
  else { S.pendingJump = null; toast("Nachricht ist nicht mehr vorhanden."); }
}

/* ---------- Medien-Galerie ---------- */
async function fillMediaGrid(chatId, el, max = 60) {
  try {
    const snap = await getDocs(query(collection(db, "chats", chatId, "messages"), where("type", "in", ["image", "video"]), limit(120)));
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((m) => !m.deleted).sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
    if (!el.isConnected) return;
    if (!items.length) { el.innerHTML = '<span class="muted small">Noch keine Fotos oder Videos.</span>'; return; }
    const shown = items.slice(0, max);
    el.innerHTML = shown.map((m) => m.type === "image" && safeImg(m.image)
      ? `<button class="tile" data-media-id="${esc(m.id)}" data-kind="image" style="background-image:url('${safeImg(m.image)}')"></button>`
      : `<button class="tile video" data-media-id="${esc(m.id)}" data-kind="video" data-mime="${esc(m.mime || "video/mp4")}">${ic("play")}</button>`).join("")
      + (items.length > max ? `<button class="tile more" data-all-media="${esc(chatId)}">+${items.length - max}</button>` : "");
    el.onclick = (e) => {
      const all = e.target.closest("[data-all-media]");
      if (all) { openMediaGallery(chatId); return; }
      const t = e.target.closest("[data-media-id]");
      if (t) openMediaItem(chatId, t);
    };
  } catch (e) {
    if (el.isConnected) el.innerHTML = `<span class="muted small">Medien konnten nicht geladen werden.</span>`;
  }
}
function openMediaItem(chatId, t) {
  if (t.dataset.kind === "image") {
    const url = t.style.backgroundImage.slice(5, -2);
    openViewer(`<img src="${safeImg(url)}" alt="">`);
  } else {
    openViewer('<div class="spinner"></div>');
    loadMedia(chatId, t.dataset.mediaId, t.dataset.mime).then((url) => {
      if (!$("#viewer").hidden) $("#viewerBody").innerHTML = `<video src="${url}" controls autoplay playsinline></video>`;
    }).catch(() => { closeViewer(); toast("Video konnte nicht geladen werden", true); });
  }
}
function openMediaGallery(chatId) {
  openSheet(`<h2>Medien</h2><div id="galleryGrid" class="media-grid big"><span class="muted small">Wird geladen …</span></div>`);
  fillMediaGrid(chatId, $("#galleryGrid"), 120);
}

/* ---------- Auswahl-Dialoge fürs Erscheinungsbild ---------- */
function pickOption(title, options, key) {
  const cur = prefs()[key];
  openSheet(`<h2>${esc(title)}</h2><div class="menu-list">${Object.entries(options).map(([k, label]) =>
    `<button data-opt="${esc(k)}">${ic(cur === k ? "radioOn" : "radioOff")} ${esc(label)}</button>`).join("")}</div>`);
  $("#sheetBody").onclick = (e) => {
    const b = e.target.closest("[data-opt]");
    if (!b) return;
    setPref(key, b.dataset.opt);
    applyAppearance();
    closeSheet();
    renderSettings();
  };
}
function pickAccent() {
  const cur = prefs().accent;
  openSheet(`<h2>Akzentfarbe</h2><div class="swatches">${Object.entries(ACCENTS).map(([k, [a, b, label]]) =>
    `<button data-acc="${k}" class="${cur === k ? "on" : ""}"><span style="background:linear-gradient(135deg,${a},${b})"></span>${label}</button>`).join("")}</div>`);
  $("#sheetBody").onclick = (e) => {
    const b = e.target.closest("[data-acc]");
    if (!b) return;
    setPref("accent", b.dataset.acc);
    applyAppearance();
    closeSheet();
    renderSettings();
  };
}

/* ============================ Nexa 4.0 ============================ */

/* ---------- Smarte Antwortvorschläge (läuft komplett auf dem Gerät) ---------- */
const SMART_RULES = [
  [/\b(gute nacht|schlaf gut|n8)\b/i, ["Gute Nacht! 🌙", "Schlaf gut 😴", "Bis morgen!"]],
  [/\b(guten morgen|moin|morgen!)/i, ["Guten Morgen! ☀️", "Moin 😊", "Morgen! Gut geschlafen?"]],
  [/\b(wie geht'?s|wie geht es|alles (gut|klar)\?)/i, ["Gut, danke! Und dir? 😊", "Super! 🙌", "Geht so – und dir?"]],
  [/\b(danke|dankeschön|thx|merci)\b/i, ["Gerne! 😊", "Kein Problem!", "Immer gern 👍"]],
  [/\b(glückwunsch|geburtstag|gratuliere)\b/i, ["Vielen Dank! 🥳", "Danke dir! 😊", "Ich freu mich riesig! 🎉"]],
  [/\b(sorry|entschuldig|tut mir leid)\b/i, ["Kein Problem! 😊", "Alles gut!", "Schon okay 👍"]],
  [/(haha|hihi|lol|😂|🤣)/i, ["😂", "Haha 😄", "Zu gut! 🤣"]],
  [/\b(hallo|hi|hey|servus|hallöchen|na)\b/i, ["Hallo! 👋", "Hey, wie geht's?", "Hi 😊"]],
  [/\b(wann|uhr|heute|morgen|zeit|termin|treffen)\b.*\?/i, ["Passt mir 👍", "Leider nicht – wie wär's später?", "Ich schau mal und melde mich"]],
  [/\b(wo|wohin|adresse)\b.*\?/i, ["Ich schick dir gleich den Ort 📍", "Weiß ich noch nicht", "Wo passt es dir?"]],
  [/\?\s*$/, ["Ja 👍", "Nein", "Ich schau mal 🤔"]],
  [/\b(ich liebe dich|hab dich lieb|vermiss)/i, ["❤️", "Ich dich auch! 😘", "🥰"]],
];
function suggestReplies(m) {
  if (m.type === "image") return ["Schön! 😍", "Wow 👍", "Wo ist das?"];
  if (m.type === "video") return ["Haha, super! 😄", "Cool 👍", "Wow!"];
  if (m.type === "audio") return ["Alles klar 👍", "Okay, danke!", "Ich ruf dich gleich an"];
  if (m.type === "poll") return [];
  const text = String(m.text || "");
  for (const [re, answers] of SMART_RULES) if (re.test(text)) return answers;
  return text.length < 60 ? ["👍", "Okay", "Alles klar!"] : ["Danke für die Info! 👍", "Alles klar", "Ich melde mich"];
}
function updateSmartReplies(msgs) {
  const bar = $("#smartBar");
  const last = msgs[msgs.length - 1];
  const fresh = last && Date.now() - ms(last.createdAt) < 12 * 3600 * 1000;
  const ok = last && fresh && !last.deleted && last.type !== "system" && last.senderId !== S.uid && !isNotes(S.activeChat) && $("#blockedBar").hidden;
  S.smart = ok ? suggestReplies(last) : [];
  bar.innerHTML = S.smart.map((t) => `<button data-smart="${esc(t)}">${esc(t)}</button>`).join("");
  bar.hidden = !S.smart.length || !!$("#msgInput").value.trim() || !!S.edit;
}
async function sendSmartReply(text) {
  if (!S.activeId) return;
  $("#smartBar").hidden = true;
  S.smart = [];
  S.stickBottom = true;
  S.unreadFrom = 0;
  try { await writeMessage(S.activeId, { type: "text", text }, text); } catch (e) { sendFailed(e); }
}

/* ---------- Verschwindende Nachrichten ---------- */
const TTL_OPTIONS = { 0: "Aus", 3600: "1 Stunde", 86400: "24 Stunden", 604800: "7 Tagen", 2592000: "30 Tagen" };
const ttlLabel = (t) => TTL_OPTIONS[t] || `${Math.round(t / 3600)} Stunden`;
function openTtlSheet(c) {
  if (c.type === "group" && !amAdmin(c)) { toast("Nur Admins können das in Gruppen ändern.", true); return; }
  openSheet(`
    <h2>Verschwindende Nachrichten</h2>
    <p class="muted" style="margin-top:0">Neue Nachrichten in diesem Chat werden nach der gewählten Zeit automatisch für alle ausgeblendet und gelöscht. Bereits gesendete Nachrichten bleiben.</p>
    <div class="menu-list">${Object.entries(TTL_OPTIONS).map(([k, l]) =>
      `<button data-ttl="${k}">${ic(Number(k) === (c.ttl || 0) ? "radioOn" : "radioOff")} ${k === "0" ? "Aus" : "Nach " + l}</button>`).join("")}</div>`);
  $("#sheetBody").onclick = async (e) => {
    const b = e.target.closest("[data-ttl]");
    if (!b) return;
    closeSheet();
    const ttl = Number(b.dataset.ttl);
    try {
      await writeMessage(c.id, { type: "system", text: ttl ? `hat verschwindende Nachrichten eingeschaltet (${ttlLabel(ttl)})` : "hat verschwindende Nachrichten ausgeschaltet" },
        ttl ? `⏱ Verschwindende Nachrichten: ${ttlLabel(ttl)}` : "⏱ Verschwindende Nachrichten aus", null, { withReply: false });
      await updateDoc(doc(db, "chats", c.id), { ttl });
      toast(ttl ? `Nachrichten verschwinden nach ${ttlLabel(ttl)}` : "Verschwindende Nachrichten aus");
    } catch (er) { toast("Fehler: " + errText(er), true); }
  };
}
let cleanupBusy = false;
async function cleanupExpired() {
  if (cleanupBusy || !S.activeId) return;
  const cid = S.activeId;
  const mine = (S.msgs || []).filter((m) => m.senderId === S.uid && m.expiresAt && ms(m.expiresAt) < Date.now() && !m.pending);
  if (!mine.length) return;
  cleanupBusy = true;
  try {
    for (const m of mine) {
      if (m.chunks) {
        const parts = await getDocs(collection(db, "chats", cid, "videos", m.id, "chunks"));
        await Promise.all(parts.docs.map((x) => deleteDoc(x.ref)));
      }
      await deleteDoc(doc(db, "chats", cid, "messages", m.id));
    }
  } catch {} finally { cleanupBusy = false; }
}
// Abgelaufene Nachrichten auch ohne neue Daten regelmäßig ausblenden
setInterval(() => { if (S.activeChat?.ttl) rerenderMessages(); }, 30000);

/* ---------- Nachrichteninfo: gelesen von ---------- */
function openMsgInfo(m) {
  const c = S.activeChat;
  if (!c) return;
  const t = ms(m.createdAt);
  const others = c.members.filter((u) => u !== S.uid);
  const read = [], unread = [];
  for (const u of others) {
    const r = ms(c.lastRead?.[u]);
    const visible = S.users.get(u)?.readReceipts !== false && S.me?.readReceipts !== false;
    (visible && r >= t ? read : unread).push({ u, r });
  }
  const row = ({ u, r }, isRead) => `<div class="member">${avatarHtml(S.users.get(u)?.photo, nameOf(u), "s")}
    <div class="meta"><div>${esc(nameOf(u))}</div><div class="sub">${isRead ? "Gelesen " + (sameDay(new Date(r), new Date()) ? "heute" : dayLabel(new Date(r))) + " um " + hhmm(new Date(r)) : "Noch nicht gelesen"}</div></div>
    <span class="tick ${isRead ? "read" : ""}">${ic(isRead ? "doneAll" : "check")}</span></div>`;
  openSheet(`
    <h2>Nachrichteninfo</h2>
    <div class="menu-preview">${esc(msgPreview(m))}</div>
    <p class="muted small">Gesendet ${t ? (sameDay(new Date(t), new Date()) ? "heute" : dayLabel(new Date(t))) + " um " + hhmm(new Date(t)) : ""}</p>
    ${read.length ? `<div class="label">Gelesen von</div>${read.map((x) => row(x, true)).join("")}` : ""}
    ${unread.length ? `<div class="label">Noch nicht gelesen</div>${unread.map((x) => row(x, false)).join("")}` : ""}
    ${S.me?.readReceipts === false ? '<p class="muted small">Du hast Lesebestätigungen ausgeschaltet – deshalb siehst du sie auch bei anderen nicht.</p>' : ""}`);
}

/* ---------- Umfragen ---------- */
function openPollCreator() {
  let options = ["", ""];
  let multi = false, anon = false, quiz = false, correct = 0, dl = 0;
  const render = () => {
    openSheet(`
      <h2>Umfrage erstellen</h2>
      <label class="label">Frage</label>
      <input id="pollQ" class="input" maxlength="140" placeholder="z. B. Wann treffen wir uns?" value="${esc($("#pollQ")?.value || "")}">
      <label class="label">Antworten</label>
      <div id="pollOpts">${options.map((o, i) => `<div class="inline-row" style="margin-bottom:8px">
        <input class="input" data-opt="${i}" maxlength="80" placeholder="Antwort ${i + 1}" value="${esc(o)}">
        ${options.length > 2 ? `<button class="icon-btn" data-rmopt="${i}">${ic("close")}</button>` : ""}</div>`).join("")}</div>
      ${options.length < 8 ? `<button class="btn-ghost" id="pollAdd">${ic("add")} Antwort hinzufügen</button>` : ""}
      ${quiz ? "" : `<button class="set-row" id="pollMulti" style="border:0;padding:12px 4px"><span class="stxt"><b>Mehrere Antworten erlauben</b></span><span class="switch ${multi ? "on" : ""}"></span></button>`}
      <button class="set-row" id="pollAnon" style="border:0;padding:12px 4px"><span class="stxt"><b>Anonym</b><span>Niemand sieht, wer was gewählt hat</span></span><span class="switch ${anon ? "on" : ""}"></span></button>
      <button class="set-row" id="pollQuiz" style="border:0;padding:12px 4px"><span class="stxt"><b>Quiz</b><span>Eine Antwort ist richtig – wird nach dem Abstimmen gezeigt</span></span><span class="switch ${quiz ? "on" : ""}"></span></button>
      <label class="label">Frist</label><div class="chip-row" id="pollDl">${[[0, "Keine"], [3600e3, "1 Std"], [86400e3, "24 Std"], [3 * 86400e3, "3 Tage"], [7 * 86400e3, "1 Woche"]].map(([v, l]) => `<button class="chip ${v === dl ? "on" : ""}" data-dl="${v}">${l}</button>`).join("")}</div>
      ${quiz ? `<label class="label">Richtige Antwort</label><div class="chip-row" id="pollCorrect">${options.map((o, i) => `<button class="chip ${i === correct ? "on" : ""}" data-correct="${i}">${esc(o || `Antwort ${i + 1}`)}</button>`).join("")}</div>` : ""}
      <div id="pollErr"></div>
      <button id="pollGo" class="btn-primary">${ic("poll")} Umfrage senden</button>`);
    const sync = () => document.querySelectorAll("#pollOpts [data-opt]").forEach((inp) => { options[Number(inp.dataset.opt)] = inp.value; });
    $("#pollOpts").oninput = sync;
    $("#pollOpts").onclick = (e) => { const b = e.target.closest("[data-rmopt]"); if (b) { sync(); options.splice(Number(b.dataset.rmopt), 1); render(); } };
    $("#pollAdd")?.addEventListener("click", () => { sync(); options.push(""); render(); setTimeout(() => document.querySelector(`[data-opt="${options.length - 1}"]`)?.focus(), 50); });
    $("#pollMulti")?.addEventListener("click", () => { sync(); multi = !multi; render(); });
    $("#pollAnon").onclick = () => { sync(); anon = !anon; render(); };
    $("#pollQuiz").onclick = () => { sync(); quiz = !quiz; if (quiz) multi = false; render(); };
    $("#pollDl").onclick = (e) => { const b = e.target.closest("[data-dl]"); if (b) { sync(); dl = Number(b.dataset.dl); render(); } };
    $("#pollCorrect")?.addEventListener("click", (e) => { const b = e.target.closest("[data-correct]"); if (b) { sync(); correct = Number(b.dataset.correct); render(); } });
    $("#pollGo").onclick = async () => {
      sync();
      const question = $("#pollQ").value.trim();
      const opts = options.map((o) => o.trim()).filter(Boolean);
      if (!question) { $("#pollErr").innerHTML = '<div class="error">Bitte eine Frage eingeben.</div>'; return; }
      if (opts.length < 2) { $("#pollErr").innerHTML = '<div class="error">Mindestens zwei Antworten nötig.</div>'; return; }
      closeSheet();
      S.stickBottom = true;
      const ci = Math.min(correct, opts.length - 1);
      try { await writeMessage(S.activeId, { type: "poll", question, options: opts, multi: quiz ? false : multi, votes: {}, ...(anon ? { anon: true } : {}), ...(quiz ? { quiz: true, correct: ci } : {}), ...(dl ? { deadline: Date.now() + dl } : {}) }, (quiz ? "🧠 " : "📊 ") + question, null, { withReply: false }); }
      catch (e) { sendFailed(e); }
    };
  };
  render();
  setTimeout(() => $("#pollQ")?.focus(), 100);
}
function pollHtml(m) {
  const votes = m.votes || {};
  const counts = (m.options || []).map(() => 0);
  let voters = 0;
  for (const v of Object.values(votes)) { if (Array.isArray(v) && v.length) { voters++; v.forEach((i) => { if (counts[i] !== undefined) counts[i]++; }); } }
  const mine = votes[S.uid] || [];
  const max = Math.max(1, ...counts);
  const answered = mine.length > 0;
  const qcls = (i) => (m.quiz && answered ? (i === m.correct ? " right" : mine.includes(i) ? " wrong" : "") : "");
  const closed = m.deadline && m.deadline < Date.now();
  const top = counts.indexOf(Math.max(...counts));
  const dlHint = m.deadline ? (closed ? "🔒 Abstimmung beendet" : `⏳ endet ${chatTime(new Date(m.deadline))} ${hhmm(new Date(m.deadline))}`) : "";
  return `<div class="poll${m.quiz ? " quiz" : ""}">
    <div class="poll-q">${ic("poll")} ${m.quiz ? "🧠 " : ""}${esc(m.question)}</div>
    <div class="poll-hint">${[m.dates ? "Terminfindung – wähle alle Zeiten, die passen" : m.quiz ? "Quiz" : m.multi ? "Mehrere Antworten möglich" : "Eine Antwort wählen", m.anon ? "anonym" : "", dlHint].filter(Boolean).join(" · ")}</div>
    ${(m.options || []).map((o, i) => `<button class="poll-opt ${mine.includes(i) ? "on" : ""}${qcls(i)}" data-vote="${i}">
      <span class="poll-check">${mine.includes(i) ? ic("check") : ""}</span>
      <span class="poll-label">${esc(o)}</span><span class="poll-count">${counts[i]}</span>
      <span class="poll-bar" style="width:${(counts[i] / max) * 100}%"></span></button>`).join("")}
    ${m.dates && m.senderId === S.uid && voters && Array.isArray(m.optAt) ? `<button class="btn-ghost" data-dpfix="${esc(m.id)}" data-at="${m.optAt[top]}">${ic("event")} „${esc(m.options[top])}“ als Termin festlegen</button>` : ""}
    <div class="poll-hint">${m.quiz && answered ? (mine.includes(m.correct) ? "✅ Richtig! · " : "❌ Leider falsch · ") : ""}${voters} ${voters === 1 ? "Stimme" : "Stimmen"}${!m.anon && voters ? ` · <span class="link-btn" data-pollvoters="${esc(m.id)}">Wer hat abgestimmt?</span>` : ""}</div>
  </div>`;
}
async function votePoll(id, idx) {
  const m = S.msgs.find((x) => x.id === id);
  if (!m || m.type !== "poll" || !S.activeId) return;
  let mine = [...(m.votes?.[S.uid] || [])];
  if (m.quiz && mine.length) { toast("Beim Quiz zählt die erste Antwort."); return; }
  if (m.deadline && m.deadline < Date.now()) { toast("Die Abstimmung ist schon beendet."); return; }
  if (mine.includes(idx)) mine = mine.filter((i) => i !== idx);
  else mine = m.multi ? [...mine, idx] : [idx];
  try { await updateDoc(doc(db, "chats", S.activeId, "messages", id), { [`votes.${S.uid}`]: mine }); }
  catch (e) { toast("Abstimmen fehlgeschlagen: " + errText(e), true); }
}

/* ---------- Emojis ---------- */
const EMOJI = {
  "Smileys": "😀 😃 😄 😁 😆 🥹 😅 😂 🤣 😊 😇 🙂 😉 😍 🥰 😘 😋 😜 🤪 😎 🤩 🥳 😏 😌 😔 😢 😭 😤 😡 🤯 😳 🥺 😱 🤔 🤫 🙄 😴 🤤 🤒 🤗",
  "Gesten": "👍 👎 👌 ✌️ 🤞 🤟 🤘 👋 🙌 👏 🙏 💪 🤝 ✍️ 👀 🫶 🤙 👊 ✊ 🫡",
  "Herzen": "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 ✨ 🔥 💯",
  "Tiere & Natur": "🐶 🐱 🐭 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🦄 🐝 🌸 🌻 🌈 ☀️ 🌙 ⭐ ⛄",
  "Essen": "🍕 🍔 🍟 🌭 🍿 🥨 🥐 🍝 🍣 🍦 🍩 🍪 🎂 🍫 🍎 🍓 🍉 🍌 ☕ 🍺 🍷 🥂 🍹 🧃",
  "Aktivitäten": "⚽ 🏀 🎾 🏐 🎮 🎲 🎯 🎸 🎧 🎬 📸 🏋️ 🚴 🏊 ⛷️ 🎉 🎁 🎈 🏆 🥇",
  "Reisen & Dinge": "🚗 🚕 🚌 🚆 ✈️ 🚀 🏠 🏖️ ⛰️ 🗺️ 📍 ⏰ 📱 💻 📚 ✏️ 💡 🔑 💰 🛒 📦 ✅ ❌ ❓ ❗",
};
function toggleEmojiPanel(force) {
  const p = $("#emojiPanel");
  const open = force === undefined ? p.hidden : force;
  if (open && !p.dataset.ready) renderEmojiPanel("Häufig");
  p.hidden = !open;
  $("#emojiBtn").classList.toggle("on", open);
}
function renderEmojiPanel(cat) {
  const recent = LS.get("nexa-recent-emoji", ["👍", "❤️", "😂", "😊", "🙏", "🔥", "🎉", "😍"]);
  const cats = { "Häufig": recent.join(" "), ...EMOJI };
  const p = $("#emojiPanel");
  p.dataset.ready = "1";
  if (cat === "Sticker") {
    const st = stickers();
    p.innerHTML = `<div class="emoji-tabs">${["Sticker", ...Object.keys(cats)].map((c) => `<button data-ecat="${esc(c)}" class="${c === cat ? "on" : ""}">${c === "Sticker" ? "✨ Sticker" : esc(c)}</button>`).join("")}</div>
      <div class="sticker-grid"><button data-sticker-new title="Sticker aus Foto erstellen">${ic("add")}<span>Aus Foto</span></button>${st.map((d, i) => `<button data-sticker="${i}"><img src="${safeImg(d)}" alt=""></button>`).join("")}</div>
      ${st.length ? "" : '<p class="muted small center">Erstelle Sticker aus deinen Fotos – oder halte einen Sticker im Chat gedrückt und speichere ihn.</p>'}`;
    return;
  }
  p.innerHTML = `<div class="emoji-tabs">${["Sticker", ...Object.keys(cats)].map((c) => `<button data-ecat="${esc(c)}" class="${c === cat ? "on" : ""}">${c === "Sticker" ? "✨ Sticker" : esc(c)}</button>`).join("")}</div>
    <div class="emoji-grid">${cats[cat].split(" ").filter(Boolean).map((e) => `<button data-emoji="${e}">${e}</button>`).join("")}</div>`;
}
function onEmojiClick(e) {
  const cat = e.target.closest("[data-ecat]");
  if (cat) { renderEmojiPanel(cat.dataset.ecat); return; }
  if (e.target.closest("[data-sticker-new]")) { createStickerFromFile(); return; }
  const stb = e.target.closest("[data-sticker]");
  if (stb) { sendSticker(stickers()[Number(stb.dataset.sticker)]); return; }
  const b = e.target.closest("[data-emoji]");
  if (!b) return;
  const emo = b.dataset.emoji;
  const input = $("#msgInput");
  const pos = input.selectionStart ?? input.value.length;
  input.value = input.value.slice(0, pos) + emo + input.value.slice(input.selectionEnd ?? pos);
  input.setSelectionRange(pos + emo.length, pos + emo.length);
  input.dispatchEvent(new Event("input"));
  const recent = LS.get("nexa-recent-emoji", []).filter((x) => x !== emo);
  LS.set("nexa-recent-emoji", [emo, ...recent].slice(0, 24));
}

/* ---------- Wischen zum Antworten ---------- */
function bindSwipeReply(box) {
  let sw = null;
  box.addEventListener("touchstart", (e) => {
    const m = e.target.closest(".msg");
    if (!m || e.touches.length !== 1 || !$("#composer") || $("#composer").hidden) return;
    sw = { el: m, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, active: false };
  }, { passive: true });
  box.addEventListener("touchmove", (e) => {
    if (!sw) return;
    const dx = e.touches[0].clientX - sw.x, dy = e.touches[0].clientY - sw.y;
    if (!sw.active && Math.abs(dy) > 12) { sw = null; return; }
    if (dx > 12 && Math.abs(dx) > Math.abs(dy)) sw.active = true;
    if (!sw.active) return;
    sw.dx = Math.max(0, Math.min(dx, 90));
    sw.el.style.transform = `translateX(${sw.dx}px)`;
    sw.el.classList.toggle("swipe-ready", sw.dx > 60);
  }, { passive: true });
  const end = () => {
    if (!sw) return;
    const { el, dx, active } = sw;
    sw = null;
    el.style.transition = "transform .2s";
    el.style.transform = "";
    setTimeout(() => { el.style.transition = ""; el.classList.remove("swipe-ready"); }, 220);
    if (active && dx > 60) {
      const m = S.msgs.find((x) => x.id === el.dataset.mid);
      if (m && !m.deleted) { navigator.vibrate?.(12); setReply(m); }
    }
  };
  box.addEventListener("touchend", end);
  box.addEventListener("touchcancel", end);
}

/* ---------- Herz-Animation & Abspieltempo ---------- */
function heartBurst(bubble, emo = "❤️") {
  const h = document.createElement("span");
  h.className = "heart-burst";
  h.textContent = emo;
  bubble.appendChild(h);
  setTimeout(() => h.remove(), 800);
}
const audioRate = () => LS.get("nexa-audio-rate", 1);
function cycleAudioRate() {
  const next = { 1: 1.5, 1.5: 2, 2: 1 }[audioRate()] || 1;
  LS.set("nexa-audio-rate", next);
  if (AP.el) AP.el.playbackRate = next;
  document.querySelectorAll(".aspeed").forEach((b) => { b.textContent = next + "×"; });
}

/* ============================ Nexa 5.0 Future ============================ */

/* ---------- Filter-Chips ---------- */
function renderFilterChips(hide) {
  const el = $("#filterChips");
  if (hide || !S.chats.length) { el.innerHTML = ""; return; }
  const f = S.filter || "all";
  const unread = S.chats.filter((c) => isUnread(c) && !archivedSet().has(c.id)).length;
  const groups = S.chats.some((c) => c.type === "group");
  const pins = pinnedList().length;
  const ment = S.chats.filter((c) => mentionsMe(c) && isUnread(c)).length;
  const favChats = S.chats.some((c) => c.type !== "group" && favs().has(otherMember(c)));
  const chips = [["all", "Alle"], ["unread", `Ungelesen${unread ? ` · ${unread}` : ""}`], ...(ment ? [["mentions", `@ Erwähnt · ${ment}`]] : []), ...(favChats ? [["favs", "★ Favoriten"]] : []), ...(groups ? [["groups", "Gruppen"]] : []), ...(pins ? [["pinned", "Angeheftet"]] : []),
    ...folders().map((fo) => ["f:" + fo.id, "📁 " + fo.name])];
  el.innerHTML = chips.map(([k, l]) => `<button data-filter="${k}" class="${f === k ? "on" : ""}">${esc(l)}</button>`).join("");
}

/* ---------- Zusammenfassung ungelesener Nachrichten ---------- */
function catchUpHtml(msgs) {
  const fresh = msgs.filter((m) => m.senderId !== S.uid && ms(m.createdAt) > S.unreadFrom && !m.deleted && m.type !== "system");
  if (fresh.length < 4) return "";
  const senders = [...new Set(fresh.map((m) => m.senderId))].map(nameOf);
  const questions = fresh.filter((m) => m.type === "text" && /\?\s*$/.test(m.text || "")).length;
  const mentions = fresh.filter((m) => (m.mentions || []).includes(S.uid)).length;
  const polls = fresh.filter((m) => m.type === "poll").length;
  const media = fresh.filter((m) => ["image", "video", "audio"].includes(m.type)).length;
  const parts = [];
  if (mentions) parts.push(`<b>${mentions}×</b> erwähnt`);
  if (questions) parts.push(`<b>${questions}</b> ${questions === 1 ? "Frage" : "Fragen"}`);
  if (polls) parts.push(`<b>${polls}</b> ${polls === 1 ? "Umfrage" : "Umfragen"}`);
  if (media) parts.push(`<b>${media}</b> Medien`);
  const who = senders.length <= 2 ? senders.join(" und ") : `${senders.slice(0, 2).join(", ")} und ${senders.length - 2} weitere`;
  return `<div class="catchup">${ic("sparkle")}<div><b>${fresh.length} neue Nachrichten</b> von ${esc(who)}${parts.length ? `<br><span>${parts.join(" · ")}</span>` : ""}</div></div>`;
}

/* ---------- Schnellsuche / Befehlspalette ---------- */
let paletteItems = [], paletteSel = 0;
function openPalette() {
  $("#palette").hidden = false;
  $("#paletteInput").value = "";
  renderPalette();
  setTimeout(() => $("#paletteInput").focus(), 30);
}
function closePalette() { $("#palette").hidden = true; }
function paletteActions() {
  const theme = prefs().theme === "light" ? "Dunkles Design" : "Helles Design";
  return [
    { icon: "userAdd", title: "Neuer Chat", sub: "Kontakt per ID finden", run: () => { openNewMenu(); $("#newDirect").click(); } },
    { icon: "group", title: "Neue Gruppe", run: () => openNewGroup() },
    { icon: "sparkle", title: "Moment teilen", run: () => openStoryComposer() },
    { icon: "bookmark", title: "Eigene Notizen", run: () => { openNewMenu(); $("#newNotes").click(); } },
    { icon: "palette", title: theme + " einschalten", run: () => { setPref("theme", prefs().theme === "light" ? "dark" : "light"); applyAppearance(); toast("Design gewechselt"); } },
    { icon: "brush", title: "Akzentfarbe ändern", run: () => { setTab("settings"); pickAccent(); } },
    { icon: "star", title: "Markierte Nachrichten", run: () => openStarred() },
    { icon: "archive", title: "Archivierte Chats", run: () => { setTab("chats"); S.showArchive = true; renderChatListNow(); } },
    { icon: "call", title: "Anrufliste", run: () => setTab("calls") },
    { icon: "lock", title: "App-Sperre", run: () => { setTab("settings"); openLockSheet(); } },
    { icon: "share", title: "Meine ID teilen", sub: S.me?.publicId, run: () => shareId() },
    { icon: "settings", title: "Einstellungen", run: () => setTab("settings") },
  ];
}
function renderPalette() {
  const q = $("#paletteInput").value.trim().toLowerCase();
  const chatItems = S.chats.map((c) => {
    const d = chatDisplay(c);
    return { chat: c, d, title: d.title, sub: c.lastMessage || "", run: () => { setTab("chats"); openChat(c.id); } };
  });
  const match = (t) => !q || String(t || "").toLowerCase().includes(q);
  const chats = chatItems.filter((i) => match(i.title) || (q && match(i.d.user?.publicId))).slice(0, q ? 8 : 5);
  const msgs = q.length >= 2 && S.activeId ? (S.msgs || []).filter((m) => m.type === "text" && !m.deleted && match(m.text)).slice(-5).reverse()
    .map((m) => ({ icon: "chat", title: m.text.slice(0, 70), sub: `${nameOf(m.senderId)} · im aktuellen Chat`, run: () => { S.stickBottom = false; jumpTo(m.id); } })) : [];
  const actions = paletteActions().filter((a) => match(a.title) || match(a.sub));
  paletteItems = [...chats, ...msgs, ...actions];
  paletteSel = 0;
  const section = (title, items, offset) => items.length ? `<div class="pal-title">${title}</div>` + items.map((it, i) => `
    <button class="pal-item" data-pi="${offset + i}">
      ${it.chat ? avatarHtml(it.d.photo, it.d.title, "s", { group: it.d.group, icon: it.d.icon, online: it.d.online }) : `<span class="pal-ic">${ic(it.icon)}</span>`}
      <span class="pal-txt"><b>${esc(it.title)}</b>${it.sub ? `<span>${esc(it.sub)}</span>` : ""}</span>
    </button>`).join("") : "";
  const html = section("Chats", chats, 0) + section("Nachrichten", msgs, chats.length) + section("Aktionen", actions, chats.length + msgs.length);
  $("#paletteResults").innerHTML = html || `<p class="muted center" style="padding:24px">Nichts gefunden.</p>`;
  markPalette();
}
function markPalette() {
  document.querySelectorAll(".pal-item").forEach((b) => b.classList.toggle("sel", Number(b.dataset.pi) === paletteSel));
  document.querySelector(".pal-item.sel")?.scrollIntoView({ block: "nearest" });
}
function onPaletteKey(e) {
  if (e.key === "ArrowDown") { e.preventDefault(); paletteSel = Math.min(paletteItems.length - 1, paletteSel + 1); markPalette(); }
  if (e.key === "ArrowUp") { e.preventDefault(); paletteSel = Math.max(0, paletteSel - 1); markPalette(); }
  if (e.key === "Enter") { e.preventDefault(); runPaletteItem(paletteSel); }
}
function runPaletteItem(i) {
  const it = paletteItems[i];
  if (!it) return;
  closePalette();
  it.run();
}

/* ---------- Diktieren (Spracherkennung des Browsers) ---------- */
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
const speechSupported = () => !!SpeechRec && !NATIVE;
function startDictation() {
  if (!speechSupported()) { toast("Diktieren wird hier nicht unterstützt – nutze das Mikrofon deiner Tastatur.", true); return; }
  const rec = new SpeechRec();
  rec.lang = "de-DE"; rec.interimResults = true; rec.continuous = false;
  const input = $("#msgInput");
  const base = input.value ? input.value.trimEnd() + " " : "";
  toast("Sprich jetzt … 🎙️");
  rec.onresult = (e) => {
    const text = [...e.results].map((r) => r[0].transcript).join("");
    input.value = base + text;
    input.dispatchEvent(new Event("input"));
  };
  rec.onerror = (e) => toast(e.error === "not-allowed" ? "Mikrofon-Zugriff verweigert" : "Diktieren abgebrochen", true);
  rec.onend = () => input.focus();
  rec.start();
}

/* ---------- Später senden ---------- */
const scheduled = () => LS.get("nexa-scheduled", []);
function openScheduleSheet() {
  const text = $("#msgInput").value.trim();
  if (!S.activeId) return;
  if (!text) { closeSheet(); toast("Schreib zuerst eine Nachricht, dann „Später senden“.", true); return; }
  const now = new Date();
  const at = (h, m, addDays = 0) => { const d = new Date(now); d.setDate(d.getDate() + addDays); d.setHours(h, m, 0, 0); return d; };
  const options = [
    ["In 1 Stunde", new Date(Date.now() + 3600e3)],
    ...(now.getHours() < 18 ? [["Heute um 18:00", at(18, 0)]] : []),
    ["Morgen um 08:00", at(8, 0, 1)],
    ["Morgen um 12:00", at(12, 0, 1)],
  ];
  const pad2 = (n) => String(n).padStart(2, "0");
  const local = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  openSheet(`
    <h2>Später senden</h2>
    <div class="menu-preview">${esc(text)}</div>
    <div class="menu-list">${options.map(([l, d], i) => `<button data-when="${d.getTime()}">${ic("schedule")} ${l}<span class="muted small" style="margin-left:auto">${chatTime(d)}</span></button>`).join("")}</div>
    <label class="label">Wiederholen</label>
    <div class="chip-row" id="schedRep">${Object.entries(REPEATS).map(([k, l]) => `<button class="chip ${k ? "" : "on"}" data-rep="${k}">${l}</button>`).join("")}</div>
    <label class="label">Eigene Zeit</label>
    <div class="inline-row"><input id="schedAt" class="input" type="datetime-local" min="${local(now)}" value="${local(new Date(Date.now() + 2 * 3600e3))}"><button id="schedGo" class="square-btn">${ic("check")}</button></div>
    <p class="muted small">Die Nachricht wird gesendet, sobald die Zeit erreicht ist und Nexa auf diesem Gerät geöffnet ist oder im Hintergrund läuft.</p>`);
  const save = (ts) => {
    if (!ts || ts < Date.now() + 30000) { toast("Bitte eine Zeit in der Zukunft wählen.", true); return; }
    LS.set("nexa-scheduled", [...scheduled(), { id: randomSalt().slice(0, 10), chatId: S.activeId, text, at: ts, ...(rep ? { repeat: rep } : {}) }]);
    $("#msgInput").value = ""; $("#msgInput").dispatchEvent(new Event("input"));
    setDraft(S.activeId, "");
    closeSheet();
    toast(`Geplant für ${chatTime(new Date(ts))} ${sameDay(new Date(ts), new Date()) ? "" : hhmm(new Date(ts))}`.trim());
    rerenderMessages();
  };
  let rep = "";
  $("#sheetBody").onclick = (e) => {
    const r = e.target.closest("[data-rep]");
    if (r) { rep = r.dataset.rep; document.querySelectorAll("#schedRep .chip").forEach((x) => x.classList.toggle("on", x === r)); return; }
    const b = e.target.closest("[data-when]"); if (b) save(Number(b.dataset.when));
  };
  $("#schedGo").onclick = () => save(new Date($("#schedAt").value).getTime());
}
async function processScheduled() {
  const list = scheduled();
  const due = list.filter((x) => x.at <= Date.now());
  if (!due.length || !S.uid || !navigator.onLine) return;
  LS.set("nexa-scheduled", list.filter((x) => x.at > Date.now()));
  for (const x of due) {
    if (!S.chats.some((c) => c.id === x.chatId)) continue;
    try {
      await writeMessage(x.chatId, { type: "text", text: x.text, ...(x.mentions ? { mentions: x.mentions } : {}) }, x.text.slice(0, 120), null, { withReply: false });
      if (x.repeat) { const n = nextRepeat(x.at, x.repeat); if (n) LS.set("nexa-scheduled", [...scheduled(), { ...x, at: n }]); }
    }
    catch { LS.set("nexa-scheduled", [...scheduled(), x]); }
  }
  if (S.activeId) rerenderMessages();
}
function scheduledNoteHtml() {
  const mine = scheduled().filter((x) => x.chatId === S.activeId).sort((a, b) => a.at - b.at);
  if (!mine.length) return "";
  return mine.map((x) => `<div class="sched-note">${ic("schedule")}<span><b>${x.repeat ? `🔁 ${REPEATS[x.repeat]} · nächste` : "Geplant"} · ${sameDay(new Date(x.at), new Date()) ? "heute" : dayLabel(new Date(x.at))} ${hhmm(new Date(x.at))}</b><br>${esc(x.text.slice(0, 90))}</span><button data-unsched="${esc(x.id)}" class="icon-btn">${ic("close")}</button></div>`).join("");
}

/* ---------- Momente (Status, 24 Stunden) ---------- */
const STORY_BGS = [
  "linear-gradient(135deg,#5b7cff,#3cc8d8)", "linear-gradient(135deg,#8b5cf6,#ec4899)", "linear-gradient(135deg,#f97316,#facc15)",
  "linear-gradient(135deg,#0f766e,#22c55e)", "linear-gradient(135deg,#111827,#4b5563)", "linear-gradient(135deg,#e11d48,#7c3aed)",
];
S.stories = new Map(); // uid -> [stories]
let storyUnsubs = [], storyKey = "";
function storyContacts() {
  const ids = new Set([S.uid]);
  S.chats.forEach((c) => { if (c.type === "direct") { const u = otherMember(c); if (u && !isBlocked(u) && !S.users.get(u)?.deleted) ids.add(u); } });
  return [...ids];
}
function listenStories() {
  const ids = storyContacts().sort();
  const key = ids.join(",");
  if (key === storyKey) return;
  storyKey = key;
  storyUnsubs.forEach((u) => u());
  storyUnsubs = [];
  const chunks = [];
  for (let i = 0; i < ids.length; i += 30) chunks.push(ids.slice(i, i + 30));
  const parts = new Map();
  const qs = [
    ...chunks.map((chunk) => query(collection(db, "stories"), where("uid", "in", chunk), where("aud", "==", "all"))),
    query(collection(db, "stories"), where("uid", "==", S.uid)),
    query(collection(db, "stories"), where("allow", "array-contains", S.uid)),
  ];
  qs.forEach((qq, ci) => {
    storyUnsubs.push(onSnapshot(qq, (snap) => {
      parts.set(ci, snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) })));
      const byId = new Map(); [...parts.values()].flat().forEach((s) => byId.set(s.id, s));
      const allIds = new Set(storyContacts());
      const all = [...byId.values()].filter((s) => ms(s.expiresAt) > Date.now() && allIds.has(s.uid));
      S.stories = new Map();
      all.sort((a, b) => ms(a.createdAt) - ms(b.createdAt)).forEach((s) => {
        if (!S.stories.has(s.uid)) S.stories.set(s.uid, []);
        S.stories.get(s.uid).push(s);
      });
      renderChatList();
      cleanupOwnStories(all);
    }, () => {}));
  });
}
const seenStories = () => new Set(LS.get("nexa-story-seen", []));
function renderStoryRow(hide) {
  const row = $("#storyRow");
  if (hide || !S.started) { row.innerHTML = ""; row.hidden = true; return; }
  const seen = seenStories();
  const mine = S.stories.get(S.uid) || [];
  const others = [...S.stories.entries()].filter(([u, l]) => u !== S.uid && l.length && !isBlocked(u))
    .sort((a, b) => {
      const ua = a[1].some((s) => !seen.has(s.id)), ub = b[1].some((s) => !seen.has(s.id));
      return ub - ua || ms(b[1].at(-1).createdAt) - ms(a[1].at(-1).createdAt);
    });
  row.hidden = false;
  row.innerHTML = `
    <button class="story" data-story="${mine.length ? S.uid : "new"}">
      <span class="story-ring ${mine.length ? "seen" : "add"}">${avatarHtml(S.me?.photo, S.me?.name, "m")}${mine.length ? "" : `<span class="story-plus">${ic("add")}</span>`}</span>
      <span class="story-name">${mine.length ? "Du" : "Teilen"}</span>
    </button>
    ${others.map(([u, l]) => {
      const usr = S.users.get(u);
      const unseen = l.some((s) => !seen.has(s.id));
      return `<button class="story" data-story="${esc(u)}"><span class="story-ring ${unseen ? "" : "seen"}">${avatarHtml(usr?.photo, usr?.name, "m")}</span><span class="story-name">${esc((usr?.name || "…").split(" ")[0])}</span></button>`;
    }).join("")}`;
}
async function cleanupOwnStories(all) {
  const old = all.filter((s) => s.uid === S.uid && ms(s.expiresAt) < Date.now());
  for (const s of old) await deleteDoc(doc(db, "stories", s.id)).catch(() => {});
}

function openStoryComposer() {
  let bg = 0, photo = null, video = null, videoUrl = null, aud = "all", sticker = "";
  const auds = storyAudiences();
  const render = () => {
    const keep = { t: $("#spText")?.value || "", q: $("#spQ")?.value || "", o1: $("#spO1")?.value || "Ja", o2: $("#spO2")?.value || "Nein" };
    openSheet(`
      <h2>Moment teilen</h2>
      <p class="muted" style="margin-top:0">Verschwindet nach 24 Stunden. Eine Kopie bleibt im Archiv auf diesem Gerät.</p>
      <div class="story-preview" id="spPrev" style="${photo ? `background-image:url('${photo}')` : video ? "background:#000" : `background:${STORY_BGS[bg]}`}">
        ${video ? `<video src="${videoUrl}" muted autoplay loop playsinline class="sp-video"></video>` : ""}
        <textarea id="spText" maxlength="200" placeholder="${photo || video ? "Beschreibung (optional)" : "Was gibt's Neues?"}">${esc(keep.t)}</textarea>
      </div>
      ${photo || video ? "" : `<div class="story-colors">${STORY_BGS.map((g, i) => `<button data-bg="${i}" class="${i === bg ? "on" : ""}" style="background:${g}"></button>`).join("")}</div>`}
      <div class="inline-row" style="margin-top:12px;flex-wrap:wrap">
        <label class="btn-ghost" style="cursor:pointer">${ic("image")} Foto<input type="file" id="spPhoto" accept="image/*" hidden></label>
        <label class="btn-ghost" style="cursor:pointer">${ic("videocam")} Video<input type="file" id="spVideo" accept="video/*" hidden></label>
        ${photo || video ? `<button class="btn-ghost" id="spNoPhoto">${ic("close")} Ohne</button>` : ""}
      </div>
      <div class="label">Sticker</div>
      <div class="chip-row" id="spSt">${[["", "Keiner"], ["ask", "❓ Frage"], ["poll", "📊 Umfrage"]].map(([k, l]) => `<button class="chip ${sticker === k ? "on" : ""}" data-st="${k}">${l}</button>`).join("")}</div>
      ${sticker ? `<input id="spQ" class="input" maxlength="80" placeholder="${sticker === "ask" ? "Deine Frage, z. B. Was soll ich heute kochen?" : "Umfrage-Frage"}" value="${esc(keep.q)}">` : ""}
      ${sticker === "poll" ? `<div class="inline-row"><input id="spO1" class="input" maxlength="24" value="${esc(keep.o1)}"><input id="spO2" class="input" maxlength="24" value="${esc(keep.o2)}"></div>` : ""}
      <div class="label">Wer darf es sehen?</div>
      <div class="chip-row" id="spAud">${auds.map((a) => `<button class="chip ${aud === a.k ? "on" : ""}" data-aud="${esc(a.k)}">${esc(a.l)}</button>`).join("")}</div>
      <div id="spErr"></div>
      <button id="spGo" class="btn-primary">${ic("sparkle")} Teilen</button>`);
    $("#sheetBody").querySelectorAll("[data-bg]").forEach((b) => (b.onclick = () => { bg = Number(b.dataset.bg); render(); }));
    $("#spSt").onclick = (e) => { const b = e.target.closest("[data-st]"); if (b) { sticker = b.dataset.st; render(); } };
    $("#spAud").onclick = (e) => {
      const b = e.target.closest("[data-aud]"); if (!b) return;
      if (b.dataset.aud === "close" && !closeFriends().length) { openCloseFriends(); return; }
      aud = b.dataset.aud; render();
    };
    $("#spPhoto").onchange = async (e) => { const f = e.target.files[0]; if (!f) return; photo = await compressImage(f, 1080, 850000); video = null; render(); };
    $("#spVideo").onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      toast("Video wird vorbereitet (max. 30 Sekunden) …");
      try { video = await processVideo(f, { start: 0, end: 30, filter: "none" }, (p) => setProgress(p)); } catch { video = f; }
      setProgress(null);
      if (video.size > 6 * 1048576) { toast("Das Video ist zu groß (max. 6 MB nach dem Verkleinern).", true); video = null; return; }
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      videoUrl = URL.createObjectURL(video); photo = null; render();
    };
    $("#spNoPhoto")?.addEventListener("click", () => { photo = null; video = null; render(); });
    $("#spGo").onclick = async () => {
      const text = $("#spText").value.trim();
      if (!text && !photo && !video) { $("#spErr").innerHTML = '<div class="error">Schreib etwas oder wähle ein Foto oder Video.</div>'; return; }
      const q = $("#spQ")?.value.trim() || "";
      if (sticker && !q) { $("#spErr").innerHTML = '<div class="error">Bitte gib die Frage für den Sticker ein.</div>'; return; }
      const a = auds.find((x) => x.k === aud) || auds[0];
      const btn = $("#spGo"); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>';
      try {
        const ref = doc(collection(db, "stories"));
        let chunks = 0;
        if (video) {
          const count = Math.ceil(video.size / CHUNK);
          for (let i = 0; i < count; i++) { await setDoc(doc(db, "stories", ref.id, "chunks", String(i).padStart(3, "0")), { uid: S.uid, d: await blobToBase64(video.slice(i * CHUNK, (i + 1) * CHUNK)), o: S.uid }); setProgress((i + 1) / count); }
          setProgress(null); chunks = count;
        }
        const extra = sticker === "poll" ? { poll: { q, o: [$("#spO1").value.trim() || "Ja", $("#spO2").value.trim() || "Nein"] }, answers: {} } : sticker === "ask" ? { ask: { q } } : {};
        await setDoc(ref, {
          uid: S.uid, kind: video ? "video" : photo ? "image" : "text", text, bg, image: photo || null, chunks, mime: video?.type || null,
          aud: a.allow ? "list" : "all", ...(a.allow ? { allow: a.allow.slice(0, 900) } : {}), views: {}, reacts: {}, ...extra,
          createdAt: serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + 24 * 3600e3),
        });
        archiveStory({ id: ref.id, at: Date.now(), kind: video ? "video" : photo ? "image" : "text", text, bg, image: photo, blob: video || null, mime: video?.type, ...extra });
        if (videoUrl) URL.revokeObjectURL(videoUrl);
        closeSheet(); toast(a.allow ? `Moment geteilt mit ${a.l.replace(/^\S+\s/, "")} ✨` : "Moment geteilt ✨");
      } catch (e) { setProgress(null); btn.disabled = false; btn.innerHTML = `${ic("sparkle")} Teilen`; $("#spErr").innerHTML = `<div class="error">${esc(String(e?.code || "").includes("permission") ? "Bitte die neuen Firestore-Regeln veröffentlichen." : errText(e))}</div>`; }
    };
  };
  render();
}

const SV = { uid: null, list: [], i: 0, timer: null, start: 0, paused: false, dur: 6000 };
function openStoryViewer(uid) {
  const list = S.stories.get(uid) || [];
  if (!list.length) { if (uid === S.uid) openStoryComposer(); return; }
  const seen = seenStories();
  Object.assign(SV, { uid, list, i: Math.max(0, list.findIndex((s) => !seen.has(s.id))) });
  $("#storyViewer").hidden = false;
  showStory();
}
function showStory() {
  clearInterval(SV.timer);
  const s = SV.list[SV.i];
  if (!s) { closeStoryViewer(); return; }
  const u = S.users.get(SV.uid) || (SV.uid === S.uid ? S.me : null);
  const mine = SV.uid === S.uid;
  LS.set("nexa-story-seen", [...seenStories(), s.id].slice(-500));
  if (!mine && !s.views?.[S.uid]) updateDoc(doc(db, "stories", s.id), { [`views.${S.uid}`]: serverTimestamp() }).catch(() => {});
  $("#storyBars").innerHTML = SV.list.map((_, i) => `<i><b style="width:${i < SV.i ? 100 : 0}%"></b></i>`).join("");
  $("#storyHead").innerHTML = `${avatarHtml(u?.photo, u?.name, "s")}<span><b>${esc(mine ? "Dein Moment" : u?.name || "…")}</b><span>${chatTime(toDate(s.createdAt))}${sameDay(toDate(s.createdAt) || new Date(), new Date()) ? "" : " " + hhmm(toDate(s.createdAt) || new Date())}</span></span>`;
  const stage = $("#storyStage");
  stage.style.background = s.kind === "image" ? "#000" : STORY_BGS[s.bg] || STORY_BGS[0];
  SV.dur = 6000;
  stage.innerHTML = (s.kind === "image"
    ? `<img src="${safeImg(s.image)}" alt="">${s.text ? `<div class="story-caption">${esc(s.text)}</div>` : ""}`
    : s.kind === "video" ? `<video id="svVid" playsinline autoplay ${mine ? "muted" : ""}></video><div class="spinner" id="svSpin"></div>${s.text ? `<div class="story-caption">${esc(s.text)}</div>` : ""}`
    : `<div class="story-text">${esc(s.text)}</div>`) + `<div class="st-extras">${storyExtrasHtml(s, mine)}</div>${s.aud === "list" && mine ? `<span class="st-aud">🔒 ${(s.allow || []).length} Personen</span>` : ""}`;
  if (s.kind === "video") {
    SV.dur = 15000;
    loadStoryVideo(s).then((url) => { const v = $("#svVid"); if (!v || SV.list[SV.i] !== s) return; v.src = url; $("#svSpin")?.remove(); v.onloadedmetadata = () => { if (isFinite(v.duration)) SV.dur = Math.min(31000, v.duration * 1000 + 300); }; }).catch(() => { $("#svSpin")?.remove(); });
  }
  stage.querySelector(".st-extras").onclick = async (e) => {
    const pv = e.target.closest("[data-spv]");
    if (pv && !mine) { await updateDoc(doc(db, "stories", s.id), { [`answers.${S.uid}`]: Number(pv.dataset.spv) }).catch((er) => toast(String(er?.code || "").includes("permission") ? "Bitte die neuen Firestore-Regeln veröffentlichen." : errText(er), true)); s.answers = { ...(s.answers || {}), [S.uid]: Number(pv.dataset.spv) }; stage.querySelector(".st-extras").innerHTML = storyExtrasHtml(s, mine); }
    if (e.target.closest("#stAskGo")) {
      const t = $("#stAskIn").value.trim(); if (!t) return;
      try { const cid = await openDirectChat(SV.uid); await writeMessage(cid, { type: "text", text: `❓ Antwort auf deine Frage „${s.ask.q}“:\n${t}` }, t.slice(0, 100), null, { withReply: false }); toast("Antwort gesendet"); $("#stAskIn").value = ""; } catch (er) { toast(errText(er), true); }
    }
  };
  stage.querySelector("#stAskIn")?.addEventListener("focus", () => (SV.paused = true));
  stage.querySelector("#stAskIn")?.addEventListener("blur", () => (SV.paused = false));
  const views = Object.keys(s.views || {}).length;
  const reacts = Object.values(s.reacts || {}).filter(Boolean);
  $("#storyFoot").innerHTML = mine
    ? `<button class="story-views" id="storyViews">${ic("eye")} ${views} ${views === 1 ? "Ansicht" : "Ansichten"}${reacts.length ? ` · ${[...new Set(reacts)].slice(0, 4).join("")} ${reacts.length}` : ""}</button><button class="btn-ghost" id="storyArch" style="color:#fff">${ic("history")}</button><button class="btn-ghost" id="storyDel" style="color:#fff">${ic("trash")} Löschen</button>`
    : `<div class="st-reacts">${STORY_REACTS.map((e) => `<button data-sr="${e}" class="${s.reacts?.[S.uid] === e ? "on" : ""}">${e}</button>`).join("")}</div><input id="storyReply" class="story-reply" placeholder="Antworten …" maxlength="300"><button class="send-btn" id="storySend">${ic("send")}</button>`;
  $("#storyArch")?.addEventListener("click", () => { closeStoryViewer(); openStoryArchive(); });
  $("#storyViews")?.addEventListener("click", () => {
    SV.paused = true;
    const ids = [...new Set([...Object.keys(s.views || {}), ...Object.keys(s.reacts || {}), ...Object.keys(s.answers || {})])];
    openSheet(`<h2>${ic("eye")} Gesehen von</h2><div class="menu-list">${ids.map((u) => `<div class="who-row">${avatarHtml(S.users.get(u)?.photo, nameOf(u), "s")}<span style="flex:1">${esc(nameOf(u))}</span><span>${s.reacts?.[u] || ""}${s.poll && s.answers?.[u] !== undefined ? ` · ${esc(s.poll.o[s.answers[u]] || "")}` : ""}</span></div>`).join("") || '<p class="muted">Noch niemand.</p>'}</div>`);
    const obs = new MutationObserver(() => { if ($("#sheet").hidden) { obs.disconnect(); SV.paused = false; } });
    obs.observe($("#sheet"), { attributes: true, attributeFilter: ["hidden"] });
  });
  $("#storyFoot").querySelector(".st-reacts")?.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-sr]"); if (!b) return;
    const same = s.reacts?.[S.uid] === b.dataset.sr;
    s.reacts = { ...(s.reacts || {}), [S.uid]: same ? null : b.dataset.sr };
    $("#storyFoot").querySelectorAll("[data-sr]").forEach((x) => x.classList.toggle("on", !same && x === b));
    if (!same) { const f = document.createElement("div"); f.className = "st-burst"; f.textContent = b.dataset.sr; $("#storyStage").appendChild(f); setTimeout(() => f.remove(), 1200); }
    updateDoc(doc(db, "stories", s.id), { [`reacts.${S.uid}`]: same ? null : b.dataset.sr }).catch((er) => toast(String(er?.code || "").includes("permission") ? "Bitte die neuen Firestore-Regeln veröffentlichen." : errText(er), true));
  });
  $("#storyDel")?.addEventListener("click", async () => { await deleteDoc(doc(db, "stories", s.id)).catch(() => {}); toast("Moment gelöscht"); closeStoryViewer(); });
  const reply = $("#storyReply");
  if (reply) {
    reply.addEventListener("focus", () => (SV.paused = true));
    reply.addEventListener("blur", () => (SV.paused = false));
    const send = async () => {
      const t = reply.value.trim(); if (!t) return;
      try {
        const cid = await openDirectChat(SV.uid);
        await writeMessage(cid, { type: "text", text: `↩ Antwort auf deinen Moment „${(s.text || "Foto").slice(0, 40)}“:\n${t}` }, t.slice(0, 100), null, { withReply: false });
        toast("Antwort gesendet"); closeStoryViewer();
      } catch (e) { toast(errText(e), true); }
    };
    $("#storySend").onclick = send;
    reply.addEventListener("keydown", (e) => { if (e.key === "Enter") send(); });
  }
  SV.start = Date.now(); let elapsed = 0, last = Date.now();
  SV.timer = setInterval(() => {
    const now = Date.now();
    if (!SV.paused) elapsed += now - last;
    last = now;
    const sv = $("#svVid"); if (sv) { if (SV.paused && !sv.paused) sv.pause(); else if (!SV.paused && sv.paused && sv.src) sv.play().catch(() => {}); }
    const bar = $("#storyBars").children[SV.i]?.firstElementChild;
    if (bar) bar.style.width = Math.min(100, (elapsed / SV.dur) * 100) + "%";
    if (elapsed >= SV.dur) nextStory();
  }, 50);
}
function nextStory() { SV.i++; if (SV.i >= SV.list.length) closeStoryViewer(); else showStory(); }
function prevStory() { SV.i = Math.max(0, SV.i - 1); showStory(); }
function closeStoryViewer() { clearInterval(SV.timer); $("#storyViewer").hidden = true; $("#storyStage").innerHTML = ""; renderChatList(); }
function bindStoryViewer() {
  $("#storyClose").onclick = closeStoryViewer;
  $("#storyNext").onclick = nextStory;
  $("#storyPrev").onclick = prevStory;
  const hold = (on) => () => { SV.paused = on; };
  ["pointerdown"].forEach((ev) => $("#storyStage").addEventListener(ev, hold(true)));
  ["pointerup", "pointerleave"].forEach((ev) => $("#storyStage").addEventListener(ev, hold(false)));
  document.addEventListener("keydown", (e) => {
    if ($("#storyViewer").hidden) return;
    if (e.key === "ArrowRight") nextStory();
    if (e.key === "ArrowLeft") prevStory();
    if (e.key === "Escape") closeStoryViewer();
  });
}

/* ============================ Nexa 6.0 ============================ */
const fmtSize = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round((b || 0) / 1024)) + " KB");
const fileExt = (n) => (String(n || "").split(".").pop() || "").slice(0, 4).toUpperCase() || "DATEI";
const inviteLink = () => `${location.origin}${location.pathname}?add=${encodeURIComponent(S.me?.publicId || "")}`;
const loadedScripts = {};
function loadScript(src) {
  if (!loadedScripts[src]) loadedScripts[src] = new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = src; s.async = true; s.onload = res; s.onerror = () => { delete loadedScripts[src]; rej(new Error("Bibliothek konnte nicht geladen werden (Internet?)")); };
    document.head.appendChild(s);
  });
  return loadedScripts[src];
}

/* ---------- Dateien ---------- */
async function sendFile(file) {
  if (!S.activeId) return;
  if (file.size > MAX_FILE_MB * 1048576) { toast(`Datei ist zu groß (max. ${MAX_FILE_MB} MB).`, true); return; }
  const cid = S.activeId;
  const ref = doc(collection(db, "chats", cid, "messages"));
  setProgress(0);
  try {
    const count = await uploadChunks(cid, ref.id, file);
    S.stickBottom = true;
    await writeMessage(cid, { type: "file", name: file.name.slice(0, 120), size: file.size, mime: file.type || "application/octet-stream", chunks: count }, "📎 " + file.name.slice(0, 80), ref);
  } catch (e) { sendFailed(e); }
  finally { setProgress(null); }
}
async function saveFileMessage(m) {
  toast("Datei wird geladen …");
  try {
    const url = await loadMedia(S.activeId, m.id, m.mime || "application/octet-stream");
    await saveBlobUrl(url, m.name || "Datei", m.mime);
  } catch (e) { toast("Datei konnte nicht geladen werden", true); }
}
/** Speichert eine Datei: im Browser als Download, in der Android-App im Ordner „Downloads“. */
async function saveBlobUrl(url, name, mime = "application/octet-stream") {
  if (NATIVE?.saveFile) {
    const b64 = await blobToBase64(await (await fetch(url)).blob());
    const ok = NATIVE.saveFile(name, mime, b64);
    toast(ok ? `Gespeichert in „Downloads“: ${name}` : "Speichern fehlgeschlagen", !ok);
    return;
  }
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
}

/* ---------- Standort ---------- */
function sendLocation() {
  if (!navigator.geolocation) { toast("Standort wird hier nicht unterstützt.", true); return; }
  const cid = S.activeId;
  toast("Standort wird ermittelt …");
  navigator.geolocation.getCurrentPosition(async (pos) => {
    const { latitude: lat, longitude: lng, accuracy } = pos.coords;
    S.stickBottom = true;
    try { await writeMessage(cid, { type: "location", lat: +lat.toFixed(6), lng: +lng.toFixed(6), acc: Math.round(accuracy || 0) }, "📍 Standort"); }
    catch (e) { sendFailed(e); }
  }, (err) => toast(err.code === 1 ? "Standortzugriff verweigert – bitte erlauben." : "Standort konnte nicht ermittelt werden.", true),
  { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
}
function locationHtml(m) {
  const z = 16, n = 2 ** z;
  const xf = ((m.lng + 180) / 360) * n;
  const lr = (m.lat * Math.PI) / 180;
  const yf = ((1 - Math.log(Math.tan(lr) + 1 / Math.cos(lr)) / Math.PI) / 2) * n;
  const x = Math.floor(xf), y = Math.floor(yf);
  const px = (xf - x) * 256, py = (yf - y) * 256;
  const url = `https://www.openstreetmap.org/?mlat=${m.lat}&mlon=${m.lng}#map=17/${m.lat}/${m.lng}`;
  return `<a class="map-card" href="${url}" target="_blank" rel="noopener noreferrer">
    ${dataSaving() ? '<span class="map-tile saver"></span>' : `<span class="map-tile" style="background-image:url('https://tile.openstreetmap.org/${z}/${x}/${y}.png');background-position:${128 - px}px ${100 - py}px"></span>`}
    <span class="map-pin">${ic("place")}</span>
    <span class="map-attr">© OpenStreetMap</span>
    <span class="map-label">${ic("place")} Standort${m.acc ? ` · ±${m.acc} m` : ""}</span>
  </a>`;
}

/* ---------- Angeheftete Nachricht ---------- */
async function pinMessage(m) {
  const c = S.activeChat;
  if (!c) return;
  if (c.type === "group" && !amAdmin(c)) { toast("In Gruppen können nur Admins anheften.", true); return; }
  let pins = chatPins(c);
  const unpin = pins.some((p) => p.id === m.id);
  if (unpin) pins = pins.filter((p) => p.id !== m.id);
  else { pins = [...pins, { id: m.id, text: msgPreview(m).slice(0, 120), senderId: m.senderId, by: S.uid }]; if (pins.length > 3) { pins = pins.slice(-3); toast("Höchstens 3 – die älteste wurde gelöst."); } }
  try {
    await updateDoc(doc(db, "chats", c.id), { pins, pinned: pins[pins.length - 1] || null });
    S.pinIdx = Math.max(0, pins.length - 1);
    if (!(pins.length === 3 && !unpin)) toast(unpin ? "Nicht mehr angeheftet" : `Im Chat angeheftet 📌 (${pins.length}/3)`);
  } catch (e) { toast("Fehler: " + errText(e), true); }
}
function unpinMessage() {
  const c = S.activeChat;
  const pins = chatPins(c);
  if (!pins.length) return;
  if (c.type === "group" && !amAdmin(c)) { toast("In Gruppen können nur Admins lösen.", true); return; }
  const cur = pins[Math.min(S.pinIdx ?? pins.length - 1, pins.length - 1)];
  const rest = pins.filter((p) => p.id !== cur.id);
  S.pinIdx = Math.max(0, rest.length - 1);
  updateDoc(doc(db, "chats", c.id), { pins: rest, pinned: rest[rest.length - 1] || null }).catch((e) => toast(errText(e), true));
}
function renderPinBar() {
  const bar = $("#pinBar");
  const pins = chatPins(S.activeChat);
  if (!pins.length) { bar.hidden = true; return; }
  const i = Math.min(S.pinIdx ?? pins.length - 1, pins.length - 1);
  const p = pins[i];
  bar.hidden = false;
  bar.innerHTML = `<span class="pin-ic">${ic("pin")}</span>${pins.length > 1 ? `<span class="pin-dots">${pins.map((_, j) => `<i class="${j === i ? "on" : ""}"></i>`).join("")}</span>` : ""}<span class="pin-txt"><b>Angeheftet${pins.length > 1 ? ` ${i + 1}/${pins.length}` : ""} · ${esc(nameOf(p.senderId))}</b><span>${esc(p.text)}</span></span><button class="icon-btn" data-unpin title="Lösen">${ic("close")}</button>`;
}

/* ---------- Chat exportieren ---------- */
async function exportChat(c) {
  toast("Export wird vorbereitet …");
  try {
    const snap = await getDocs(query(collection(db, "chats", c.id, "messages"), orderBy("createdAt", "asc"), limit(5000)));
    const title = chatDisplay(c).title;
    const lines = [`Nexa – Chat-Export: ${title}`, `Erstellt am ${new Date().toLocaleString("de-DE")}`, ""];
    for (const d of snap.docs) {
      const m = d.data();
      if (m.deleted || (m.expiresAt && ms(m.expiresAt) < Date.now())) continue;
      const t = toDate(m.createdAt) || new Date();
      const when = `${pad(t.getDate())}.${pad(t.getMonth() + 1)}.${t.getFullYear()} ${hhmm(t)}`;
      const who = m.senderId === S.uid ? (S.me?.name || "Ich") : displayName(m.senderId);
      const body = m.type === "text" ? m.text : m.type === "system" ? `(${m.text})` : msgPreview(m) + (m.type === "location" ? ` https://www.openstreetmap.org/?mlat=${m.lat}&mlon=${m.lng}` : "");
      lines.push(`[${when}] ${who}: ${body}`);
    }
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const safe = title.replace(/[^\wäöüÄÖÜß -]/g, "").trim() || "Chat";
    await saveBlobUrl(URL.createObjectURL(blob), `Nexa-Chat-${safe}.txt`, "text/plain");
  } catch (e) { toast("Export fehlgeschlagen: " + errText(e), true); }
}

/* ---------- Nicht stören ---------- */
function dndActive() {
  const p = prefs();
  if (!p.dnd) return false;
  const [fh, fm] = p.dndFrom.split(":").map(Number), [th, tm] = p.dndTo.split(":").map(Number);
  const now = new Date(), cur = now.getHours() * 60 + now.getMinutes();
  const from = fh * 60 + fm, to = th * 60 + tm;
  return from <= to ? cur >= from && cur < to : cur >= from || cur < to;
}
function pickDndTime() {
  const p = prefs();
  openSheet(`
    <h2>Ruhezeit</h2>
    <p class="muted" style="margin-top:0">In dieser Zeit bekommst du keine Hinweise oder Töne für Nachrichten.</p>
    <div class="inline-row"><label style="flex:1"><span class="label" style="margin-top:0">Von</span><input id="dndFrom" class="input" type="time" value="${p.dndFrom}"></label>
    <label style="flex:1"><span class="label" style="margin-top:0">Bis</span><input id="dndTo" class="input" type="time" value="${p.dndTo}"></label></div>
    <button id="dndSave" class="btn-primary">${ic("moon")} Speichern</button>`);
  $("#dndSave").onclick = () => {
    const f = $("#dndFrom").value, t = $("#dndTo").value;
    if (!f || !t) return;
    setPref("dndFrom", f); setPref("dndTo", t);
    closeSheet(); renderSettings(); toast(`Ruhezeit ${f}–${t} Uhr`);
  };
}

/* ---------- QR-Code: zeigen und scannen ---------- */
async function showMyQr() {
  const id = S.me?.publicId;
  openSheet(`<div class="center-col">
    <h2>Mein Nexa-Code</h2>
    <p class="muted" style="margin-top:0">Lass ihn scannen – oder teile den Link.</p>
    <div id="qrBox" class="qr-box"><span class="spinner small"></span></div>
    ${idBadge(id, true)}
    <button class="btn-primary" id="qrShare">${ic("share")} Einladungslink teilen</button>
  </div>`);
  $("#qrShare").onclick = shareId;
  try {
    await loadScript(QR_LIB);
    const qr = window.qrcode(0, "M");
    qr.addData(inviteLink());
    qr.make();
    const n = qr.getModuleCount(), cell = 8, size = n * cell;
    let rects = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) rects += `<rect x="${c * cell}" y="${r * cell}" width="${cell}" height="${cell}" rx="2"/>`;
    if ($("#qrBox")) $("#qrBox").innerHTML = `<svg viewBox="-16 -16 ${size + 32} ${size + 32}" role="img" aria-label="QR-Code für ${esc(id)}"><rect x="-16" y="-16" width="${size + 32}" height="${size + 32}" rx="24" fill="#fff"/><g fill="#0b1020">${rects}</g></svg>`;
  } catch (e) { if ($("#qrBox")) $("#qrBox").innerHTML = `<p class="error">${esc(e.message)}</p>`; }
}
let scanStop = null;
async function startQrScan(onId) {
  const box = $("#scanBox");
  if (!box) return;
  scanStop?.();
  box.innerHTML = `<div class="scan-wrap"><video id="scanVideo" playsinline muted></video><span class="scan-frame"></span><p class="muted small">Halte den Nexa-Code in den Rahmen.</p></div>`;
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }); }
  catch { box.innerHTML = '<p class="error">Kein Kamerazugriff – bitte erlauben oder die ID eintippen.</p>'; return; }
  const video = $("#scanVideo");
  video.srcObject = stream; await video.play().catch(() => {});
  let stopped = false;
  scanStop = () => { stopped = true; stream.getTracks().forEach((t) => t.stop()); scanStop = null; };
  const done = (text) => {
    const m = String(text).match(/[?&]add=([A-Za-z0-9-]{8,9})/) || String(text).match(/\b([A-HJ-NP-Z2-9]{4}-?[A-HJ-NP-Z2-9]{4})\b/i);
    if (!m) return false;
    scanStop?.(); box.innerHTML = ""; navigator.vibrate?.(30);
    onId(normalizeId(m[1]));
    return true;
  };
  const detector = "BarcodeDetector" in window ? new window.BarcodeDetector({ formats: ["qr_code"] }) : null;
  if (!detector) await loadScript(SCAN_LIB).catch(() => {});
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const tick = async () => {
    if (stopped || !$("#scanVideo")) { if (!stopped) scanStop?.(); return; }
    try {
      if (video.readyState >= 2) {
        if (detector) {
          const codes = await detector.detect(video);
          if (codes[0] && done(codes[0].rawValue)) return;
        } else if (window.jsQR) {
          canvas.width = video.videoWidth; canvas.height = video.videoHeight;
          ctx.drawImage(video, 0, 0);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = window.jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
          if (code && done(code.data)) return;
        }
      }
    } catch {}
    setTimeout(tick, 220);
  };
  tick();
}
// Scanner stoppen, wenn das Fenster geschlossen wird
new MutationObserver(() => { if ($("#sheet").hidden) scanStop?.(); }).observe(document.getElementById("sheet"), { attributes: true, attributeFilter: ["hidden"] });

/* ============================ Nexa 7.0 ============================ */
/* ---------- Foto-Editor: zeichnen, Bildunterschrift, einmal ansehen ---------- */
/** Einmal-Foto öffnen: danach wird es auf dem Server gelöscht. */
async function openOncePhoto(id) {
  const m = S.msgs.find((x) => x.id === id);
  if (!m || m.viewed) return;
  const cid = S.activeId;
  openViewer('<div class="spinner"></div>');
  try {
    const snap = await getDocs(collection(db, "chats", cid, "videos", id, "chunks"));
    let parts = snap.docs.sort((a, b) => a.id.localeCompare(b.id)).map((d) => base64ToBytes(d.data().data));
    if (!parts.length) throw new Error("weg");
    if (m.encMedia) parts = [await decryptBytes(cid, parts, typeof m.encMedia === "string" ? m.encMedia : undefined)];
    const url = URL.createObjectURL(new Blob(parts, { type: "image/jpeg" }));
    $("#viewerBody").innerHTML = `<div class="once-view"><img src="${url}" alt="" draggable="false"><p>${ic("once")} Wird nach dem Schließen gelöscht</p></div>`;
    S.viewerCleanup = () => URL.revokeObjectURL(url);
    await updateDoc(doc(db, "chats", cid, "messages", id), { viewed: true });
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
  } catch (e) {
    closeViewer();
    toast(String(e?.code || "").includes("permission") ? "Bitte die neuen Firestore-Regeln veröffentlichen." : "Foto ist nicht mehr verfügbar", true);
  }
}

/* ---------- Videonachricht (rund, bis 60 Sekunden) ---------- */
async function openVideoNote() {
  if (!S.activeId) return;
  if (!window.MediaRecorder) { toast("Videoaufnahmen werden hier nicht unterstützt.", true); return; }
  const cid = S.activeId;
  let facing = "user", stream = null, rec = null, parts = [], start = 0, timer = null, cancelled = false;
  openViewer(`<div class="vn">
    <div class="vn-circle"><video id="vnCam" muted playsinline autoplay></video><svg class="vn-ring" viewBox="0 0 100 100"><circle id="vnProg" cx="50" cy="50" r="48" pathLength="100"/></svg></div>
    <p id="vnTime" class="vn-time">Tippe auf Aufnehmen · max. 60 s</p>
    <div class="vn-btns"><button class="icon-btn" id="vnFlip" title="Kamera wechseln">${ic("flip")}</button><button class="vn-rec" id="vnRec" aria-label="Aufnehmen"></button><span style="width:44px"></span></div>
    <div class="vn-filters">${Object.entries(VIDEO_FILTERS).map(([k, l]) => `<button class="chip ${k === "none" ? "on" : ""}" data-vnf="${k}">${l}</button>`).join("")}</div>
  </div>`);
  let vnFilter = "none", vnRaf = 0;
  document.querySelector(".vn-filters").onclick = (e) => {
    const b = e.target.closest("[data-vnf]"); if (!b || rec) return;
    vnFilter = b.dataset.vnf; $("#vnCam").style.filter = PHOTO_FILTERS[vnFilter]?.[1] || "none";
    document.querySelectorAll("[data-vnf]").forEach((x) => x.classList.toggle("on", x === b));
  };
  const recSource = () => {
    if (vnFilter === "none" || !HTMLCanvasElement.prototype.captureStream) return stream;
    const v = $("#vnCam"), c = document.createElement("canvas"); c.width = 480; c.height = 480;
    const x = c.getContext("2d"), f = PHOTO_FILTERS[vnFilter][1];
    const draw = () => {
      const vw = v.videoWidth || 480, vh = v.videoHeight || 480, sd = Math.min(vw, vh);
      x.save(); if (facing === "user") { x.translate(480, 0); x.scale(-1, 1); }
      x.filter = f; x.drawImage(v, (vw - sd) / 2, (vh - sd) / 2, sd, sd, 0, 0, 480, 480); x.restore();
      vnRaf = requestAnimationFrame(draw);
    };
    draw();
    const out = c.captureStream(30);
    stream.getAudioTracks().forEach((t) => out.addTrack(t));
    return out;
  };
  const cam = async () => {
    stream?.getTracks().forEach((t) => t.stop());
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 480 }, height: { ideal: 480 } }, audio: { echoCancellation: true, noiseSuppression: true } });
    const v = $("#vnCam"); if (v) { v.srcObject = stream; v.classList.toggle("mirror", facing === "user"); }
  };
  try { await cam(); } catch { closeViewer(); toast("Kein Zugriff auf Kamera/Mikrofon – bitte erlauben.", true); return; }
  S.viewerCleanup = () => { cancelled = true; clearInterval(timer); if (rec?.state === "recording") rec.stop(); stream?.getTracks().forEach((t) => t.stop()); };
  $("#vnFlip").onclick = async () => { if (rec) return; facing = facing === "user" ? "environment" : "user"; try { await cam(); } catch {} };
  const stop = () => { if (rec?.state === "recording") rec.stop(); };
  $("#vnRec").onclick = () => {
    if (rec) { stop(); return; }
    const types = ["video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
    const mimeType = types.find((t) => MediaRecorder.isTypeSupported?.(t)) || "";
    const srcStream = recSource();
    try { rec = new MediaRecorder(srcStream, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: 600000, audioBitsPerSecond: 48000 }); }
    catch { rec = new MediaRecorder(srcStream); }
    parts = []; start = Date.now();
    rec.ondataavailable = (e) => { if (e.data?.size) parts.push(e.data); };
    rec.onstop = async () => {
      clearInterval(timer); cancelAnimationFrame(vnRaf);
      if (cancelled) return;
      const dur = (Date.now() - start) / 1000;
      const blob = new Blob(parts, { type: rec.mimeType || mimeType || "video/webm" });
      closeViewer();
      if (dur < 1 || !blob.size) { toast("Zu kurz – halte die Aufnahme etwas länger."); return; }
      const ref = doc(collection(db, "chats", cid, "messages"));
      setProgress(0);
      try {
        const count = await uploadChunks(cid, ref.id, blob);
        S.stickBottom = true;
        await writeMessage(cid, { type: "video", round: true, chunks: count, size: blob.size, mime: blob.type, duration: Math.round(dur) }, "🎥 Videonachricht", ref);
      } catch (e) { sendFailed(e); }
      finally { setProgress(null); }
    };
    rec.start(1000);
    $("#vnRec").classList.add("on");
    timer = setInterval(() => {
      const t = (Date.now() - start) / 1000;
      if ($("#vnTime")) $("#vnTime").textContent = `● ${fmtDur(t)} · Tippen zum Senden`;
      $("#vnProg")?.style.setProperty("stroke-dashoffset", String(100 - Math.min(100, (t / 60) * 100)));
      if (t >= 60) stop();
    }, 200);
  };
}

/* ---------- Kontakt teilen (nur Name + Nexa-ID, keine Telefonnummer) ---------- */
function openContactPicker() {
  const seen = new Set();
  const people = [];
  if (S.me) people.push({ uid: S.uid, name: S.me.name, publicId: S.me.publicId, self: true });
  for (const c of S.chats) {
    if (c.type !== "direct" && c.type) continue;
    const uid = otherMember(c); const u = S.users.get(uid);
    if (!uid || seen.has(uid) || !u || u.deleted) continue;
    seen.add(uid); people.push({ uid, name: u.name, publicId: u.publicId, photo: u.photo });
  }
  openSheet(`<h2>Kontakt teilen</h2>
    <p class="muted" style="margin-top:0">Geteilt werden nur Name und Nexa-ID.</p>
    <div class="menu-list">${people.map((p, i) => `<button data-i="${i}">${avatarHtml(p.photo, p.name, "s")} <span>${esc(p.self ? p.name + " (du)" : displayName(p.uid))}<br><span class="muted small mono">${esc(p.publicId || "")}</span></span></button>`).join("")}</div>`);
  $("#sheetBody").onclick = async (e) => {
    const b = e.target.closest("[data-i]");
    if (!b) return;
    const p = people[Number(b.dataset.i)];
    closeSheet();
    S.stickBottom = true;
    try { await writeMessage(S.activeId, { type: "contact", uid: p.uid, name: String(p.name || "").slice(0, 40), publicId: p.publicId || "" }, "👤 Kontakt: " + p.name); }
    catch (err) { sendFailed(err); }
  };
}

/* ---------- Erinnerungen an Nachrichten (nur auf diesem Gerät) ---------- */
const reminders = () => LS.get("nexa-reminders", []);
function openReminderSheet(m) {
  const now = new Date();
  const at = (h, addDays = 0) => { const d = new Date(now); d.setDate(d.getDate() + addDays); d.setHours(h, 0, 0, 0); return d; };
  const options = [
    ["In 20 Minuten", new Date(Date.now() + 20 * 60e3)],
    ["In 1 Stunde", new Date(Date.now() + 3600e3)],
    ...(now.getHours() < 19 ? [["Heute Abend (20:00)", at(20)]] : []),
    ["Morgen früh (09:00)", at(9, 1)],
    ["In einer Woche", new Date(Date.now() + 7 * 86400e3)],
  ];
  openSheet(`<h2>Erinnere mich</h2><div class="menu-preview">${esc(msgPreview(m))}</div>
    <div class="menu-list">${options.map(([l, d]) => `<button data-when="${d.getTime()}">${ic("alarm")} ${l}<span class="muted small" style="margin-left:auto">${chatTime(d)} ${hhmm(d)}</span></button>`).join("")}</div>`);
  $("#sheetBody").onclick = (e) => {
    const b = e.target.closest("[data-when]");
    if (!b) return;
    const ts = Number(b.dataset.when);
    LS.set("nexa-reminders", [...reminders(), { id: randomSalt().slice(0, 10), chatId: S.activeId, msgId: m.id, text: msgPreview(m).slice(0, 120), from: nameOf(m.senderId), at: ts }]);
    closeSheet();
    toast(`Erinnerung: ${chatTime(new Date(ts))} ${hhmm(new Date(ts))}`);
  };
}
function processReminders() {
  if (!S.uid) return;
  const list = reminders();
  const due = list.filter((r) => r.at <= Date.now());
  if (!due.length) return;
  LS.set("nexa-reminders", list.filter((r) => r.at > Date.now()));
  for (const r of due) {
    toast(`⏰ Erinnerung: ${r.text}`);
    notify({ title: "⏰ Erinnerung", body: `${r.from}: ${r.text}`, tag: "rem-" + r.id, chatId: r.chatId });
    if (prefs().sound && !dndActive()) beep(988, 0.18);
    if (S.activeId === r.chatId) { S.pendingJump = r.msgId; tryPendingJump(); }
  }
}

/* ============================ Nexa 8.0 ============================ */
/* ---------- 1. Mehrere Fotos ---------- */
async function sendAlbum(files) {
  const list = files.slice(0, 10);
  if (files.length > 10) toast("Es werden die ersten 10 Fotos gesendet.");
  for (let i = 0; i < list.length; i++) {
    setProgress((i + 0.5) / list.length);
    await sendImage(list[i]);
  }
  setProgress(null);
  toast(`${list.length} Fotos gesendet`);
}

/* ---------- 2. Große Emojis ---------- */
const EMOJI_ONLY = /^(?:(?:\p{Extended_Pictographic}|\p{Regional_Indicator}{2})(?:️|⃣|\p{Emoji_Modifier}|‍(?:\p{Extended_Pictographic})️?)*\s*){1,3}$/u;
function isEmojiOnly(t) {
  const s = String(t || "").trim();
  return !!s && s.length <= 40 && !/[\p{L}\p{N}]/u.test(s.replace(/\p{Extended_Pictographic}|️|‍|⃣/gu, "")) && EMOJI_ONLY.test(s);
}

/* ---------- 3. Würfel, Münze, Zufallszahl ---------- */
const randomInt = (min, max) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return min + (a[0] % (max - min + 1)); };
const DICE = ["⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
function diceLabel(m) {
  if (m.kind === "coin") return `🪙 Münze: ${m.value === 1 ? "Kopf" : "Zahl"}`;
  if (m.kind === "number") return `🔢 Zufallszahl: ${m.value}`;
  return `🎲 Gewürfelt: ${m.value}`;
}
function diceHtml(m) {
  const fresh = Date.now() - ms(m.createdAt) < 4000;
  const face = m.kind === "coin" ? (m.value === 1 ? "👑" : "🔢") : m.kind === "number" ? String(m.value) : DICE[(m.value || 1) - 1];
  const sub = m.kind === "coin" ? (m.value === 1 ? "Kopf" : "Zahl") : m.kind === "number" ? "Zufallszahl 1–100" : `Gewürfelt: ${m.value}`;
  return `<div class="dice-card ${m.kind || "dice"}${fresh ? " roll" : ""}"><span class="dice-face">${esc(face)}</span><span class="dice-sub">${esc(sub)}</span></div>`;
}
function openDiceSheet() {
  openSheet(`<h2>Zufall</h2><p class="muted" style="margin-top:0">Das Ergebnis sehen alle im Chat.</p>
    <div class="menu-list">
      <button data-dice="dice">🎲 Würfeln (1–6)</button>
      <button data-dice="coin">🪙 Münze werfen</button>
      <button data-dice="number">🔢 Zufallszahl (1–100)</button>
    </div>`);
  $("#sheetBody").onclick = async (e) => {
    const b = e.target.closest("[data-dice]");
    if (!b) return;
    closeSheet();
    const kind = b.dataset.dice;
    const value = kind === "coin" ? randomInt(1, 2) : kind === "number" ? randomInt(1, 100) : randomInt(1, 6);
    const m = { type: "dice", kind, value };
    S.stickBottom = true;
    try { await writeMessage(S.activeId, m, diceLabel(m)); } catch (err) { sendFailed(err); }
  };
}

/* ---------- 4. Vorlesen ---------- */
function speakMessage(m) {
  const syn = window.speechSynthesis;
  if (!syn) return;
  if (syn.speaking) { syn.cancel(); return; }
  const u = new SpeechSynthesisUtterance(String(m.text || "").replace(/https?:\/\/\S+/g, "Link"));
  u.lang = "de-DE";
  const v = syn.getVoices().find((x) => x.lang?.startsWith("de"));
  if (v) u.voice = v;
  u.rate = 1;
  syn.speak(u);
  toast(`🔊 Liest vor … (nochmal „Vorlesen“ stoppt)`);
}

/* ---------- 5. Textbausteine ---------- */
const snippets = () => LS.get("nexa-snippets", []);
function snippetQuery() {
  const v = $("#msgInput").value;
  const m = v.match(/^\/([^\s/]{0,20})$/);
  return m ? m[1].toLowerCase() : null;
}
function updateSnippetBox() {
  const q = snippetQuery();
  if (q === null) return;
  const box = $("#mentionBox");
  const list = snippets().map((s, i) => ({ ...s, i })).filter((s) => s.k.toLowerCase().startsWith(q)).slice(0, 6);
  if (!list.length) {
    if (!snippets().length) { box.innerHTML = `<button data-snippet="-1"><span class="snip-k">/</span><span class="muted">Noch keine Textbausteine – hier anlegen</span></button>`; box.hidden = false; }
    else box.hidden = true;
    return;
  }
  box.innerHTML = list.map((s) => `<button data-snippet="${s.i}"><span class="snip-k">/${esc(s.k)}</span><span class="snip-t">${esc(s.t)}</span></button>`).join("");
  box.hidden = false;
}
function insertSnippet(i) {
  $("#mentionBox").hidden = true;
  if (i < 0) { openSnippets(); return; }
  const s = snippets()[i];
  if (!s) return;
  const input = $("#msgInput");
  input.value = fillPlaceholders(s.t);
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
  input.dispatchEvent(new Event("input"));
}
function openSnippets() {
  const list = snippets();
  openSheet(`<h2>Textbausteine</h2>
    <p class="muted" style="margin-top:0">Tippe im Chat „/“ und das Kürzel – der Text wird eingefügt. Platzhalter: {name}, {ich}, {datum}, {zeit}, {wochentag}. Nur auf diesem Gerät gespeichert.</p>
    <div class="menu-list">${list.map((s, i) => `<button data-del="${i}"><span class="snip-k">/${esc(s.k)}</span><span class="snip-t">${esc(s.t)}</span>${ic("trash")}</button>`).join("") || '<p class="muted center">Noch keine Textbausteine.</p>'}</div>
    <input id="snipK" class="input" maxlength="20" placeholder="Kürzel, z. B. adresse" autocomplete="off">
    <textarea id="snipT" class="input" maxlength="1000" rows="3" placeholder="Text, der eingefügt werden soll"></textarea>
    <button id="snipAdd" class="btn-primary">${ic("add")} Hinzufügen</button>`);
  $("#sheetBody").onclick = (e) => {
    const d = e.target.closest("[data-del]");
    if (!d) return;
    const arr = snippets(); arr.splice(Number(d.dataset.del), 1);
    LS.set("nexa-snippets", arr); openSnippets(); toast("Gelöscht");
  };
  $("#snipAdd").onclick = () => {
    const k = $("#snipK").value.trim().replace(/^\//, "").replace(/\s+/g, "-");
    const t = $("#snipT").value.trim();
    if (!k || !t) { toast("Bitte Kürzel und Text eingeben", true); return; }
    const arr = snippets().filter((s) => s.k.toLowerCase() !== k.toLowerCase());
    arr.push({ k, t });
    LS.set("nexa-snippets", arr.slice(-50));
    openSnippets(); toast(`Gespeichert: /${k}`);
  };
}

/* ---------- 8. Private Notizen zu Kontakten ---------- */
const contactNotes = () => LS.get("nexa-contact-notes", {});

/* ---------- 9. Chat-Statistik ---------- */
async function openChatStats(c) {
  openSheet(`<h2>Statistik</h2><div id="statBox" class="stat-grid"><span class="spinner small"></span></div>`);
  const col = collection(db, "chats", c.id, "messages");
  const count = async (...w) => { try { return (await getCountFromServer(w.length ? query(col, ...w) : col)).data().count; } catch { return null; } };
  try {
    const [total, mine, img, audio, video, file] = await Promise.all([
      count(), count(where("senderId", "==", S.uid)), count(where("type", "==", "image")),
      count(where("type", "==", "audio")), count(where("type", "==", "video")), count(where("type", "==", "file")),
    ]);
    let first = null;
    try { const f = await getDocs(query(col, orderBy("createdAt", "asc"), limit(1))); first = toDate(f.docs[0]?.data().createdAt); } catch {}
    const days = first ? Math.max(1, Math.round((Date.now() - first) / 86400e3)) : 0;
    const n = (v) => (v === null ? "–" : v.toLocaleString("de-DE"));
    const cells = [
      ["Nachrichten", n(total)], ["Von dir", n(mine)],
      ["Von anderen", total !== null && mine !== null ? n(total - mine) : "–"], ["Pro Tag", days && total ? (total / days).toLocaleString("de-DE", { maximumFractionDigits: 1 }) : "–"],
      ["📷 Fotos", n(img)], ["🎤 Sprachnachrichten", n(audio)], ["🎬 Videos", n(video)], ["📎 Dateien", n(file)],
    ];
    if (!$("#statBox")) return;
    $("#statBox").innerHTML = cells.map(([l, v]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join("") +
      (first ? `<p class="muted small stat-since">Erste Nachricht am ${first.toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" })} · seit ${days} ${days === 1 ? "Tag" : "Tagen"}</p>` : "");
  } catch (e) { if ($("#statBox")) $("#statBox").innerHTML = `<p class="error">${esc(errText(e))}</p>`; }
}

/* ---------- 10. Mehrfachauswahl ---------- */
function enterSelect(id) {
  S.select = new Set([id]);
  renderSelectBar(); rerenderMessages();
}
function exitSelect() {
  if (!S.select) return;
  S.select = null;
  document.getElementById("selBar")?.remove();
  rerenderMessages();
}
function toggleSelect(id) {
  if (!S.select) return;
  S.select.has(id) ? S.select.delete(id) : S.select.add(id);
  if (!S.select.size) { exitSelect(); return; }
  document.getElementById("m-" + id)?.classList.toggle("sel", S.select.has(id));
  renderSelectBar();
}
function selectedMsgs() {
  return S.msgs.filter((m) => S.select?.has(m.id)).sort((a, b) => ms(a.createdAt) - ms(b.createdAt));
}
function renderSelectBar() {
  let bar = document.getElementById("selBar");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "selBar"; bar.className = "sel-bar";
    document.querySelector(".chat-head").appendChild(bar);
    bar.addEventListener("click", onSelectBar);
  }
  const list = selectedMsgs();
  const allMine = list.length && list.every((m) => m.senderId === S.uid && !m.deleted);
  bar.innerHTML = `<button class="icon-btn" data-sel="close" title="Abbrechen">${ic("close")}</button>
    <b>${S.select.size} ausgewählt</b>
    <button class="icon-btn" data-sel="copy" title="Kopieren">${ic("copy")}</button>
    <button class="icon-btn" data-sel="star" title="Markieren">${ic("star")}</button>
    <button class="icon-btn" data-sel="delete" title="Löschen">${ic("trash")}</button>`;
  bar.dataset.allMine = allMine ? "1" : "";
}
async function onSelectBar(e) {
  const b = e.target.closest("[data-sel]");
  if (!b) return;
  const act = b.dataset.sel;
  const list = selectedMsgs();
  if (act === "close") return exitSelect();
  if (act === "copy") {
    const group = S.activeChat?.type === "group";
    const text = list.filter((m) => !m.deleted).map((m) => {
      const t = hhmm(toDate(m.createdAt) || new Date());
      return `[${t}] ${m.senderId === S.uid ? (S.me?.name || "Ich") : displayName(m.senderId)}: ${m.type === "text" ? m.text : msgPreview(m)}`;
    }).join("\n");
    navigator.clipboard?.writeText(group || list.length > 1 ? text : (list[0]?.text || text)).then(() => toast(`${list.length} kopiert`));
    exitSelect();
  }
  if (act === "star") {
    const map = starredMap();
    for (const m of list) if (!m.deleted && !map[m.id]) map[m.id] = { chatId: S.activeId, senderId: m.senderId, text: msgPreview(m).slice(0, 200), at: ms(m.createdAt) || Date.now() };
    LS.set("nexa-starred", map);
    toast(`${list.length} markiert ★`);
    exitSelect();
  }
  if (act === "delete") {
    const allMine = list.every((m) => m.senderId === S.uid && !m.deleted);
    openSheet(`<h2>${list.length} ${list.length === 1 ? "Nachricht" : "Nachrichten"} löschen?</h2>
      <div class="menu-list">
        ${allMine ? `<button data-d="all" class="danger">${ic("trash")} Für alle löschen</button>` : ""}
        <button data-d="me" class="danger">${ic("trash")} Für mich löschen</button>
      </div>
      <button class="btn-ghost full" data-close>Abbrechen</button>`);
    $("#sheetBody").onclick = async (ev) => {
      const d = ev.target.closest("[data-d]");
      if (!d) return;
      closeSheet();
      if (d.dataset.d === "all") { for (const m of list) await deleteForAll(m); }
      else LS.set("nexa-hidden", [...hiddenMsgs(), ...list.map((m) => m.id)].slice(-2000));
      toast(`${list.length} gelöscht`);
      exitSelect();
    };
  }
}

/* ============================ Nexa 8.5 ============================ */
/* ---------- 3. Chat sperren ---------- */
S.chatUnlocked = new Set();
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") S.chatUnlocked?.clear(); });
const lockedChats = () => new Set(LS.get("nexa-locked-chats", []));
function toggleChatLock(id) {
  const set = lockedChats();
  if (set.has(id)) { set.delete(id); LS.set("nexa-locked-chats", [...set]); toast("Chat-Sperre aufgehoben"); renderChatList(); return; }
  if (!lockCfg()) { toast("Lege zuerst eine App-Sperre (PIN, Passwort oder Fingerabdruck) fest.", true); openLockSheet(); return; }
  set.add(id); LS.set("nexa-locked-chats", [...set]);
  S.chatUnlocked.add(id);
  toast("🔒 Chat gesperrt – beim Öffnen wird nach PIN oder Fingerabdruck gefragt");
  renderChatList();
}

/* ---------- 17. Vorhören ---------- */
function showVoicePreview(blob, dur, wave) {
  document.getElementById("voicePrev")?.remove();
  const url = URL.createObjectURL(blob);
  const bar = document.createElement("footer");
  bar.id = "voicePrev"; bar.className = "composer voice-prev";
  bar.innerHTML = `<button class="icon-btn" data-vp="del" title="Verwerfen">${ic("trash")}</button>
    <button class="aplay" data-vp="play">${ic("play")}</button>
    <div class="wave">${(wave.length ? wave : Array(40).fill(3)).map((v) => `<i style="height:${Math.max(12, v * 10)}%"></i>`).join("")}</div>
    <span class="adur">${fmtDur(dur)}</span>
    <button class="send-btn" data-vp="send" title="Senden">${ic("send")}</button>`;
  $("#composer").hidden = true;
  $("#composer").after(bar);
  let audio = new Audio(url), curUrl = url, fxBusy = false;
  const orig = { blob, dur };
  const fxRow = document.createElement("div");
  fxRow.className = "voice-fx"; fxRow.id = "voiceFx";
  fxRow.innerHTML = Object.entries(VOICE_FX).map(([k, l]) => `<button class="chip ${k === "none" ? "on" : ""}" data-fx="${k}">${l}</button>`).join("");
  if (window.MediaRecorder && window.OfflineAudioContext) bar.before(fxRow);
  fxRow.onclick = async (e) => {
    const b = e.target.closest("[data-fx]"); if (!b || fxBusy) return;
    fxBusy = true; fxRow.classList.add("busy");
    try {
      let res = { blob: orig.blob, dur: orig.dur };
      if (b.dataset.fx !== "none") { toast("Effekt wird angewendet …"); res = await applyVoiceEffect(orig.blob, b.dataset.fx); }
      audio.pause(); if (curUrl !== url) URL.revokeObjectURL(curUrl);
      blob = res.blob; dur = res.dur; curUrl = res.blob === orig.blob ? url : URL.createObjectURL(res.blob);
      audio = new Audio(curUrl); bindAudio();
      bar.querySelector(".adur").textContent = fmtDur(dur);
      fxRow.querySelectorAll("[data-fx]").forEach((x) => x.classList.toggle("on", x === b));
    } catch (er) { console.warn(er); toast("Effekt nicht möglich", true); }
    finally { fxBusy = false; fxRow.classList.remove("busy"); }
  };
  const bars = bar.querySelectorAll(".wave i");
  const sync = () => {
    bar.querySelector("[data-vp=play]").innerHTML = ic(audio.paused ? "play" : "pause");
    const p = audio.duration && isFinite(audio.duration) ? audio.currentTime / audio.duration : audio.currentTime / dur;
    bars.forEach((b, i) => b.classList.toggle("on", i / bars.length < p));
  };
  const bindAudio = () => ["timeupdate", "play", "pause", "ended"].forEach((ev) => audio.addEventListener(ev, sync));
  bindAudio();
  const close = () => { audio.pause(); URL.revokeObjectURL(url); if (curUrl !== url) URL.revokeObjectURL(curUrl); bar.remove(); fxRow.remove(); $("#composer").hidden = false; };
  bar.onclick = async (e) => {
    const b = e.target.closest("[data-vp]");
    if (!b) return;
    if (b.dataset.vp === "play") audio.paused ? audio.play() : audio.pause();
    if (b.dataset.vp === "del") { close(); toast("Sprachnachricht verworfen"); }
    if (b.dataset.vp === "send") { close(); await sendAudio(blob, dur, wave); }
  };
}

/* ---------- 18. Nächste Sprachnachricht ---------- */
function playNextAudio(id) {
  const visible = S.msgs.filter((m) => !m.deleted && m.type !== "system" && !hiddenMsgs().has(m.id));
  const i = visible.findIndex((m) => m.id === id);
  const next = i >= 0 ? visible[i + 1] : null;
  if (!next || next.type !== "audio") return;
  const node = document.querySelector(`[data-audio="${CSS.escape(next.id)}"]`);
  if (node) setTimeout(() => toggleAudio(node), 350);
}

/* ---------- 19. Sticker ---------- */
const stickers = () => LS.get("nexa-stickers", []);
async function makeSticker(src) {
  const img = await loadImage(src);
  const size = 256, s = Math.min(img.width, img.height);
  const c = document.createElement("canvas"); c.width = c.height = size;
  const x = c.getContext("2d");
  x.beginPath(); x.roundRect ? x.roundRect(0, 0, size, size, 36) : x.rect(0, 0, size, size); x.clip();
  x.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
  const webp = c.toDataURL("image/webp", 0.8);
  return webp.startsWith("data:image/webp") ? webp : c.toDataURL("image/png");
}
function addSticker(data) {
  const list = stickers().filter((d) => d !== data);
  LS.set("nexa-stickers", [data, ...list].slice(0, 40));
}
async function saveStickerFrom(src, isSticker) {
  try { addSticker(isSticker ? src : await makeSticker(src)); toast("✨ Sticker gespeichert – findest du bei den Emojis"); }
  catch { toast("Sticker konnte nicht erstellt werden", true); }
}
function createStickerFromFile() {
  const inp = document.createElement("input");
  inp.type = "file"; inp.accept = "image/*";
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    const url = URL.createObjectURL(f);
    try { addSticker(await makeSticker(url)); renderEmojiPanel("Sticker"); toast("✨ Sticker erstellt"); }
    catch { toast("Sticker konnte nicht erstellt werden", true); }
    finally { URL.revokeObjectURL(url); }
  };
  inp.click();
}
async function sendSticker(data) {
  if (!data || !S.activeId) return;
  S.stickBottom = true;
  toggleEmojiPanel(false);
  try { await writeMessage(S.activeId, { type: "image", image: data, sticker: true }, "✨ Sticker"); } catch (e) { sendFailed(e); }
}

/* ---------- 20. Beliebiges Emoji als Reaktion ---------- */
function openReactionPicker(id) {
  const all = Object.values(EMOJI).join(" ").split(" ").filter(Boolean);
  openSheet(`<h2>Reaktion wählen</h2><div class="emoji-grid react-pick">${all.map((e) => `<button data-pick="${e}">${e}</button>`).join("")}</div>`);
  $("#sheetBody").onclick = (e) => {
    const b = e.target.closest("[data-pick]");
    if (!b) return;
    closeSheet(); toggleReaction(id, b.dataset.pick);
  };
}

/* ---------- 23. Chat-Ordner ---------- */
const folders = () => LS.get("nexa-folders", []);
function openFolderPicker(chatId) {
  const list = folders();
  openSheet(`<h2>Ordner</h2>
    <div class="menu-list">${list.map((f) => `<button data-fo="${esc(f.id)}">${ic(f.chats.includes(chatId) ? "checkBox" : "folder")} ${esc(f.name)}</button>`).join("") || '<p class="muted center">Noch keine Ordner.</p>'}</div>
    <button class="btn-ghost full" id="foNew">${ic("add")} Neuer Ordner</button>`);
  $("#sheetBody").onclick = (e) => {
    const b = e.target.closest("[data-fo]");
    if (!b) return;
    const arr = folders(); const f = arr.find((x) => x.id === b.dataset.fo);
    f.chats = f.chats.includes(chatId) ? f.chats.filter((x) => x !== chatId) : [...f.chats, chatId];
    LS.set("nexa-folders", arr); openFolderPicker(chatId); renderChatList();
  };
  $("#foNew").onclick = async () => {
    const name = await askText({ title: "Neuer Ordner", max: 20, placeholder: "z. B. Familie" });
    if (!name) return;
    LS.set("nexa-folders", [...folders(), { id: randomSalt().slice(0, 8), name, chats: [chatId] }]);
    toast(`In „${name}“ eingeordnet`); renderChatList();
  };
}
function openFolderManager() {
  const list = folders();
  openSheet(`<h2>Chat-Ordner</h2><p class="muted" style="margin-top:0">Ordner erscheinen oben als Reiter. Chats ordnest du über langes Drücken in der Chatliste zu.</p>
    <div class="menu-list">${list.map((f) => `<button data-ren="${esc(f.id)}">${ic("folder")} <span style="flex:1">${esc(f.name)} <span class="muted small">· ${f.chats.length}</span></span><span data-delf="${esc(f.id)}">${ic("trash")}</span></button>`).join("") || '<p class="muted center">Noch keine Ordner.</p>'}</div>
    <button class="btn-primary" id="foAdd">${ic("add")} Ordner anlegen</button>`);
  $("#sheetBody").onclick = async (e) => {
    const del = e.target.closest("[data-delf]");
    if (del) { LS.set("nexa-folders", folders().filter((f) => f.id !== del.dataset.delf)); if (S.filter === "f:" + del.dataset.delf) S.filter = "all"; openFolderManager(); renderChatList(); return; }
    const ren = e.target.closest("[data-ren]");
    if (ren) {
      const arr = folders(); const f = arr.find((x) => x.id === ren.dataset.ren);
      const name = await askText({ title: "Ordner umbenennen", value: f.name, max: 20 });
      if (name) { f.name = name; LS.set("nexa-folders", arr); renderChatList(); }
      openFolderManager();
    }
  };
  $("#foAdd").onclick = async () => {
    const name = await askText({ title: "Neuer Ordner", max: 20, placeholder: "z. B. Arbeit" });
    if (name) LS.set("nexa-folders", [...folders(), { id: randomSalt().slice(0, 8), name, chats: [] }]);
    openFolderManager(); renderChatList();
  };
}

/* ---------- 24. Suche in allen Chats (aus dem Gerätespeicher, kostenlos) ---------- */
let searchSeq = 0, msgCache = { at: 0, docs: [] };
async function searchAllMessages(q) {
  const seq = ++searchSeq;
  await new Promise((r) => setTimeout(r, 250));
  if (seq !== searchSeq) return;
  try {
    if (Date.now() - msgCache.at > 20000) {
      const snap = await getDocsFromCache(collectionGroup(db, "messages"));
      msgCache = { at: Date.now(), docs: snap.docs.map((d) => ({ id: d.id, chatId: d.ref.parent.parent?.id, ...d.data() })) };
    }
    if (seq !== searchSeq) return;
    const needle = q.toLowerCase();
    const chatIds = new Set(S.chats.map((c) => c.id));
    const hits = msgCache.docs
      .filter((m) => m.type === "text" && !m.deleted && chatIds.has(m.chatId) && !lockedChats().has(m.chatId) && String(m.text || "").toLowerCase().includes(needle))
      .sort((a, b) => ms(b.createdAt) - ms(a.createdAt)).slice(0, 30);
    const list = $("#chatList");
    list.querySelector(".msg-hits")?.remove();
    const html = hits.length ? hits.map((m) => {
      const c = S.chats.find((x) => x.id === m.chatId); const d = chatDisplay(c);
      const t = String(m.text); const i = t.toLowerCase().indexOf(needle);
      const snip = (i > 30 ? "…" + t.slice(i - 25) : t).slice(0, 110);
      const marked = esc(snip).replace(new RegExp(esc(q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), (x) => `<mark>${x}</mark>`);
      return `<button class="hit-row" data-hit="${esc(m.id)}" data-hit-chat="${esc(m.chatId)}">${avatarHtml(d.photo, d.title, "s", { group: d.group })}
        <span class="hit-main"><span class="hit-top"><b>${esc(d.title)}</b><span class="muted small">${chatTime(toDate(m.createdAt))}</span></span>
        <span class="hit-text">${m.senderId === S.uid ? "Du: " : ""}${marked}</span></span></button>`;
    }).join("") : "";
    const hasChats = list.querySelector("[data-chat]");
    list.insertAdjacentHTML("beforeend", `<div class="msg-hits">${hits.length ? `<div class="hits-title">Nachrichten · ${hits.length}${hits.length === 30 ? "+" : ""}</div>${html}` : hasChats ? "" : `<p class="muted center" style="padding:30px">Nichts gefunden.</p>`}</div>`);
  } catch { /* Gerätespeicher nicht verfügbar */ }
}

/* ---------- 25. Hintergrund pro Chat ---------- */
const chatWps = () => LS.get("nexa-chat-wp", {});
function applyChatWallpaper(id) {
  const box = $("#messages");
  const bc = id ? LS.get("nexa-bubble", {})[id] : "";
  if (bc) { box.style.setProperty("--primary", bc); box.style.setProperty("--bubble", bc); } else { box.style.removeProperty("--primary"); box.style.removeProperty("--bubble"); }
  const w = id ? chatWps()[id] : null;
  box.removeAttribute("data-wp");
  box.style.backgroundImage = ""; box.style.backgroundSize = ""; box.style.backgroundPosition = "";
  if (!w) return;
  if (w.startsWith("data:image/")) {
    box.dataset.wp = "photo";
    box.style.backgroundImage = `linear-gradient(rgba(0,0,0,.28), rgba(0,0,0,.28)), url("${w}")`;
    box.style.backgroundSize = "cover"; box.style.backgroundPosition = "center";
  } else box.dataset.wp = w;
}
function openChatWallpaper(id) {
  const cur = chatWps()[id] || "";
  const opts = { "": "Wie in den Einstellungen", none: "Keiner", ...Object.fromEntries(Object.entries(WALLPAPERS).filter(([k]) => k !== "none")) };
  openSheet(`<h2>Hintergrund für diesen Chat</h2>
    <div class="menu-list">${Object.entries(opts).map(([k, l]) => `<button data-wp="${k}">${ic(cur === k ? "checkBox" : "image")} ${esc(l)}</button>`).join("")}
      <button data-wp="photo">${ic(cur.startsWith("data:") ? "checkBox" : "camera")} Eigenes Foto …</button></div>`);
  $("#sheetBody").onclick = (e) => {
    const b = e.target.closest("[data-wp]");
    if (!b) return;
    const set = (v) => { const map = chatWps(); if (v) map[id] = v; else delete map[id]; try { LS.set("nexa-chat-wp", map); } catch { toast("Speicher voll – Bild zu groß", true); } applyChatWallpaper(S.activeId); };
    if (b.dataset.wp !== "photo") { set(b.dataset.wp); closeSheet(); return; }
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*";
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      const url = URL.createObjectURL(f);
      try {
        const img = await loadImage(url);
        const r = Math.min(1, 1000 / Math.max(img.width, img.height));
        const c = document.createElement("canvas"); c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        set(c.toDataURL("image/jpeg", 0.7)); closeSheet(); toast("Hintergrund gesetzt");
      } catch { toast("Bild konnte nicht geladen werden", true); }
      finally { URL.revokeObjectURL(url); }
    };
    inp.click();
  };
}

/* ---------- 28. Status mit Ablaufzeit ---------- */
function statusOf(u) {
  if (!u?.status) return "";
  if (u.statusUntil && Number(u.statusUntil) < Date.now()) return "";
  return u.status;
}
function statusLeft(u) {
  if (!u?.statusUntil) return "ohne Ablauf";
  const d = new Date(Number(u.statusUntil));
  return `bis ${chatTime(d) === "Heute" || /^\d\d:\d\d$/.test(chatTime(d)) ? "" : chatTime(d) + " "}${hhmm(d)}`;
}
function openStatusSheet() {
  const me = S.me || {};
  const quick = ["💼 Bei der Arbeit", "🏃 Beim Sport", "🎧 Hör gerade Musik", "🚗 Unterwegs", "😴 Schlafe", "🏖️ Im Urlaub", "📚 Lerne gerade"];
  openSheet(`<h2>Status</h2><p class="muted" style="margin-top:0">Deine Kontakte sehen ihn im Chat. Er verschwindet automatisch.</p>
    <input id="stText" class="input" maxlength="60" placeholder="Was machst du gerade?" value="${esc(statusOf(me))}">
    <div class="chip-row">${quick.map((q) => `<button class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join("")}</div>
    <span class="label">Wie lange?</span>
    <div class="chip-row" id="stDur">${[["1h", "1 Stunde"], ["4h", "4 Stunden"], ["today", "Heute"], ["week", "1 Woche"], ["", "Ohne Ablauf"]].map(([k, l], i) => `<button class="chip ${i === 1 ? "on" : ""}" data-d="${k}">${l}</button>`).join("")}</div>
    <button id="stSave" class="btn-primary">${ic("statusIc")} Status setzen</button>
    ${statusOf(me) ? `<button id="stClear" class="btn-ghost full">Status entfernen</button>` : ""}`);
  let dur = "4h";
  $("#sheetBody").addEventListener("click", (e) => {
    const q = e.target.closest("[data-q]"); if (q) $("#stText").value = q.dataset.q;
    const d = e.target.closest("[data-d]");
    if (d) { dur = d.dataset.d; document.querySelectorAll("#stDur .chip").forEach((x) => x.classList.toggle("on", x === d)); }
  });
  $("#stSave").onclick = async () => {
    const text = $("#stText").value.trim();
    if (!text) { toast("Bitte einen Status eingeben", true); return; }
    const now = new Date();
    const end = dur === "1h" ? Date.now() + 3600e3 : dur === "4h" ? Date.now() + 4 * 3600e3 : dur === "week" ? Date.now() + 7 * 86400e3
      : dur === "today" ? new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59).getTime() : 0;
    try { await saveProfile({ status: text, statusUntil: end || null }); closeSheet(); toast("Status gesetzt"); }
    catch (e) { toast(errText(e), true); }
  };
  if ($("#stClear")) $("#stClear").onclick = async () => { await saveProfile({ status: null, statusUntil: null }).catch(() => {}); closeSheet(); toast("Status entfernt"); };
}

/* ---------- 29. Sicherung & Wiederherstellung ---------- */
const BACKUP_SKIP = new Set(["nexa-lock", "nexa-uid"]);
function openBackupSheet() {
  openSheet(`<h2>Sicherung</h2>
    <p class="muted" style="margin-top:0">Sichert alles, was nur auf diesem Gerät liegt: Einstellungen, Notizen, Textbausteine, Sticker, Ordner, Markierungen, Spitznamen, Entwürfe und Hintergründe. Deine Chats selbst liegen sicher in der Cloud. Die App-Sperre wird aus Sicherheitsgründen nicht mitgesichert.</p>
    <button id="bkSave" class="btn-primary">${ic("download")} Sicherung erstellen</button>
    <button id="bkLoad" class="btn-ghost full">${ic("upload")} Sicherung einspielen</button>`);
  $("#bkSave").onclick = async () => {
    const data = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.startsWith("nexa-") && !BACKUP_SKIP.has(k)) data[k] = localStorage.getItem(k);
    }
    const blob = new Blob([JSON.stringify({ app: "Nexa", version: VERSION, at: new Date().toISOString(), data }, null, 1)], { type: "application/json" });
    const d = new Date();
    await saveBlobUrl(URL.createObjectURL(blob), `Nexa-Sicherung-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`, "application/json");
    closeSheet();
  };
  $("#bkLoad").onclick = () => {
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = "application/json,.json";
    inp.onchange = async () => {
      try {
        const j = JSON.parse(await inp.files[0].text());
        if (j.app !== "Nexa" || typeof j.data !== "object") throw new Error();
        const keys = Object.keys(j.data).filter((k) => k.startsWith("nexa-") && !BACKUP_SKIP.has(k));
        if (!confirm(`${keys.length} Einträge aus der Sicherung vom ${new Date(j.at).toLocaleString("de-DE")} einspielen? Vorhandene Einstellungen werden ersetzt.`)) return;
        keys.forEach((k) => localStorage.setItem(k, String(j.data[k])));
        toast("Sicherung eingespielt – Nexa startet neu …");
        setTimeout(() => location.reload(), 900);
      } catch { toast("Das ist keine gültige Nexa-Sicherung.", true); }
    };
    inp.click();
  };
}

/* ============================ Nexa 9.0 ============================ */
/* ---------- 6. Bearbeitungsverlauf ---------- */
function openEditHistory(id) {
  const m = S.msgs.find((x) => x.id === id);
  if (!m) return;
  const versions = [...(m.history || [])].sort((a, b) => a.at - b.at);
  openSheet(`<h2>${ic("history")} Bearbeitungsverlauf</h2>
    <div class="edit-list">${versions.map((v, i) => `<div class="edit-ver"><span class="muted small">Version ${i + 1} · ${chatTime(new Date(v.at))} ${hhmm(new Date(v.at))}</span><p>${esc(v.t)}</p></div>`).join("")}
    <div class="edit-ver now"><span class="muted small">Aktuell</span><p>${esc(m.text || "")}</p></div></div>`);
}

/* ---------- 7. Einladungslink, Beitritt, Freigabe ---------- */
async function refreshInvite(c, code, approval = !!c.approval) {
  await setDoc(doc(db, "invites", code), { chatId: c.id, name: (c.name || "Gruppe").slice(0, 40), approval: !!approval, by: S.uid, createdAt: serverTimestamp() });
}
async function shareGroupInvite(c) {
  try {
    let code = c.inviteCode;
    if (!code) {
      code = randomSalt().replace(/[^A-Za-z0-9]/g, "").slice(0, 12) || String(Date.now());
      await refreshInvite(c, code);
      await updateDoc(doc(db, "chats", c.id), { inviteCode: code });
    }
    const link = `${location.origin}${location.pathname}?join=${code}`;
    openSheet(`<div class="center-col"><h2>Einladungslink</h2>
      <p class="muted" style="margin-top:0">Wer den Link hat, kann ${c.approval ? "eine Beitrittsanfrage stellen" : "der Gruppe direkt beitreten"}.${c.inviteExpires ? `<br><b>${c.inviteExpires > Date.now() ? `Gültig bis ${chatTime(new Date(c.inviteExpires))} ${hhmm(new Date(c.inviteExpires))}` : "Abgelaufen"}</b>` : ""}</p>
      <div class="chip-row" id="invExp" style="justify-content:center">${[[0, "Unbegrenzt"], [3600e3, "1 Std"], [86400e3, "24 Std"], [7 * 86400e3, "7 Tage"]].map(([v, l]) => `<button class="chip" data-exp="${v}">${l}</button>`).join("")}</div>
      <div id="invQr" class="qr-box"><span class="spinner small"></span></div>
      <div class="id-badge mono" style="font-size:12px;word-break:break-all">${esc(link)}</div>
      <button class="btn-primary" id="invShare">${ic("share")} Link teilen</button>
      <button class="btn-ghost full" id="invReset" style="color:var(--danger)">${ic("refresh")} Link zurücksetzen</button></div>`);
    $("#invShare").onclick = () => {
      const text = `Tritt meiner Nexa-Gruppe „${c.name || "Gruppe"}“ bei:\n${link}`;
      if (navigator.share) navigator.share({ text }).catch(() => {}); else navigator.clipboard?.writeText(text).then(() => toast("Link kopiert"));
    };
    $("#invExp").onclick = async (e) => {
      const b = e.target.closest("[data-exp]"); if (!b) return;
      const v = Number(b.dataset.exp), until = v ? Date.now() + v : 0;
      try {
        await updateDoc(doc(db, "chats", c.id), { inviteExpires: until });
        await setDoc(doc(db, "invites", code), { expiresAt: until }, { merge: true });
        c.inviteExpires = until; closeSheet(); toast(until ? `Link gültig bis ${chatTime(new Date(until))} ${hhmm(new Date(until))}` : "Link ist unbegrenzt gültig");
      } catch (er) { toast(errText(er), true); }
    };
    $("#invReset").onclick = async () => {
      await deleteDoc(doc(db, "invites", code)).catch(() => {});
      await updateDoc(doc(db, "chats", c.id), { inviteCode: null }).catch(() => {});
      closeSheet(); toast("Alter Link ist jetzt ungültig");
    };
    try {
      await loadScript(QR_LIB);
      const qr = window.qrcode(0, "M"); qr.addData(link); qr.make();
      const n = qr.getModuleCount(), cell = 8, size = n * cell;
      let rects = "";
      for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) rects += `<rect x="${k * cell}" y="${r * cell}" width="${cell}" height="${cell}" rx="2"/>`;
      if ($("#invQr")) $("#invQr").innerHTML = `<svg viewBox="-16 -16 ${size + 32} ${size + 32}"><rect x="-16" y="-16" width="${size + 32}" height="${size + 32}" rx="24" fill="#fff"/><g fill="#0b1020">${rects}</g></svg>`;
    } catch { if ($("#invQr")) $("#invQr").remove(); }
  } catch (e) { toast(String(e?.code || "").includes("permission") ? "Bitte die neuen Firestore-Regeln veröffentlichen." : errText(e), true); }
}
async function openJoin(code) {
  try {
    const inv = await getDoc(doc(db, "invites", code));
    if (!inv.exists()) { toast("Dieser Einladungslink ist ungültig oder abgelaufen.", true); return; }
    const d = inv.data();
    if (S.chats.some((c) => c.id === d.chatId)) { setTab("chats"); openChat(d.chatId); return; }
    if (d.expiresAt && d.expiresAt < Date.now()) { toast("Dieser Einladungslink ist abgelaufen.", true); return; }
    openSheet(`<div class="center-col">${avatarHtml(null, d.name, "l", { group: true })}
      <h2 style="margin-top:12px">${esc(d.name)}</h2>
      <p class="muted" style="margin-top:0">Du wurdest in diese Gruppe eingeladen.${d.approval ? " Ein Admin muss deinen Beitritt bestätigen." : ""}</p>
      <button class="btn-primary" id="joinGo">${ic("userAdd")} ${d.approval ? "Beitritt anfragen" : "Gruppe beitreten"}</button>
      <button class="btn-ghost full" data-close>Abbrechen</button></div>`);
    $("#joinGo").onclick = async () => {
      try {
        try { await updateDoc(doc(db, "chats", d.chatId), d.approval ? { requests: arrayUnion(S.uid), joinCode: code } : { members: arrayUnion(S.uid), joinCode: code }); }
        catch (er) {
          if (d.approval || !String(er?.code || "").includes("permission")) throw er;
          await updateDoc(doc(db, "chats", d.chatId), { waitlist: arrayUnion(S.uid), joinCode: code });
          closeSheet(); toast("Die Gruppe ist gerade voll – du stehst auf der Warteliste."); return;
        }
        closeSheet();
        if (d.approval) { toast("Anfrage gesendet – ein Admin muss sie bestätigen."); return; }
        toast(`Willkommen in „${d.name}“!`);
        setTimeout(async () => {
          await writeMessage(d.chatId, { type: "system", text: "ist über den Einladungslink beigetreten" }, `${S.me?.name || "Jemand"} ist beigetreten`, null, { withReply: false }).catch(() => {});
          openChatWhenReady(d.chatId);
        }, 800);
      } catch (e) { toast(String(e?.code || "").includes("permission") ? "Beitritt nicht möglich – Link ungültig oder Regeln nicht aktuell." : errText(e), true); }
    };
  } catch (e) { toast(errText(e), true); }
}

/* ---------- 10. Threads ---------- */
function openThread(pid) {
  const cid = S.activeId;
  const parent = S.msgs.find((x) => x.id === pid);
  if (!cid || !parent) return;
  openSheet(`<h2>${ic("thread")} Thread</h2>
    <div class="thread-parent"><b>${esc(nameOf(parent.senderId))}</b><p>${esc(msgPreview(parent))}</p></div>
    <div id="threadList" class="thread-list"><span class="spinner small"></span></div>
    <div class="inline-row thread-input"><input id="threadIn" class="input" maxlength="4000" placeholder="Im Thread antworten …" autocomplete="off"><button id="threadSend" class="square-btn">${ic("send")}</button></div>`);
  const unsub = onSnapshot(query(collection(db, "chats", cid, "messages"), where("threadOf", "==", pid)), (snap) => {
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((m) => !m.deleted).sort((a, b) => ms(a.createdAt) - ms(b.createdAt));
    const el = $("#threadList"); if (!el) return;
    el.innerHTML = list.length ? list.map((m) => `<div class="thread-msg ${m.senderId === S.uid ? "mine" : ""}"><b>${esc(nameOf(m.senderId))}</b><p>${richText(m)}</p><span class="muted small">${hhmm(toDate(m.createdAt) || new Date())}</span></div>`).join("")
      : '<p class="muted center small">Noch keine Antworten – schreib die erste.</p>';
    el.scrollTop = el.scrollHeight;
  }, () => {});
  const obs = new MutationObserver(() => { if ($("#sheet").hidden) { obs.disconnect(); unsub(); } });
  obs.observe($("#sheet"), { attributes: true, attributeFilter: ["hidden"] });
  const send = async () => {
    const t = $("#threadIn").value.trim();
    if (!t) return;
    $("#threadIn").value = "";
    try { await writeMessage(cid, { type: "text", text: t.slice(0, 4000), threadOf: pid }, "💬 " + t.slice(0, 100), null, { withReply: false }); }
    catch (e) { sendFailed(e); }
  };
  $("#threadSend").onclick = send;
  $("#threadIn").addEventListener("keydown", (e) => { if (e.key === "Enter") send(); });
  setTimeout(() => $("#threadIn")?.focus(), 150);
}

/* ---------- 12. Termine + 15. Kalender ---------- */
function openEventCreator(pre = {}) {
  const d = pre.at ? new Date(pre.at) : new Date(Date.now() + 86400e3); if (!pre.at) d.setHours(18, 0, 0, 0);
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  openSheet(`<h2>${ic("event")} Termin</h2>
    <input id="evTitle" class="input" maxlength="80" placeholder="Was? z. B. Grillabend" value="${esc(pre.title || "")}">
    <input id="evAt" class="input" type="datetime-local" value="${local}">
    <input id="evPlace" class="input" maxlength="100" placeholder="Wo? (optional)">
    <div class="chip-row" id="evRep">${Object.entries(EV_REPEAT).map(([k, l]) => `<button class="chip ${k ? "" : "on"}" data-evr="${k}">${l}</button>`).join("")}</div>
    <button id="evGo" class="btn-primary">${ic("send")} Termin senden</button>`);
  setTimeout(() => $("#evTitle")?.focus(), 120);
  let evr = "";
  $("#evRep").onclick = (e) => { const b = e.target.closest("[data-evr]"); if (!b) return; evr = b.dataset.evr; document.querySelectorAll("#evRep .chip").forEach((x) => x.classList.toggle("on", x === b)); };
  $("#evGo").onclick = async () => {
    const title = $("#evTitle").value.trim(), at = new Date($("#evAt").value).getTime(), place = $("#evPlace").value.trim();
    if (!title || !at) { toast("Bitte Titel und Zeit angeben", true); return; }
    closeSheet(); S.stickBottom = true;
    try { await writeMessage(S.activeId, { type: "event", title, at, ...(place ? { place } : {}), ...(evr ? { repeat: evr } : {}), rsvp: {} }, "📅 " + title, null, { withReply: false }); }
    catch (e) { sendFailed(e); }
  };
}
function eventHtml(m) {
  const occ = eventOcc(m);
  const d = new Date(occ || 0), r = m.rsvp || {};
  const cnt = (k) => Object.values(r).filter((v) => rsvpOf(m, v) === k).length;
  const mine = rsvpOf(m, r[S.uid]);
  const past = occ < Date.now();
  return `<div class="event-card">
    <div class="ev-date"><b>${d.getDate()}</b><span>${d.toLocaleDateString("de-DE", { month: "short" })}</span></div>
    <div class="ev-main"><b>${esc(m.title)}</b><span>${d.toLocaleDateString("de-DE", { weekday: "long" })}, ${hhmm(d)} Uhr${m.place ? ` · ${esc(m.place)}` : ""}${m.repeat ? ` · 🔁 ${EV_REPEAT[m.repeat]}` : ""}</span>
      <span class="muted small">✅ ${cnt("yes")} · 🤔 ${cnt("maybe")} · ❌ ${cnt("no")}${past ? " · vorbei" : ""}</span></div>
    ${past ? "" : `<div class="ev-btns">${[["yes", "Dabei"], ["maybe", "Vielleicht"], ["no", "Nicht dabei"]].map(([k, l]) => `<button class="chip ${mine === k ? "on" : ""}" data-rsvp="${k}">${l}</button>`).join("")}</div>`}
    <button class="ev-cal link-btn" data-ics="${esc(m.id)}">${ic("event")} In Kalender übernehmen</button>
  </div>`;
}
async function setRsvp(id, val) {
  const m = S.msgs.find((x) => x.id === id);
  if (!m) return;
  const same = rsvpOf(m, m.rsvp?.[S.uid]) === val;
  const occ = eventOcc(m);
  try {
    await updateDoc(doc(db, "chats", S.activeId, "messages", id), { [`rsvp.${S.uid}`]: same ? null : m.repeat ? `${val}@${occ}` : val });
    if (!same && val === "yes" && occ - 3600e3 > Date.now() && !reminders().some((r) => r.msgId === id && r.at === occ - 3600e3)) {
      LS.set("nexa-reminders", [...reminders(), { id: randomSalt().slice(0, 10), chatId: S.activeId, msgId: id, text: `📅 ${m.title} in 1 Stunde`, from: "Termin", at: occ - 3600e3 }]);
      toast("Zugesagt – ich erinnere dich 1 Stunde vorher ⏰");
    }
  } catch (e) { toast(String(e?.code || "").includes("permission") ? "Bitte die neuen Firestore-Regeln veröffentlichen." : errText(e), true); }
}
function exportIcs(m) {
  const f = (t) => new Date(t).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const escI = (s) => String(s || "").replace(/[\;,]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Nexa//DE", "BEGIN:VEVENT", `UID:${m.id}@nexa`, `DTSTAMP:${f(Date.now())}`,
    `DTSTART:${f(m.at)}`, `DTEND:${f(m.at + 2 * 3600e3)}`, `SUMMARY:${escI(m.title)}`, ...(m.place ? [`LOCATION:${escI(m.place)}`] : []),
    "BEGIN:VALARM", "TRIGGER:-PT1H", "ACTION:DISPLAY", `DESCRIPTION:${escI(m.title)}`, "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  saveBlobUrl(URL.createObjectURL(new Blob([ics], { type: "text/calendar" })), `${(m.title || "Termin").replace(/[^\wäöüÄÖÜß -]/g, "").trim() || "Termin"}.ics`, "text/calendar");
}

/* ---------- 13. Gemeinsame Listen ---------- */
function openTodoCreator() {
  openSheet(`<h2>${ic("todo")} Gemeinsame Liste</h2>
    <input id="tdTitle" class="input" maxlength="60" placeholder="Titel, z. B. Einkaufsliste">
    <textarea id="tdItems" class="input" rows="5" maxlength="2000" placeholder="Ein Punkt pro Zeile&#10;Milch&#10;Brot"></textarea>
    <button id="tdGo" class="btn-primary">${ic("send")} Liste senden</button>`);
  setTimeout(() => $("#tdTitle")?.focus(), 120);
  $("#tdGo").onclick = async () => {
    const title = $("#tdTitle").value.trim() || "Liste";
    const items = $("#tdItems").value.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 50).map((t) => ({ t: t.slice(0, 100), done: false }));
    closeSheet(); S.stickBottom = true;
    try { await writeMessage(S.activeId, { type: "todo", title, items }, "☑️ " + title, null, { withReply: false }); }
    catch (e) { sendFailed(e); }
  };
}
function todoHtml(m) {
  const items = m.items || [];
  const done = items.filter((i) => i.done).length;
  return `<div class="todo-card"><div class="todo-head"><b>${esc(m.title || "Liste")}</b><span class="muted small">${done}/${items.length}</span></div>
    ${items.map((it, i) => `<button class="todo-item ${it.done ? "done" : ""}" data-todo-i="${i}"><span class="todo-box">${it.done ? ic("check") : ""}</span><span>${esc(it.t)}</span>${it.done && it.by ? `<span class="muted small">${esc(nameOf(it.by))}</span>` : ""}</button>`).join("")}
    <button class="todo-add link-btn" data-todo-add>${ic("add")} Punkt hinzufügen</button></div>`;
}
async function changeTodo(id, fn) {
  const ref = doc(db, "chats", S.activeId, "messages", id);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const items = fn([...(snap.data()?.items || [])]);
      tx.update(ref, { items: items.slice(0, 80) });
    });
  } catch (e) { toast(String(e?.code || "").includes("permission") ? "Bitte die neuen Firestore-Regeln veröffentlichen." : errText(e), true); }
}
function toggleTodo(id, i) { changeTodo(id, (items) => { if (items[i]) items[i] = { ...items[i], done: !items[i].done, by: S.uid }; return items; }); }
async function addTodoItem(id) {
  const t = await askText({ title: "Neuer Punkt", max: 100, placeholder: "z. B. Butter" });
  if (t) changeTodo(id, (items) => [...items, { t, done: false }]);
}

/* ---------- 14. Live-Standort ---------- */
function openLocationSheet() {
  openSheet(`<h2>${ic("place")} Standort</h2>
    <div class="menu-list">
      <button data-loc="now">${ic("place")} Aktuellen Standort senden</button>
      <button data-loc="${15 * 60e3}">${ic("place")} Live-Standort · 15 Minuten</button>
      <button data-loc="${3600e3}">${ic("place")} Live-Standort · 1 Stunde</button>
      <button data-loc="${8 * 3600e3}">${ic("place")} Live-Standort · 8 Stunden</button>
    </div>
    <p class="muted small">Der Live-Standort wird aktualisiert, solange Nexa geöffnet ist. Du kannst ihn jederzeit beenden.</p>`);
  $("#sheetBody").onclick = (e) => {
    const b = e.target.closest("[data-loc]");
    if (!b) return;
    closeSheet();
    if (b.dataset.loc === "now") sendLocation(); else startLive(Number(b.dataset.loc));
  };
}
const LIVE = {};
function startLive(duration) {
  if (!navigator.geolocation) { toast("Standort wird hier nicht unterstützt.", true); return; }
  const cid = S.activeId;
  toast("Standort wird ermittelt …");
  navigator.geolocation.getCurrentPosition(async (pos) => {
    const ref = doc(collection(db, "chats", cid, "messages"));
    const until = Date.now() + duration;
    try {
      S.stickBottom = true;
      await writeMessage(cid, { type: "liveloc", lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6), acc: Math.round(pos.coords.accuracy || 0), until, updatedAt: Date.now() }, "📍 Live-Standort", ref, { withReply: false });
      LS.set("nexa-live", [...LS.get("nexa-live", []).filter((x) => x.until > Date.now()), { cid, id: ref.id, until }]);
      watchLive(cid, ref.id, until);
    } catch (e) { sendFailed(e); }
  }, () => toast("Standortzugriff verweigert – bitte erlauben.", true), { enableHighAccuracy: true, timeout: 15000 });
}
function watchLive(cid, id, until) {
  if (LIVE[id]) return;
  let last = 0;
  const w = navigator.geolocation.watchPosition(async (pos) => {
    if (Date.now() > until) { stopLive(id, true); return; }
    if (Date.now() - last < 15000) return;
    last = Date.now();
    await updateDoc(doc(db, "chats", cid, "messages", id), { lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6), acc: Math.round(pos.coords.accuracy || 0), updatedAt: Date.now() }).catch(() => {});
  }, () => {}, { enableHighAccuracy: true, maximumAge: 10000 });
  LIVE[id] = { w, cid, t: setTimeout(() => stopLive(id, true), Math.max(0, until - Date.now())) };
}
async function stopLive(id, auto = false) {
  const l = LIVE[id];
  const entry = LS.get("nexa-live", []).find((x) => x.id === id);
  const cid = l?.cid || entry?.cid || S.activeId;
  if (l) { navigator.geolocation.clearWatch(l.w); clearTimeout(l.t); delete LIVE[id]; }
  LS.set("nexa-live", LS.get("nexa-live", []).filter((x) => x.id !== id));
  if (!auto) { await updateDoc(doc(db, "chats", cid, "messages", id), { until: Date.now() }).catch(() => {}); toast("Live-Standort beendet"); }
}
function resumeLive() {
  for (const x of LS.get("nexa-live", [])) if (x.until > Date.now()) watchLive(x.cid, x.id, x.until);
  LS.set("nexa-live", LS.get("nexa-live", []).filter((x) => x.until > Date.now()));
}
function liveHtml(m, mine) {
  const active = (m.until || 0) > Date.now();
  const left = Math.max(0, Math.round(((m.until || 0) - Date.now()) / 60000));
  const upd = m.updatedAt ? Math.round((Date.now() - m.updatedAt) / 60000) : null;
  return `<div class="live-wrap">${locationHtml(m)}
    <div class="live-bar ${active ? "on" : ""}">${active ? `<span class="live-dot"></span> Live · noch ${left >= 60 ? Math.round(left / 60) + " Std" : left + " Min"}${upd !== null ? ` · aktualisiert ${upd < 1 ? "gerade" : `vor ${upd} Min`}` : ""}` : "Live-Standort beendet"}
    ${active && mine ? `<button class="link-btn" data-livestop="${esc(m.id)}">Beenden</button>` : ""}</div></div>`;
}

/* ---------- 16. Wer hat abgestimmt ---------- */
function openPollVoters(id) {
  const m = S.msgs.find((x) => x.id === id);
  if (!m || m.anon) return;
  const votes = m.votes || {};
  openSheet(`<h2>${esc(m.question)}</h2>${(m.options || []).map((o, i) => {
    const who = Object.entries(votes).filter(([, v]) => Array.isArray(v) && v.includes(i)).map(([u]) => nameOf(u));
    return `<div class="voter-opt"><b>${esc(o)}${m.quiz && i === m.correct ? " ✅" : ""}</b><span class="muted small">${who.length ? who.map(esc).join(", ") : "Niemand"}</span></div>`;
  }).join("")}`);
}

/* ============================ Nexa 10.0 ============================ */
/* ---------- 1. Ende-zu-Ende-Verschlüsselung (Einzelchats, ECDH P-256 + AES-GCM) ---------- */
const E2E = { priv: null, pubJwk: null, keys: new Map(), dec: new Map(), media: new Set(), last: new Map(), retry: new Set() };
function bytesToB64(u8) {
  let s = "";
  for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768));
  return btoa(s);
}
async function e2eInit() {
  if (!crypto?.subtle || !S.uid) return;
  let st = LS.get("nexa-e2e-key", null);
  if (!st || st.uid !== S.uid) {
    const kp = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveKey"]);
    st = { uid: S.uid, priv: await crypto.subtle.exportKey("jwk", kp.privateKey), pub: await crypto.subtle.exportKey("jwk", kp.publicKey) };
    LS.set("nexa-e2e-key", st);
  }
  E2E.priv = await crypto.subtle.importKey("jwk", st.priv, { name: "ECDH", namedCurve: "P-256" }, false, ["deriveKey"]);
  E2E.pubJwk = { kty: "EC", crv: "P-256", x: st.pub.x, y: st.pub.y };
  const cur = S.me?.pubKey;
  if (!cur || cur.x !== st.pub.x || cur.y !== st.pub.y) await updateDoc(doc(db, "users", S.uid), { pubKey: E2E.pubJwk }).catch(() => {});
  if (S.activeChat) { applyDecrypted(S.msgs); rerenderMessages(); }
  renderChatList();
}
async function chatKey(c) {
  if (c?.type === "group") return c.e2e && c.gkid && E2E.priv && prefs().e2e !== false ? unwrapGroupKey(c, c.gkid) : null;
  if (!c || isNotes(c) || !E2E.priv || prefs().e2e === false) return null;
  const pk = S.users.get(otherMember(c))?.pubKey;
  if (!pk?.x || !pk?.y) return null;
  return keyFor(c.id, pk);
}
async function keyFor(cid, pk) {
  const id = cid + ":" + pk.x;
  if (E2E.keys.has(id)) return E2E.keys.get(id);
  const pub = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: pk.x, y: pk.y }, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const key = await crypto.subtle.deriveKey({ name: "ECDH", public: pub }, E2E.priv, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  E2E.keys.set(id, key);
  return key;
}
/** Zum Entschlüsseln: auch wenn Senden-Verschlüsselung ausgeschaltet ist. */
async function readKey(c, kid) {
  if (c?.type === "group") return kid && E2E.priv ? unwrapGroupKey(c, kid) : null;
  if (!c || !E2E.priv) return null;
  const pk = S.users.get(otherMember(c))?.pubKey;
  return pk?.x ? keyFor(c.id, pk) : null;
}
async function encFields(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(obj)));
  return { v: 1, iv: bytesToB64(iv), ct: bytesToB64(new Uint8Array(ct)) };
}
async function decFields(key, enc) {
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: base64ToBytes(enc.iv) }, key, base64ToBytes(enc.ct));
  return JSON.parse(new TextDecoder().decode(pt));
}
async function decryptBytes(cid, parts, kid) {
  const key = await readKey(S.chats.find((x) => x.id === cid), kid);
  if (!key) throw new Error("Schlüssel fehlt");
  const all = new Uint8Array(await new Blob(parts).arrayBuffer());
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.subarray(0, 12) }, key, all.subarray(12)));
}
function applyDecrypted(list) {
  let pending = false;
  for (const m of list) {
    if (!m.enc || m.deleted) continue;
    const v = E2E.dec.get(m.id + ":" + m.enc.iv);
    m.e2e = true;
    if (v) {
      if (v.text !== undefined) m.text = v.text;
      if (v.image) m.image = v.image;
      if (v.reply && m.replyTo) m.replyTo = { ...m.replyTo, text: v.reply };
    } else { pending = true; if (!m.image) m.text = "🔒 Wird entschlüsselt …"; }
  }
  if (pending) decryptPending();
}
let decBusy = false;
async function decryptPending() {
  if (decBusy) return;
  decBusy = true;
  const c = S.activeChat;
  try {
    const isG = c?.type === "group";
    const key = isG ? null : await readKey(c);
    if (!key && !isG) {
      if (!E2E.retry.has(c?.id)) { E2E.retry.add(c?.id); setTimeout(() => { decBusy = false; if (S.activeChat === c) { applyDecrypted(S.msgs); rerenderMessages(); } }, 2500); return; }
    }
    for (const m of S.msgs) {
      if (!m.enc || m.deleted) continue;
      const k = m.id + ":" + m.enc.iv;
      if (E2E.dec.has(k)) continue;
      if (isG) {
        const gk = await readKey(c, m.enc.kid);
        if (!gk) { E2E.dec.set(k, { text: "🔒 Wartet auf den Gruppenschlüssel …" }); (E2E.tmp ||= new Set()).add(k); continue; }
        try { E2E.dec.set(k, await decFields(gk, m.enc)); } catch { E2E.dec.set(k, { text: "🔒 Auf diesem Gerät nicht lesbar" }); }
        continue;
      }
      try { E2E.dec.set(k, key ? await decFields(key, m.enc) : { text: "🔒 Auf diesem Gerät nicht lesbar" }); }
      catch { E2E.dec.set(k, { text: "🔒 Auf diesem Gerät nicht lesbar (anderer Schlüssel)" }); }
    }
  } finally { decBusy = false; }
  if (S.activeChat === c) { applyDecrypted(S.msgs); rerenderMessages(); }
}
function lastText(c) {
  if (!c.lastEnc) return c.lastMessage;
  const k = c.id + ":" + c.lastEnc.iv;
  if (E2E.last.has(k)) return E2E.last.get(k);
  lastTextAsync(c).then(() => renderChatList());
  return "🔒 Nachricht";
}
async function lastTextAsync(c) {
  if (!c.lastEnc) return c.lastMessage;
  const k = c.id + ":" + c.lastEnc.iv;
  if (E2E.last.has(k)) return E2E.last.get(k);
  try { const key = await readKey(c, c.lastEnc.kid); if (!key) return "🔒 Nachricht"; const v = (await decFields(key, c.lastEnc)).p; E2E.last.set(k, v); return v; }
  catch { E2E.last.set(k, "🔒 Nachricht"); return "🔒 Nachricht"; }
}

/* ---------- 2. Sicherheitscode ---------- */
async function safetyNumber(uid) {
  const pk = S.users.get(uid)?.pubKey;
  if (!pk?.x || !E2E.pubJwk) return null;
  const parts = [E2E.pubJwk.x + E2E.pubJwk.y, pk.x + pk.y].sort();
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(parts.join("|"))));
  const groups = [];
  for (let i = 0; i < 12; i++) groups.push(String(((h[i * 2] << 16) | (h[i * 2 + 1] << 8) | h[(i * 2 + 7) % 32]) % 100000).padStart(5, "0"));
  return groups.join(" ");
}
const verifiedMap = () => LS.get("nexa-verified", {});
function verifiedState(uid) {
  const v = verifiedMap()[uid], pk = S.users.get(uid)?.pubKey;
  if (!v || !pk?.x) return "none";
  return v === pk.x ? "ok" : "changed";
}
async function openSafetyCode(uid) {
  const num = await safetyNumber(uid);
  if (!num) { toast("Für diesen Kontakt gibt es noch keinen Schlüssel – er braucht Nexa 10 oder neuer.", true); return; }
  const st = verifiedState(uid);
  openSheet(`<div class="center-col"><h2>${ic("lock")} Ende-zu-Ende-verschlüsselt</h2>
    <p class="muted" style="margin-top:0">Texte, Fotos, Sprachnachrichten, Videos und Dateien mit ${esc(displayName(uid))} kann nur ihr beide lesen – nicht einmal der Server. Vergleicht den Code: Ist er auf beiden Geräten gleich, schreibt ihr wirklich miteinander.</p>
    ${st === "changed" ? '<p class="error">⚠️ Der Code hat sich geändert – vielleicht hat die Person ein neues Gerät. Vergleicht ihn erneut.</p>' : ""}
    <div class="safety-num">${num.split(" ").map((g) => `<span>${g}</span>`).join("")}</div>
    <button class="btn-primary" id="sfOk">${ic("verified")} ${st === "ok" ? "Verifiziert ✓" : "Als verifiziert markieren"}</button>
    ${st !== "none" ? '<button class="btn-ghost full" id="sfReset">Markierung entfernen</button>' : ""}
    <p class="muted small">Nicht verschlüsselt sind Gruppen, Umfragen, Termine, Listen, Standorte und Antworten direkt aus der Android-Benachrichtigung.</p></div>`);
  $("#sfOk").onclick = () => { const m = verifiedMap(); m[uid] = S.users.get(uid).pubKey.x; LS.set("nexa-verified", m); closeSheet(); toast("✅ Kontakt verifiziert"); };
  $("#sfReset")?.addEventListener("click", () => { const m = verifiedMap(); delete m[uid]; LS.set("nexa-verified", m); closeSheet(); });
}

/* ---------- 4. Nachrichtenanfragen ---------- */
const declinedSet = () => new Set(LS.get("nexa-declined", []));
function isRequest(c) {
  return !!c && c.type === "direct" && !!c.req && c.createdBy !== S.uid && !c.accepted?.[S.uid];
}

/* ---------- 5. Profil nur für Kontakte ---------- */
S.privProfiles = new Map();
S.privSubs = new Map();
function watchPrivateProfile(uid) {
  if (S.privSubs.has(uid)) return;
  S.privSubs.set(uid, onSnapshot(doc(db, "profiles", uid), (s) => {
    const data = s.exists() ? s.data() : {};
    S.privProfiles.set(uid, data);
    if (uid === S.uid && S.me) { S.me = { ...S.me, ...data }; $("#meBtn").innerHTML = avatarHtml(S.me.photo, S.me.name, "s"); if (S.tab === "settings") renderSettings(); }
    const u = S.users.get(uid);
    if (u) S.users.set(uid, { ...u, ...data });
    renderChatList();
    if (S.activeChat) renderChatHead();
  }, () => {}));
}
async function saveProfile(fields) {
  if (S.me?.contactsOnly) await setDoc(doc(db, "profiles", S.uid), fields, { merge: true });
  else await updateDoc(doc(db, "users", S.uid), fields);
}
async function toggleContactsOnly() {
  const me = S.me;
  const keys = ["photo", "about", "status", "statusUntil"];
  try {
    if (!me.contactsOnly) {
      const priv = {};
      keys.forEach((k) => { if (me[k] !== undefined && me[k] !== null) priv[k] = me[k]; });
      await setDoc(doc(db, "profiles", S.uid), priv);
      await updateDoc(doc(db, "users", S.uid), { contactsOnly: true, photo: null, about: "", status: null, statusUntil: null });
      toast("Profilbild & Info sehen jetzt nur noch deine Kontakte");
    } else {
      const priv = S.privProfiles.get(S.uid) || {};
      const back = {};
      keys.forEach((k) => { back[k] = priv[k] ?? (k === "about" ? "" : null); });
      await updateDoc(doc(db, "users", S.uid), { contactsOnly: false, ...back });
      await deleteDoc(doc(db, "profiles", S.uid)).catch(() => {});
      toast("Profil ist wieder für alle sichtbar");
    }
  } catch (e) { toast(String(e?.code || "").includes("permission") ? "Bitte die neuen Firestore-Regeln veröffentlichen." : errText(e), true); }
}

/* ---------- 26. Benachrichtigungston pro Chat ---------- */
const TONES = {
  standard: { name: "Standard", n: [[880, 0.12]] },
  bell: { name: "Glocke", n: [[1320, 0.25], [990, 0.3]] },
  pop: { name: "Pop", n: [[600, 0.06], [900, 0.08]] },
  drop: { name: "Tropfen", n: [[1400, 0.05], [700, 0.12]] },
  chime: { name: "Klang", n: [[660, 0.1], [880, 0.1], [1100, 0.16]] },
  silent: { name: "Lautlos", n: [] },
};
const chatTones = () => LS.get("nexa-tones", {});
function playTone(key) {
  const t = TONES[key] || TONES.standard;
  let delay = 0;
  for (const [f, d] of t.n) { setTimeout(() => beep(f, d), delay * 1000); delay += d + 0.03; }
}
function playChatTone(cid) { playTone(chatTones()[cid] || "standard"); if (chatTones()[cid] !== "silent") navigator.vibrate?.([60, 40, 60]); }
function openToneSheet(c) {
  const cur = chatTones()[c.id] || "standard";
  openSheet(`<h2>${ic("music")} Benachrichtigungston</h2>
    <p class="muted" style="margin-top:0">Für „${esc(chatDisplay(c).title)}“. Antippen spielt den Ton ab.</p>
    <div class="menu-list">${Object.entries(TONES).map(([k, t]) => `<button data-tone="${k}">${ic(k === cur ? "checkBox" : "music")} ${t.name}</button>`).join("")}</div>
    ${NATIVE?.pickChatSound ? `<button class="btn-ghost full" id="toneSys">${ic("bell")} Systemton fürs Handy wählen (auch bei geschlossener App)</button>` : ""}`);
  $("#sheetBody").onclick = (e) => {
    const b = e.target.closest("[data-tone]"); if (!b) return;
    const map = chatTones(); if (b.dataset.tone === "standard") delete map[c.id]; else map[c.id] = b.dataset.tone;
    LS.set("nexa-tones", map); syncNative(); playTone(b.dataset.tone); openToneSheet(c);
  };
  $("#toneSys")?.addEventListener("click", () => { try { NATIVE.pickChatSound(c.id, chatDisplay(c).title); } catch {} });
}
window.nexaToneResult = (chatId, name) => toast(name ? `🔔 Ton für diesen Chat: ${name}` : "Ton zurückgesetzt");

/* ---------- 27. Abwesenheitsnotiz ---------- */
function awayActive() {
  const a = prefs().away;
  return !!(a?.on && a.text && (!a.until || a.until > Date.now()));
}
function openAwaySheet() {
  const a = prefs().away || {};
  const until = a.until ? new Date(a.until - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10) : "";
  openSheet(`<h2>${ic("away")} Abwesenheitsnotiz</h2>
    <p class="muted" style="margin-top:0">Wer dir in einem Einzelchat schreibt, bekommt automatisch diese Antwort – höchstens einmal alle 12 Stunden pro Chat.</p>
    <textarea id="awText" class="input" rows="3" maxlength="300" placeholder="z. B. Bin im Urlaub bis 20.12. und melde mich danach.">${esc(a.text || "")}</textarea>
    <label class="label">Automatisch beenden am (optional)</label>
    <input id="awUntil" class="input" type="date" value="${until}">
    <button id="awOn" class="btn-primary">${ic("away")} ${a.on ? "Speichern" : "Einschalten"}</button>
    ${a.on ? '<button id="awOff" class="btn-ghost full">Ausschalten</button>' : ""}`);
  $("#awOn").onclick = () => {
    const text = $("#awText").value.trim();
    if (!text) { toast("Bitte einen Text eingeben", true); return; }
    const d = $("#awUntil").value ? new Date($("#awUntil").value + "T23:59").getTime() : 0;
    setPref("away", { on: true, text, until: d });
    LS.set("nexa-ar", {});
    closeSheet(); renderSettings(); toast("Abwesenheitsnotiz an");
  };
  $("#awOff")?.addEventListener("click", () => { setPref("away", { ...a, on: false }); closeSheet(); renderSettings(); toast("Abwesenheitsnotiz aus"); });
}
async function maybeAutoReply(c) {
  if (!awayActive() || isRequest(c) || !c.lastSenderId || c.lastSenderId === S.uid || isBlocked(c.lastSenderId)) return;
  if (NATIVE?.syncConfig && document.visibilityState === "hidden") return; // übernimmt die Android-App
  const map = LS.get("nexa-ar", {});
  if (Date.now() - (map[c.id] || 0) < 12 * 3600e3) return;
  map[c.id] = Date.now(); LS.set("nexa-ar", map);
  const t = "🤖 " + prefs().away.text;
  try { await writeMessage(c.id, { type: "text", text: t, auto: true }, t, null, { withReply: false }); } catch {}
}

/* ---------- 21. Video verkleinern ---------- */
async function compressVideo(file, onProg) {
  const url = URL.createObjectURL(file);
  const v = document.createElement("video");
  v.src = url; v.playsInline = true; v.preload = "auto";
  try {
    await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = rej; });
    const short = Math.min(v.videoWidth, v.videoHeight), sc = Math.min(1, 720 / short);
    const w = Math.round(v.videoWidth * sc / 2) * 2, h = Math.round(v.videoHeight * sc / 2) * 2;
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    const ctx = cv.getContext("2d");
    const out = cv.captureStream(30);
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      const dest = ac.createMediaStreamDestination();
      ac.createMediaElementSource(v).connect(dest);
      dest.stream.getAudioTracks().forEach((t) => out.addTrack(t));
    } catch {}
    const mime = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find((t) => MediaRecorder.isTypeSupported?.(t)) || "";
    const rec = new MediaRecorder(out, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 1200000, audioBitsPerSecond: 96000 });
    const parts = [];
    rec.ondataavailable = (e) => { if (e.data?.size) parts.push(e.data); };
    const done = new Promise((res) => { rec.onstop = res; });
    let raf;
    const draw = () => { ctx.drawImage(v, 0, 0, w, h); onProg?.(v.duration ? v.currentTime / v.duration : 0); if (!v.ended) raf = requestAnimationFrame(draw); };
    rec.start(1000);
    await v.play();
    draw();
    await new Promise((res) => { v.onended = res; });
    cancelAnimationFrame(raf);
    rec.stop(); await done;
    return new File([new Blob(parts, { type: rec.mimeType || "video/webm" })], (file.name || "video").replace(/\.\w+$/, "") + ".webm", { type: rec.mimeType || "video/webm" });
  } finally { URL.revokeObjectURL(url); }
}

/* ---------- 22. Bildschirm teilen ---------- */
async function toggleScreenShare() {
  const sender = C.pc?.getSenders().find((x) => x.track?.kind === "video");
  if (!sender) return;
  if (C.screen) {
    const cam = C.local?.getVideoTracks()[0];
    C.screen.getTracks().forEach((t) => t.stop()); C.screen = null;
    if (cam) await sender.replaceTrack(cam).catch(() => {});
    $("#localVideo").srcObject = C.local;
    $("#screenBtn").classList.remove("on");
    return;
  }
  try {
    C.screen = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
    const track = C.screen.getVideoTracks()[0];
    await sender.replaceTrack(track);
    $("#localVideo").srcObject = C.screen;
    $("#screenBtn").classList.add("on");
    track.onended = () => { if (C.screen) toggleScreenShare(); };
    toast("Du teilst deinen Bildschirm");
  } catch { C.screen = null; }
}

/* ---------- 11. Gruppenanrufe (bis 4 Personen, direkt verbunden) ---------- */
const G = { cid: null, on: false, video: false, local: null, peers: new Map(), unsubs: [], unsubWatch: null, parts: [] };
const pairId = (a, b) => [a, b].sort().join("_");
function watchGroupCall(cid) {
  G.unsubWatch?.(); G.unsubWatch = null;
  const c = S.chats.find((x) => x.id === cid);
  $("#gcallBar")?.remove();
  if (!c || c.type !== "group") return;
  G.unsubWatch = onSnapshot(doc(db, "groupCalls", cid), (s) => {
    const d = s.exists() ? s.data() : null;
    $("#gcallBar")?.remove();
    const parts = (d?.participants || []).filter(Boolean);
    if (!d?.active || !parts.length || (G.on && G.cid === cid) || S.activeId !== cid) return;
    const bar = document.createElement("button");
    bar.id = "gcallBar"; bar.className = "gcall-bar";
    bar.innerHTML = `${ic("groupCall")} <span><b>Gruppenanruf läuft</b> · ${parts.length} ${parts.length === 1 ? "Person" : "Personen"}</span><span class="gcall-join">${parts.length >= 4 ? "Voll" : "Beitreten"}</span>`;
    bar.onclick = () => { if (parts.length < 4) startGroupCall(c, !!d.video, true); else toast("Der Anruf ist voll (max. 4).", true); };
    $("#pinBar").before(bar);
  }, () => {});
}
async function startGroupCall(c, video, joining = false) {
  if (G.on || C.active) { toast("Es läuft schon ein Anruf.", true); return; }
  try { G.local = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: video ? { facingMode: "user", width: { ideal: 640 } } : false }); }
  catch { toast("Kein Zugriff auf Mikrofon/Kamera.", true); return; }
  Object.assign(G, { cid: c.id, on: true, video, peers: new Map(), unsubs: [], parts: [] });
  renderGroupCallUi(c);
  const ref = doc(db, "groupCalls", c.id);
  try {
    const snap = await getDoc(ref);
    const fresh = !snap.exists() || !snap.data().active || !(snap.data().participants || []).length;
    if (fresh) await setDoc(ref, { active: true, video: !!video, startedBy: S.uid, startedAt: serverTimestamp(), participants: [S.uid] });
    else await updateDoc(ref, { participants: arrayUnion(S.uid) });
    if (fresh && !joining) writeMessage(c.id, { type: "system", text: video ? "hat einen Gruppen-Videoanruf gestartet 📹" : "hat einen Gruppenanruf gestartet 📞" }, "📞 Gruppenanruf", null, { withReply: false }).catch(() => {});
  } catch (e) { leaveGroupCall(); toast(String(e?.code || "").includes("permission") ? "Bitte die neuen Firestore-Regeln veröffentlichen." : errText(e), true); return; }
  G.unsubs.push(onSnapshot(ref, (s) => {
    handleCallExtras(s.data());
    G.talk = s.data()?.talk || {};
    const parts = (s.data()?.participants || []).filter((u) => u !== S.uid);
    G.parts = parts;
    for (const u of parts) if (!G.peers.has(u)) connectPeer(u);
    for (const u of [...G.peers.keys()]) if (!parts.includes(u)) dropPeer(u);
    renderGroupTiles();
  }));
  G.unsubs.push(onSnapshot(collection(db, "groupCalls", c.id, "pairs"), (snap) => {
    snap.docChanges().forEach((ch) => { if (ch.type !== "removed" && ch.doc.id.split("_").includes(S.uid)) onPairDoc(ch.doc.id, ch.doc.data()); });
  }));
}
function connectPeer(u) {
  const p = { pc: new RTCPeerConnection(ICE), gen: 0, remoteSet: false, queue: [], stream: new MediaStream(), unsub: null };
  G.peers.set(u, p);
  G.local.getTracks().forEach((t) => p.pc.addTrack(t, G.local));
  p.pc.ontrack = (e) => { e.streams[0]?.getTracks().forEach((t) => { if (!p.stream.getTracks().includes(t)) p.stream.addTrack(t); }); renderGroupTiles(); };
  const pid = pairId(S.uid, u);
  p.pc.onicecandidate = (e) => { if (e.candidate) addDoc(collection(db, "groupCalls", G.cid, "pairs", pid, "cands"), { from: S.uid, gen: p.gen, c: e.candidate.toJSON() }).catch(() => {}); };
  p.pc.onconnectionstatechange = () => { renderGroupTiles(); if (p.pc.connectionState === "connected") { applyCallSaver(p.pc); if (BLUR.on && BLUR.track) p.pc.getSenders().find((x) => x.track?.kind === "video")?.replaceTrack(BLUR.track).catch(() => {}); } };
  p.unsub = onSnapshot(collection(db, "groupCalls", G.cid, "pairs", pid, "cands"), (snap) => {
    snap.docChanges().forEach((ch) => {
      const d = ch.doc.data();
      if (ch.type !== "added" || d.from === S.uid || d.gen !== p.gen) return;
      if (p.remoteSet) p.pc.addIceCandidate(new RTCIceCandidate(d.c)).catch(() => {}); else p.queue.push(d.c);
    });
  });
  if (S.uid < u) makeOffer(u, p);
}
async function makeOffer(u, p) {
  p.gen = Date.now();
  const offer = await p.pc.createOffer();
  await p.pc.setLocalDescription(offer);
  await setDoc(doc(db, "groupCalls", G.cid, "pairs", pairId(S.uid, u)), { gen: p.gen, from: S.uid, offer: { type: offer.type, sdp: offer.sdp }, answer: null });
}
async function onPairDoc(pid, d) {
  const u = pid.split("_").find((x) => x !== S.uid);
  const p = G.peers.get(u);
  if (!p || !d) return;
  try {
    if (d.from !== S.uid && d.offer && d.gen !== p.gen) {
      if (p.gen) { dropPeer(u); connectPeer(u); return onPairDoc(pid, d); }
      p.gen = d.gen;
      await p.pc.setRemoteDescription(new RTCSessionDescription(d.offer));
      p.remoteSet = true; p.queue.splice(0).forEach((c) => p.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {}));
      const ans = await p.pc.createAnswer();
      await p.pc.setLocalDescription(ans);
      await updateDoc(doc(db, "groupCalls", G.cid, "pairs", pid), { answer: { type: ans.type, sdp: ans.sdp } });
    } else if (d.from === S.uid && d.answer && d.gen === p.gen && !p.remoteSet) {
      await p.pc.setRemoteDescription(new RTCSessionDescription(d.answer));
      p.remoteSet = true; p.queue.splice(0).forEach((c) => p.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {}));
    }
  } catch {}
}
function dropPeer(u) {
  const p = G.peers.get(u);
  if (!p) return;
  p.unsub?.(); try { p.pc.close(); } catch {}
  G.peers.delete(u);
  renderGroupTiles();
}
async function leaveGroupCall() {
  if (!G.cid) return;
  const cid = G.cid;
  G.unsubs.forEach((f) => f()); G.unsubs = [];
  [...G.peers.keys()].forEach(dropPeer);
  G.local?.getTracks().forEach((t) => t.stop());
  if (CC.on) stopCaptions();
  if (BLUR.on) { BLUR.on = false; cancelAnimationFrame(BLUR.raf); BLUR.track?.stop(); BLUR.track = null; }
  try { if (G.hands?.[S.uid]) await updateDoc(doc(db, "groupCalls", cid), { [`hands.${S.uid}`]: false }); } catch {}
  Object.assign(G, { on: false, local: null, cid: null, room: null, hands: {}, talk: {} });
  document.getElementById("gcall")?.remove();
  try {
    const ref = doc(db, "groupCalls", cid);
    await updateDoc(ref, { participants: arrayRemove(S.uid) });
    const s = await getDoc(ref);
    if (!(s.data()?.participants || []).length) await updateDoc(ref, { active: false });
  } catch {}
  if (S.activeId === cid) watchGroupCall(cid);
}
function renderGroupCallUi(c) {
  document.getElementById("gcall")?.remove();
  const el = document.createElement("div");
  el.id = "gcall"; el.className = "gcall";
  el.innerHTML = `<div class="gcall-head"><b>${esc(c.name || "Gruppe")}</b><span id="gcallInfo" class="muted small">Verbinde …</span></div>
    <div id="gcallGrid" class="gcall-grid"></div>
    <div class="call-controls">
      <button class="cbtn" id="gMute">${ic("mic")}</button>
      ${G.video ? `<button class="cbtn" id="gCam">${ic("videocam")}</button>` : ""}
      <button class="cbtn hang" id="gLeave">${ic("hangup")}</button>
    </div>
    <div class="call-extra">
      <button class="cbtn small" id="gHand" title="Hand heben">${ic("hand")}</button>
      <button class="cbtn small" id="gReact" title="Reaktion">${ic("emoji")}</button>
      <button class="cbtn small" id="gCc" title="Untertitel">${ic("cc")}</button>
      ${G.video ? `<button class="cbtn small" id="gBlur" title="Hintergrund unscharf">${ic("blurIc")}</button>` : ""}
      <button class="cbtn small" id="gMore" title="Mehr">${ic("more")}</button>
    </div>`;
  document.body.appendChild(el);
  $("#gLeave").onclick = leaveGroupCall;
  $("#gHand").onclick = () => { const up = !G.hands?.[S.uid]; $("#gHand").classList.toggle("on", up); updateDoc(doc(db, "groupCalls", G.cid), { [`hands.${S.uid}`]: up }).catch(() => {}); if (up) toast("✋ Hand gehoben"); };
  $("#gReact").onclick = openCallReactions;
  $("#gCc").onclick = () => (CC.on ? stopCaptions(true) : startCaptions());
  $("#gBlur")?.addEventListener("click", toggleBlur);
  $("#gMore").onclick = openCallMore;
  $("#gMute").onclick = () => { const t = G.local.getAudioTracks()[0]; t.enabled = !t.enabled; $("#gMute").classList.toggle("on", !t.enabled); $("#gMute").innerHTML = ic(t.enabled ? "mic" : "micOff"); };
  $("#gCam")?.addEventListener("click", () => { const t = G.local.getVideoTracks()[0]; if (!t) return; t.enabled = !t.enabled; $("#gCam").classList.toggle("on", !t.enabled); });
  renderGroupTiles();
}
function renderGroupTiles() {
  const grid = $("#gcallGrid");
  if (!grid) return;
  const tiles = [{ uid: S.uid, stream: G.local, me: true }, ...[...G.peers.entries()].map(([uid, p]) => ({ uid, stream: p.stream, state: p.pc.connectionState }))];
  grid.dataset.n = tiles.length;
  for (const t of tiles) {
    let tile = grid.querySelector(`[data-tile="${CSS.escape(t.uid)}"]`);
    if (!tile) {
      tile = document.createElement("div"); tile.className = "gtile"; tile.dataset.tile = t.uid;
      const u = S.users.get(t.uid);
      tile.innerHTML = `${avatarHtml(u?.photo, u?.name, "l")}<video autoplay playsinline ${t.me ? "muted" : ""}></video><span class="gname">${esc(t.me ? "Du" : nameOf(t.uid))}</span>`;
      grid.appendChild(tile);
    }
    const v = tile.querySelector("video");
    if (v.srcObject !== t.stream) v.srcObject = t.stream;
    tile.classList.toggle("has-video", !!t.stream?.getVideoTracks().some((x) => x.enabled && x.readyState === "live"));
    tile.classList.toggle("me", !!t.me);
    tile.classList.toggle("wait", !t.me && t.state !== "connected");
    tile.classList.toggle("hand-up", !!G.hands?.[t.uid]);
    tile.classList.toggle("talking", Date.now() - (G.talk?.[t.uid] || 0) < 60000 && !!G.talk?.[t.uid]);
  }
  grid.querySelectorAll("[data-tile]").forEach((el) => { if (!tiles.some((t) => t.uid === el.dataset.tile)) el.remove(); });
  const n = G.peers.size;
  if ($("#gcallInfo")) $("#gcallInfo").textContent = n ? `${n + 1} Personen` : "Warte auf andere …";
}
window.addEventListener("pagehide", () => { if (G.on) leaveGroupCall(); });

/* ---------- 30. Widget (Android) ---------- */
let widgetTimer;
function updateWidgetSoon() {
  if (!NATIVE?.updateWidget) return;
  clearTimeout(widgetTimer);
  widgetTimer = setTimeout(() => {
    const locked = lockedChats();
    const list = S.chats.filter((c) => !archivedSet().has(c.id) && !isRequest(c) && !declinedSet().has(c.id))
      .sort((a, b) => ms(b.lastMessageAt) - ms(a.lastMessageAt)).slice(0, 4)
      .map((c) => ({ id: c.id, title: chatDisplay(c).title, text: locked.has(c.id) ? "🔒 Gesperrter Chat" : (lastText(c) || "").slice(0, 80), unread: isUnread(c) }));
    try { NATIVE.updateWidget(JSON.stringify({ unread: S.chats.filter((c) => isUnread(c) && !archivedSet().has(c.id)).length, chats: list })); } catch {}
  }, 1500);
}

/* ============================ Paket A: Schreiben & Lesen ============================ */
/* 36 Code-Hervorhebung (auf bereits maskiertem Text) */
function highlightCode(code) {
  const KW = "function|const|let|var|return|if|else|elif|for|while|class|import|from|export|def|print|true|false|null|None|True|False|async|await|new|try|catch|except|switch|case|break|continue|public|private|static|void|int|string|this|self|in|of|and|or|not";
  return code.replace(new RegExp(`(&quot;(?:(?!&quot;).)*?&quot;|&#39;(?:(?!&#39;).)*?&#39;)|((?<![:\\w])\\/\\/[^\\n]*)|(\\b\\d+(?:\\.\\d+)?\\b)|\\b(${KW})\\b`, "g"),
    (m, str, com, num, kw) => str ? `<span class="tk-s">${str}</span>` : com ? `<span class="tk-c">${com}</span>` : num ? `<span class="tk-n">${num}</span>` : `<span class="tk-k">${kw}</span>`);
}

/* 52 Link-Warnung */
const SHORTENERS = ["bit.ly", "tinyurl.com", "t.co", "goo.gl", "is.gd", "cutt.ly", "ow.ly", "rebrand.ly", "shorturl.at", "rb.gy", "tiny.cc"];
function linkRisk(url) {
  let u;
  try { u = new URL(url); } catch { return "Ungültige Adresse"; }
  const host = u.hostname.toLowerCase();
  if (host.split(".").some((p) => p.startsWith("xn--"))) return "Die Adresse enthält ungewöhnliche Schriftzeichen und kann eine bekannte Seite nachahmen.";
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":")) return "Der Link führt zu einer reinen IP-Adresse statt zu einem Namen.";
  if (u.username || u.password) return "Der Link enthält ein „@“ – die echte Seite steht dahinter, nicht davor.";
  if (SHORTENERS.includes(host)) return "Das ist ein Kurzlink – wohin er wirklich führt, ist nicht zu sehen.";
  if (/\.(zip|mov|top|xyz|click|country|gq|tk|ml|cf)$/.test(host)) return "Diese Endung wird oft für Betrugsseiten genutzt.";
  if (/(paypal|amazon|sparkasse|dhl|apple|microsoft|google|netflix|volksbank|commerzbank|postbank)/.test(host) && !/(^|\.)(paypal|amazon|sparkasse|dhl|apple|microsoft|google|netflix|volksbank|commerzbank|postbank)\.(com|de|net|org)$/.test(host))
    return "Der Name erinnert an eine bekannte Firma, die Adresse gehört aber nicht zu ihr.";
  if (u.protocol === "http:") return "";
  return "";
}
function warnLink(url, why) {
  let host = url; try { host = new URL(url).hostname; } catch {}
  openSheet(`<h2>⚠️ Vorsicht bei diesem Link</h2><p>${esc(why)}</p><div class="id-badge mono" style="word-break:break-all;font-size:12.5px">${esc(host)}</div>
    <p class="muted small">Gib auf fremden Seiten nie Passwörter oder Bankdaten ein, wenn du dir nicht sicher bist.</p>
    <button class="btn-ghost full" data-close>Nicht öffnen</button>
    <button class="btn-ghost full" id="linkGo" style="color:var(--danger)">Trotzdem öffnen</button>`);
  $("#linkGo").onclick = () => { closeSheet(); window.open(url, "_blank", "noopener,noreferrer"); };
}

/* 8 Termine & Adressen, 133 Einmal-Codes */
const WDAYS = ["sonntag", "montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag"];
function parseWhen(t) {
  const now = new Date();
  const time = (h, mi) => ({ h: Math.min(23, Number(h)), mi: Number(mi || 0) });
  let m = t.match(/\b(heute|morgen|übermorgen|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)(?:\s+(?:abend|früh|mittag|nachmittag))?\s+(?:um\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*(?:uhr|h)\b/i);
  if (m) {
    const w = m[1].toLowerCase(); const d = new Date(now);
    if (w === "morgen") d.setDate(d.getDate() + 1);
    else if (w === "übermorgen") d.setDate(d.getDate() + 2);
    else if (w !== "heute") { const target = WDAYS.indexOf(w); let add = (target - d.getDay() + 7) % 7; if (add === 0) add = 7; d.setDate(d.getDate() + add); }
    const tm = time(m[2], m[3]); d.setHours(tm.h, tm.mi, 0, 0);
    return { ts: d.getTime(), text: m[0] };
  }
  m = t.match(/\b(\d{1,2})\.(\d{1,2})\.(\d{2,4})?(?:\s+(?:um\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*(?:uhr|h)?)?/i);
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12 && Number(m[1]) >= 1 && Number(m[1]) <= 31 && (m[4] || m[3] || /\b(am|bis|ab|termin|treffen)\s+$/i.test(t.slice(0, m.index)))) {
    let y = m[3] ? Number(m[3]) : now.getFullYear(); if (y < 100) y += 2000;
    const d = new Date(y, Number(m[2]) - 1, Number(m[1]), m[4] ? Math.min(23, Number(m[4])) : 12, Number(m[5] || 0));
    if (!m[3] && d < now - 86400e3) d.setFullYear(y + 1);
    return { ts: d.getTime(), text: m[0].trim() };
  }
  return null;
}
function smartTitle(t) {
  const raw = String(t).replace(/https?:\/\/\S+/g, "");
  const w = parseWhen(raw);
  const head = w ? raw.slice(0, raw.indexOf(w.text)).replace(/\b(am|um|ab|bis)\s*$/i, "").trim() : "";
  return (head.length >= 3 ? head : raw.split(/[.!?\n]/)[0].trim()).replace(/[,:;-]+$/, "").slice(0, 60) || "Termin";
}
function smartDetect(h, m) {
  const raw = m.text || "";
  const w = parseWhen(raw);
  if (w) {
    const e = esc(w.text);
    const i = h.indexOf(e);
    if (i >= 0 && !/<[^>]*$/.test(h.slice(0, i))) h = h.slice(0, i) + `<span class="smart-date" data-when="${w.ts}" title="Als Termin anlegen">${e} ${ic("event")}</span>` + h.slice(i + e.length);
  }
  h = h.replace(/(^|[\s,(])([A-ZÄÖÜ][\wäöüß.-]*(?:straße|strasse|str\.|weg|platz|allee|gasse|ring|damm|ufer)\s+\d+[a-z]?(?:,?\s*\d{5}\s+[A-ZÄÖÜ][\wäöüß-]+)?)(?![^<]*>)/g,
    (all, pre, addr) => `${pre}<a class="smart-addr" href="https://www.openstreetmap.org/search?query=${encodeURIComponent(addr.replace(/&amp;/g, "&"))}" target="_blank" rel="noopener noreferrer">${ic("place")}${addr}</a>`);
  if (/\b(code|pin|tan|passcode|bestätigung|verifizierung|einmal)/i.test(raw)) {
    h = h.replace(/(^|[\s:])(\d{4,8})(?=$|[\s.,!])(?![^<]*>)/g, (all, pre, code) => `${pre}<span class="otp">${code}<button data-otp="${code}">${ic("copy")} Kopieren</button></span>`);
  }
  return h;
}

/* 9 Teilzitat */
function openPartQuote(m) {
  const parts = String(m.text || "").split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter(Boolean);
  openSheet(`<h2>${ic("reply")} Welchen Teil zitieren?</h2>
    <div class="menu-list">${parts.map((p, i) => `<button data-part="${i}">„${esc(p.slice(0, 160))}“</button>`).join("")}</div>`);
  $("#sheetBody").onclick = (e) => {
    const b = e.target.closest("[data-part]"); if (!b) return;
    closeSheet(); setReply(m, parts[Number(b.dataset.part)].slice(0, 140));
  };
}

/* 97 Wer hat reagiert */
function openReactors(m) {
  const by = {};
  Object.entries(m.reactions || {}).filter(([, e]) => e).forEach(([u, e]) => { (by[e] ||= []).push(u); });
  openSheet(`<h2>Reaktionen</h2>${Object.entries(by).map(([e, us]) => `<div class="voter-opt"><b>${esc(e)} ${us.length}</b><span class="muted small">${us.map((u) => esc(nameOf(u))).join(", ")}</span></div>`).join("")}`);
}

/* 11 Doppeltipp-Reaktion */
function pickDblReact() {
  const opts = ["❤️", "👍", "😂", "🔥", "😮", "🙏", "👏", "🎉", "💯", "😍", "🥰", "✅"];
  openSheet(`<h2>Doppeltippen reagiert mit</h2><div class="emoji-grid react-pick">${opts.map((e) => `<button data-pick="${e}" class="${(prefs().dblReact || "❤️") === e ? "on" : ""}">${e}</button>`).join("")}</div>`);
  $("#sheetBody").onclick = (e) => { const b = e.target.closest("[data-pick]"); if (!b) return; setPref("dblReact", b.dataset.pick); closeSheet(); renderSettings(); };
}

/* 61 Senden rückgängig */
function showUndoSend(cid, id, text) {
  document.getElementById("undoBar")?.remove();
  const bar = document.createElement("div");
  bar.id = "undoBar"; bar.className = "undo-bar";
  bar.innerHTML = `<span>Gesendet</span><button>Rückgängig</button><i></i>`;
  document.body.appendChild(bar);
  const t = setTimeout(() => bar.remove(), 5000);
  bar.querySelector("button").onclick = async () => {
    clearTimeout(t); bar.remove();
    try {
      await deleteDoc(doc(db, "chats", cid, "messages", id));
      await updateDoc(doc(db, "chats", cid), { lastMessage: "↩︎ Nachricht zurückgezogen", lastSenderId: S.uid }).catch(() => {});
      if (S.activeId === cid) { const input = $("#msgInput"); input.value = text; input.dispatchEvent(new Event("input")); input.focus(); }
      toast("Zurückgeholt – du kannst die Nachricht jetzt ändern");
    } catch (e) { toast("Konnte nicht zurückgeholt werden: " + errText(e), true); }
  };
}

/* 62 Formatierungsleiste */
function setupFormatBar(input) {
  const bar = document.createElement("div");
  bar.id = "fmtBar"; bar.className = "fmt-bar"; bar.hidden = true;
  bar.innerHTML = [["*", "<b>F</b>", "Fett"], ["_", "<i>K</i>", "Kursiv"], ["~", "<s>D</s>", "Durchgestrichen"], ["`", "<code>&lt;/&gt;</code>", "Code"], ["||", "▒", "Spoiler"], ["list", "• Liste", "Liste"]]
    .map(([k, l, t]) => `<button data-fmt="${esc(k)}" title="${t}">${l}</button>`).join("");
  $("#composer").before(bar);
  const sync = () => {
    if (document.activeElement !== input) { bar.hidden = true; return; }
    bar.hidden = input.selectionStart === input.selectionEnd;
  };
  document.addEventListener("selectionchange", sync);
  input.addEventListener("blur", () => setTimeout(sync, 150));
  bar.addEventListener("mousedown", (e) => e.preventDefault());
  bar.addEventListener("pointerdown", (e) => e.preventDefault());
  bar.addEventListener("click", (e) => {
    const b = e.target.closest("[data-fmt]"); if (!b) return;
    const k = b.dataset.fmt, a = input.selectionStart, z = input.selectionEnd, v = input.value, sel = v.slice(a, z);
    const out = k === "list" ? sel.split("\n").map((l) => (l.startsWith("• ") ? l : "• " + l)).join("\n") : k + sel + k;
    input.value = v.slice(0, a) + out + v.slice(z);
    input.setSelectionRange(a, a + out.length);
    input.dispatchEvent(new Event("input"));
  });
}

/* 65 Emoji-Vorschläge */
const EMOJI_WORDS = { pizza: "🍕", danke: "🙏", dankeschön: "🙏", liebe: "❤️", herz: "❤️", haha: "😂", lol: "😂", ok: "👌", okay: "👌", super: "👍", toll: "👍", klasse: "👏", geburtstag: "🎂", party: "🎉", glückwunsch: "🎉", kaffee: "☕", bier: "🍺", wein: "🍷", schlafen: "😴", müde: "😴", traurig: "😢", wow: "😮", sonne: "☀️", regen: "🌧️", schnee: "❄️", auto: "🚗", hund: "🐶", katze: "🐱", essen: "🍽️", hunger: "😋", feuer: "🔥", krass: "🔥", geld: "💰", arbeit: "💼", sport: "🏃", fußball: "⚽", musik: "🎵", urlaub: "🏖️", weihnachten: "🎄", geschenk: "🎁", kuss: "😘", cool: "😎", sorry: "🙈", bitte: "🙏", ja: "✅", nein: "❌", hallo: "👋", hi: "👋", tschüss: "👋", gute: "", nacht: "🌙", morgen: "🌅", lachen: "😂", stark: "💪", idee: "💡", frage: "❓", zeit: "⏰", buch: "📚", handy: "📱", film: "🎬", baby: "👶", blume: "🌸" };
function updateEmojiSuggest() {
  if (prefs().emojiSuggest === false) return;
  const box = $("#mentionBox");
  if (!box.hidden && !box.classList.contains("emo-sugg")) return;
  const input = $("#msgInput");
  const before = input.value.slice(0, input.selectionStart ?? input.value.length);
  const w = (before.match(/([A-Za-zÄÖÜäöüß]{2,})$/) || [])[1];
  const emo = w && EMOJI_WORDS[w.toLowerCase()];
  if (!emo) { if (box.classList.contains("emo-sugg")) { box.hidden = true; box.classList.remove("emo-sugg"); } return; }
  box.classList.add("emo-sugg");
  box.innerHTML = `<button data-emo="${emo}"><span style="font-size:22px">${emo}</span><span class="muted small">Emoji einfügen</span></button>`;
  box.hidden = false;
}
function applyEmojiSuggest(emo) {
  const input = $("#msgInput");
  const pos = input.selectionStart ?? input.value.length;
  const ins = (input.value[pos - 1] === " " ? "" : " ") + emo + " ";
  input.value = input.value.slice(0, pos) + ins + input.value.slice(pos);
  input.setSelectionRange(pos + ins.length, pos + ins.length);
  const box = $("#mentionBox"); box.hidden = true; box.classList.remove("emo-sugg");
  input.focus(); input.dispatchEvent(new Event("input"));
}

/* 91 Textersetzung + 92 Korrektur */
const DEFAULT_REPLACE = { mfg: "Mit freundlichen Grüßen", vg: "Viele Grüße", lg: "Liebe Grüße", gn: "Gute Nacht", hdl: "Hab dich lieb", bzw: "bzw.", usw: "usw." };
const TYPO_FIX = { vieleicht: "vielleicht", garnicht: "gar nicht", nähmlich: "nämlich", standart: "Standard", wiso: "wieso", entgültig: "endgültig", rythmus: "Rhythmus", agressiv: "aggressiv", wiederrum: "wiederum", poblem: "Problem", unteranderem: "unter anderem", bischen: "bisschen", tschuldigung: "Entschuldigung", einzigste: "einzige", standartmäßig: "standardmäßig", vorraus: "voraus", wahrscheinlicht: "wahrscheinlich", ziemlig: "ziemlich", eigendlich: "eigentlich", poblemlos: "problemlos" };
const replaceMap = () => LS.get("nexa-replace", DEFAULT_REPLACE);
function autoReplace(input, e) {
  if (prefs().autoReplace === false || !e || e.inputType !== "insertText" || !/^[\s.,!?;:]$/.test(e.data || "")) return;
  const pos = input.selectionStart;
  const before = input.value.slice(0, pos - 1);
  const mw = before.match(/(^|[\s(])([A-Za-zÄÖÜäöüß]+)$/);
  if (!mw) return;
  const word = mw[2], low = word.toLowerCase();
  let rep = replaceMap()[low] ?? (prefs().spell !== false ? TYPO_FIX[low] : null);
  if (!rep) return;
  if (word[0] === word[0].toUpperCase() && word[0] !== word[0].toLowerCase()) rep = rep[0].toUpperCase() + rep.slice(1);
  const start = before.length - word.length;
  input.value = input.value.slice(0, start) + rep + input.value.slice(pos - 1);
  const np = start + rep.length + 1;
  input.setSelectionRange(np, np);
}
function openReplaceSheet() {
  const map = replaceMap(), p = prefs();
  openSheet(`<h2>Textersetzung & Korrektur</h2>
    <button class="set-row" id="rpOn" style="border:0;padding:12px 4px"><span class="stxt"><b>Textersetzung</b><span>Kürzel wird beim Leerzeichen ersetzt</span></span><span class="switch ${p.autoReplace !== false ? "on" : ""}"></span></button>
    <button class="set-row" id="rpSpell" style="border:0;padding:12px 4px"><span class="stxt"><b>Rechtschreibhilfe</b><span>Rote Unterstreichung und häufige Tippfehler automatisch korrigieren</span></span><span class="switch ${p.spell !== false ? "on" : ""}"></span></button>
    <div class="menu-list">${Object.entries(map).map(([k, v]) => `<button data-del="${esc(k)}"><span class="snip-k">${esc(k)}</span><span class="snip-t">${esc(v)}</span>${ic("trash")}</button>`).join("")}</div>
    <div class="inline-row"><input id="rpK" class="input" maxlength="12" placeholder="Kürzel" style="flex:1"><input id="rpV" class="input" maxlength="200" placeholder="wird zu …" style="flex:2"></div>
    <button id="rpAdd" class="btn-primary">${ic("add")} Hinzufügen</button>`);
  $("#rpOn").onclick = () => { setPref("autoReplace", prefs().autoReplace === false); openReplaceSheet(); renderSettings(); };
  $("#rpSpell").onclick = () => { setPref("spell", prefs().spell === false); $("#msgInput").setAttribute("spellcheck", prefs().spell === false ? "false" : "true"); openReplaceSheet(); };
  $("#sheetBody").onclick = (e) => { const d = e.target.closest("[data-del]"); if (!d) return; const m = replaceMap(); delete m[d.dataset.del]; LS.set("nexa-replace", m); openReplaceSheet(); };
  $("#rpAdd").onclick = () => {
    const k = $("#rpK").value.trim().toLowerCase(), v = $("#rpV").value.trim();
    if (!/^[a-zäöüß]+$/.test(k) || !v) { toast("Kürzel nur aus Buchstaben, Text nicht leer", true); return; }
    LS.set("nexa-replace", { ...replaceMap(), [k]: v }); openReplaceSheet();
  };
}

/* 35 Platzhalter in Textbausteinen */
function fillPlaceholders(t) {
  const c = S.activeChat, now = new Date();
  const other = c && c.type !== "group" ? displayName(otherMember(c)) : c?.name || "";
  return t.replace(/\{name\}/gi, other.split(" ")[0] || other).replace(/\{vollername\}/gi, other).replace(/\{ich\}/gi, S.me?.name || "")
    .replace(/\{datum\}/gi, now.toLocaleDateString("de-DE")).replace(/\{zeit\}/gi, hhmm(now)).replace(/\{wochentag\}/gi, now.toLocaleDateString("de-DE", { weekday: "long" }));
}

/* 63 Gehe zu Datum */
function openGoToDate(c) {
  openSheet(`<h2>${ic("event")} Gehe zu Datum</h2><input id="gdDate" class="input" type="date" max="${new Date().toISOString().slice(0, 10)}"><button id="gdGo" class="btn-primary">Springen</button>`);
  $("#gdGo").onclick = async () => {
    const v = $("#gdDate").value; if (!v) return;
    try {
      const from = Timestamp.fromDate(new Date(v + "T00:00"));
      const snap = await getDocs(query(collection(db, "chats", c.id, "messages"), where("createdAt", ">=", from), orderBy("createdAt", "asc"), limit(1)));
      closeSheet();
      if (!snap.docs.length) { toast("Ab diesem Tag gibt es keine Nachrichten."); return; }
      S.pendingJump = snap.docs[0].id; tryPendingJump();
    } catch (e) { toast(errText(e), true); }
  };
}

/* 64 Sprungknopf zu Erwähnungen */
function updateMentionJump() {
  let btn = document.getElementById("mentionJump");
  const mine = (S.msgs || []).filter((m) => !m.deleted && m.senderId !== S.uid && (m.mentions || []).includes(S.uid) && !S.seenMentions?.has(m.id));
  if (!mine.length || !S.activeId) { btn?.remove(); return; }
  if (!btn) {
    btn = document.createElement("button");
    btn.id = "mentionJump"; btn.className = "mention-jump";
    btn.onclick = () => {
      const list = (S.msgs || []).filter((m) => !m.deleted && m.senderId !== S.uid && (m.mentions || []).includes(S.uid) && !S.seenMentions?.has(m.id));
      const m = list[0]; if (!m) return;
      (S.seenMentions ||= new Set()).add(m.id);
      S.pendingJump = m.id; tryPendingJump(); updateMentionJump();
    };
    $("#composer").before(btn);
  }
  btn.innerHTML = `${ic("atIc")}<b>${mine.length}</b>`;
}

/* ============================ Paket B: Übersicht & Organisation ============================ */
const favs = () => new Set(LS.get("nexa-favs", []));
const chatNotes = () => LS.get("nexa-chat-notes", {});
const bookmarks = () => LS.get("nexa-bookmarks", {});
const commonGroups = (uid) => S.chats.filter((c) => c.type === "group" && c.members.includes(uid) && c.members.includes(S.uid));
function allContacts() {
  const seen = new Map();
  for (const c of S.chats) {
    if (c.type === "group") { c.members.forEach((u) => { if (u !== S.uid && !seen.has(u)) seen.set(u, null); }); continue; }
    if (c.type === "direct") { const u = otherMember(c); if (u) seen.set(u, c.id); }
  }
  return [...seen.entries()].map(([uid, chatId]) => ({ uid, chatId, u: S.users.get(uid) })).filter((x) => x.u && !x.u.deleted);
}

/* 73 Kontaktliste mit Favoriten */
function openContacts(q = "") {
  const list = allContacts().filter((x) => !q || displayName(x.uid).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (favs().has(b.uid) - favs().has(a.uid)) || displayName(a.uid).localeCompare(displayName(b.uid), "de"));
  const f = favs();
  const item = (x) => `<button data-cuid="${esc(x.uid)}" class="contact-row">${avatarHtml(x.u.photo, x.u.name, "s")}<span class="cr-main"><b>${esc(displayName(x.uid))}</b><span class="muted small">${esc(statusOf(x.u) || x.u.about || x.u.publicId || "")}</span></span><span data-favt="${esc(x.uid)}" class="fav-star ${f.has(x.uid) ? "on" : ""}">${ic("star")}</span></button>`;
  const favList = list.filter((x) => f.has(x.uid)), rest = list.filter((x) => !f.has(x.uid));
  openSheet(`<h2>${ic("contacts")} Kontakte</h2>
    <input id="ctSearch" class="input" placeholder="Kontakt suchen …" value="${esc(q)}" autocomplete="off">
    ${favList.length ? `<div class="label">★ Favoriten</div><div class="menu-list">${favList.map(item).join("")}</div>` : ""}
    <div class="label">Alle · ${rest.length}</div><div class="menu-list">${rest.map(item).join("") || '<p class="muted small">Keine weiteren Kontakte.</p>'}</div>`);
  const inp = $("#ctSearch");
  inp.addEventListener("input", () => { const v = inp.value; openContacts(v); setTimeout(() => { const i = $("#ctSearch"); i.focus(); i.setSelectionRange(v.length, v.length); }, 0); });
  $("#sheetBody").onclick = async (e) => {
    const st = e.target.closest("[data-favt]");
    if (st) { e.stopPropagation(); const s2 = favs(); s2.has(st.dataset.favt) ? s2.delete(st.dataset.favt) : s2.add(st.dataset.favt); LS.set("nexa-favs", [...s2]); openContacts($("#ctSearch")?.value || ""); renderChatList(); return; }
    const b = e.target.closest("[data-cuid]");
    if (!b) return;
    closeSheet();
    try { const id = await openDirectChat(b.dataset.cuid); setTab("chats"); openChat(id); } catch (er) { toast(errText(er), true); }
  };
}

/* 57 Fokus-Profile */
const focusProfiles = () => LS.get("nexa-focus", []);
function activeFocus() {
  const now = new Date(), cur = now.getHours() * 60 + now.getMinutes(), day = now.getDay();
  return focusProfiles().find((f) => {
    if (f.manual) return true;
    if (!f.from || !f.to || !(f.days || []).includes(day)) return false;
    const [fh, fm] = f.from.split(":").map(Number), [th, tm] = f.to.split(":").map(Number);
    const a = fh * 60 + fm, b = th * 60 + tm;
    return a <= b ? cur >= a && cur < b : cur >= a || cur < b;
  }) || null;
}
function focusAllows(cid) {
  const f = activeFocus();
  if (!f) return true;
  const c = S.chats.find((x) => x.id === cid);
  if (f.chats.includes(cid)) return true;
  if (f.favs && c && c.type !== "group" && favs().has(otherMember(c))) return true;
  return (f.folders || []).some((fid) => folders().find((x) => x.id === fid)?.chats.includes(cid));
}
function openFocusSheet() {
  const list = focusProfiles(), act = activeFocus();
  openSheet(`<h2>${ic("focus")} Fokus-Profile</h2>
    <p class="muted" style="margin-top:0">Ist ein Profil aktiv, bekommst du nur Hinweise aus den gewählten Chats. Erwähnungen kommen immer durch.</p>
    <div class="menu-list">${list.map((f, i) => `<button data-fi="${i}"><span style="flex:1"><b>${esc(f.name)}</b><br><span class="muted small">${f.manual ? "Manuell an" : f.from ? `${f.from}–${f.to} Uhr · ${(f.days || []).map((d) => ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][d]).join(", ")}` : "Manuell"}${act === f ? " · aktiv" : ""}</span></span>
      <span class="switch ${f.manual ? "on" : ""}" data-ftog="${i}"></span></button>`).join("") || '<p class="muted center">Noch keine Profile.</p>'}</div>
    <button id="fcNew" class="btn-primary">${ic("add")} Profil anlegen</button>`);
  $("#sheetBody").onclick = (e) => {
    const t = e.target.closest("[data-ftog]");
    if (t) { const arr = focusProfiles(); const i = Number(t.dataset.ftog); arr.forEach((f, j) => { f.manual = j === i ? !f.manual : false; }); LS.set("nexa-focus", arr); syncNative(); openFocusSheet(); renderSettings(); return; }
    const b = e.target.closest("[data-fi]"); if (b) editFocus(Number(b.dataset.fi));
  };
  $("#fcNew").onclick = () => editFocus(-1);
}
function editFocus(i) {
  const f = i >= 0 ? focusProfiles()[i] : { name: "", chats: [], folders: [], favs: true, days: [1, 2, 3, 4, 5], from: "", to: "" };
  const chats = S.chats.filter((c) => !isNotes(c));
  openSheet(`<h2>${i >= 0 ? "Profil bearbeiten" : "Neues Fokus-Profil"}</h2>
    <input id="fcName" class="input" maxlength="20" placeholder="Name, z. B. Arbeit" value="${esc(f.name)}">
    <label class="check-row"><input type="checkbox" id="fcFavs" ${f.favs ? "checked" : ""}> Favoriten immer durchlassen</label>
    ${folders().length ? `<div class="label">Ordner</div>${folders().map((fo) => `<label class="check-row"><input type="checkbox" data-ffo="${esc(fo.id)}" ${(f.folders || []).includes(fo.id) ? "checked" : ""}> 📁 ${esc(fo.name)}</label>`).join("")}` : ""}
    <div class="label">Chats</div><div class="check-list">${chats.map((c) => `<label class="check-row"><input type="checkbox" data-fch="${esc(c.id)}" ${f.chats.includes(c.id) ? "checked" : ""}> ${esc(chatDisplay(c).title)}</label>`).join("")}</div>
    <div class="label">Automatisch (optional)</div>
    <div class="inline-row"><input id="fcFrom" class="input" type="time" value="${f.from || ""}"><input id="fcTo" class="input" type="time" value="${f.to || ""}"></div>
    <div class="chip-row">${["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"].map((d, j) => `<button class="chip ${(f.days || []).includes(j) ? "on" : ""}" data-fday="${j}">${d}</button>`).join("")}</div>
    <button id="fcSave" class="btn-primary">Speichern</button>
    ${i >= 0 ? '<button id="fcDel" class="btn-ghost full" style="color:var(--danger)">Profil löschen</button>' : ""}`);
  $("#sheetBody").addEventListener("click", (e) => { const d = e.target.closest("[data-fday]"); if (d) d.classList.toggle("on"); });
  $("#fcSave").onclick = () => {
    const nf = { name: $("#fcName").value.trim() || "Fokus", favs: $("#fcFavs").checked, manual: !!f.manual,
      chats: [...document.querySelectorAll("[data-fch]:checked")].map((x) => x.dataset.fch),
      folders: [...document.querySelectorAll("[data-ffo]:checked")].map((x) => x.dataset.ffo),
      from: $("#fcFrom").value, to: $("#fcTo").value, days: [...document.querySelectorAll("[data-fday].on")].map((x) => Number(x.dataset.fday)) };
    const arr = focusProfiles(); if (i >= 0) arr[i] = nf; else arr.push(nf);
    LS.set("nexa-focus", arr); syncNative(); openFocusSheet(); renderSettings();
  };
  $("#fcDel")?.addEventListener("click", () => { const arr = focusProfiles(); arr.splice(i, 1); LS.set("nexa-focus", arr); syncNative(); openFocusSheet(); renderSettings(); });
}

/* 60 Automatisch archivieren */
function autoArchive() {
  const days = Number(prefs().autoArchive || 0);
  if (!days) return;
  const limitTs = Date.now() - days * 86400e3, done = LS.get("nexa-autoarch", {}), arch = archivedSet(), pins = pinnedList();
  let changed = false;
  for (const c of S.chats) {
    const last = ms(c.lastMessageAt);
    if (!last || last > limitTs || arch.has(c.id) || pins.includes(c.id) || isNotes(c) || done[c.id] === last) continue;
    arch.add(c.id); done[c.id] = last; changed = true;
  }
  if (changed) { LS.set("nexa-archived", [...arch]); LS.set("nexa-autoarch", done); }
}

/* 130 Notiz pro Chat */
async function editChatNote(c) {
  const t = await askText({ title: "Notiz zu diesem Chat", value: chatNotes()[c.id] || "", max: 300, placeholder: "z. B. Geschenkidee, Abmachung …", hint: "Nur für dich sichtbar, nur auf diesem Gerät." });
  if (t === null) return;
  const m = chatNotes(); if (t) m[c.id] = t; else delete m[c.id];
  LS.set("nexa-chat-notes", m); renderChatNoteBar();
}
function renderChatNoteBar() {
  let bar = document.getElementById("chatNoteBar");
  const n = S.activeId ? chatNotes()[S.activeId] : "";
  if (!n) { bar?.remove(); return; }
  if (!bar) { bar = document.createElement("button"); bar.id = "chatNoteBar"; bar.className = "chat-note-bar"; $("#pinBar").after(bar); bar.onclick = () => editChatNote(S.activeChat); }
  bar.innerHTML = `${ic("note")}<span>${esc(n)}</span>`;
}

/* 84 Notizen mit Kategorien (#hashtags) */
function renderNoteTags() {
  let row = document.getElementById("noteTags");
  if (!isNotes(S.activeChat)) { row?.remove(); S.noteTag = ""; return; }
  const tags = {};
  for (const m of S.msgs || []) for (const t of String(m.text || "").match(/#[A-Za-zÄÖÜäöüß0-9_]{2,30}/g) || []) tags[t.toLowerCase()] = (tags[t.toLowerCase()] || 0) + 1;
  const list = Object.entries(tags).sort((a, b) => b[1] - a[1]).slice(0, 15);
  if (!row) { row = document.createElement("div"); row.id = "noteTags"; row.className = "note-tags"; $("#pinBar").after(row);
    row.onclick = (e) => { const b = e.target.closest("[data-tag]"); if (!b) return; S.noteTag = b.dataset.tag; rerenderMessages(); }; }
  row.innerHTML = `<button data-tag="" class="${!S.noteTag ? "on" : ""}">Alle</button>${list.map(([t, n]) => `<button data-tag="${esc(t)}" class="${S.noteTag === t ? "on" : ""}">${esc(t)} <span class="muted">${n}</span></button>`).join("")}
    ${list.length ? "" : '<span class="muted small">Tipp: Schreib #einkauf, #ideen … in deine Notizen, dann kannst du hier filtern.</span>'}`;
}

/* 41 Links & Dateien */
async function openChatLibrary(c, tab = "links") {
  openSheet(`<h2>Links & Dateien</h2><div class="chip-row" id="libTabs">${[["media", "Medien"], ["links", "Links"], ["files", "Dateien"]].map(([k, l]) => `<button class="chip ${k === tab ? "on" : ""}" data-lt="${k}">${l}</button>`).join("")}</div><div id="libBody"><span class="spinner small"></span></div>`);
  $("#libTabs").onclick = (e) => { const b = e.target.closest("[data-lt]"); if (b) openChatLibrary(c, b.dataset.lt); };
  const body = $("#libBody");
  if (tab === "media") { body.className = "media-grid"; fillMediaGrid(c.id, body, 90); return; }
  let docs = [];
  try { docs = (await getDocs(query(collection(db, "chats", c.id, "messages"), orderBy("createdAt", "desc"), limit(400)))).docs; } catch {}
  const list = docs.map((d) => ({ id: d.id, ...d.data() })).filter((m) => !m.deleted);
  applyDecrypted(list);
  if (!$("#libBody")) return;
  if (tab === "links") {
    const links = [];
    for (const m of list) for (const u of String(m.text || "").match(/https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]/g) || []) links.push({ u, m });
    body.innerHTML = links.length ? `<div class="menu-list">${links.map(({ u, m }) => { let host = u; try { host = new URL(u).hostname; } catch {} return `<a class="lib-link" href="${esc(u)}" target="_blank" rel="noopener noreferrer"><b>${esc(host)}</b><span class="muted small">${esc(u.slice(0, 80))}</span><span class="muted small">${esc(nameOf(m.senderId))} · ${chatTime(toDate(m.createdAt) || new Date())}</span></a>`; }).join("")}</div>` : '<p class="muted">Keine Links in diesem Chat.</p>';
  } else {
    const files = list.filter((m) => m.type === "file");
    body.innerHTML = files.length ? `<div class="menu-list">${files.map((m) => `<button data-libfile="${esc(m.id)}">${ic("file")} <span style="flex:1;min-width:0"><b>${esc(m.name || "Datei")}</b><br><span class="muted small">${fmtSize(m.size)} · ${chatTime(toDate(m.createdAt) || new Date())}</span></span></button>`).join("")}</div>` : '<p class="muted">Keine Dateien in diesem Chat.</p>';
    body.onclick = (e) => { const b = e.target.closest("[data-libfile]"); if (!b) return; const m = files.find((x) => x.id === b.dataset.libfile); if (m) { S.msgs.some((x) => x.id === m.id) || S.msgs.push(m); saveFileMessage(m); } };
  }
}

/* 82 Heute · 19 Kalender · 20 Listen & Erinnerungen · 83 Unbeantwortet · 129 Wochenrückblick · 132 Offene Fragen */
async function cachedMessages() {
  try {
    if (Date.now() - msgCache.at > 20000) {
      const snap = await getDocsFromCache(collectionGroup(db, "messages"));
      msgCache = { at: Date.now(), docs: snap.docs.map((d) => ({ id: d.id, chatId: d.ref.parent.parent?.id, ...d.data() })) };
    }
  } catch {}
  return msgCache.docs;
}
async function renderToday() {
  const el = $("#todayBody");
  if (!el) return;
  if (!el.innerHTML) el.innerHTML = '<div class="center" style="padding:40px"><span class="spinner"></span></div>';
  const all = await cachedMessages();
  const chatIds = new Set(S.chats.map((c) => c.id));
  const msgs = all.filter((m) => chatIds.has(m.chatId) && !m.deleted);
  applyDecrypted(msgs);
  const now = Date.now(), dayStart = new Date().setHours(0, 0, 0, 0);
  const title = (cid) => { const c = S.chats.find((x) => x.id === cid); return c ? chatDisplay(c).title : "Chat"; };
  const go = (cid, mid) => `data-go="${esc(cid)}" data-gom="${esc(mid || "")}"`;
  // Termine
  const events = msgs.filter((m) => m.type === "event" && m.at >= dayStart - 3600e3).sort((a, b) => a.at - b.at).slice(0, 12);
  // Listen mit offenen Punkten
  const todos = msgs.filter((m) => m.type === "todo" && (m.items || []).some((i) => !i.done)).sort((a, b) => ms(b.createdAt) - ms(a.createdAt)).slice(0, 8);
  // Erinnerungen
  const rem = reminders().sort((a, b) => a.at - b.at).slice(0, 8);
  // Offene Fragen an dich
  const lastMine = {};
  for (const m of msgs) if (m.senderId === S.uid) lastMine[m.chatId] = Math.max(lastMine[m.chatId] || 0, ms(m.createdAt));
  const questions = msgs.filter((m) => m.senderId !== S.uid && m.type === "text" && /\?\s*$|\?\s/.test(m.text || "") && ms(m.createdAt) > now - 7 * 86400e3 && ms(m.createdAt) > (lastMine[m.chatId] || 0)
    && (S.chats.find((c) => c.id === m.chatId)?.type !== "group" || (m.mentions || []).includes(S.uid) || m.replyTo?.senderId === S.uid))
    .sort((a, b) => ms(b.createdAt) - ms(a.createdAt)).slice(0, 8);
  // Unbeantwortet
  const unanswered = prefs().nudge === false ? [] : S.chats.filter((c) => c.type === "direct" && !isRequest(c) && c.lastSenderId && c.lastSenderId !== S.uid && ms(c.lastMessageAt) < now - 2 * 86400e3 && ms(c.lastMessageAt) > now - 14 * 86400e3 && !archivedSet().has(c.id) && !isMuted(c.id)).slice(0, 5);
  // Wochenrückblick
  const week = msgs.filter((m) => ms(m.createdAt) > now - 7 * 86400e3 && m.type !== "system");
  const sent = week.filter((m) => m.senderId === S.uid).length;
  const perChat = {}; week.forEach((m) => { perChat[m.chatId] = (perChat[m.chatId] || 0) + 1; });
  const top = Object.entries(perChat).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const photos = week.filter((m) => m.type === "image").length, voice = week.filter((m) => m.type === "audio").length;
  const unread = S.chats.filter((c) => isUnread(c) && !archivedSet().has(c.id) && !isRequest(c) && !declinedSet().has(c.id));
  const d = new Date();
  const when = (ts) => { const t = new Date(ts); return new Date(ts).toDateString() === new Date().toDateString() ? `Heute ${hhmm(t)}` : `${t.toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" })} ${hhmm(t)}`; };
  el.innerHTML = `
    <div class="today-hero"><b>${d.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}</b><span class="muted">${unread.length ? `${unread.length} ungelesene ${unread.length === 1 ? "Unterhaltung" : "Unterhaltungen"}` : "Alles gelesen ✓"}${activeFocus() ? ` · Fokus: ${esc(activeFocus().name)}` : ""}</span></div>
    ${unread.length ? `<div class="today-card"><h3>${ic("chat")} Ungelesen</h3>${unread.slice(0, 5).map((c) => `<button class="today-row" ${go(c.id)}><b>${esc(chatDisplay(c).title)}</b><span>${esc(lockedChats().has(c.id) ? "🔒" : lastText(c) || "")}</span></button>`).join("")}</div>` : ""}
    <div class="today-card"><h3>${ic("event")} Termine</h3>${events.length ? events.map((m) => { const t = new Date(m.at); const r = m.rsvp?.[S.uid]; return `<button class="today-row" ${go(m.chatId, m.id)}><span class="today-date"><b>${t.getDate()}</b>${t.toLocaleDateString("de-DE", { month: "short" })}</span><span class="today-main"><b>${esc(m.title)}</b><span>${t.toLocaleDateString("de-DE", { weekday: "short" })}, ${hhmm(t)} · ${esc(title(m.chatId))}${r ? ` · ${{ yes: "✅ dabei", maybe: "🤔 vielleicht", no: "❌ nicht dabei" }[r]}` : ""}</span></span></button>`; }).join("") : '<p class="muted small">Keine anstehenden Termine.</p>'}</div>
    ${questions.length ? `<div class="today-card"><h3>❓ Offene Fragen an dich</h3>${questions.map((m) => `<button class="today-row" ${go(m.chatId, m.id)}><b>${esc(S.chats.find((c) => c.id === m.chatId)?.type === "group" ? `${nameOf(m.senderId)} · ${title(m.chatId)}` : nameOf(m.senderId))}</b><span>${esc(String(m.text).slice(0, 120))}</span></button>`).join("")}</div>` : ""}
    ${unanswered.length ? `<div class="today-card"><h3>💬 Noch nicht geantwortet</h3>${unanswered.map((c) => `<button class="today-row" ${go(c.id)}><b>${esc(chatDisplay(c).title)}</b><span>seit ${Math.round((now - ms(c.lastMessageAt)) / 86400e3)} Tagen · „${esc((lastText(c) || "").slice(0, 60))}“</span></button>`).join("")}</div>` : ""}
    <div class="today-card"><h3>${ic("todo")} Offene Listen</h3>${todos.length ? todos.map((m) => { const open = m.items.filter((i) => !i.done); return `<button class="today-row" ${go(m.chatId, m.id)}><b>${esc(m.title || "Liste")} · ${open.length} offen</b><span>${esc(open.slice(0, 4).map((i) => i.t).join(", "))}</span></button>`; }).join("") : '<p class="muted small">Keine offenen Listen.</p>'}</div>
    <div class="today-card"><h3>${ic("alarm")} Erinnerungen</h3>${rem.length ? rem.map((r) => `<button class="today-row" ${go(r.chatId, r.msgId)}><b>${when(r.at)}</b><span>${esc(r.text)}</span></button>`).join("") : '<p class="muted small">Keine Erinnerungen.</p>'}</div>
    <div class="today-card"><h3>${ic("stats")} Deine Woche</h3><div class="stat-grid"><div class="stat"><b>${week.length}</b><span>Nachrichten</span></div><div class="stat"><b>${sent}</b><span>von dir</span></div><div class="stat"><b>${photos}</b><span>Fotos</span></div><div class="stat"><b>${voice}</b><span>Sprachnachr.</span></div></div>
      ${top.length ? `<p class="muted small" style="margin:10px 0 0">Am meisten geschrieben: ${top.map(([cid, n]) => `${esc(title(cid))} (${n})`).join(", ")}</p>` : ""}
      <p class="muted small" style="margin:4px 0 0">Zählt die Nachrichten, die auf diesem Gerät geladen sind.</p></div>`;
  el.onclick = (e) => {
    const b = e.target.closest("[data-go]"); if (!b) return;
    if (!S.chats.some((c) => c.id === b.dataset.go)) return;
    setTab("chats");
    if (b.dataset.gom) S.pendingJump = b.dataset.gom;
    if (S.activeId === b.dataset.go) tryPendingJump(); else openChat(b.dataset.go);
  };
}

/* 99 Sammlungen für markierte Nachrichten */
const collections = () => LS.get("nexa-collections", []);

/* ============================ Paket C: Design, Bedienung & Schutz ============================ */
function startExtras() {
  startDevices();
  if (LS.get("nexa-recovered", false)) { LS.set("nexa-recovered", false); setTimeout(() => { toast("Bitte lege jetzt ein neues Passwort fest."); openPasswordSheet(); }, 1500); }
  window.addEventListener("online", updateNetBar);
  window.addEventListener("offline", updateNetBar);
  updateNetBar();
  setupI18n();
  setupPanic();
  setupIdleLock();
  setupSwipes();
  setupVoiceCommand();
  if (!LS.get("nexa-tour-done", false)) setTimeout(() => startTour(), 800);
  else if (LS.get("nexa-seen-version", "") !== VERSION) setTimeout(() => showWhatsNew(true), 1200);
}

/* 4 Datensparmodus */
function dataSaving() {
  const m = prefs().dataSaver || "off";
  if (m === "on") return true;
  if (m === "auto") { const c = navigator.connection; return !!(c && (c.saveData || c.type === "cellular" || /2g|3g/.test(c.effectiveType || ""))); }
  return false;
}

/* 150 Offline-Warteschlange */
function updateNetBar() {
  let bar = document.getElementById("netBar");
  const off = !navigator.onLine, q = S.queue || 0;
  if (!off && !(q && !navigator.onLine)) { bar?.remove(); return; }
  if (!bar) { bar = document.createElement("div"); bar.id = "netBar"; bar.className = "net-bar"; document.body.appendChild(bar); }
  bar.innerHTML = `${ic("wifiOff")}<span>Offline${q ? ` – ${q} ${q === 1 ? "Nachricht wartet" : "Nachrichten warten"} auf Internet` : " – Nachrichten werden gesendet, sobald du wieder online bist"}</span>`;
}

/* 27 Notfall-Sperre */
function setupPanic() {
  let taps = [];
  $("#tabTitle").addEventListener("click", () => {
    if (prefs().panic === false) return;
    taps = [...taps.filter((t) => Date.now() - t < 800), Date.now()];
    if (taps.length >= 3) { taps = []; panicLock(); }
  });
}
function panicLock() {
  document.documentElement.classList.add("panic");
  closeSheet?.(); closeViewer?.();
  if (S.activeId) history.back();
  try { NATIVE?.cancelNotification?.("all"); } catch {}
  if (lockCfg()) { showLock(); return; }
  const cover = document.createElement("div");
  cover.className = "panic-cover";
  cover.innerHTML = `<div class="logo">nexa</div><p class="muted small">Zum Fortfahren 1 Sekunde gedrückt halten</p>`;
  document.body.appendChild(cover);
  let t;
  cover.addEventListener("pointerdown", () => { t = setTimeout(() => { cover.remove(); document.documentElement.classList.remove("panic"); }, 1000); });
  cover.addEventListener("pointerup", () => clearTimeout(t));
}

/* 87 Automatische Sperre bei Inaktivität */
function setupIdleLock() {
  let last = Date.now();
  ["pointerdown", "keydown", "scroll"].forEach((ev) => document.addEventListener(ev, () => { last = Date.now(); }, { passive: true, capture: true }));
  setInterval(() => {
    const after = Number(prefs().lockAfter ?? 30);
    if (!lockCfg() || after < 60 || !$("#lock").hidden || C.active || G.on) return;
    if (Date.now() - last > after * 1000) { last = Date.now(); showLock(); }
  }, 10000);
}

/* 51 Täusch-PIN */
async function isDecoy(cfg, code) { return !!cfg.decoyHash && (await sha256(cfg.salt + "decoy:" + code)) === cfg.decoyHash; }
function enterDecoy() {
  S.decoy = true;
  lockTries = 0; $("#lock").hidden = true; $("#lockBody").innerHTML = "";
  S.afterUnlock = null;
  document.documentElement.classList.remove("panic");
  setTab("chats"); renderChatListNow();
  $("#badgeChats").hidden = true; $("#badgeCalls").hidden = true;
}
function setupDecoy() {
  const cfg = lockCfg(); if (!cfg) return;
  const isPin = cfg.type === "pin";
  openSheet(`<h2>${ic("shieldAlert")} Täusch-PIN</h2>
    <p class="muted" style="margin-top:0">Wirst du gezwungen, Nexa zu entsperren, gib diesen Code ein: Nexa öffnet sich dann ohne deine Chats. Beim nächsten Sperren ist alles wieder normal.</p>
    <input id="dcA" class="input" type="password" ${isPin ? `inputmode="numeric" maxlength="${cfg.len}" placeholder="${cfg.len}-stellige Täusch-PIN"` : 'placeholder="Täusch-Passwort"'}>
    <input id="dcB" class="input" type="password" ${isPin ? `inputmode="numeric" maxlength="${cfg.len}"` : ""} placeholder="Wiederholen">
    <button id="dcSave" class="btn-primary">Speichern</button>
    ${cfg.decoyHash ? '<button id="dcDel" class="btn-ghost full">Täusch-PIN entfernen</button>' : ""}`);
  $("#dcSave").onclick = async () => {
    const a = $("#dcA").value, b = $("#dcB").value;
    if (isPin && !new RegExp(`^\\d{${cfg.len}}$`).test(a)) { toast(`Bitte genau ${cfg.len} Ziffern`, true); return; }
    if (!isPin && a.length < 4) { toast("Mindestens 4 Zeichen", true); return; }
    if (a !== b) { toast("Die Eingaben stimmen nicht überein", true); return; }
    if (await checkCode(cfg, a)) { toast("Darf nicht dein echter Code sein", true); return; }
    LS.set("nexa-lock", { ...cfg, decoyHash: await sha256(cfg.salt + "decoy:" + a) });
    closeSheet(); renderSettings(); toast("Täusch-PIN eingerichtet");
  };
  $("#dcDel")?.addEventListener("click", () => { const c2 = lockCfg(); delete c2.decoyHash; LS.set("nexa-lock", c2); closeSheet(); renderSettings(); });
}

/* 140 Tresor (AES-GCM, Schlüssel aus Passwort, Daten in IndexedDB) */
const VAULT = { key: null };
function vaultDb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open("nexa-vault", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("items", { keyPath: "id" });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function vaultTx(mode, fn) {
  const db2 = await vaultDb();
  return new Promise((res, rej) => { const tx = db2.transaction("items", mode); const out = fn(tx.objectStore("items")); tx.oncomplete = () => res(out?.result ?? out); tx.onerror = () => rej(tx.error); });
}
async function vaultKey(pw, salt) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: base64ToBytes(salt), iterations: 210000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function vEnc(data) { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv: bytesToB64(iv), ct: new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, VAULT.key, data)) }; }
async function vDec(o) { return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: base64ToBytes(o.iv) }, VAULT.key, o.ct)); }
function openVault() {
  const meta = LS.get("nexa-vault-meta", null);
  openSheet(`<h2>${ic("vault")} Tresor</h2>
    <p class="muted" style="margin-top:0">${meta ? "Gib dein Tresor-Passwort ein." : "Lege ein eigenes Passwort fest. Ohne dieses Passwort kommt niemand an den Inhalt – auch du nicht, wenn du es vergisst."}</p>
    <input id="vPw" class="input" type="password" placeholder="Tresor-Passwort" autocomplete="off">
    ${meta ? "" : '<input id="vPw2" class="input" type="password" placeholder="Wiederholen" autocomplete="off">'}
    <button id="vGo" class="btn-primary">${meta ? "Öffnen" : "Tresor anlegen"}</button>`);
  setTimeout(() => $("#vPw")?.focus(), 100);
  const go = async () => {
    const pw = $("#vPw").value;
    try {
      if (!meta) {
        if (pw.length < 6) { toast("Mindestens 6 Zeichen", true); return; }
        if (pw !== $("#vPw2").value) { toast("Die Passwörter stimmen nicht überein", true); return; }
        const salt = bytesToB64(crypto.getRandomValues(new Uint8Array(16)));
        VAULT.key = await vaultKey(pw, salt);
        const chk = await vEnc(new TextEncoder().encode("nexa-vault"));
        LS.set("nexa-vault-meta", { salt, iv: chk.iv, ct: bytesToB64(chk.ct) });
      } else {
        VAULT.key = await vaultKey(pw, meta.salt);
        await vDec({ iv: meta.iv, ct: base64ToBytes(meta.ct) });
      }
      renderVault();
    } catch { VAULT.key = null; toast("Falsches Passwort", true); }
  };
  $("#vGo").onclick = go;
  $("#vPw").addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
}
async function renderVault() {
  const items = (await vaultTx("readonly", (st) => st.getAll())) || [];
  items.sort((a, b) => b.at - a.at);
  const shown = [];
  for (const it of items) {
    try { const d = await vDec(it); shown.push({ ...it, data: it.type === "note" ? new TextDecoder().decode(d) : URL.createObjectURL(new Blob([d], { type: "image/jpeg" })) }); } catch {}
  }
  openSheet(`<h2>${ic("vault")} Tresor <span class="muted small">· offen</span></h2>
    <div class="inline-row"><button id="vNote" class="btn-ghost" style="flex:1">${ic("note")} Notiz</button><button id="vPhoto" class="btn-ghost" style="flex:1">${ic("image")} Foto</button></div>
    <div class="vault-list">${shown.map((it) => it.type === "note"
      ? `<div class="vault-item"><p>${esc(it.data)}</p><span class="muted small">${chatTime(new Date(it.at))}</span><button data-vdel="${it.id}">${ic("trash")}</button></div>`
      : `<div class="vault-item photo"><img src="${it.data}" data-vimg alt=""><button data-vdel="${it.id}">${ic("trash")}</button></div>`).join("") || '<p class="muted center">Der Tresor ist leer.</p>'}</div>
    <p class="muted small">Alles wird verschlüsselt nur auf diesem Gerät gespeichert. Beim Schließen sperrt sich der Tresor.</p>`);
  const obs = new MutationObserver(() => { if ($("#sheet").hidden) { obs.disconnect(); VAULT.key = null; shown.forEach((x) => x.type !== "note" && URL.revokeObjectURL(x.data)); } });
  obs.observe($("#sheet"), { attributes: true, attributeFilter: ["hidden"] });
  $("#vNote").onclick = async () => {
    const t = await askText({ title: "Neue Tresor-Notiz", max: 2000, placeholder: "Geheime Notiz …" });
    if (!t) return renderVaultAgain();
    const e = await vEnc(new TextEncoder().encode(t));
    await vaultTx("readwrite", (st) => st.put({ id: randomSalt().slice(0, 12), type: "note", at: Date.now(), ...e }));
    renderVaultAgain();
  };
  $("#vPhoto").onclick = () => {
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*";
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      const dataUrl = await compressImage(f, 1600, 1500000);
      const bytes = base64ToBytes(dataUrl.split(",")[1]);
      const e = await vEnc(bytes);
      await vaultTx("readwrite", (st) => st.put({ id: randomSalt().slice(0, 12), type: "photo", at: Date.now(), ...e }));
      toast("Foto im Tresor gespeichert – du kannst das Original jetzt aus der Galerie löschen.");
      renderVault();
    };
    inp.click();
  };
  $("#sheetBody").onclick = async (e) => {
    const d = e.target.closest("[data-vdel]");
    if (d) { if (!confirm("Endgültig aus dem Tresor löschen?")) return; await vaultTx("readwrite", (st) => st.delete(d.dataset.vdel)); renderVault(); return; }
    const im = e.target.closest("[data-vimg]");
    if (im) openViewer(`<img src="${im.src}" alt="">`);
  };
  function renderVaultAgain() { if (VAULT.key) renderVault(); }
}

/* 28 Eigenes Design + 144 Farben aus Profilbild */
const FONTS = { "": "Standard", system: "System", serif: "Serifen", rounded: "Rund", mono: "Monospace" };
function openDesigner() {
  const p = prefs();
  const a = p.customA || (ACCENTS[p.accent] || ACCENTS.mist)[0], b = p.customB || (ACCENTS[p.accent] || ACCENTS.mist)[1];
  const saved = LS.get("nexa-designs", []);
  openSheet(`<h2>${ic("sparkle")} Eigenes Design</h2>
    <div class="design-preview" id="dsPrev"><div class="dp-in">Hallo! 👋</div><div class="dp-out">So sieht dein Design aus</div></div>
    <div class="inline-row"><label class="color-pick"><span>Hauptfarbe</span><input type="color" id="dsA" value="${a}"></label><label class="color-pick"><span>Zweitfarbe</span><input type="color" id="dsB" value="${b}"></label></div>
    <label class="label">Rundung der Blasen</label><input type="range" id="dsR" min="4" max="26" value="${p.radius || 18}">
    <label class="label">Schrift</label><div class="chip-row" id="dsF">${Object.entries(FONTS).map(([k, l]) => `<button class="chip ${(p.font || "") === k ? "on" : ""}" data-f="${k}">${l}</button>`).join("")}</div>
    <button class="btn-ghost full" id="dsPhoto">${ic("image")} Farben aus meinem Profilbild</button>
    <button class="btn-primary" id="dsSave">Anwenden</button>
    <button class="btn-ghost full" id="dsKeep">Als Vorlage speichern</button>
    ${saved.length ? `<div class="label">Gespeicherte Designs</div><div class="menu-list">${saved.map((d, i) => `<button data-dsl="${i}"><span class="ds-dot" style="background:${esc(d.a)}"></span><span class="ds-dot" style="background:${esc(d.b)}"></span> <span style="flex:1">${esc(d.name)}</span><span data-dsdel="${i}">${ic("trash")}</span></button>`).join("")}</div>` : ""}
    ${p.accent === "custom" ? '<button class="btn-ghost full" id="dsReset">Zurück zum Standard-Design</button>' : ""}`);
  let font = p.font || "";
  const prev = () => { const el = $("#dsPrev"); if (!el) return; el.style.setProperty("--dsA", $("#dsA").value); el.style.setProperty("--dsR", $("#dsR").value + "px"); el.dataset.font = font; };
  ["dsA", "dsB", "dsR"].forEach((id) => $("#" + id).addEventListener("input", prev)); prev();
  $("#dsF").onclick = (e) => { const c = e.target.closest("[data-f]"); if (!c) return; font = c.dataset.f; document.querySelectorAll("#dsF .chip").forEach((x) => x.classList.toggle("on", x === c)); prev(); };
  const apply = (o) => { setPref("customA", o.a); setPref("customB", o.b); setPref("accent", "custom"); setPref("radius", Number(o.r)); setPref("font", o.f); applyAppearance(); };
  $("#dsSave").onclick = () => { apply({ a: $("#dsA").value, b: $("#dsB").value, r: $("#dsR").value, f: font }); closeSheet(); renderSettings(); toast("Design angewendet"); };
  $("#dsKeep").onclick = async () => {
    const name = await askText({ title: "Name des Designs", max: 20, placeholder: "z. B. Sommer" }); if (!name) return openDesigner();
    LS.set("nexa-designs", [...LS.get("nexa-designs", []), { name, a: $("#dsA")?.value || a, b: $("#dsB")?.value || b, r: $("#dsR")?.value || 18, f: font }].slice(-12)); openDesigner();
  };
  $("#dsPhoto").onclick = async () => {
    if (!S.me?.photo) { toast("Du hast noch kein Profilbild.", true); return; }
    const [c1, c2] = await colorsFromImage(S.me.photo);
    $("#dsA").value = c1; $("#dsB").value = c2; prev(); toast("Farben übernommen – tippe auf „Anwenden“");
  };
  $("#dsReset")?.addEventListener("click", () => { setPref("accent", "mist"); setPref("radius", 0); setPref("font", ""); applyAppearance(); closeSheet(); renderSettings(); });
  $("#sheetBody").addEventListener("click", (e) => {
    const del = e.target.closest("[data-dsdel]");
    if (del) { e.stopPropagation(); const arr = LS.get("nexa-designs", []); arr.splice(Number(del.dataset.dsdel), 1); LS.set("nexa-designs", arr); openDesigner(); return; }
    const l = e.target.closest("[data-dsl]");
    if (l) { const d = LS.get("nexa-designs", [])[Number(l.dataset.dsl)]; apply(d); closeSheet(); renderSettings(); toast(`Design „${d.name}“ angewendet`); }
  });
}
async function colorsFromImage(src) {
  const img = await loadImage(src);
  const c = document.createElement("canvas"); c.width = c.height = 40;
  const x = c.getContext("2d"); x.drawImage(img, 0, 0, 40, 40);
  const d = x.getImageData(0, 0, 40, 40).data;
  const buckets = {};
  for (let i = 0; i < d.length; i += 4) {
    const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 510, sat = mx === mn ? 0 : (mx - mn) / (255 - Math.abs(mx + mn - 255));
    if (sat < 0.25 || l < 0.18 || l > 0.85) continue;
    const key = [r >> 5, g >> 5, b >> 5].join();
    (buckets[key] ||= { n: 0, r: 0, g: 0, b: 0 }); const bk = buckets[key]; bk.n++; bk.r += r; bk.g += g; bk.b += b;
  }
  const top = Object.values(buckets).sort((a, b) => b.n - a.n);
  const hex = (o) => "#" + [o.r / o.n, o.g / o.n, o.b / o.n].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  if (!top.length) return ["#7c8db5", "#8fb0c2"];
  return [hex(top[0]), hex(top[1] || top[0])];
}

/* 85 Blasenfarbe pro Chat */
function openBubbleColor(id) {
  const cols = ["", "#7c8db5", "#7fa58f", "#b59a7c", "#9a8fc4", "#d97a8c", "#5aa6c8", "#e0a040", "#6b8e23", "#8e6bbf", "#c0504d", "#3b82f6", "#22a06b", "#ef7d57"];
  const cur = LS.get("nexa-bubble", {})[id] || "";
  openSheet(`<h2>${ic("palette")} Blasenfarbe</h2><div class="swatches">${cols.map((c) => `<button data-bc="${c}" class="${cur === c ? "on" : ""}" style="background:${c || "var(--surface-2)"}">${c ? "" : "Std."}</button>`).join("")}</div>`);
  $("#sheetBody").onclick = (e) => {
    const b = e.target.closest("[data-bc]"); if (!b) return;
    const m = LS.get("nexa-bubble", {}); if (b.dataset.bc) m[id] = b.dataset.bc; else delete m[id];
    LS.set("nexa-bubble", m); applyChatWallpaper(id); closeSheet();
  };
}

/* 86 Effekte */
S.effected = new Set();
function checkEffects(list) {
  if (prefs().effects === false || prefs().noMotion) return;
  for (const m of list.slice(-3)) {
    if (S.effected.has(m.id) || ms(m.createdAt) < Date.now() - 8000 || m.type !== "text") continue;
    S.effected.add(m.id);
    const t = String(m.text || "").toLowerCase();
    const kind = /glückwunsch|gratuliere|happy birthday|alles gute|herzlichen glück|🎉|🥳/.test(t) ? "confetti"
      : /liebe dich|hab dich lieb|ich lieb dich|❤️❤️|😍😍/.test(t) ? "hearts"
      : /frohe weihnacht|merry christmas|schnee|❄️/.test(t) ? "snow"
      : /frohes neues|guten rutsch|happy new year|🎆/.test(t) ? "confetti" : "";
    if (kind) runEffect(kind);
  }
}
function runEffect(kind) {
  const cv = document.createElement("canvas");
  cv.className = "fx-canvas"; cv.width = innerWidth; cv.height = innerHeight;
  document.body.appendChild(cv);
  const x = cv.getContext("2d");
  const N = kind === "snow" ? 90 : 120;
  const cols = ["#f87171", "#fbbf24", "#34d399", "#60a5fa", "#a78bfa", "#f472b6"];
  const parts = Array.from({ length: N }, () => ({
    x: Math.random() * cv.width, y: kind === "confetti" ? -20 - Math.random() * cv.height * 0.5 : kind === "hearts" ? cv.height + Math.random() * 200 : -Math.random() * cv.height,
    vx: (Math.random() - 0.5) * (kind === "snow" ? 0.6 : 2.5), vy: kind === "hearts" ? -(1.5 + Math.random() * 2.5) : 1 + Math.random() * (kind === "snow" ? 1.5 : 3.5),
    r: kind === "snow" ? 1.5 + Math.random() * 3 : 5 + Math.random() * 6, rot: Math.random() * 6, c: cols[(Math.random() * cols.length) | 0],
  }));
  const start = performance.now();
  const step = (now) => {
    const t = now - start;
    x.clearRect(0, 0, cv.width, cv.height);
    x.globalAlpha = t > 2400 ? Math.max(0, 1 - (t - 2400) / 600) : 1;
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy; p.rot += 0.08;
      if (kind === "confetti") { x.save(); x.translate(p.x, p.y); x.rotate(p.rot); x.fillStyle = p.c; x.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); x.restore(); }
      else if (kind === "hearts") { x.font = `${p.r * 2.4}px serif`; x.fillText("❤️", p.x, p.y); }
      else { x.fillStyle = "rgba(255,255,255,.9)"; x.beginPath(); x.arc(p.x + Math.sin(p.y / 30) * 8, p.y, p.r, 0, 7); x.fill(); }
    }
    if (t < 3000) requestAnimationFrame(step); else cv.remove();
  };
  requestAnimationFrame(step);
}

/* 89 Barrierefreiheit */
function openA11y() {
  const p = prefs();
  const r = (k, t, d) => `<button class="set-row" data-a="${k}" style="border:0;padding:12px 4px"><span class="stxt"><b>${t}</b><span>${d}</span></span><span class="switch ${p[k] ? "on" : ""}"></span></button>`;
  openSheet(`<h2>${ic("a11y")} Barrierefreiheit</h2>
    ${r("a11yCb", "Farbenblind-freundlich", "Blau/Orange statt Rot/Grün für Status und Häkchen")}
    ${r("a11yFont", "Gut lesbare Schrift", "Größerer Zeichenabstand und Zeilenabstand")}
    ${r("bigTargets", "Größere Tippflächen", "Knöpfe und Listeneinträge werden größer")}
    ${r("noMotion", "Weniger Bewegung", "Animationen und Effekte aus")}
    <p class="muted small">Schriftgröße änderst du unter Erscheinungsbild. Bilder bekommen eine Beschreibung, die Bildschirmleser vorlesen.</p>`);
  $("#sheetBody").onclick = (e) => { const b = e.target.closest("[data-a]"); if (!b) return; setPref(b.dataset.a, !prefs()[b.dataset.a]); applyAppearance(); openA11y(); renderSettings(); };
}

/* 56 Wischgesten */
const SWIPE_ACTS = { archive: "Archivieren", read: "Gelesen/Ungelesen", mute: "Stumm", pin: "Anheften", none: "Nichts" };
function openSwipeSheet() {
  const p = prefs();
  openSheet(`<h2>${ic("swipe")} Wischgesten</h2>
    <div class="label">Nach links wischen</div><div class="chip-row" id="swL">${Object.entries(SWIPE_ACTS).map(([k, l]) => `<button class="chip ${(p.swipeL || "archive") === k ? "on" : ""}" data-k="${k}">${l}</button>`).join("")}</div>
    <div class="label">Nach rechts wischen</div><div class="chip-row" id="swR">${Object.entries(SWIPE_ACTS).map(([k, l]) => `<button class="chip ${(p.swipeR || "read") === k ? "on" : ""}" data-k="${k}">${l}</button>`).join("")}</div>`);
  $("#swL").onclick = (e) => { const b = e.target.closest("[data-k]"); if (b) { setPref("swipeL", b.dataset.k); openSwipeSheet(); renderSettings(); } };
  $("#swR").onclick = (e) => { const b = e.target.closest("[data-k]"); if (b) { setPref("swipeR", b.dataset.k); openSwipeSheet(); renderSettings(); } };
}
function setupSwipes() {
  const list = $("#chatList");
  let st = null;
  list.addEventListener("pointerdown", (e) => {
    const it = e.target.closest("[data-chat]");
    if (!it || e.pointerType === "mouse") return;
    st = { it, x: e.clientX, y: e.clientY, dx: 0, locked: false };
  });
  list.addEventListener("pointermove", (e) => {
    if (!st) return;
    const dx = e.clientX - st.x, dy = e.clientY - st.y;
    if (!st.locked) { if (Math.abs(dy) > 10) { st = null; return; } if (Math.abs(dx) > 14) st.locked = true; else return; }
    st.dx = Math.max(-120, Math.min(120, dx));
    st.it.style.transform = `translateX(${st.dx}px)`;
    st.it.dataset.swipe = st.dx < 0 ? "l" : "r";
    st.it.classList.toggle("swipe-ready", Math.abs(st.dx) > 80);
  });
  const end = () => {
    if (!st) return;
    const { it, dx } = st; st = null;
    it.style.transform = ""; it.classList.remove("swipe-ready");
    if (Math.abs(dx) < 80) return;
    S.menuAt = Date.now();
    const act = dx < 0 ? prefs().swipeL || "archive" : prefs().swipeR || "read";
    const id = it.dataset.chat, c = S.chats.find((x) => x.id === id);
    if (!c || act === "none") return;
    if (act === "archive") toggleArchive(id);
    if (act === "pin") togglePin(id);
    if (act === "mute") muteFlow(id, renderChatListNow);
    if (act === "read") {
      if (isUnread(c)) { setUnreadMark(id, false); updateDoc(doc(db, "chats", id), { [`lastRead.${S.uid}`]: serverTimestamp() }).catch(() => {}); toast("Als gelesen markiert"); }
      else { setUnreadMark(id, true); toast("Als ungelesen markiert"); }
      renderChatListNow();
    }
  };
  list.addEventListener("pointerup", end);
  list.addEventListener("pointercancel", end);
}

/* 58 Sprachsteuerung */
function setupVoiceCommand() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR || document.getElementById("voiceCmdBtn")) return;
  const btn = document.createElement("button");
  btn.id = "voiceCmdBtn"; btn.className = "icon-btn glass-btn"; btn.title = "Sprachbefehl"; btn.innerHTML = ic("mic");
  $("#paletteBtn").after(btn);
  btn.onclick = () => {
    const r = new SR(); r.lang = "de-DE"; r.interimResults = false; r.maxAlternatives = 1;
    toast("🎙️ Sprich jetzt – z. B. „Schreibe Lena: Bin gleich da“");
    btn.classList.add("on");
    r.onresult = (e) => handleVoice(e.results[0][0].transcript);
    r.onerror = () => toast("Nicht verstanden – bitte nochmal.", true);
    r.onend = () => btn.classList.remove("on");
    try { r.start(); } catch {}
  };
}
function findChatByName(name) {
  const n = name.trim().toLowerCase();
  return S.chats.find((c) => chatDisplay(c).title.toLowerCase() === n) || S.chats.find((c) => chatDisplay(c).title.toLowerCase().startsWith(n)) || S.chats.find((c) => chatDisplay(c).title.toLowerCase().includes(n));
}
function handleVoice(t) {
  const text = t.trim();
  let m = text.match(/^(?:schreibe?|sende|schick(?:e)?)\s+(?:an\s+)?(.+?)[,:]?\s+(?:dass\s+)?(.+)$/i);
  if (m) {
    const c = findChatByName(m[1]) || findChatByName(m[1].split(" ")[0]);
    if (!c) { toast(`Keinen Chat „${m[1]}“ gefunden`, true); return; }
    const msg = m[2].charAt(0).toUpperCase() + m[2].slice(1);
    openSheet(`<h2>An ${esc(chatDisplay(c).title)} senden?</h2><div class="menu-preview">${esc(msg)}</div><button class="btn-primary" id="vcSend">${ic("send")} Senden</button><button class="btn-ghost full" data-close>Abbrechen</button>`);
    $("#vcSend").onclick = async () => { closeSheet(); try { await writeMessage(c.id, { type: "text", text: msg }, msg.slice(0, 120), null, { withReply: false }); toast("Gesendet ✓"); } catch (e) { sendFailed(e); } };
    return;
  }
  m = text.match(/^(?:öffne|zeige?)\s+(?:den chat (?:mit|von)\s+)?(.+)$/i);
  if (m) { const c = findChatByName(m[1]); if (c) { setTab("chats"); openChat(c.id); } else toast(`Keinen Chat „${m[1]}“ gefunden`, true); return; }
  m = text.match(/^(?:rufe?|ruf)\s+(.+?)\s+an$/i);
  if (m) { const c = findChatByName(m[1]); if (c) { setTab("chats"); openChat(c.id); setTimeout(() => callActiveChat(false), 600); } else toast(`Keinen Chat „${m[1]}“ gefunden`, true); return; }
  toast(`„${text}“ – Befehle: „Schreibe Name: Text“, „Öffne Name“, „Rufe Name an“`);
}

/* 149 Speicher aufräumen */
async function openStorage() {
  let est = "";
  try { const e = await navigator.storage?.estimate?.(); if (e) est = `${fmtSize(e.usage || 0)} belegt auf diesem Gerät`; } catch {}
  openSheet(`<h2>${ic("storage")} Speicher</h2>
    <p class="muted" style="margin-top:0">${est || "Speicherbelegung unbekannt"}</p>
    <button class="btn-ghost full" id="stCache">${ic("refresh")} Zwischenspeicher leeren</button>
    <div class="label">Eigene Medien vom Server löschen</div>
    <p class="muted small" style="margin-top:0">Löscht Videos, Sprachnachrichten und Dateien, die du selbst gesendet hast und die älter sind als:</p>
    <div class="chip-row" id="stAge">${[[30, "30 Tage"], [90, "90 Tage"], [180, "6 Monate"], [365, "1 Jahr"]].map(([d, l], i) => `<button class="chip ${i === 1 ? "on" : ""}" data-d="${d}">${l}</button>`).join("")}</div>
    <button class="btn-ghost full" id="stClean" style="color:var(--danger)">${ic("trash")} Alte eigene Medien löschen</button>
    <p class="muted small">So bleibt Nexa im kostenlosen Speicher von Firebase. Für die anderen erscheint dort „Nachricht gelöscht“.</p>`);
  let days = 90;
  $("#stAge").onclick = (e) => { const b = e.target.closest("[data-d]"); if (!b) return; days = Number(b.dataset.d); document.querySelectorAll("#stAge .chip").forEach((x) => x.classList.toggle("on", x === b)); };
  $("#stCache").onclick = async () => {
    try { for (const k of await caches.keys()) if (!k.startsWith("nexa-v")) await caches.delete(k); } catch {}
    mediaCache?.clear?.(); msgCache = { at: 0, docs: [] };
    toast("Zwischenspeicher geleert");
  };
  $("#stClean").onclick = async () => {
    if (!confirm(`Alle eigenen Videos, Sprachnachrichten und Dateien älter als ${days} Tage endgültig löschen?`)) return;
    const cutoff = Date.now() - days * 86400e3;
    let n = 0, bytes = 0;
    toast("Räume auf …");
    for (const c of S.chats) {
      try {
        const snap = await getDocs(query(collection(db, "chats", c.id, "messages"), where("senderId", "==", S.uid), where("type", "in", ["video", "audio", "file"])));
        for (const d of snap.docs) {
          const m = d.data();
          if (!m.chunks || ms(m.createdAt) > cutoff || m.deleted) continue;
          const parts = await getDocs(collection(db, "chats", c.id, "videos", d.id, "chunks"));
          await Promise.all(parts.docs.map((x) => deleteDoc(x.ref).catch(() => {})));
          await updateDoc(d.ref, { deleted: true, chunks: 0 }).catch(() => {});
          n++; bytes += m.size || 0;
        }
      } catch {}
    }
    toast(n ? `${n} Medien gelöscht (${fmtSize(bytes)} frei)` : "Nichts zum Aufräumen gefunden");
  };
}

/* 90 Rundgang & Was ist neu */
const WHATS_NEW = [
  ["Heute", "Neuer Bereich unten: Termine, offene Fragen, Listen, Erinnerungen und deine Woche"],
  ["Schreiben", "Formatierungsleiste, Spoiler ||Text||, Code-Blöcke, Senden rückgängig, Textersetzung"],
  ["Erkennen", "Termine, Adressen und Einmal-Codes in Nachrichten werden antippbar"],
  ["Ordnung", "Kontakte & Favoriten, Fokus-Profile, Sammlungen, Lesezeichen, Notiz pro Chat"],
  ["Design", "Eigene Designs, Blasenfarbe pro Chat, kompakte Ansicht, Effekte"],
  ["Schutz", "Tresor, Täusch-PIN, Notfall-Sperre (3× auf den Titel), automatische Sperre"],
];
function showWhatsNew(auto = false) {
  LS.set("nexa-seen-version", VERSION);
  openSheet(`<h2>${ic("sparkle")} Neu in Nexa ${VERSION}</h2>
    <div class="menu-list">${WHATS_NEW.map(([t, d]) => `<div class="wn-row"><b>${t}</b><span class="muted small">${d}</span></div>`).join("")}</div>
    <button class="btn-primary" data-close>${auto ? "Los geht’s" : "Schließen"}</button>`);
}
function openTourMenu() {
  openSheet(`<h2>Hilfe</h2><div class="menu-list"><button id="tmTour">${ic("info")} Rundgang starten</button><button id="tmNew">${ic("sparkle")} Was ist neu?</button></div>`);
  $("#tmTour").onclick = () => { closeSheet(); startTour(); };
  $("#tmNew").onclick = () => showWhatsNew();
}
function startTour() {
  const steps = [
    ["👋", "Willkommen bei Nexa", "Dein anonymer Messenger: Niemand braucht deine Nummer oder E-Mail – nur deine Nexa-ID."],
    ["🔑", "Deine ID", "Teile deine ID oder deinen QR-Code (Einstellungen), damit andere dich finden. Mit „Neu“ startest du Chats und Gruppen."],
    ["✍️", "Schreiben", "Halte eine Nachricht gedrückt für Antworten, Reaktionen, Markieren und mehr. „+“ öffnet Fotos, Termine, Listen, Standort …"],
    ["📅", "Heute", "Unten unter „Heute“ siehst du Termine, offene Fragen und Listen aus allen Chats auf einen Blick."],
    ["🔒", "Sicherheit", "Einzelchats sind Ende-zu-Ende-verschlüsselt. Lege in den Einstellungen eine App-Sperre fest und mach eine Sicherung."],
  ];
  let i = 0;
  const el = document.createElement("div");
  el.className = "tour";
  document.body.appendChild(el);
  const draw = () => {
    const [e, t, d] = steps[i];
    el.innerHTML = `<div class="tour-card"><div class="tour-emo">${e}</div><h2>${t}</h2><p class="muted">${d}</p>
      <div class="tour-dots">${steps.map((_, j) => `<i class="${j === i ? "on" : ""}"></i>`).join("")}</div>
      <div class="inline-row"><button class="btn-ghost" data-t="skip" style="flex:1">Überspringen</button><button class="btn-primary" data-t="next" style="flex:1;margin:0">${i === steps.length - 1 ? "Fertig" : "Weiter"}</button></div></div>`;
  };
  draw();
  el.onclick = (e) => {
    const b = e.target.closest("[data-t]"); if (!b) return;
    if (b.dataset.t === "next" && i < steps.length - 1) { i++; draw(); return; }
    el.remove(); LS.set("nexa-tour-done", true); LS.set("nexa-seen-version", VERSION);
  };
}

/* 59 Mehrsprachige App (Englisch, Türkisch, Spanisch für die wichtigsten Bildschirme) */
const LANGS = { de: "Deutsch", en: "English", tr: "Türkçe", es: "Español" };
const I18N = {
  "Chats": ["Chats", "Sohbetler", "Chats"], "Heute": ["Today", "Bugün", "Hoy"], "Anrufe": ["Calls", "Aramalar", "Llamadas"], "Einstellungen": ["Settings", "Ayarlar", "Ajustes"],
  "Chats durchsuchen": ["Search chats", "Sohbetlerde ara", "Buscar chats"], "Nachricht": ["Message", "Mesaj", "Mensaje"], "Neu": ["New", "Yeni", "Nuevo"],
  "Alle": ["All", "Tümü", "Todos"], "Ungelesen": ["Unread", "Okunmamış", "No leídos"], "Gruppen": ["Groups", "Gruplar", "Grupos"], "Angeheftet": ["Pinned", "Sabitlenmiş", "Fijados"],
  "Neue Nachrichten": ["New messages", "Yeni mesajlar", "Mensajes nuevos"], "Antworten": ["Reply", "Yanıtla", "Responder"], "Kopieren": ["Copy", "Kopyala", "Copiar"],
  "Weiterleiten": ["Forward", "İlet", "Reenviar"], "Markieren": ["Star", "Yıldızla", "Destacar"], "Bearbeiten": ["Edit", "Düzenle", "Editar"], "Löschen": ["Delete", "Sil", "Eliminar"],
  "Für alle löschen": ["Delete for everyone", "Herkesten sil", "Eliminar para todos"], "Für mich löschen": ["Delete for me", "Benden sil", "Eliminar para mí"],
  "Abbrechen": ["Cancel", "İptal", "Cancelar"], "Speichern": ["Save", "Kaydet", "Guardar"], "Senden": ["Send", "Gönder", "Enviar"], "Schließen": ["Close", "Kapat", "Cerrar"],
  "Weiter": ["Next", "İleri", "Siguiente"], "Fertig": ["Done", "Bitti", "Listo"], "Überspringen": ["Skip", "Atla", "Omitir"],
  "Erscheinungsbild": ["Appearance", "Görünüm", "Apariencia"], "Nachrichten": ["Messages", "Mesajlar", "Mensajes"], "Sicherheit": ["Security", "Güvenlik", "Seguridad"],
  "Privatsphäre": ["Privacy", "Gizlilik", "Privacidad"], "Benachrichtigungen": ["Notifications", "Bildirimler", "Notificaciones"], "Konto": ["Account", "Hesap", "Cuenta"],
  "Stil": ["Style", "Stil", "Estilo"], "Design": ["Theme", "Tema", "Tema"], "Akzentfarbe": ["Accent colour", "Vurgu rengi", "Color de acento"], "Chat-Hintergrund": ["Chat wallpaper", "Sohbet arka planı", "Fondo del chat"],
  "Schriftgröße": ["Font size", "Yazı boyutu", "Tamaño de letra"], "Markierte Nachrichten": ["Starred messages", "Yıldızlı mesajlar", "Mensajes destacados"], "Archivierte Chats": ["Archived chats", "Arşivlenmiş sohbetler", "Chats archivados"],
  "Textbausteine": ["Quick texts", "Hazır metinler", "Textos rápidos"], "Kontakte": ["Contacts", "Kişiler", "Contactos"], "Lesebestätigungen": ["Read receipts", "Okundu bilgisi", "Confirmaciones de lectura"],
  "Online-Status verbergen": ["Hide online status", "Çevrimiçi durumunu gizle", "Ocultar estado en línea"], "App-Sperre": ["App lock", "Uygulama kilidi", "Bloqueo de la app"],
  "Konto löschen": ["Delete account", "Hesabı sil", "Eliminar cuenta"], "Abmelden": ["Log out", "Çıkış yap", "Cerrar sesión"], "online": ["online", "çevrimiçi", "en línea"],
  "Foto": ["Photo", "Fotoğraf", "Foto"], "Video": ["Video", "Video", "Vídeo"], "Datei": ["File", "Dosya", "Archivo"], "Standort": ["Location", "Konum", "Ubicación"], "Kontakt": ["Contact", "Kişi", "Contacto"],
  "Umfrage": ["Poll", "Anket", "Encuesta"], "Termin": ["Event", "Etkinlik", "Evento"], "Liste": ["List", "Liste", "Lista"], "Würfeln": ["Dice", "Zar", "Dados"], "Kamera": ["Camera", "Kamera", "Cámara"],
  "Später senden": ["Send later", "Sonra gönder", "Enviar más tarde"], "Stummschalten": ["Mute", "Sessize al", "Silenciar"], "Archivieren": ["Archive", "Arşivle", "Archivar"], "Anheften": ["Pin", "Sabitle", "Fijar"],
  "Blockieren": ["Block", "Engelle", "Bloquear"], "Freigeben": ["Unblock", "Engeli kaldır", "Desbloquear"], "Neuer Chat": ["New chat", "Yeni sohbet", "Nuevo chat"], "Neue Gruppe": ["New group", "Yeni grup", "Nuevo grupo"],
  "Eigene Notizen": ["My notes", "Notlarım", "Mis notas"], "Gestern": ["Yesterday", "Dün", "Ayer"], "Erinnere mich": ["Remind me", "Hatırlat", "Recordarme"], "Vorlesen": ["Read aloud", "Sesli oku", "Leer en voz alta"],
  "Auswählen": ["Select", "Seç", "Seleccionar"], "Im Chat anheften": ["Pin in chat", "Sohbete sabitle", "Fijar en el chat"], "Nachrichtenanfragen": ["Message requests", "Mesaj istekleri", "Solicitudes de mensajes"],
  "Annehmen": ["Accept", "Kabul et", "Aceptar"], "Termine": ["Events", "Etkinlikler", "Eventos"], "Offene Listen": ["Open lists", "Açık listeler", "Listas abiertas"], "Erinnerungen": ["Reminders", "Hatırlatıcılar", "Recordatorios"],
  "Deine Woche": ["Your week", "Haftan", "Tu semana"], "Ungelesen ": ["Unread", "Okunmamış", "No leídos"], "Tresor": ["Vault", "Kasa", "Caja fuerte"], "Sprache": ["Language", "Dil", "Idioma"],
  "Kompakte Ansicht": ["Compact view", "Kompakt görünüm", "Vista compacta"], "Linkshänder-Modus": ["Left-handed mode", "Solak modu", "Modo zurdo"], "Effekte": ["Effects", "Efektler", "Efectos"],
  "Barrierefreiheit": ["Accessibility", "Erişilebilirlik", "Accesibilidad"], "Datensparmodus": ["Data saver", "Veri tasarrufu", "Ahorro de datos"], "Speicher aufräumen": ["Clean up storage", "Depolamayı temizle", "Liberar espacio"],
  "Notfall-Sperre": ["Panic lock", "Acil kilit", "Bloqueo de pánico"], "Täusch-PIN": ["Decoy PIN", "Sahte PIN", "PIN señuelo"], "Entsperren": ["Unlock", "Kilidi aç", "Desbloquear"],
  "Gib deine PIN ein": ["Enter your PIN", "PIN kodunu gir", "Introduce tu PIN"], "Gib dein App-Passwort ein": ["Enter your app password", "Uygulama şifreni gir", "Introduce tu contraseña"],
  "Vergessen?": ["Forgot?", "Unuttun mu?", "¿Olvidado?"], "Statistik": ["Statistics", "İstatistik", "Estadísticas"], "Medien": ["Media", "Medya", "Multimedia"], "Chat exportieren": ["Export chat", "Sohbeti dışa aktar", "Exportar chat"],
  "Gehe zu Datum": ["Go to date", "Tarihe git", "Ir a la fecha"], "Links & Dateien": ["Links & files", "Bağlantılar ve dosyalar", "Enlaces y archivos"], "Mitglieder": ["Members", "Üyeler", "Miembros"],
  "Gruppe verlassen": ["Leave group", "Gruptan çık", "Salir del grupo"], "Sprachnachricht": ["Voice message", "Sesli mesaj", "Mensaje de voz"], "Videonachricht": ["Video message", "Görüntülü mesaj", "Mensaje de vídeo"],
  "Gesendet": ["Sent", "Gönderildi", "Enviado"], "Rückgängig": ["Undo", "Geri al", "Deshacer"], "Kontakte suchen …": ["Search contacts …", "Kişi ara …", "Buscar contactos …"], "Kontakt suchen …": ["Search contacts …", "Kişi ara …", "Buscar contactos …"],
  "Alles gelesen ✓": ["All read ✓", "Hepsi okundu ✓", "Todo leído ✓"], "Keine anstehenden Termine.": ["No upcoming events.", "Yaklaşan etkinlik yok.", "No hay eventos próximos."],
  "Keine offenen Listen.": ["No open lists.", "Açık liste yok.", "No hay listas abiertas."], "Keine Erinnerungen.": ["No reminders.", "Hatırlatıcı yok.", "No hay recordatorios."],
  "Erwähnt": ["Mentioned", "Bahsedilen", "Mencionado"], "Favoriten": ["Favourites", "Favoriler", "Favoritos"], "Du": ["You", "Sen", "Tú"], "Erwähnungen": ["Mentions", "Bahsetmeler", "Menciones"],
  "Mehr anzeigen": ["Show more", "Daha fazla", "Mostrar más"], "Weniger anzeigen": ["Show less", "Daha az", "Mostrar menos"], "Kopiert": ["Copied", "Kopyalandı", "Copiado"],
};
function setupI18n() {
  const lang = prefs().lang || "de";
  if (lang === "de") return;
  const idx = { en: 0, tr: 1, es: 2 }[lang];
  const one = (k) => I18N[k]?.[idx] ?? null;
  const tr = (s) => {
    const k = s.trim(); if (!k) return null;
    const v = one(k); if (v) return s.replace(k, v);
    if (k.includes(" · ")) { const parts = k.split(" · "); const out = parts.map((x) => one(x.replace(/^[@★📁] /, "")) ? x.replace(x.replace(/^[@★📁] /, ""), one(x.replace(/^[@★📁] /, ""))) : x); return out.join(" · ") !== k ? s.replace(k, out.join(" · ")) : null; }
    return null;
  };
  const walk = (root) => {
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest(".bubble, .text, input, textarea, .preview, .title, .hit-text, .today-row span") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    const nodes = []; while (tw.nextNode()) nodes.push(tw.currentNode);
    for (const n of nodes) { const t = tr(n.nodeValue); if (t !== null && t !== n.nodeValue) n.nodeValue = t; }
    root.querySelectorAll?.("[placeholder],[title]").forEach((el) => {
      for (const a of ["placeholder", "title"]) { const v = el.getAttribute(a); if (v) { const t = tr(v); if (t !== null && t !== v) el.setAttribute(a, t); } }
    });
  };
  let queued = false;
  const run = () => { queued = false; walk(document.body); };
  new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(run); } }).observe(document.body, { childList: true, subtree: true });
  run();
}

/* ============================ Paket D: Fotos, Videos & Audio ============================ */
const TF_URL = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1";
let TF_MOD = null;
async function tfLib() {
  if (!TF_MOD) TF_MOD = import(TF_URL).then((T) => { try { T.env.allowLocalModels = false; } catch {} return T; });
  return TF_MOD;
}
const tfProgress = (label) => {
  let last = 0;
  return (p) => {
    if (p?.status !== "progress" || !p.total || p.total < 2e6) return;
    const pct = Math.round((p.loaded / p.total) * 100);
    if (pct - last >= 10 || pct === 100) { last = pct; toast(`${label}: Modell wird geladen … ${pct} %`); }
  };
};
const canvasToBlob = (cv, type = "image/jpeg", q = 0.9) => new Promise((res) => cv.toBlob(res, type, q));
function canvasFrom(img, maxSide = 2400) {
  const w = img.naturalWidth || img.videoWidth || img.width, h = img.naturalHeight || img.videoHeight || img.height;
  const r = Math.min(1, maxSide / Math.max(w, h));
  const c = document.createElement("canvas"); c.width = Math.round(w * r); c.height = Math.round(h * r);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c;
}
const PHOTO_FILTERS = {
  none: ["Original", "none"], bw: ["S/W", "grayscale(1) contrast(1.08)"], warm: ["Warm", "sepia(.35) saturate(1.25) brightness(1.03)"],
  cold: ["Kühl", "saturate(.9) hue-rotate(-14deg) brightness(1.05)"], vivid: ["Kräftig", "contrast(1.2) saturate(1.35)"],
  vintage: ["Vintage", "sepia(.55) contrast(.9) brightness(1.08) saturate(.9)"], bright: ["Hell", "brightness(1.18) contrast(.95)"],
};
const EDITOR_EMOJIS = "😀 😂 😍 🥳 😎 🤔 😴 😭 😡 👍 👏 🙏 💪 ❤️ 🔥 ✨ 🎉 ⭐ 💯 ✅ ❌ ❓ ➡️ ⬅️ ⬆️ ⬇️ 👀 🐶 🐱 🌸 🌞 🌈 🍕 🎂 ☕ ⚽ 🎵 📍".split(" ");

/* 1 / 2 / 5 / 67 / 102 – erweiterter Foto-Editor */
async function openImageEditor(file, opts = {}) {
  if (!S.activeId) return;
  const cid = S.activeId;
  const src = URL.createObjectURL(file);
  let img;
  try { img = await loadImage(src); } catch { URL.revokeObjectURL(src); toast("Bild konnte nicht geöffnet werden", true); return; }
  let base = canvasFrom(img, 2400);
  URL.revokeObjectURL(src);
  const COLORS = ["#ffffff", "#ef4444", "#facc15", "#22c55e", "#3b82f6", "#ec4899", "#111111"];
  const st = { layers: [], stack: [], filter: "none", mode: null, color: COLORS[1], once: false, hd: false, alt: "", cutout: false, crop: null, pixTmp: null, drag: null };
  const tools = [["edUndo", "undo", "Rückgängig"], ["edCrop", "crop", "Zuschneiden"], ["edRot", "rotate", "Drehen"], ["edFilter", "filterIc", "Filter"], ["edDraw", "brush", "Zeichnen"], ["edText", "text", "Text"], ["edEmoji", "emoji", "Emoji"], ["edPix", "pixel", "Verpixeln"], ["edCut", "cutout", "Freistellen"], ["edAlt", "altIc", "Bildbeschreibung"]];
  openViewer(`<div class="ed">
    <div class="ed-top ed-tools">${tools.map(([id, icn, t]) => `<button class="icon-btn" id="${id}" title="${t}">${ic(icn)}</button>`).join("")}</div>
    <div class="ed-sub" id="edSub" hidden></div>
    <div class="ed-stage"><canvas id="edCanvas"></canvas></div>
    <div class="ed-bottom">
      <button class="ed-once" id="edHd" title="HD-Qualität">HD</button>
      <button class="ed-once" id="edOnce" title="Einmal ansehen">${ic("once")}</button>
      <input id="edCaption" class="input" maxlength="500" placeholder="Bildunterschrift …" autocomplete="off">
      <button class="ed-send" id="edSend">${ic("send")}</button>
    </div></div>`);
  const cv = $("#edCanvas"), ctx = cv.getContext("2d");
  const sub = $("#edSub");
  const fsz = () => Math.round(Math.max(base.width, base.height) / 14);
  const setMode = (m) => {
    st.mode = st.mode === m ? null : m;
    ["edDraw", "edPix", "edCrop", "edText", "edEmoji", "edFilter"].forEach((id) => $("#" + id)?.classList.remove("on"));
    const map = { draw: "edDraw", pix: "edPix", crop: "edCrop", text: "edText", emoji: "edEmoji", filter: "edFilter" };
    if (st.mode) $("#" + map[st.mode])?.classList.add("on");
    st.crop = null;
    renderSub(); redraw();
  };
  const renderSub = () => {
    const m = st.mode;
    sub.hidden = !["draw", "pix", "crop", "emoji", "filter", "text"].includes(m);
    if (m === "draw" || m === "text") sub.innerHTML = `<div class="ed-colors">${COLORS.map((c) => `<button data-c="${c}" class="${st.color === c ? "on" : ""}" style="background:${c}"></button>`).join("")}</div>${m === "text" ? '<span class="ed-hint">Tippe ins Bild, um Text zu setzen</span>' : ""}`;
    if (m === "pix") sub.innerHTML = `<span class="ed-hint">Ziehe einen Rahmen über Gesichter oder Kennzeichen</span>${"FaceDetector" in window ? `<button class="chip" id="edFaces">Gesichter automatisch</button>` : ""}`;
    if (m === "crop") sub.innerHTML = `<span class="ed-hint">Bereich aufziehen</span><button class="chip" data-ratio="1">1:1</button><button class="chip" data-ratio="1.333">4:3</button><button class="chip" data-ratio="0.5625">9:16</button><button class="chip on" id="edCropOk">✓ Zuschneiden</button>`;
    if (m === "emoji") sub.innerHTML = `<div class="ed-emojis">${EDITOR_EMOJIS.map((e) => `<button data-emo="${e}">${e}</button>`).join("")}</div>`;
    if (m === "filter") sub.innerHTML = `<div class="ed-filters">${Object.entries(PHOTO_FILTERS).map(([k, [l]]) => `<button class="chip ${st.filter === k ? "on" : ""}" data-f="${k}">${l}</button>`).join("")}</div>`;
  };
  const pixelate = (x, y, w, h) => {
    x = Math.max(0, Math.round(x)); y = Math.max(0, Math.round(y)); w = Math.min(cv.width - x, Math.round(w)); h = Math.min(cv.height - y, Math.round(h));
    if (w < 2 || h < 2) return;
    const block = Math.max(6, Math.round(Math.max(cv.width, cv.height) / 70));
    const t = document.createElement("canvas"); t.width = Math.max(1, Math.round(w / block)); t.height = Math.max(1, Math.round(h / block));
    const tx = t.getContext("2d"); tx.drawImage(cv, x, y, w, h, 0, 0, t.width, t.height);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(t, 0, 0, t.width, t.height, x, y, w, h); ctx.imageSmoothingEnabled = true;
  };
  const drawItem = (it) => {
    ctx.save();
    ctx.font = `${it.type === "text" ? "700 " : ""}${it.size}px ${it.type === "text" ? "system-ui, sans-serif" : "serif"}`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    if (it.type === "text") {
      ctx.lineWidth = Math.max(3, it.size / 9); ctx.strokeStyle = it.color === "#111111" ? "#ffffff" : "rgba(0,0,0,.75)"; ctx.lineJoin = "round";
      ctx.strokeText(it.text, it.x, it.y); ctx.fillStyle = it.color; ctx.fillText(it.text, it.x, it.y);
    } else ctx.fillText(it.text, it.x, it.y);
    ctx.restore();
  };
  function redraw() {
    if (cv.width !== base.width || cv.height !== base.height) { cv.width = base.width; cv.height = base.height; }
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.filter = PHOTO_FILTERS[st.filter][1]; ctx.drawImage(base, 0, 0); ctx.filter = "none";
    ctx.lineCap = ctx.lineJoin = "round";
    for (const l of st.layers) {
      if (l.kind === "pix") pixelate(l.x, l.y, l.w, l.h);
      if (l.kind === "stroke") {
        ctx.strokeStyle = l.c; ctx.lineWidth = l.w;
        ctx.beginPath(); l.p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        if (l.p.length === 1) ctx.lineTo(l.p[0][0] + 0.1, l.p[0][1]);
        ctx.stroke();
      }
      if (l.kind === "item") drawItem(l);
    }
    const r = st.crop || st.pixTmp;
    if (r) {
      ctx.save(); ctx.strokeStyle = "#fff"; ctx.lineWidth = Math.max(2, cv.width / 300); ctx.setLineDash([12, 8]);
      if (st.crop) { ctx.fillStyle = "rgba(0,0,0,.5)"; ctx.fillRect(0, 0, cv.width, r.y); ctx.fillRect(0, r.y + r.h, cv.width, cv.height); ctx.fillRect(0, r.y, r.x, r.h); ctx.fillRect(r.x + r.w, r.y, cv.width, r.h); }
      ctx.strokeRect(r.x, r.y, r.w, r.h); ctx.restore();
    }
  }
  const composite = () => { const c = document.createElement("canvas"); c.width = cv.width; c.height = cv.height; const s = { crop: st.crop, pix: st.pixTmp }; st.crop = null; st.pixTmp = null; redraw(); c.getContext("2d").drawImage(cv, 0, 0); st.crop = s.crop; st.pixTmp = s.pix; return c; };
  const bake = (next) => { st.stack.push({ kind: "base", base, layers: st.layers, filter: st.filter, cutout: st.cutout }); base = next; st.layers = []; st.filter = "none"; st.crop = null; redraw(); };
  const addLayer = (l) => { st.layers.push(l); st.stack.push({ kind: "layer" }); redraw(); };
  redraw();
  const pos = (e) => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) * (cv.width / b.width), (e.clientY - b.top) * (cv.height / b.height)]; };
  const hitItem = ([x, y]) => [...st.layers].reverse().find((l) => l.kind === "item" && Math.abs(l.x - x) < Math.max(l.size, (l.text.length * l.size) / 3.2) && Math.abs(l.y - y) < l.size * 0.7);
  let down = null;
  cv.addEventListener("pointerdown", (e) => {
    const p = pos(e); cv.setPointerCapture(e.pointerId);
    const it = (!st.mode || st.mode === "text" || st.mode === "emoji") && hitItem(p);
    if (it) { st.drag = { it, dx: it.x - p[0], dy: it.y - p[1] }; return; }
    down = p;
    if (st.mode === "draw") { const s = { kind: "stroke", c: st.color, w: Math.max(4, cv.width / 120), p: [p] }; addLayer(s); st.cur = s; }
  });
  cv.addEventListener("pointermove", (e) => {
    const p = pos(e);
    if (st.drag) { st.drag.it.x = p[0] + st.drag.dx; st.drag.it.y = p[1] + st.drag.dy; redraw(); return; }
    if (!down) return;
    if (st.mode === "draw" && st.cur) { st.cur.p.push(p); redraw(); }
    if (st.mode === "pix" || st.mode === "crop") {
      const r = { x: Math.min(down[0], p[0]), y: Math.min(down[1], p[1]), w: Math.abs(p[0] - down[0]), h: Math.abs(p[1] - down[1]) };
      if (st.mode === "pix") st.pixTmp = r; else st.crop = r;
      redraw();
    }
  });
  cv.addEventListener("pointerup", async (e) => {
    const p = pos(e);
    if (st.drag) { st.drag = null; return; }
    const start = down; down = null; st.cur = null;
    if (st.mode === "pix" && st.pixTmp) { const r = st.pixTmp; st.pixTmp = null; if (r.w > 6 && r.h > 6) addLayer({ kind: "pix", ...r }); else redraw(); }
    if (st.mode === "text" && start && Math.hypot(p[0] - start[0], p[1] - start[1]) < 12) {
      const t = await askText({ title: "Text aufs Bild", max: 60, placeholder: "Dein Text", button: "Einfügen" });
      if (t) addLayer({ kind: "item", type: "text", text: t, x: p[0], y: p[1], size: fsz(), color: st.color });
    }
  });
  $("#edUndo").onclick = () => {
    const last = st.stack.pop(); if (!last) return;
    if (last.kind === "layer") st.layers.pop();
    else { base = last.base; st.layers = last.layers; st.filter = last.filter; st.cutout = last.cutout; }
    redraw();
  };
  $("#edDraw").onclick = () => setMode("draw");
  $("#edText").onclick = () => setMode("text");
  $("#edEmoji").onclick = () => setMode("emoji");
  $("#edPix").onclick = () => setMode("pix");
  $("#edFilter").onclick = () => setMode("filter");
  $("#edCrop").onclick = () => setMode("crop");
  $("#edRot").onclick = () => {
    const c0 = composite(), c = document.createElement("canvas"); c.width = c0.height; c.height = c0.width;
    const x = c.getContext("2d"); x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(c0, 0, 0);
    bake(c);
  };
  $("#edAlt").onclick = async () => {
    const t = await askText({ title: "Bildbeschreibung", value: st.alt, max: 300, placeholder: "z. B. Hund spielt im Schnee", hint: "Wird von Bildschirmlesern vorgelesen.", button: "Speichern" });
    if (t !== null && t !== undefined) { st.alt = t.trim(); $("#edAlt").classList.toggle("on", !!st.alt); }
  };
  $("#edCut").onclick = async () => {
    const btn = $("#edCut"); btn.disabled = true; btn.classList.add("busy");
    toast("Hintergrund wird entfernt … (beim ersten Mal wird ein Modell geladen)");
    try { const out = await removeBackground(composite()); bake(out); st.cutout = true; renderStickerBtn(); toast("Freigestellt ✓"); }
    catch (er) { console.warn(er); toast("Freistellen klappt auf diesem Gerät nicht.", true); }
    finally { if ($("#edCut")) { btn.disabled = false; btn.classList.remove("busy"); } }
  };
  const renderStickerBtn = () => {
    if ($("#edSticker")) return;
    const b = document.createElement("button"); b.className = "ed-once"; b.id = "edSticker"; b.title = "Als Sticker senden"; b.innerHTML = ic("sticker");
    $("#edHd").before(b);
    b.onclick = async () => {
      const c = composite(), s = document.createElement("canvas"), side = 320, r = Math.min(side / c.width, side / c.height);
      s.width = s.height = side; s.getContext("2d").drawImage(c, (side - c.width * r) / 2, (side - c.height * r) / 2, c.width * r, c.height * r);
      let data = s.toDataURL("image/webp", 0.85); if (!data.startsWith("data:image/webp")) data = s.toDataURL("image/png");
      closeViewer(); addSticker(data); await sendSticker(data);
    };
  };
  sub.onclick = async (e) => {
    const c = e.target.closest("[data-c]");
    if (c) { st.color = c.dataset.c; renderSub(); return; }
    const em = e.target.closest("[data-emo]");
    if (em) { addLayer({ kind: "item", type: "emoji", text: em.dataset.emo, x: cv.width / 2, y: cv.height / 2, size: fsz() * 1.6 }); toast("Emoji verschieben: einfach ziehen"); return; }
    const f = e.target.closest("[data-f]");
    if (f) { st.stack.push({ kind: "base", base, layers: st.layers, filter: st.filter, cutout: st.cutout }); st.filter = f.dataset.f; renderSub(); redraw(); return; }
    const ra = e.target.closest("[data-ratio]");
    if (ra) { const q = Number(ra.dataset.ratio); let w = cv.width, h = w / q; if (h > cv.height) { h = cv.height; w = h * q; } st.crop = { x: (cv.width - w) / 2, y: (cv.height - h) / 2, w, h }; redraw(); return; }
    if (e.target.closest("#edCropOk")) {
      const r = st.crop; if (!r || r.w < 20 || r.h < 20) { toast("Zieh zuerst einen Bereich auf."); return; }
      const c0 = composite(), c2 = document.createElement("canvas"); c2.width = Math.round(r.w); c2.height = Math.round(r.h);
      c2.getContext("2d").drawImage(c0, r.x, r.y, r.w, r.h, 0, 0, c2.width, c2.height);
      st.mode = null; bake(c2); renderSub(); $("#edCrop").classList.remove("on"); return;
    }
    if (e.target.closest("#edFaces")) {
      try {
        const faces = await new window.FaceDetector({ fastMode: true }).detect(base);
        if (!faces.length) { toast("Keine Gesichter gefunden"); return; }
        faces.forEach((f2) => { const b = f2.boundingBox; addLayer({ kind: "pix", x: b.x - b.width * 0.1, y: b.y - b.height * 0.15, w: b.width * 1.2, h: b.height * 1.3 }); });
        toast(`${faces.length} ${faces.length === 1 ? "Gesicht" : "Gesichter"} verpixelt`);
      } catch { toast("Automatische Erkennung nicht verfügbar", true); }
    }
  };
  $("#edHd").onclick = () => { st.hd = !st.hd; $("#edHd").classList.toggle("on", st.hd); toast(st.hd ? "HD: Foto wird in Originalqualität gesendet" : "HD aus"); };
  $("#edOnce").onclick = () => {
    st.once = !st.once; $("#edOnce").classList.toggle("on", st.once);
    $("#edCaption").disabled = st.once;
    toast(st.once ? "Einmal ansehen: Das Foto kann nur einmal geöffnet werden" : "Einmal ansehen aus");
  };
  if (opts.caption) $("#edCaption").value = opts.caption;
  $("#edSend").onclick = async () => {
    const caption = $("#edCaption").value.trim();
    const out = composite();
    const png = st.cutout;
    const blob = await canvasToBlob(out, png ? "image/png" : "image/jpeg", st.hd ? 0.93 : 0.86);
    closeViewer();
    if (!blob) { toast("Bild konnte nicht erstellt werden", true); return; }
    setProgress(0.1);
    const alt = st.alt ? { alt: st.alt.slice(0, 300) } : {};
    try {
      S.stickBottom = true;
      if (st.once) {
        const ref = doc(collection(db, "chats", cid, "messages"));
        const count = await uploadChunks(cid, ref.id, blob);
        await writeMessage(cid, { type: "image", once: true, chunks: count, size: blob.size, mime: blob.type }, "📸 Foto (einmal ansehen)", ref);
      } else if (st.hd) {
        if (blob.size > MAX_FILE_MB * 1048576) throw new Error("HD-Foto ist zu groß");
        const ref = doc(collection(db, "chats", cid, "messages"));
        const preview = await compressImage(blob, 640, 160000);
        const count = await uploadChunks(cid, ref.id, blob);
        await writeMessage(cid, { type: "image", image: preview, hd: true, chunks: count, size: blob.size, mime: blob.type, ...alt, ...(caption ? { text: caption } : {}) }, caption ? "📷 " + caption.slice(0, 100) : "📷 Foto (HD)", ref);
      } else {
        let data;
        if (png) { const s = canvasFrom(out, 1280); data = s.toDataURL("image/webp", 0.82); if (!data.startsWith("data:image/webp") || data.length > 900000) data = await compressImage(blob); }
        else data = await compressImage(blob);
        await writeMessage(cid, { type: "image", image: data, ...alt, ...(caption ? { text: caption } : {}) }, caption ? "📷 " + caption.slice(0, 100) : "📷 Foto");
      }
    } catch (e) { sendFailed(e); }
    finally { setProgress(null); }
  };
}

/* 102 Hintergrund entfernen (läuft auf dem Gerät) */
async function removeBackground(canvas) {
  const T = await tfLib();
  S.bgRemover ||= T.pipeline("background-removal", "briaai/RMBG-1.4", { dtype: "q8", progress_callback: tfProgress("Freistellen") });
  const seg = await S.bgRemover;
  const small = canvasFrom(canvas, 1024);
  const url = URL.createObjectURL(await canvasToBlob(small, "image/png"));
  try {
    const res = await seg(url);
    const out = (Array.isArray(res) ? res[0] : res).toCanvas();
    const c = document.createElement("canvas"); c.width = canvas.width; c.height = canvas.height;
    const x = c.getContext("2d");
    // Maske hochskalieren und auf das Original anwenden (volle Auflösung bleibt erhalten)
    x.drawImage(out, 0, 0, c.width, c.height);
    x.globalCompositeOperation = "source-in";
    x.drawImage(canvas, 0, 0);
    return c;
  } finally { URL.revokeObjectURL(url); }
}

/* 3 Album-Ansicht */
function albumable(m) {
  return m && m.type === "image" && !m.once && !m.sticker && !m.text && !m.replyTo && !m.deleted && !m.forwarded && safeImg(m.image);
}
function albumHtml(grp, mine, showSender) {
  const last = grp[grp.length - 1];
  const shown = grp.slice(0, 4), more = grp.length - 4;
  const t = hhmm(toDate(last.createdAt) || new Date());
  return `<div class="msg ${mine ? "mine" : "theirs"} album-msg">
    ${showSender ? `<div class="sender">${senderLabel(last.senderId)}</div>` : ""}
    <div class="bubble album n${Math.min(4, grp.length)}">${shown.map((m, i) => `<div class="atile${S.select?.has(m.id) ? " sel" : ""}" id="m-${esc(m.id)}" data-mid="${esc(m.id)}">
      <img data-img ${m.hd ? `data-hd="${esc(m.id)}"` : ""} data-gid="${esc(m.id)}" src="${safeImg(m.image)}" alt="${esc(m.alt || "Foto")}" loading="lazy">
      ${i === 3 && more > 0 ? `<span class="amore" data-img data-gid="${esc(m.id)}">+${more}</span>` : ""}${m.hd ? '<span class="hd-badge">HD</span>' : ""}</div>`).join("")}
      <span class="meta overlay">${t}${mine ? tickHtml(last) : ""}</span>
    </div>
    <div data-mid="${esc(last.id)}">${reactionsHtml(last)}</div>
  </div>`;
}

/* 72 Diashow / Galerie, 105 Text erkennen, 106 QR-Codes in Fotos */
const GAL = { list: [], i: 0, timer: null };
function galleryList() {
  return (S.msgs || []).filter((m) => m.type === "image" && !m.once && !m.sticker && !m.deleted && safeImg(m.image) && !hiddenMsgs().has(m.id))
    .map((m) => ({ id: m.id, src: safeImg(m.image), hd: !!m.hd, alt: m.alt || "", mime: m.mime || "image/jpeg", from: nameOf(m.senderId), at: toDate(m.createdAt) }));
}
function openGallery(startId, { play = false, src = "", list = null } = {}) {
  GAL.list = list || galleryList();
  if (!GAL.list.length) {
    if (src) { openViewer(`<img src="${safeImg(src)}" alt="">`); return; }
    toast("In diesem Chat gibt es noch keine Fotos."); return;
  }
  GAL.i = Math.max(0, GAL.list.findIndex((x) => x.id === startId));
  openViewer(`<div class="gal">
    <div class="gal-stage" id="galStage"><img id="galImg" alt=""><span class="hd-badge big" id="galHd" hidden>HD</span></div>
    <div class="gal-info" id="galInfo"></div>
    <div class="gal-qr" id="galQr" hidden></div>
    <div class="gal-bar">
      <button class="icon-btn" id="galPrev" title="Zurück">${ic("back")}</button>
      <button class="icon-btn" id="galPlay" title="Diashow">${ic("play")}</button>
      <button class="icon-btn" id="galOcr" title="Text erkennen">${ic("text")}</button>
      <button class="icon-btn" id="galSave" title="Speichern">${ic("download")}</button>
      ${navigator.share ? `<button class="icon-btn" id="galShare" title="Teilen">${ic("share")}</button>` : ""}
      <button class="icon-btn" id="galNext" title="Weiter" style="transform:scaleX(-1)">${ic("back")}</button>
    </div></div>`);
  S.viewerCleanup = () => { clearInterval(GAL.timer); GAL.timer = null; };
  if (S.activeChat?.noForward) { $("#galSave")?.remove(); $("#galShare")?.remove(); $("#galOcr")?.remove(); }
  const show = async () => {
    const it = GAL.list[GAL.i]; if (!it) return;
    const im = $("#galImg"); if (!im) return;
    im.src = it.src; im.alt = it.alt || "Foto";
    $("#galHd").hidden = true; $("#galQr").hidden = true;
    $("#galInfo").innerHTML = `<b>${esc(it.from)}</b> · ${it.at ? (sameDay(it.at, new Date()) ? hhmm(it.at) : `${chatTime(it.at)} ${hhmm(it.at)}`) : ""} · ${GAL.i + 1}/${GAL.list.length}${it.alt ? `<br><span class="gal-alt">${esc(it.alt)}</span>` : ""}`;
    if (it.hd) {
      try { const url = await loadMedia(S.activeId, it.id, it.mime); if (GAL.list[GAL.i] === it && $("#galImg")) { $("#galImg").src = url; $("#galHd").hidden = false; it.full = url; } } catch {}
    }
    scanImageQr($("#galImg"), it);
  };
  const go = (d) => { GAL.i = (GAL.i + d + GAL.list.length) % GAL.list.length; show(); };
  $("#galPrev").onclick = () => go(-1);
  $("#galNext").onclick = () => go(1);
  const togglePlay = () => {
    if (GAL.timer) { clearInterval(GAL.timer); GAL.timer = null; $("#galPlay").innerHTML = ic("play"); return; }
    $("#galPlay").innerHTML = ic("pause");
    GAL.timer = setInterval(() => { if ($("#galImg")) go(1); else { clearInterval(GAL.timer); GAL.timer = null; } }, 3000);
  };
  $("#galPlay").onclick = togglePlay;
  $("#galOcr").onclick = () => ocrImage($("#galImg").src);
  $("#galSave").onclick = () => { const it = GAL.list[GAL.i]; saveBlobUrl(it.full || it.src, `nexa-foto-${GAL.i + 1}.${(it.full ? it.mime : "image/jpeg").includes("png") ? "png" : "jpg"}`, it.mime); };
  $("#galShare")?.addEventListener("click", async () => {
    const it = GAL.list[GAL.i];
    try { const b = await (await fetch(it.full || it.src)).blob(); const f = new File([b], "nexa-foto.jpg", { type: b.type || "image/jpeg" }); await navigator.share({ files: [f] }); } catch {}
  });
  let sx = null;
  $("#galStage").addEventListener("pointerdown", (e) => { sx = e.clientX; });
  $("#galStage").addEventListener("pointerup", (e) => { if (sx === null) return; const dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); });
  show();
  if (play) togglePlay();
}
async function scanImageQr(imgEl, it) {
  try {
    if (!imgEl.complete) await new Promise((r) => { imgEl.onload = r; imgEl.onerror = r; });
    let text = "";
    if ("BarcodeDetector" in window) {
      const codes = await new window.BarcodeDetector({ formats: ["qr_code"] }).detect(imgEl).catch(() => []);
      text = codes[0]?.rawValue || "";
    }
    if (!text) {
      if (!window.jsQR) await loadScript(SCAN_LIB).catch(() => {});
      if (window.jsQR) {
        const c = canvasFrom(imgEl, 1000), d = c.getContext("2d").getImageData(0, 0, c.width, c.height);
        text = window.jsQR(d.data, c.width, c.height)?.data || "";
      }
    }
    const box = $("#galQr");
    if (!text || !box || GAL.list[GAL.i] !== it) return;
    const isUrl = /^https?:\/\//i.test(text);
    box.hidden = false;
    box.innerHTML = `${ic("qr")}<span class="gq-text">${esc(text.slice(0, 120))}</span>${isUrl ? '<button class="chip" data-q="open">Öffnen</button>' : ""}<button class="chip" data-q="copy">Kopieren</button>`;
    box.onclick = (e) => {
      const b = e.target.closest("[data-q]"); if (!b) return;
      if (b.dataset.q === "copy") navigator.clipboard?.writeText(text).then(() => toast("Kopiert"));
      if (b.dataset.q === "open") {
        if (linkRisk(text) && !confirm(`Vorsicht – dieser Link wirkt verdächtig:\n${text}\n\nTrotzdem öffnen?`)) return;
        window.open(text, "_blank", "noopener");
      }
    };
  } catch {}
}
async function ocrImage(src) {
  openSheet(`<h2>${ic("text")} Text im Bild</h2><div id="ocrOut" class="ocr-out"><span class="spinner small"></span> Text wird erkannt … (beim ersten Mal werden Sprachdaten geladen)</div>`);
  try {
    if (!window.Tesseract) await loadScript("https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js");
    const res = await window.Tesseract.recognize(src, "deu+eng", { logger: (m) => { if (m.status === "recognizing text" && $("#ocrOut")) $("#ocrOut").innerHTML = `<span class="spinner small"></span> Erkenne Text … ${Math.round(m.progress * 100)} %`; } });
    const text = (res?.data?.text || "").trim();
    if (!$("#ocrOut")) return;
    if (!text) { $("#ocrOut").textContent = "Kein Text gefunden."; return; }
    $("#ocrOut").innerHTML = `<textarea class="input ocr-text" rows="8">${esc(text)}</textarea><button class="btn-primary" id="ocrCopy">${ic("copy")} Text kopieren</button>`;
    $("#ocrCopy").onclick = () => navigator.clipboard?.writeText($(".ocr-text").value).then(() => { toast("Kopiert"); closeSheet(); });
  } catch { if ($("#ocrOut")) $("#ocrOut").textContent = "Texterkennung ist gerade nicht möglich (Internet nötig beim ersten Mal)."; }
}

/* 6 Sprachnachricht als Text */
const transcripts = () => LS.get("nexa-transcripts", {});
async function transcribeMessage(m) {
  if (transcripts()[m.id]) { const t = transcripts(); delete t[m.id]; LS.set("nexa-transcripts", t); rerenderMessages(); return; }
  S.transcribing = m.id; rerenderMessages();
  try {
    const url = await loadMedia(S.activeId, m.id, m.mime || "audio/webm");
    const ac = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
    const buf = await ac.decodeAudioData(await (await fetch(url)).arrayBuffer());
    ac.close();
    let data = buf.getChannelData(0);
    if (buf.numberOfChannels > 1) { const b2 = buf.getChannelData(1); data = data.map((v, i) => (v + b2[i]) / 2); }
    const T = await tfLib();
    S.asr ||= T.pipeline("automatic-speech-recognition", "Xenova/whisper-tiny", { dtype: "q8", progress_callback: tfProgress("Umwandeln") });
    const asr = await S.asr;
    const out = await asr(data, { language: "german", task: "transcribe", chunk_length_s: 30, stride_length_s: 5 });
    const text = String(out?.text || "").trim() || "(nichts verstanden)";
    LS.set("nexa-transcripts", { ...transcripts(), [m.id]: text.slice(0, 4000) });
  } catch (e) { console.warn(e); toast("Umwandeln klappt gerade nicht (beim ersten Mal wird ein Modell geladen).", true); }
  finally { S.transcribing = null; rerenderMessages(); }
}

/* 7 Übersetzen (eingebaute Übersetzung des Browsers) */
async function translateMessage(m) {
  const text = m.text || "";
  const target = prefs().lang && prefs().lang !== "de" ? prefs().lang : "de";
  openSheet(`<h2>${ic("language")} Übersetzen</h2><div class="menu-preview">${esc(text.slice(0, 400))}</div><div id="trOut" class="ocr-out"><span class="spinner small"></span> Übersetze …</div>`);
  const out = (h) => { if ($("#trOut")) $("#trOut").innerHTML = h; };
  try {
    let source = "";
    if ("LanguageDetector" in self) {
      const det = await self.LanguageDetector.create();
      source = (await det.detect(text))[0]?.detectedLanguage || "";
    }
    if (!source) source = /[äöüß]|\b(und|der|die|das|ist|nicht|ich)\b/i.test(text) ? "de" : "en";
    const tgt = source === target ? (target === "de" ? "en" : "de") : target;
    if ("Translator" in self) {
      const av = await self.Translator.availability({ sourceLanguage: source, targetLanguage: tgt });
      if (av !== "unavailable") {
        const tr = await self.Translator.create({ sourceLanguage: source, targetLanguage: tgt });
        const res = await tr.translate(text);
        out(`<p class="tr-res">${esc(res)}</p><p class="muted small">${source.toUpperCase()} → ${tgt.toUpperCase()} · direkt auf dem Gerät übersetzt</p><button class="btn-ghost full" id="trCopy">${ic("copy")} Übersetzung kopieren</button>`);
        $("#trCopy").onclick = () => navigator.clipboard?.writeText(res).then(() => toast("Kopiert"));
        return;
      }
    }
    const link = `https://translate.google.com/?sl=auto&tl=${tgt}&text=${encodeURIComponent(text.slice(0, 2000))}&op=translate`;
    out(`<p class="muted">Dieses Gerät kann nicht selbst übersetzen.</p><p class="muted small">Du kannst den Text bei einem Übersetzungsdienst öffnen – dabei wird nur dieser Text dorthin geschickt, nicht deine ID.</p><a class="btn-ghost full" href="${link}" target="_blank" rel="noopener noreferrer">${ic("link")} Im Übersetzer öffnen</a>`);
  } catch { out('<p class="muted">Übersetzen klappt gerade nicht.</p>'); }
}

/* 37 Stimmverzerrer */
const VOICE_FX = { none: "Normal", high: "🐭 Hoch", low: "🐻 Tief", robot: "🤖 Roboter", echo: "🏔️ Echo" };
async function applyVoiceEffect(blob, fx) {
  const ac = new (window.AudioContext || window.webkitAudioContext)();
  const buf = await ac.decodeAudioData(await blob.arrayBuffer());
  const rate = fx === "high" ? 1.4 : fx === "low" ? 0.75 : 1;
  const sr = buf.sampleRate, len = Math.ceil((buf.duration / rate + (fx === "echo" ? 1.2 : 0)) * sr);
  const off = new OfflineAudioContext(1, len, sr);
  const s = off.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
  if (fx === "robot") {
    const g = off.createGain(); g.gain.value = 0;
    const osc = off.createOscillator(); osc.frequency.value = 50; osc.connect(g.gain); osc.start();
    s.connect(g); g.connect(off.destination);
  } else if (fx === "echo") {
    const d = off.createDelay(1); d.delayTime.value = 0.26;
    const fb = off.createGain(); fb.gain.value = 0.4;
    s.connect(off.destination); s.connect(d); d.connect(fb); fb.connect(d); d.connect(off.destination);
  } else s.connect(off.destination);
  s.start();
  const rendered = await off.startRendering();
  // Wieder als kleine Opus-Datei aufnehmen (läuft in Echtzeit, aber stumm)
  const dest = ac.createMediaStreamDestination();
  const src2 = ac.createBufferSource(); src2.buffer = rendered; src2.connect(dest);
  const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find((t) => MediaRecorder.isTypeSupported?.(t)) || "";
  const rec = new MediaRecorder(dest.stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
  const parts = [];
  rec.ondataavailable = (e) => { if (e.data?.size) parts.push(e.data); };
  const done = new Promise((r) => { rec.onstop = r; });
  rec.start(500); src2.start();
  await new Promise((r) => { src2.onended = r; });
  rec.stop(); await done; ac.close().catch(() => {});
  return { blob: new Blob(parts, { type: rec.mimeType || "audio/webm" }), dur: rendered.duration };
}

/* 104 Stille überspringen */
const silenceCache = new Map();
async function silenceRanges(id, url) {
  if (silenceCache.has(id)) return silenceCache.get(id);
  const p = (async () => {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const buf = await ac.decodeAudioData(await (await fetch(url)).arrayBuffer());
    ac.close().catch(() => {});
    const d = buf.getChannelData(0), sr = buf.sampleRate, win = Math.round(sr * 0.05);
    const rms = [];
    for (let i = 0; i < d.length; i += win) { let s = 0; const e = Math.min(d.length, i + win); for (let j = i; j < e; j++) s += d[j] * d[j]; rms.push(Math.sqrt(s / (e - i))); }
    const sorted = [...rms].sort((a, b) => a - b), floor = sorted[Math.floor(sorted.length * 0.1)] || 0, peak = sorted[Math.floor(sorted.length * 0.95)] || 0.01;
    const thr = Math.max(0.006, floor + (peak - floor) * 0.08);
    const out = []; let st2 = -1;
    rms.forEach((v, i) => { if (v < thr) { if (st2 < 0) st2 = i; } else { if (st2 >= 0 && i - st2 >= 14) out.push([st2 * 0.05 + 0.15, i * 0.05 - 0.1]); st2 = -1; } });
    return out;
  })().catch(() => []);
  silenceCache.set(id, p);
  return p;
}

/* 38 Dokumentenscanner */
function solveHomography(srcPts, dstPts) {
  // findet H mit dst = H * src (8 Unbekannte)
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = srcPts[i], [u, v] = dstPts[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  const n = 8;
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < n; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; }
  }
  return b.map((v, i) => v / A[i][i]).concat(1);
}
function warpDocument(srcCanvas, quad, mode) {
  const d = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1]);
  let W = Math.max(d(quad[0], quad[1]), d(quad[3], quad[2])), H = Math.max(d(quad[0], quad[3]), d(quad[1], quad[2]));
  const sc = Math.min(1.6, 1754 / Math.max(W, H)); W = Math.round(W * sc); H = Math.round(H * sc);
  const h = solveHomography([[0, 0], [W, 0], [W, H], [0, H]], quad);
  const sctx = srcCanvas.getContext("2d"), sd = sctx.getImageData(0, 0, srcCanvas.width, srcCanvas.height).data, sw = srcCanvas.width, sh = srcCanvas.height;
  const out = document.createElement("canvas"); out.width = W; out.height = H;
  const octx = out.getContext("2d"), od = octx.createImageData(W, H), o = od.data;
  const lum = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const z = h[6] * x + h[7] * y + 1, sx = (h[0] * x + h[1] * y + h[2]) / z, sy = (h[3] * x + h[4] * y + h[5]) / z;
    const ix = Math.min(sw - 1, Math.max(0, sx | 0)), iy = Math.min(sh - 1, Math.max(0, sy | 0));
    const si = (iy * sw + ix) * 4, oi = (y * W + x) * 4;
    o[oi] = sd[si]; o[oi + 1] = sd[si + 1]; o[oi + 2] = sd[si + 2]; o[oi + 3] = 255;
    lum[y * W + x] = 0.299 * sd[si] + 0.587 * sd[si + 1] + 0.114 * sd[si + 2];
  }
  if (mode !== "color") {
    // Hintergrund (Papierhelligkeit) grob schätzen und ausgleichen
    const bs = 32, bw = Math.ceil(W / bs), bh = Math.ceil(H / bs), bg = new Float32Array(bw * bh);
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
      let mx = 0; for (let y = by * bs; y < Math.min(H, by * bs + bs); y += 2) for (let x = bx * bs; x < Math.min(W, bx * bs + bs); x += 2) mx = Math.max(mx, lum[y * W + x]);
      bg[by * bw + bx] = Math.max(60, mx);
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      let v = Math.min(255, (lum[i] / bg[((y / bs) | 0) * bw + ((x / bs) | 0)]) * 255);
      if (mode === "bw") v = v > 170 ? 255 : v < 110 ? 0 : (v - 110) * 4.25;
      else v = Math.max(0, Math.min(255, (v - 40) * 1.2));
      o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = v;
    }
  }
  octx.putImageData(od, 0, 0);
  return out;
}
async function openScanner(pages = []) {
  if (!S.activeId) return;
  const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*"; inp.capture = "environment";
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) { if (pages.length) scanPages(pages); return; }
    const url = URL.createObjectURL(f);
    let img; try { img = await loadImage(url); } catch { toast("Bild konnte nicht geöffnet werden", true); return; } finally { URL.revokeObjectURL(url); }
    const cvs = canvasFrom(img, 2000);
    const inset = 0.06;
    const q = [[cvs.width * inset, cvs.height * inset], [cvs.width * (1 - inset), cvs.height * inset], [cvs.width * (1 - inset), cvs.height * (1 - inset)], [cvs.width * inset, cvs.height * (1 - inset)]];
    let mode = "gray";
    openViewer(`<div class="ed scan">
      <div class="ed-top"><span class="ed-hint">Ziehe die 4 Ecken auf die Ecken des Blatts</span></div>
      <div class="ed-stage"><div class="scan-wrap" id="scWrap"><canvas id="scCv"></canvas>${[0, 1, 2, 3].map((i) => `<span class="scan-h" data-h="${i}"></span>`).join("")}<svg class="scan-poly" id="scPoly"><polygon/></svg></div></div>
      <div class="ed-sub"><button class="chip" data-m="color">Farbe</button><button class="chip on" data-m="gray">Graustufen</button><button class="chip" data-m="bw">Schwarz/Weiß</button></div>
      <div class="ed-bottom"><span style="flex:1" class="muted small">Seite ${pages.length + 1}</span><button class="ed-send" id="scOk">${ic("check")}</button></div></div>`);
    const cv = $("#scCv"); cv.width = cvs.width; cv.height = cvs.height; cv.getContext("2d").drawImage(cvs, 0, 0);
    const wrap = $("#scWrap");
    const place = () => {
      const b = cv.getBoundingClientRect(), wb = wrap.getBoundingClientRect(), k = b.width / cv.width;
      wrap.querySelectorAll("[data-h]").forEach((h) => { const [x, y] = q[Number(h.dataset.h)]; h.style.left = b.left - wb.left + x * k + "px"; h.style.top = b.top - wb.top + y * k + "px"; });
      const poly = $("#scPoly"); poly.setAttribute("viewBox", `0 0 ${wb.width} ${wb.height}`); poly.style.width = wb.width + "px"; poly.style.height = wb.height + "px";
      poly.querySelector("polygon").setAttribute("points", q.map(([x, y]) => `${b.left - wb.left + x * k},${b.top - wb.top + y * k}`).join(" "));
    };
    requestAnimationFrame(place);
    let drag = null;
    wrap.addEventListener("pointerdown", (e) => { const h = e.target.closest("[data-h]"); if (!h) return; drag = Number(h.dataset.h); wrap.setPointerCapture(e.pointerId); });
    wrap.addEventListener("pointermove", (e) => {
      if (drag === null) return;
      const b = cv.getBoundingClientRect(), k = cv.width / b.width;
      q[drag] = [Math.max(0, Math.min(cv.width, (e.clientX - b.left) * k)), Math.max(0, Math.min(cv.height, (e.clientY - b.top) * k))];
      place();
    });
    wrap.addEventListener("pointerup", () => { drag = null; });
    document.querySelector(".scan .ed-sub").onclick = (e) => { const c = e.target.closest("[data-m]"); if (!c) return; mode = c.dataset.m; document.querySelectorAll(".scan [data-m]").forEach((x) => x.classList.toggle("on", x === c)); };
    $("#scOk").onclick = async () => {
      $("#scOk").disabled = true; toast("Seite wird begradigt …");
      await new Promise((r) => setTimeout(r, 30));
      const page = warpDocument(cvs, q, mode);
      closeViewer();
      scanPages([...pages, page]);
    };
  };
  inp.click();
}
function scanPages(pages) {
  openSheet(`<h2>${ic("scan")} Scan · ${pages.length} ${pages.length === 1 ? "Seite" : "Seiten"}</h2>
    <div class="scan-thumbs">${pages.map((p, i) => `<div class="scan-th"><img src="${p.toDataURL("image/jpeg", 0.5)}" alt="Seite ${i + 1}"><button data-del="${i}">${ic("close")}</button></div>`).join("")}</div>
    <button class="btn-ghost full" id="scAdd">${ic("add")} Weitere Seite scannen</button>
    <button class="btn-primary" id="scPdf">${ic("file")} Als PDF senden</button>
    <button class="btn-ghost full" id="scImg">${ic("image")} Als ${pages.length > 1 ? "Fotos" : "Foto"} senden</button>`);
  $("#sheetBody").onclick = async (e) => {
    const del = e.target.closest("[data-del]");
    if (del) { pages.splice(Number(del.dataset.del), 1); if (pages.length) scanPages(pages); else closeSheet(); return; }
    if (e.target.closest("#scAdd")) { closeSheet(); openScanner(pages); }
    if (e.target.closest("#scPdf")) {
      closeSheet();
      const pdf = await buildPdf(pages);
      const d = new Date();
      sendFile(new File([pdf], `Scan_${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}_${hhmm(d).replace(":", "")}.pdf`, { type: "application/pdf" }));
    }
    if (e.target.closest("#scImg")) {
      closeSheet();
      for (const p of pages) { const b = await canvasToBlob(p, "image/jpeg", 0.88); await sendImage(b); }
    }
  };
}
async function buildPdf(canvases) {
  const enc = new TextEncoder(), chunks = [], offsets = [];
  let pos = 0;
  const push = (x) => { const b = typeof x === "string" ? enc.encode(x) : x; chunks.push(b); pos += b.length; };
  const n = canvases.length, objs = 2 + n * 3;
  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const obj = (id, body) => { offsets[id] = pos; push(`${id} 0 obj\n`); body(); push("\nendobj\n"); };
  obj(1, () => push("<< /Type /Catalog /Pages 2 0 R >>"));
  obj(2, () => push(`<< /Type /Pages /Count ${n} /Kids [${canvases.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}] >>`));
  for (let i = 0; i < n; i++) {
    const c = canvases[i], jpg = new Uint8Array(await (await canvasToBlob(c, "image/jpeg", 0.82)).arrayBuffer());
    const PW = 595, PH = 842, m = 18, r = Math.min((PW - 2 * m) / c.width, (PH - 2 * m) / c.height), w = c.width * r, h = c.height * r;
    const pid = 3 + i * 3, cid2 = pid + 1, iid = pid + 2;
    const content = `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${((PW - w) / 2).toFixed(2)} ${((PH - h) / 2).toFixed(2)} cm /Im0 Do Q`;
    obj(pid, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 ${iid} 0 R >> >> /Contents ${cid2} 0 R >>`));
    obj(cid2, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
    obj(iid, () => { push(`<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`); push(jpg); push("\nendstream"); });
  }
  const xref = pos;
  push(`xref\n0 ${objs + 1}\n0000000000 65535 f \n`);
  for (let i = 1; i <= objs; i++) push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  push(`trailer\n<< /Size ${objs + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(chunks, { type: "application/pdf" });
}

/* 39 PDF-Vorschau */
const isPdf = (m) => /pdf/i.test(m.mime || "") || /\.pdf$/i.test(m.name || "");
const isMusic = (m) => /^audio\//i.test(m.mime || "") || /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac)$/i.test(m.name || "");
async function openPdf(m) {
  openViewer(`<div class="pdfv"><div class="pdf-top"><b>${esc(m.name || "PDF")}</b><button class="icon-btn" id="pdfSave" title="Speichern">${ic("download")}</button></div><div class="pdf-pages" id="pdfPages"><div class="spinner"></div></div></div>`);
  $("#pdfSave").onclick = () => saveFileMessage(m);
  try {
    const url = await loadMedia(S.activeId, m.id, "application/pdf");
    const base = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/";
    const pdfjs = await import(base + "pdf.min.mjs");
    if (!S.pdfWorker) S.pdfWorker = URL.createObjectURL(new Blob([`import "${base}pdf.worker.min.mjs";`], { type: "text/javascript" }));
    pdfjs.GlobalWorkerOptions.workerSrc = S.pdfWorker;
    const pdf = await pdfjs.getDocument(url).promise;
    const box = $("#pdfPages"); if (!box) return;
    box.innerHTML = `<p class="muted small center">${pdf.numPages} ${pdf.numPages === 1 ? "Seite" : "Seiten"}</p>`;
    const width = Math.min(900, innerWidth - 16) * Math.min(2, devicePixelRatio || 1);
    for (let i = 1; i <= Math.min(pdf.numPages, 40); i++) {
      if (!$("#pdfPages")) return;
      const page = await pdf.getPage(i);
      const vp0 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: width / vp0.width });
      const c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height; c.className = "pdf-page";
      box.appendChild(c);
      await page.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
    }
    if (pdf.numPages > 40) box.insertAdjacentHTML("beforeend", '<p class="muted small center">Weitere Seiten: PDF speichern und öffnen.</p>');
  } catch (e) { console.warn(e); if ($("#pdfPages")) $("#pdfPages").innerHTML = '<p class="muted center">Vorschau nicht möglich – tippe oben auf Speichern.</p>'; }
}

/* 40 Musik-Player */
const MUSIC = { el: null, m: null };
async function playMusic(m) {
  stopAudio();
  toast("Lade Audio …");
  try {
    const url = await loadMedia(S.activeId, m.id, m.mime || "audio/mpeg");
    MUSIC.el?.pause();
    MUSIC.el = new Audio(url); MUSIC.m = m;
    let bar = $("#musicBar");
    if (!bar) { bar = document.createElement("div"); bar.id = "musicBar"; bar.className = "music-bar"; document.body.appendChild(bar); }
    bar.innerHTML = `<span class="mb-ic">${ic("music")}</span><div class="mb-mid"><b>${esc((m.name || "Audio").replace(/\.\w+$/, ""))}</b><input type="range" id="mbSeek" min="0" max="1000" value="0"><span class="mb-time" id="mbTime">0:00</span></div>
      <button class="icon-btn" id="mbBack" title="−15 s">⟲</button><button class="icon-btn" id="mbPlay">${ic("pause")}</button><button class="icon-btn" id="mbClose">${ic("close")}</button>`;
    const a = MUSIC.el;
    const sync = () => {
      if (!$("#mbPlay")) return;
      $("#mbPlay").innerHTML = ic(a.paused ? "play" : "pause");
      if (isFinite(a.duration) && a.duration > 0 && !S.mbSeeking) $("#mbSeek").value = String(Math.round((a.currentTime / a.duration) * 1000));
      $("#mbTime").textContent = `${fmtDur(a.currentTime)}${isFinite(a.duration) ? " / " + fmtDur(a.duration) : ""}`;
    };
    ["timeupdate", "play", "pause", "loadedmetadata"].forEach((ev) => a.addEventListener(ev, sync));
    a.addEventListener("ended", () => { a.currentTime = 0; sync(); });
    $("#mbPlay").onclick = () => (a.paused ? a.play() : a.pause());
    $("#mbBack").onclick = () => { a.currentTime = Math.max(0, a.currentTime - 15); };
    $("#mbClose").onclick = () => { a.pause(); bar.remove(); MUSIC.el = null; try { navigator.mediaSession.metadata = null; } catch {} };
    $("#mbSeek").oninput = () => { S.mbSeeking = true; };
    $("#mbSeek").onchange = () => { S.mbSeeking = false; if (isFinite(a.duration)) a.currentTime = (Number($("#mbSeek").value) / 1000) * a.duration; };
    if ("mediaSession" in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({ title: (m.name || "Audio").replace(/\.\w+$/, ""), artist: "Nexa" });
        navigator.mediaSession.setActionHandler("play", () => a.play());
        navigator.mediaSession.setActionHandler("pause", () => a.pause());
        navigator.mediaSession.setActionHandler("seekbackward", () => { a.currentTime = Math.max(0, a.currentTime - 15); });
        navigator.mediaSession.setActionHandler("seekforward", () => { a.currentTime += 15; });
      } catch {}
    }
    await a.play();
  } catch { toast("Audio konnte nicht abgespielt werden", true); }
}

/* 66 Zitat als Bild teilen */
async function quoteAsImage(m) {
  const text = String(m.text || "").slice(0, 600);
  const W = 1080, pad = 96, c = document.createElement("canvas"), x = c.getContext("2d");
  const cs = getComputedStyle(document.documentElement);
  const a = cs.getPropertyValue("--primary").trim() || "#7c8db5", b = cs.getPropertyValue("--accent").trim() || "#8fb0c2";
  const size = text.length > 280 ? 40 : text.length > 120 ? 50 : 62;
  x.font = `600 ${size}px system-ui, sans-serif`;
  const lines = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const w of para.split(" ")) { const t = line ? line + " " + w : w; if (x.measureText(t).width > W - pad * 2 && line) { lines.push(line); line = w; } else line = t; }
    lines.push(line);
  }
  const H = Math.max(W * 0.75, pad * 2 + 140 + lines.length * size * 1.35 + 120);
  c.width = W; c.height = H;
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, a); g.addColorStop(1, b);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = "rgba(255,255,255,.18)"; x.font = "700 260px Georgia, serif"; x.fillText("“", pad - 20, pad + 190);
  x.fillStyle = "#fff"; x.font = `600 ${size}px system-ui, sans-serif`; x.textBaseline = "top";
  lines.forEach((l, i) => x.fillText(l, pad, pad + 140 + i * size * 1.35));
  const d = toDate(m.createdAt) || new Date();
  x.font = "500 34px system-ui, sans-serif"; x.fillStyle = "rgba(255,255,255,.85)";
  x.fillText(`— ${nameOf(m.senderId)} · ${d.toLocaleDateString("de-DE")}`, pad, H - pad - 40);
  x.font = "800 34px system-ui, sans-serif"; x.textAlign = "right"; x.fillStyle = "rgba(255,255,255,.6)"; x.fillText("nexa", W - pad, H - pad - 40);
  const blob = await canvasToBlob(c, "image/jpeg", 0.92);
  const url = URL.createObjectURL(blob);
  openViewer(`<div class="quote-img"><img src="${url}" alt="Zitat"><div class="gal-bar">
    <button class="btn-ghost" id="qiSend">${ic("send")} In diesen Chat</button>
    ${navigator.canShare?.({ files: [new File([blob], "z.jpg", { type: "image/jpeg" })] }) ? `<button class="btn-ghost" id="qiShare">${ic("share")} Teilen</button>` : ""}
    <button class="btn-ghost" id="qiSave">${ic("download")} Speichern</button></div></div>`);
  S.viewerCleanup = () => URL.revokeObjectURL(url);
  $("#qiSend").onclick = () => { closeViewer(); sendImage(blob); };
  $("#qiSave").onclick = () => saveBlobUrl(url, "nexa-zitat.jpg", "image/jpeg");
  $("#qiShare")?.addEventListener("click", () => navigator.share({ files: [new File([blob], "nexa-zitat.jpg", { type: "image/jpeg" })] }).catch(() => {}));
}

/* 68 Video kürzen + Filter */
const VIDEO_FILTERS = { none: "Original", bw: "S/W", warm: "Warm", cold: "Kühl", vintage: "Vintage", vivid: "Kräftig" };
async function openVideoPrep(file) {
  if (!S.activeId) return;
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) { sendVideo(file); return; }
  const url = URL.createObjectURL(file);
  openViewer(`<div class="ed vprep">
    <div class="ed-stage"><video id="vpV" src="${url}" playsinline preload="metadata"></video></div>
    <div class="vp-trim"><div class="vp-row"><span>Start</span><input type="range" id="vpS" min="0" max="1000" value="0"><b id="vpSl">0:00</b></div>
    <div class="vp-row"><span>Ende</span><input type="range" id="vpE" min="0" max="1000" value="1000"><b id="vpEl">0:00</b></div></div>
    <div class="ed-sub"><div class="ed-filters">${Object.entries(VIDEO_FILTERS).map(([k, l]) => `<button class="chip ${k === "none" ? "on" : ""}" data-vf="${k}">${l}</button>`).join("")}</div></div>
    <div class="ed-bottom"><button class="ed-once" id="vpPlay">${ic("play")}</button><span class="muted small" id="vpInfo" style="flex:1">${fmtSize(file.size)}</span><button class="ed-send" id="vpSend">${ic("send")}</button></div></div>`);
  S.viewerCleanup = () => URL.revokeObjectURL(url);
  const v = $("#vpV"); let dur = 0, filter = "none";
  await new Promise((r) => { v.onloadedmetadata = r; v.onerror = r; });
  dur = isFinite(v.duration) ? v.duration : 0;
  const s = () => (Number($("#vpS").value) / 1000) * dur, e2 = () => (Number($("#vpE").value) / 1000) * dur;
  const lab = () => { $("#vpSl").textContent = fmtDur(s()); $("#vpEl").textContent = fmtDur(e2()); $("#vpInfo").textContent = `Länge: ${fmtDur(Math.max(0, e2() - s()))}`; };
  lab();
  $("#vpS").oninput = () => { if (Number($("#vpS").value) > Number($("#vpE").value) - 20) $("#vpS").value = String(Number($("#vpE").value) - 20); v.currentTime = s(); lab(); };
  $("#vpE").oninput = () => { if (Number($("#vpE").value) < Number($("#vpS").value) + 20) $("#vpE").value = String(Number($("#vpS").value) + 20); v.currentTime = e2(); lab(); };
  v.addEventListener("timeupdate", () => { if (v.currentTime >= e2()) { v.pause(); v.currentTime = s(); } });
  v.addEventListener("play", () => { $("#vpPlay").innerHTML = ic("pause"); });
  v.addEventListener("pause", () => { if ($("#vpPlay")) $("#vpPlay").innerHTML = ic("play"); });
  $("#vpPlay").onclick = () => { if (v.paused) { if (v.currentTime < s() || v.currentTime >= e2()) v.currentTime = s(); v.play(); } else v.pause(); };
  document.querySelector(".vprep .ed-sub").onclick = (ev) => {
    const c = ev.target.closest("[data-vf]"); if (!c) return;
    filter = c.dataset.vf; v.style.filter = PHOTO_FILTERS[filter]?.[1] || "none";
    document.querySelectorAll(".vprep [data-vf]").forEach((x) => x.classList.toggle("on", x === c));
  };
  $("#vpSend").onclick = async () => {
    const trimmed = s() > 0.2 || e2() < dur - 0.2;
    const a = s(), b = e2();
    closeViewer();
    if (!trimmed && filter === "none") return sendVideo(file);
    try {
      toast("Video wird bearbeitet …");
      const out = await processVideo(file, { start: a, end: b, filter }, (p) => setProgress(p * 0.5));
      setProgress(null);
      sendVideo(out);
    } catch (er) { console.warn(er); setProgress(null); toast("Bearbeiten nicht möglich – sende Original.", true); sendVideo(file); }
  };
}
async function processVideo(file, { start = 0, end = Infinity, filter = "none" }, onProg) {
  const url = URL.createObjectURL(file);
  const v = document.createElement("video");
  v.src = url; v.playsInline = true; v.preload = "auto";
  try {
    await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = rej; });
    end = Math.min(end, v.duration || end);
    const short = Math.min(v.videoWidth, v.videoHeight), sc = Math.min(1, 720 / short);
    const w = Math.round(v.videoWidth * sc / 2) * 2, h = Math.round(v.videoHeight * sc / 2) * 2;
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    const ctx = cv.getContext("2d");
    const out = cv.captureStream(30);
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      const dest = ac.createMediaStreamDestination();
      ac.createMediaElementSource(v).connect(dest);
      dest.stream.getAudioTracks().forEach((t) => out.addTrack(t));
    } catch {}
    v.currentTime = start;
    await new Promise((r) => { v.onseeked = r; });
    const mime = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find((t) => MediaRecorder.isTypeSupported?.(t)) || "";
    const rec = new MediaRecorder(out, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 1400000, audioBitsPerSecond: 96000 });
    const parts = [];
    rec.ondataavailable = (e) => { if (e.data?.size) parts.push(e.data); };
    const done = new Promise((res) => { rec.onstop = res; });
    const fstr = PHOTO_FILTERS[filter]?.[1] || "none";
    let raf, finished = false;
    const draw = () => {
      ctx.filter = fstr; ctx.drawImage(v, 0, 0, w, h); ctx.filter = "none";
      onProg?.((v.currentTime - start) / Math.max(0.1, end - start));
      if (v.currentTime >= end || v.ended) { finished = true; return; }
      raf = requestAnimationFrame(draw);
    };
    rec.start(1000);
    await v.play();
    draw();
    await new Promise((res) => { const t = setInterval(() => { if (finished || v.ended) { clearInterval(t); res(); } }, 50); });
    v.pause(); cancelAnimationFrame(raf);
    rec.stop(); await done;
    return new File([new Blob(parts, { type: rec.mimeType || "video/webm" })], (file.name || "video").replace(/\.\w+$/, "") + "-bearbeitet.webm", { type: rec.mimeType || "video/webm" });
  } finally { URL.revokeObjectURL(url); }
}

/* 75 Avatar-Generator */
const AVATAR_MOTIFS = "🦊 🐼 🐸 🐨 🦉 🐙 🦄 🐯 🐧 🐢 🦁 🐳 🌵 🍄 🌻 🚀 👾 🤖 🎧 ⚡ 🌙 🍀 🍉 🎈".split(" ");
const AVATAR_BG = [["#7c8db5", "#8fb0c2"], ["#f59e0b", "#ef4444"], ["#10b981", "#3b82f6"], ["#8b5cf6", "#ec4899"], ["#0ea5e9", "#22d3ee"], ["#f43f5e", "#fb923c"], ["#64748b", "#1e293b"], ["#84cc16", "#14b8a6"]];
function drawAvatar(c, o) {
  const x = c.getContext("2d"), S2 = c.width;
  const g = x.createLinearGradient(0, 0, S2, S2); g.addColorStop(0, AVATAR_BG[o.bg][0]); g.addColorStop(1, AVATAR_BG[o.bg][1]);
  x.fillStyle = g; x.fillRect(0, 0, S2, S2);
  x.fillStyle = "rgba(255,255,255,.16)";
  if (o.pat === 1) for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.beginPath(); x.arc(i * S2 / 7, j * S2 / 7, S2 / 60, 0, 7); x.fill(); }
  if (o.pat === 2) for (let i = -S2; i < S2 * 2; i += S2 / 6) { x.save(); x.translate(i, 0); x.rotate(0.6); x.fillRect(0, -S2, S2 / 16, S2 * 3); x.restore(); }
  if (o.pat === 3) [0.25, 0.42, 0.6].forEach((r) => { x.beginPath(); x.arc(S2 * 0.8, S2 * 0.2, S2 * r, 0, 7); x.lineWidth = S2 / 40; x.strokeStyle = "rgba(255,255,255,.16)"; x.stroke(); });
  x.font = `${S2 * 0.56}px serif`; x.textAlign = "center"; x.textBaseline = "middle";
  x.fillText(AVATAR_MOTIFS[o.mo], S2 / 2, S2 * 0.55);
}
function openAvatarGen() {
  const o = { mo: randomInt(0, AVATAR_MOTIFS.length - 1), bg: randomInt(0, AVATAR_BG.length - 1), pat: randomInt(0, 3) };
  openSheet(`<h2>${ic("smile")} Avatar erstellen</h2>
    <p class="muted" style="margin-top:0">Ein Profilbild ohne echtes Foto.</p>
    <div class="center"><canvas id="avCv" width="256" height="256" class="av-cv"></canvas></div>
    <div class="label">Motiv</div><div class="av-motifs">${AVATAR_MOTIFS.map((e, i) => `<button data-mo="${i}">${e}</button>`).join("")}</div>
    <div class="label">Hintergrund</div><div class="av-bgs">${AVATAR_BG.map((b, i) => `<button data-bg="${i}" style="background:linear-gradient(135deg,${b[0]},${b[1]})"></button>`).join("")}</div>
    <div class="label">Muster</div><div class="chip-row">${["Ohne", "Punkte", "Streifen", "Kreise"].map((l, i) => `<button class="chip" data-pat="${i}">${l}</button>`).join("")}</div>
    <div class="inline-row"><button class="btn-ghost" id="avRand" style="flex:1">🎲 Zufall</button><button class="btn-primary" id="avUse" style="flex:2;margin:0">Als Profilbild</button></div>`);
  const draw = () => {
    drawAvatar($("#avCv"), o);
    document.querySelectorAll("[data-mo]").forEach((b) => b.classList.toggle("on", Number(b.dataset.mo) === o.mo));
    document.querySelectorAll("[data-bg]").forEach((b) => b.classList.toggle("on", Number(b.dataset.bg) === o.bg));
    document.querySelectorAll("[data-pat]").forEach((b) => b.classList.toggle("on", Number(b.dataset.pat) === o.pat));
  };
  draw();
  $("#sheetBody").onclick = async (e) => {
    const t = e.target.closest("[data-mo],[data-bg],[data-pat]");
    if (t) { for (const k of ["mo", "bg", "pat"]) if (t.dataset[k] !== undefined) o[k] = Number(t.dataset[k]); draw(); return; }
    if (e.target.closest("#avRand")) { o.mo = randomInt(0, AVATAR_MOTIFS.length - 1); o.bg = randomInt(0, AVATAR_BG.length - 1); o.pat = randomInt(0, 3); draw(); return; }
    if (e.target.closest("#avUse")) {
      const c = document.createElement("canvas"); c.width = c.height = 320; drawAvatar(c, o);
      const f = new File([await canvasToBlob(c, "image/jpeg", 0.9)], "avatar.jpg", { type: "image/jpeg" });
      try { await saveProfile({ photo: await compressAvatar(f) }); closeSheet(); toast("Neuer Avatar gespeichert"); if (S.tab === "settings") renderSettings(); }
      catch (er) { toast("Fehler: " + errText(er), true); }
    }
  };
}

/* 101 Foto-Collage */
const COLLAGE_LAYOUTS = {
  2: [[[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]], [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]]],
  3: [[[0, 0, 0.5, 1], [0.5, 0, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]], [[0, 0, 1, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]], [[0, 0, 1 / 3, 1], [1 / 3, 0, 1 / 3, 1], [2 / 3, 0, 1 / 3, 1]]],
  4: [[[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]], [[0, 0, 1, 0.6], [0, 0.6, 1 / 3, 0.4], [1 / 3, 0.6, 1 / 3, 0.4], [2 / 3, 0.6, 1 / 3, 0.4]]],
  5: [[[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 1 / 3, 0.5], [1 / 3, 0.5, 1 / 3, 0.5], [2 / 3, 0.5, 1 / 3, 0.5]]],
  6: [[[0, 0, 1 / 3, 0.5], [1 / 3, 0, 1 / 3, 0.5], [2 / 3, 0, 1 / 3, 0.5], [0, 0.5, 1 / 3, 0.5], [1 / 3, 0.5, 1 / 3, 0.5], [2 / 3, 0.5, 1 / 3, 0.5]]],
};
function pickImages(min, max, cb) {
  const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*"; inp.multiple = true;
  inp.onchange = async () => {
    const files = [...inp.files].filter((f) => f.type.startsWith("image/")).slice(0, max);
    if (files.length < min) { toast(`Bitte mindestens ${min} Fotos auswählen.`, true); return; }
    const imgs = [];
    for (const f of files) { const u = URL.createObjectURL(f); try { imgs.push(canvasFrom(await loadImage(u), 1400)); } catch {} finally { URL.revokeObjectURL(u); } }
    cb(imgs);
  };
  inp.click();
}
function openCollage() {
  if (!S.activeId) return;
  pickImages(2, 6, (imgs) => {
    const layouts = COLLAGE_LAYOUTS[imgs.length];
    let li = 0, gap = true;
    openViewer(`<div class="ed"><div class="ed-stage"><canvas id="clCv"></canvas></div>
      <div class="ed-sub"><div class="ed-filters">${layouts.map((_, i) => `<button class="chip ${i ? "" : "on"}" data-l="${i}">Layout ${i + 1}</button>`).join("")}<button class="chip on" id="clGap">Rand</button></div></div>
      <div class="ed-bottom"><span class="muted small" style="flex:1">${imgs.length} Fotos</span><button class="ed-send" id="clNext">${ic("check")}</button></div></div>`);
    const cv = $("#clCv"), W = 1600, H = imgs.length === 2 && li === 1 ? 1600 : 1600;
    cv.width = W; cv.height = H;
    const draw = () => {
      const x = cv.getContext("2d"), g = gap ? 16 : 0;
      x.fillStyle = "#fff"; x.fillRect(0, 0, W, H);
      layouts[li].forEach(([fx, fy, fw, fh], i) => {
        const im = imgs[i], cx = fx * W + g, cy = fy * H + g, cw = fw * W - g * (fx + fw >= 0.999 ? 2 : 1), ch = fh * H - g * (fy + fh >= 0.999 ? 2 : 1);
        const r = Math.max(cw / im.width, ch / im.height), sw = cw / r, sh = ch / r;
        x.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, cx, cy, cw, ch);
      });
    };
    draw();
    document.querySelector(".ed .ed-sub").onclick = (e) => {
      const l = e.target.closest("[data-l]");
      if (l) { li = Number(l.dataset.l); document.querySelectorAll("[data-l]").forEach((b) => b.classList.toggle("on", b === l)); draw(); }
      if (e.target.closest("#clGap")) { gap = !gap; $("#clGap").classList.toggle("on", gap); draw(); }
    };
    $("#clNext").onclick = async () => { const b = await canvasToBlob(cv, "image/jpeg", 0.92); closeViewer(); openImageEditor(new File([b], "collage.jpg", { type: "image/jpeg" })); };
  });
}

/* 103 Eigene Kamera */
async function openCamera() {
  if (!S.activeId) return;
  if (!navigator.mediaDevices?.getUserMedia) { $("#imgInput").click(); return; }
  let facing = "environment", stream = null, timerSec = 0, grid = false, torch = false;
  openViewer(`<div class="cam">
    <video id="camV" playsinline autoplay muted></video><div class="cam-grid" id="camGrid" hidden></div><div class="cam-count" id="camCount" hidden></div>
    <div class="cam-top"><button class="icon-btn" id="camGridB" title="Raster">${ic("grid")}</button><button class="icon-btn" id="camTimer" title="Selbstauslöser">${ic("timer")}<span id="camTl"></span></button><button class="icon-btn" id="camTorch" title="Licht" hidden>${ic("bolt")}</button></div>
    <div class="cam-bottom"><button class="icon-btn" id="camGal" title="Galerie">${ic("image")}</button><button class="cam-shot" id="camShot" aria-label="Foto aufnehmen"></button><button class="icon-btn" id="camFlip" title="Kamera wechseln">${ic("flip")}</button></div></div>`);
  const start = async () => {
    stream?.getTracks().forEach((t) => t.stop());
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
    const v = $("#camV"); if (!v) return;
    v.srcObject = stream; v.classList.toggle("mirror", facing === "user");
    const caps = stream.getVideoTracks()[0]?.getCapabilities?.() || {};
    $("#camTorch").hidden = !caps.torch; torch = false; $("#camTorch").classList.remove("on");
  };
  try { await start(); } catch { closeViewer(); toast("Kein Zugriff auf die Kamera – bitte erlauben.", true); return; }
  S.viewerCleanup = () => stream?.getTracks().forEach((t) => t.stop());
  $("#camFlip").onclick = () => { facing = facing === "user" ? "environment" : "user"; start().catch(() => {}); };
  $("#camGridB").onclick = () => { grid = !grid; $("#camGrid").hidden = !grid; $("#camGridB").classList.toggle("on", grid); };
  $("#camTimer").onclick = () => { timerSec = timerSec === 0 ? 3 : timerSec === 3 ? 10 : 0; $("#camTl").textContent = timerSec ? ` ${timerSec}s` : ""; $("#camTimer").classList.toggle("on", !!timerSec); };
  $("#camTorch").onclick = async () => { torch = !torch; try { await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch }] }); $("#camTorch").classList.toggle("on", torch); } catch {} };
  $("#camGal").onclick = () => { closeViewer(); $("#imgInput").click(); };
  $("#camShot").onclick = async () => {
    const shot = $("#camShot"); if (shot.disabled) return; shot.disabled = true;
    for (let s = timerSec; s > 0; s--) { if (!$("#camCount")) return; $("#camCount").hidden = false; $("#camCount").textContent = s; navigator.vibrate?.(30); await new Promise((r) => setTimeout(r, 1000)); }
    if ($("#camCount")) $("#camCount").hidden = true;
    const v = $("#camV"); if (!v) return;
    const c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight;
    const x = c.getContext("2d");
    if (facing === "user") { x.translate(c.width, 0); x.scale(-1, 1); }
    x.drawImage(v, 0, 0);
    const b = await canvasToBlob(c, "image/jpeg", 0.93);
    closeViewer();
    openImageEditor(new File([b], "kamera.jpg", { type: "image/jpeg" }));
  };
}

/* 107 Animation aus Fotoserie */
function openAnimMaker() {
  if (!S.activeId) return;
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) { toast("Animationen werden hier nicht unterstützt.", true); return; }
  pickImages(2, 20, (imgs) => {
    let speed = 0.4, bounce = false, raf, t0 = performance.now();
    const W0 = imgs[0].width, H0 = imgs[0].height, r = Math.min(1, 720 / Math.max(W0, H0));
    const W = Math.round(W0 * r / 2) * 2, H = Math.round(H0 * r / 2) * 2;
    openViewer(`<div class="ed"><div class="ed-stage"><canvas id="anCv" width="${W}" height="${H}"></canvas></div>
      <div class="ed-sub"><div class="ed-filters">${[[0.15, "Schnell"], [0.4, "Mittel"], [0.8, "Langsam"]].map(([s, l]) => `<button class="chip ${s === 0.4 ? "on" : ""}" data-sp="${s}">${l}</button>`).join("")}<button class="chip" id="anB">Hin & zurück</button></div></div>
      <div class="ed-bottom"><span class="muted small" style="flex:1">${imgs.length} Bilder</span><button class="ed-send" id="anSend">${ic("send")}</button></div></div>`);
    const cv = $("#anCv"), x = cv.getContext("2d");
    const seq = () => (bounce ? [...imgs, ...imgs.slice(1, -1).reverse()] : imgs);
    const drawFrame = (im) => { x.fillStyle = "#000"; x.fillRect(0, 0, W, H); const k = Math.min(W / im.width, H / im.height); x.drawImage(im, (W - im.width * k) / 2, (H - im.height * k) / 2, im.width * k, im.height * k); };
    const loop = (now) => { const s = seq(); drawFrame(s[Math.floor((now - t0) / (speed * 1000)) % s.length]); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    S.viewerCleanup = () => cancelAnimationFrame(raf);
    document.querySelector(".ed .ed-sub").onclick = (e) => {
      const b = e.target.closest("[data-sp]");
      if (b) { speed = Number(b.dataset.sp); document.querySelectorAll("[data-sp]").forEach((y) => y.classList.toggle("on", y === b)); }
      if (e.target.closest("#anB")) { bounce = !bounce; $("#anB").classList.toggle("on", bounce); }
    };
    $("#anSend").onclick = async () => {
      cancelAnimationFrame(raf);
      $("#anSend").disabled = true;
      const s = seq(), total = Math.max(3, s.length * speed * Math.ceil(3 / (s.length * speed)));
      toast("Animation wird erstellt …");
      const mime = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"].find((t) => MediaRecorder.isTypeSupported?.(t)) || "";
      const rec = new MediaRecorder(cv.captureStream(30), { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 1500000 });
      const parts = []; rec.ondataavailable = (e) => { if (e.data?.size) parts.push(e.data); };
      const done = new Promise((r2) => { rec.onstop = r2; });
      rec.start(500);
      const st0 = performance.now();
      await new Promise((res) => { const step = (now) => { const el = (now - st0) / 1000; drawFrame(s[Math.floor(el / speed) % s.length]); if (el < total) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); });
      rec.stop(); await done;
      const blob = new Blob(parts, { type: rec.mimeType || "video/webm" });
      closeViewer();
      const cid = S.activeId, ref = doc(collection(db, "chats", cid, "messages"));
      setProgress(0);
      try { const count = await uploadChunks(cid, ref.id, blob); S.stickBottom = true; await writeMessage(cid, { type: "video", anim: true, chunks: count, size: blob.size, mime: blob.type }, "🎞️ Animation", ref); }
      catch (er) { sendFailed(er); } finally { setProgress(null); }
    };
  });
}

/* ============================ Paket E: Besondere Nachrichten ============================ */
/* 31 / 94 / 95 / 139 – Sendeoptionen (lange auf Senden drücken) */
function openSendOptions() {
  const text = $("#msgInput").value.trim();
  if (!S.activeId) return;
  if (!text) { toast("Schreib zuerst eine Nachricht."); return; }
  const o = S.sendOpts || {};
  const t = (k, icn, l, d) => `<button class="set-row" data-so="${k}" style="border:0;padding:11px 4px"><span class="sic">${ic(icn)}</span><span class="stxt"><b>${l}</b><span>${d}</span></span><span class="switch ${o[k] ? "on" : ""}"></span></button>`;
  openSheet(`<h2>Senden mit Optionen</h2><div class="menu-preview">${esc(text.slice(0, 200))}</div>
    ${t("silent", "bellOff", "Lautlos senden", "Kommt an, ohne zu klingeln")}
    ${t("important", "shieldAlert", "Als wichtig markieren", "Wird hervorgehoben und meldet sich auch bei stummen Chats")}
    ${t("ackReq", "doneAll", "Bestätigung anfordern", "Empfänger tippen „Gelesen & verstanden“")}
    ${t("noFwd", "block", "Weiterleiten verhindern", "Kein Weiterleiten, Kopieren oder Speichern")}
    ${S.activeChat?.type === "group" && amMod(S.activeChat) ? t("announce", "megaphone", "Als Ankündigung", "Wird hervorgehoben und im Ankündigungs-Archiv gesammelt") : ""}
    <button class="btn-primary" id="soSend">${ic("send")} Senden</button>
    <div class="menu-list"><button id="soLater">${ic("schedule")} Später oder wiederkehrend senden</button></div>`);
  $("#sheetBody").onclick = (e) => {
    const r = e.target.closest("[data-so]");
    if (r) { S.sendOpts = { ...(S.sendOpts || {}), [r.dataset.so]: !(S.sendOpts || {})[r.dataset.so] }; r.querySelector(".switch").classList.toggle("on", !!S.sendOpts[r.dataset.so]); return; }
    if (e.target.closest("#soSend")) { closeSheet(); S.menuAt = 0; S.nextOpts = Object.fromEntries(Object.entries(S.sendOpts || {}).filter(([, v]) => v)); S.sendOpts = {}; sendText(); }
    if (e.target.closest("#soLater")) { S.sendOpts = {}; openScheduleSheet(); }
  };
}
const fwdBlocked = (m) => !!(m?.noFwd || S.activeChat?.noForward);
function ackHtml(m, mine) {
  if (!m.ackReq || m.deleted) return "";
  const acks = m.acks || {};
  const others = (S.activeChat?.members || []).filter((u) => u !== m.senderId);
  const n = others.filter((u) => acks[u]).length;
  if (mine) return `<button class="ack-row" data-acks="${esc(m.id)}">${ic("doneAll")} ${n}/${others.length} bestätigt</button>`;
  if (acks[S.uid]) return `<div class="ack-row done">${ic("doneAll")} Du hast bestätigt</div>`;
  return `<button class="ack-row ask" data-ack="${esc(m.id)}">${ic("check")} Gelesen & verstanden</button>`;
}
async function ackMessage(id) {
  try { await updateDoc(doc(db, "chats", S.activeId, "messages", id), { [`acks.${S.uid}`]: Date.now() }); toast("Bestätigt ✓"); }
  catch (e) { toast(String(e?.code || "").includes("permission") ? "Bitte die neuen Firestore-Regeln veröffentlichen." : "Fehler: " + errText(e), true); }
}
function openAcks(id) {
  const m = S.msgs.find((x) => x.id === id); if (!m) return;
  const others = (S.activeChat?.members || []).filter((u) => u !== m.senderId);
  const acks = m.acks || {};
  openSheet(`<h2>Bestätigungen</h2><div class="menu-list">${others.map((u) => `<div class="who-row">${avatarHtml(S.users.get(u)?.photo, nameOf(u), "s")}<span style="flex:1">${esc(nameOf(u))}</span>${acks[u] ? `<span class="muted small">✓ ${hhmm(new Date(acks[u]))}</span>` : '<span class="muted small">offen</span>'}</div>`).join("")}</div>`);
}

/* 134 👍-Reaktionen als Abstimmung */
function voteTallyHtml(m) {
  if (S.activeChat?.type !== "group" || m.deleted || m.type !== "text") return "";
  const r = Object.values(m.reactions || {});
  const up = r.filter((e) => e === "👍").length, down = r.filter((e) => e === "👎").length;
  if (up + down < 2 && !/\?\s*$/.test(m.text || "")) return "";
  if (!up && !down) return "";
  const total = (S.activeChat.members || []).length - 1;
  const open = Math.max(0, total - up - down);
  const pct = total ? Math.round((up / total) * 100) : 0;
  return `<button class="vote-tally" data-tally="${esc(m.id)}"><span class="vt-bar"><i style="width:${pct}%"></i></span><span>👍 ${up} · 👎 ${down} · offen ${open}</span></button>`;
}
function openTally(id) {
  const m = S.msgs.find((x) => x.id === id); if (!m) return;
  const members = (S.activeChat?.members || []).filter((u) => u !== m.senderId);
  const r = m.reactions || {};
  const grp = (f) => members.filter(f).map((u) => esc(nameOf(u))).join(", ") || "–";
  openSheet(`<h2>Zustimmung</h2><div class="menu-preview">${esc(msgPreview(m))}</div>
    <p><b>👍 Dafür:</b> ${grp((u) => r[u] === "👍")}</p><p><b>👎 Dagegen:</b> ${grp((u) => r[u] === "👎")}</p><p class="muted"><b>Noch offen:</b> ${grp((u) => r[u] !== "👍" && r[u] !== "👎")}</p>`);
}

/* 33 Bis zu 3 angeheftete Nachrichten */
const chatPins = (c) => (Array.isArray(c?.pins) ? c.pins : c?.pinned?.id ? [c.pinned] : []).filter((p) => p?.id);

/* 12 An mehrere senden */
const broadcastLists = () => LS.get("nexa-broadcasts", []);
function openBroadcast(preset = null) {
  const people = S.chats.filter((c) => c.type === "direct" && !isRequest(c) && !isBlocked(otherMember(c)) && !S.users.get(otherMember(c))?.deleted);
  if (!people.length) { toast("Du hast noch keine Einzelchats.", true); return; }
  const picked = new Set(preset?.chats || []);
  const lists = broadcastLists();
  openSheet(`<h2>${ic("megaphone")} An mehrere senden</h2>
    <p class="muted" style="margin-top:0">Jede Person bekommt die Nachricht einzeln – niemand sieht, an wen sie noch ging.</p>
    ${lists.length ? `<div class="chip-row" id="bcLists">${lists.map((l, i) => `<button class="chip" data-bl="${i}">${esc(l.name)} (${l.chats.length})</button>`).join("")}</div>` : ""}
    <div class="fwd-list" id="bcPeople">${people.map((c) => { const d = chatDisplay(c); return `<button class="fwd-item ${picked.has(c.id) ? "on" : ""}" data-bc="${c.id}">${avatarHtml(d.photo, d.title, "s")}<span>${esc(d.title)}</span><span class="check">${ic("check")}</span></button>`; }).join("")}</div>
    <textarea id="bcText" class="input" rows="3" maxlength="4000" placeholder="Nachricht an alle Ausgewählten …"></textarea>
    <button class="btn-primary" id="bcSend">${ic("send")} Senden</button>
    <button class="btn-ghost full" id="bcSave">Auswahl als Liste speichern</button>`);
  const sync = () => document.querySelectorAll("[data-bc]").forEach((b) => b.classList.toggle("on", picked.has(b.dataset.bc)));
  $("#sheetBody").onclick = async (e) => {
    const b = e.target.closest("[data-bc]");
    if (b) { picked.has(b.dataset.bc) ? picked.delete(b.dataset.bc) : picked.add(b.dataset.bc); sync(); return; }
    const l = e.target.closest("[data-bl]");
    if (l) { picked.clear(); lists[Number(l.dataset.bl)].chats.forEach((x) => picked.add(x)); sync(); return; }
    if (e.target.closest("#bcSave")) {
      if (picked.size < 2) { toast("Wähle mindestens 2 Personen.", true); return; }
      const text0 = $("#bcText").value;
      const name = await askText({ title: "Name der Liste", max: 30, placeholder: "z. B. Familie" });
      if (name) LS.set("nexa-broadcasts", [...broadcastLists(), { name, chats: [...picked] }].slice(-10));
      openBroadcast({ chats: [...picked] }); if ($("#bcText")) $("#bcText").value = text0; return;
    }
    if (e.target.closest("#bcSend")) {
      const text = $("#bcText").value.trim();
      if (!text) { toast("Bitte eine Nachricht eingeben.", true); return; }
      if (!picked.size) { toast("Bitte Empfänger auswählen.", true); return; }
      closeSheet();
      let ok = 0;
      for (const cid of picked) { try { await writeMessage(cid, { type: "text", text: text.slice(0, 4000) }, text.slice(0, 120), null, { withReply: false }); ok++; } catch {} }
      toast(`An ${ok} ${ok === 1 ? "Person" : "Personen"} gesendet`);
    }
  };
}

/* 21 Mini-Spiele */
const GAME_NAMES = { ttt: "Tic-Tac-Toe", c4: "Vier gewinnt", words: "Wortkette" };
function openGamePicker() {
  openSheet(`<h2>${ic("dice")} Spiel starten</h2><div class="menu-list">
    <button data-g="ttt">❌⭕ Tic-Tac-Toe</button><button data-g="c4">🔴🟡 Vier gewinnt</button><button data-g="words">🔤 Wortkette</button></div>
    <p class="muted small">${S.activeChat?.type === "group" ? "In Gruppen spielt mit, wer als Erstes einen Zug macht." : "Ihr spielt abwechselnd direkt im Chat."}</p>`);
  $("#sheetBody").onclick = async (e) => {
    const b = e.target.closest("[data-g]"); if (!b) return;
    closeSheet();
    const g = b.dataset.g, c = S.activeChat;
    const other = c?.type === "group" ? null : otherMember(c) || null;
    const data = { type: "game", game: g, players: [S.uid, other], turn: g === "words" ? 1 : 0, winner: null };
    if (g === "ttt") data.board = ".........";
    if (g === "c4") data.board = ".".repeat(42);
    if (g === "words") { const w = await askText({ title: "Erstes Wort", max: 30, placeholder: "z. B. Apfel" }); if (!w) return; data.words = [{ w: cleanWord(w), by: S.uid }]; }
    S.stickBottom = true;
    try { await writeMessage(S.activeId, data, `🎮 ${GAME_NAMES[g]}`); } catch (er) { sendFailed(er); }
  };
}
const cleanWord = (w) => String(w || "").trim().split(/\s+/)[0].replace(/[^\p{L}-]/gu, "").slice(0, 30);
const lastLetter = (w) => { const s = w.toLowerCase().replace(/[^\p{L}]/gu, ""); const l = s.slice(-1); return l === "ß" ? "s" : l; };
function lines3(b) {
  const L = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  for (const [a, c, d] of L) if (b[a] !== "." && b[a] === b[c] && b[a] === b[d]) return b[a];
  return b.includes(".") ? null : "draw";
}
function c4Winner(b) {
  const at = (r, c) => (r >= 0 && r < 6 && c >= 0 && c < 7 ? b[r * 7 + c] : "");
  for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) {
    const v = at(r, c); if (v === ".") continue;
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) if ([1, 2, 3].every((k) => at(r + dr * k, c + dc * k) === v)) return v;
  }
  return b.includes(".") ? null : "draw";
}
function gameHtml(m) {
  const p = m.players || [], me = p.indexOf(S.uid), turnUid = p[m.turn ?? 0];
  const nm = (u) => (u ? (u === S.uid ? "Du" : nameOf(u)) : "Mitspieler");
  let status;
  if (m.winner === "draw") status = "Unentschieden 🤝";
  else if (m.winner) status = m.winner === S.uid ? "Du hast gewonnen 🎉" : `${esc(nameOf(m.winner))} hat gewonnen`;
  else if (!turnUid) status = "Wer spielt mit? Mach den ersten Zug!";
  else status = turnUid === S.uid ? "<b>Du bist dran</b>" : `${esc(nm(turnUid))} ist dran`;
  const head = `<div class="game-head">🎮 ${GAME_NAMES[m.game] || "Spiel"} <span class="muted small">${esc(nm(p[0]))} vs. ${esc(nm(p[1]))}</span></div>`;
  if (m.game === "ttt") {
    const b = m.board || ".........";
    return `<div class="game-card">${head}<div class="ttt">${[...b].map((v, i) => `<button data-gmove="${esc(m.id)}" data-cell="${i}" ${v !== "." || m.winner ? "disabled" : ""}>${v === "X" ? "❌" : v === "O" ? "⭕" : ""}</button>`).join("")}</div><div class="game-status">${status}</div></div>`;
  }
  if (m.game === "c4") {
    const b = m.board || ".".repeat(42);
    return `<div class="game-card">${head}<div class="c4">${[...b].map((v, i) => `<button data-gmove="${esc(m.id)}" data-cell="${i % 7}" ${m.winner ? "disabled" : ""}><i class="${v === "R" ? "r" : v === "Y" ? "y" : ""}"></i></button>`).join("")}</div><div class="game-status">${status}</div></div>`;
  }
  const words = m.words || [];
  const last = words[words.length - 1]?.w || "";
  return `<div class="game-card">${head}<div class="wk">${words.slice(-8).map((x) => `<span class="wk-w ${x.by === S.uid ? "me" : ""}">${esc(x.w)}</span>`).join("→")}</div>
    <div class="game-status">${m.winner ? status : `Nächstes Wort mit <b>${esc(lastLetter(last).toUpperCase())}</b> · ${words.length} Wörter`}</div>
    ${m.winner ? "" : `<div class="inline-row"><button class="btn-ghost" data-gword="${esc(m.id)}" style="flex:2">Wort hinzufügen</button><button class="btn-ghost" data-gquit="${esc(m.id)}" style="flex:1">Aufgeben</button></div>`}</div>`;
}
async function gameMove(id, cell, word = null, quit = false) {
  const ref = doc(db, "chats", S.activeId, "messages", id);
  try {
    const msg = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref); if (!snap.exists()) throw new Error("Spiel nicht gefunden");
      const m = snap.data(); if (m.winner) throw new Error("Das Spiel ist schon vorbei");
      const players = [...(m.players || [])];
      let idx = players.indexOf(S.uid);
      if (idx < 0) { const free = players.indexOf(null); if (free < 0) throw new Error("Du spielst hier nicht mit"); players[free] = S.uid; idx = free; }
      const upd = { players };
      if (quit) { upd.winner = players[1 - idx] || "draw"; tx.update(ref, upd); return "Aufgegeben"; }
      if (m.game !== "words" && (m.turn ?? 0) !== idx) throw new Error("Du bist noch nicht dran");
      if (m.game === "ttt") {
        const b = [...m.board]; if (b[cell] !== ".") throw new Error("Feld ist schon belegt");
        b[cell] = idx === 0 ? "X" : "O"; upd.board = b.join("");
        const w = lines3(upd.board); upd.winner = w === "draw" ? "draw" : w ? S.uid : null;
      } else if (m.game === "c4") {
        const b = [...m.board]; let r = 5; while (r >= 0 && b[r * 7 + cell] !== ".") r--;
        if (r < 0) throw new Error("Diese Spalte ist voll");
        b[r * 7 + cell] = idx === 0 ? "R" : "Y"; upd.board = b.join("");
        const w = c4Winner(upd.board); upd.winner = w === "draw" ? "draw" : w ? S.uid : null;
      } else {
        const words = m.words || [], last = words[words.length - 1];
        if (players.length === 2 && players[1] && last?.by === S.uid) throw new Error("Warte auf das nächste Wort der anderen Person");
        const w = cleanWord(word);
        if (w.length < 2) throw new Error("Bitte ein richtiges Wort");
        if (last && w[0].toLowerCase().replace("ä", "a").replace("ö", "o").replace("ü", "u") !== lastLetter(last.w).replace("ä", "a").replace("ö", "o").replace("ü", "u")) throw new Error(`Das Wort muss mit „${lastLetter(last.w).toUpperCase()}“ anfangen`);
        if (words.some((x) => x.w.toLowerCase() === w.toLowerCase())) throw new Error("Das Wort gab es schon");
        upd.words = [...words, { w, by: S.uid }].slice(-200);
      }
      upd.turn = 1 - idx;
      tx.update(ref, upd);
      return "";
    });
    if (typeof msg === "string" && msg) toast(msg);
  } catch (e) { toast(String(e?.code || "").includes("permission") ? "Bitte die neuen Firestore-Regeln veröffentlichen." : e.message || errText(e), true); }
}

/* 42 Gemeinsames Whiteboard */
function boardSvg(strokes = [], cls = "") {
  return `<svg class="board-svg ${cls}" viewBox="0 0 1000 700" preserveAspectRatio="xMidYMid meet"><rect width="1000" height="700" fill="#fff"/>${strokes.slice(-400).map((s) => `<polyline points="${esc(String(s.p || "").replace(/;/g, " "))}" fill="none" stroke="${esc(s.c || "#111")}" stroke-width="${Number(s.w) || 6}" stroke-linecap="round" stroke-linejoin="round"/>`).join("")}</svg>`;
}
async function createBoard() {
  const title = await askText({ title: "Whiteboard", max: 40, placeholder: "Titel (optional)", button: "Erstellen" });
  if (title === null || title === undefined) return;
  S.stickBottom = true;
  try { await writeMessage(S.activeId, { type: "board", text: title || "Whiteboard", strokes: [] }, "🖍️ " + (title || "Whiteboard")); } catch (e) { sendFailed(e); }
}
function openBoard(id) {
  const cid = S.activeId, ref = doc(db, "chats", cid, "messages", id);
  const COLS = ["#111111", "#ef4444", "#3b82f6", "#22c55e", "#f59e0b", "#a855f7", "#ffffff"];
  let color = COLS[0], width = 6, strokes = [], mine = [];
  openViewer(`<div class="ed board">
    <div class="ed-top"><button class="icon-btn" id="bdUndo" title="Eigenen Strich zurück">${ic("undo")}</button><div class="ed-colors">${COLS.map((c, i) => `<button data-c="${c}" class="${i ? "" : "on"}" style="background:${c}"></button>`).join("")}</div><button class="chip" id="bdW">Dünn</button><button class="icon-btn" id="bdClear" title="Leeren">${ic("trash")}</button></div>
    <div class="ed-stage"><canvas id="bdCv" width="1000" height="700"></canvas></div>
    <p class="muted small center" style="color:#aaa;padding-bottom:12px">Alle im Chat sehen live, was gezeichnet wird.</p></div>`);
  const cv = $("#bdCv"), x = cv.getContext("2d");
  const draw = (extra = null) => {
    x.fillStyle = "#fff"; x.fillRect(0, 0, 1000, 700); x.lineCap = x.lineJoin = "round";
    for (const s of [...strokes, ...(extra ? [extra] : [])]) {
      const pts = String(s.p || "").split(";").map((q) => q.split(",").map(Number));
      x.strokeStyle = s.c; x.lineWidth = s.w; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); if (pts.length === 1) x.lineTo(pts[0][0] + 0.1, pts[0][1]); x.stroke();
    }
  };
  const unsub = onSnapshot(ref, (s) => { strokes = s.data()?.strokes || []; draw(); }, () => {});
  S.viewerCleanup = () => unsub();
  let cur = null;
  const pos = (e) => { const b = cv.getBoundingClientRect(); return [Math.round((e.clientX - b.left) * (1000 / b.width)), Math.round((e.clientY - b.top) * (700 / b.height))]; };
  cv.addEventListener("pointerdown", (e) => { cv.setPointerCapture(e.pointerId); cur = { c: color, w: width, pts: [pos(e)] }; });
  cv.addEventListener("pointermove", (e) => {
    if (!cur) return; const p = pos(e), l = cur.pts[cur.pts.length - 1];
    if (Math.hypot(p[0] - l[0], p[1] - l[1]) < 4) return;
    cur.pts.push(p); draw({ c: cur.c, w: cur.w, p: cur.pts.map((q) => q.join(",")).join(";") });
  });
  cv.addEventListener("pointerup", async () => {
    if (!cur) return;
    const s = { c: cur.c, w: cur.w, p: cur.pts.slice(0, 400).map((q) => q.join(",")).join(";"), by: S.uid, k: randomSalt().slice(0, 6) };
    cur = null;
    if (strokes.length > 800) { toast("Das Whiteboard ist voll – bitte leeren.", true); return; }
    strokes = [...strokes, s]; draw(); mine.push(s);
    try { await updateDoc(ref, { strokes: arrayUnion(s) }); }
    catch (e) { toast(String(e?.code || "").includes("permission") ? "Bitte die neuen Firestore-Regeln veröffentlichen." : errText(e), true); }
  });
  document.querySelector(".board .ed-colors").onclick = (e) => { const b = e.target.closest("[data-c]"); if (!b) return; color = b.dataset.c; document.querySelectorAll(".board [data-c]").forEach((q) => q.classList.toggle("on", q === b)); if (color === "#ffffff") toast("Weiß = Radierer"); };
  $("#bdW").onclick = () => { width = width === 6 ? 14 : width === 14 ? 3 : 6; $("#bdW").textContent = width === 6 ? "Dünn" : width === 14 ? "Dick" : "Fein"; };
  $("#bdUndo").onclick = () => { const s = mine.pop(); if (s) updateDoc(ref, { strokes: arrayRemove(s) }).catch(() => {}); };
  $("#bdClear").onclick = () => { if (confirm("Whiteboard für alle leeren?")) updateDoc(ref, { strokes: [] }).catch((e) => toast(errText(e), true)); };
}

/* 96 Countdown */
function openCountdownCreator() {
  const pad2 = (n) => String(n).padStart(2, "0");
  const d0 = new Date(Date.now() + 86400e3);
  openSheet(`<h2>⏳ Countdown</h2>
    <input id="cdT" class="input" maxlength="60" placeholder="Wofür? z. B. Urlaub, Geburtstag …">
    <input id="cdAt" class="input" type="datetime-local" value="${d0.getFullYear()}-${pad2(d0.getMonth() + 1)}-${pad2(d0.getDate())}T${pad2(d0.getHours())}:00">
    <button class="btn-primary" id="cdGo">Countdown senden</button>`);
  $("#cdGo").onclick = async () => {
    const t = $("#cdT").value.trim() || "Countdown", at = new Date($("#cdAt").value).getTime();
    if (!at || at < Date.now() + 60000) { toast("Bitte einen Zeitpunkt in der Zukunft wählen.", true); return; }
    closeSheet(); S.stickBottom = true;
    try { await writeMessage(S.activeId, { type: "countdown", text: t, at }, "⏳ " + t); } catch (e) { sendFailed(e); }
  };
}
function cdText(at) {
  const s = Math.round((at - Date.now()) / 1000);
  if (s <= 0) return "🎉 Jetzt ist es so weit!";
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), mi = Math.floor((s % 3600) / 60), se = s % 60;
  return d ? `${d} T · ${h} Std · ${mi} Min` : `${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}:${String(se).padStart(2, "0")}`;
}
function countdownHtml(m) {
  const at = Number(m.at) || 0;
  return `<div class="cd-card"><span class="cd-title">⏳ ${esc(m.text || "Countdown")}</span><span class="cd-val" data-cd="${at}">${cdText(at)}</span><span class="muted small">${new Date(at).toLocaleString("de-DE", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span></div>`;
}
setInterval(() => document.querySelectorAll("[data-cd]").forEach((el) => { el.textContent = cdText(Number(el.dataset.cd)); }), 1000);

/* 100 Andere erinnern */
function openRemindOthers(m) {
  const c = S.activeChat; if (!c) return;
  const others = (c.members || []).filter((u) => u !== S.uid);
  const now = new Date();
  const at = (h, add = 0) => { const d = new Date(now); d.setDate(d.getDate() + add); d.setHours(h, 0, 0, 0); return d.getTime(); };
  const opts = [["Jetzt", 0], ["In 1 Stunde", Date.now() + 3600e3], ...(now.getHours() < 19 ? [["Heute um 19:00", at(19)]] : []), ["Morgen um 09:00", at(9, 1)]];
  openSheet(`<h2>${ic("alarm")} Jemanden erinnern</h2><div class="menu-preview">${esc(msgPreview(m))}</div>
    ${c.type === "group" ? `<div class="label">Wen?</div><div class="chip-row" id="roWho"><button class="chip on" data-who="">Alle</button>${others.map((u) => `<button class="chip" data-who="${esc(u)}">${esc(nameOf(u))}</button>`).join("")}</div>` : ""}
    <div class="label">Wann?</div><div class="menu-list">${opts.map(([l, t]) => `<button data-at="${t}">${ic("schedule")} ${l}</button>`).join("")}</div>`);
  let who = "";
  $("#sheetBody").onclick = async (e) => {
    const w = e.target.closest("[data-who]");
    if (w) { who = w.dataset.who; document.querySelectorAll("#roWho .chip").forEach((x) => x.classList.toggle("on", x === w)); return; }
    const b = e.target.closest("[data-at]"); if (!b) return;
    closeSheet();
    const name = who ? nameOf(who) : "";
    const text = `🔔 Erinnerung${name ? ` @${name}` : ""}: „${msgPreview(m).slice(0, 200)}“`;
    const ts = Number(b.dataset.at);
    if (!ts) {
      try { await writeMessage(c.id, { type: "text", text, ...(who ? { mentions: [who] } : {}) }, text.slice(0, 120), null, { withReply: false }); toast("Erinnerung gesendet"); } catch (er) { sendFailed(er); }
    } else {
      LS.set("nexa-scheduled", [...scheduled(), { id: randomSalt().slice(0, 10), chatId: c.id, text, at: ts, ...(who ? { mentions: [who] } : {}) }]);
      toast(`Erinnerung geplant: ${chatTime(new Date(ts))} ${hhmm(new Date(ts))}`); rerenderMessages();
    }
  };
}

/* 34 Wiederkehrende Nachrichten */
const REPEATS = { "": "Einmalig", daily: "Täglich", weekdays: "Werktags (Mo–Fr)", weekly: "Wöchentlich", monthly: "Monatlich" };
function nextRepeat(ts, rep) {
  const d = new Date(ts);
  do {
    if (rep === "daily") d.setDate(d.getDate() + 1);
    else if (rep === "weekdays") { do d.setDate(d.getDate() + 1); while (d.getDay() === 0 || d.getDay() === 6); }
    else if (rep === "weekly") d.setDate(d.getDate() + 7);
    else if (rep === "monthly") d.setMonth(d.getMonth() + 1);
    else return 0;
  } while (d.getTime() <= Date.now());
  return d.getTime();
}

/* 53 Spam-Schutz: Anfragen erlauben nur eine Nachricht, bis angenommen wird */
function reqLimited(c) {
  if (!c || c.type !== "direct" || !c.req || c.createdBy !== S.uid) return false;
  const other = otherMember(c);
  if (c.accepted?.[other]) return false;
  return (S.msgs || []).some((m) => m.senderId === S.uid && !m.deleted) || (S.chats.find((x) => x.id === c.id)?.lastSenderId === S.uid);
}

/* 139 Weiterleiten-Schutz für den ganzen Chat */
async function toggleNoForward(c) {
  if (c.type === "group" && !amAdmin(c)) { toast("In Gruppen können das nur Admins.", true); return; }
  try {
    await updateDoc(doc(db, "chats", c.id), { noForward: !c.noForward });
    toast(!c.noForward ? "Weiterleiten-Schutz an – Nachrichten können nicht weitergeleitet, kopiert oder gespeichert werden (Screenshots bleiben möglich)." : "Weiterleiten-Schutz aus");
  } catch (e) { toast(errText(e), true); }
}

/* ============================ Paket F: Gruppen ============================ */
const groupMods = (c) => c?.mods || [];
const amMod = (c) => amAdmin(c) || groupMods(c).includes(S.uid);
const groupNick = (c, uid) => c?.profiles?.[uid]?.nick || "";
function senderLabel(uid) {
  const n = groupNick(S.activeChat, uid);
  return n ? `${esc(n)} <span class="sender-real">~${esc(nameOf(uid))}</span>` : esc(nameOf(uid));
}
const SLOW_OPTS = { 0: "Aus", 10: "10 Sekunden", 30: "30 Sekunden", 60: "1 Minute", 300: "5 Minuten", 900: "15 Minuten" };
function slowWait(c) {
  if (!c || c.type !== "group" || !c.slowMode || amMod(c)) return 0;
  const last = Math.max(0, ...(S.msgs || []).filter((m) => m.senderId === S.uid && m.type !== "system").map((m) => ms(m.createdAt) || 0));
  return Math.max(0, Math.ceil((last + c.slowMode * 1000 - Date.now()) / 1000));
}
const mutedUntil = (c, uid = S.uid) => Number(c?.mutedMembers?.[uid] || 0);
const needsConfirm = (c) => c?.type === "group" && c.rulesConfirm && !c.confirmed?.[S.uid] && !amAdmin(c);

/* 13/49/118/50 – Gruppeneinstellungen für Admins */
function openGroupSettings(c) {
  const lim = c.maxMembers || 0;
  openSheet(`<h2>${ic("settings")} Gruppeneinstellungen</h2>
    <div class="label">Langsamer Modus</div>
    <div class="chip-row" id="gsSlow">${Object.entries(SLOW_OPTS).map(([k, l]) => `<button class="chip ${Number(k) === (c.slowMode || 0) ? "on" : ""}" data-slow="${k}">${l}</button>`).join("")}</div>
    <p class="muted small" style="margin-top:4px">Mitglieder können nur so oft schreiben. Admins und Moderatoren sind ausgenommen.</p>
    <div class="label">Mitgliederlimit</div>
    <div class="chip-row" id="gsLim">${[0, 10, 25, 50, 100, 250].map((n) => `<button class="chip ${n === lim ? "on" : ""}" data-lim="${n}">${n ? n : "Kein Limit"}</button>`).join("")}</div>
    <p class="muted small" style="margin-top:4px">Ist die Gruppe voll, landen Neue über den Einladungslink auf der Warteliste.</p>
    <div class="label">Willkommensnachricht</div>
    <button class="group-desc tap" id="gsWelcome" style="width:100%;text-align:left"><p>${c.welcome ? esc(c.welcome) : '<span class="muted">Neue Mitglieder begrüßen …</span>'}</p></button>
    <button class="set-row" id="gsE2e" style="border:0;padding:12px 4px"><span class="sic">${ic("lock")}</span><span class="stxt"><b>Ende-zu-Ende-Verschlüsselung</b><span>Nur Mitglieder können neue Nachrichten und Medien lesen</span></span><span class="switch ${c.e2e ? "on" : ""}"></span></button>
    <button class="set-row" id="gsConfirm" style="border:0;padding:12px 4px"><span class="sic">${ic("checkBox")}</span><span class="stxt"><b>Regeln bestätigen lassen</b><span>Neue können erst schreiben, wenn sie Beschreibung & Regeln akzeptiert haben</span></span><span class="switch ${c.rulesConfirm ? "on" : ""}"></span></button>
    ${(c.waitlist || []).length ? `<div class="label">Warteliste (${c.waitlist.length})</div>${c.waitlist.map((u) => `<div class="member"><span style="flex:1">${esc(nameOf(u))}</span><button class="btn-ghost small" data-wl-ok="${esc(u)}">Aufnehmen</button><button class="btn-ghost small" data-wl-no="${esc(u)}">Entfernen</button></div>`).join("")}` : ""}
    ${!c.community ? `<div class="label">Community</div><button class="btn-ghost full" id="gsCommunity">${ic("people")} ${c.communityId ? "Community-Verknüpfung lösen" : "Zu einer Community hinzufügen"}</button>` : ""}`);
  (c.waitlist || []).forEach((u) => { if (!S.users.has(u)) watchUser(u); });
  const upd = (o, msg) => updateDoc(doc(db, "chats", c.id), o).then(() => msg && toast(msg)).catch((e) => toast(String(e?.code || "").includes("permission") ? "Bitte die neuen Firestore-Regeln veröffentlichen." : errText(e), true));
  $("#sheetBody").onclick = async (e) => {
    const sl = e.target.closest("[data-slow]");
    if (sl) { c.slowMode = Number(sl.dataset.slow); document.querySelectorAll("#gsSlow .chip").forEach((x) => x.classList.toggle("on", x === sl)); upd({ slowMode: c.slowMode }, c.slowMode ? `Langsamer Modus: ${SLOW_OPTS[c.slowMode]}` : "Langsamer Modus aus"); return; }
    const li = e.target.closest("[data-lim]");
    if (li) { const n = Number(li.dataset.lim); if (n && n < c.members.length) { toast(`Es sind schon ${c.members.length} Mitglieder.`, true); return; } c.maxMembers = n; document.querySelectorAll("#gsLim .chip").forEach((x) => x.classList.toggle("on", x === li)); upd({ maxMembers: n }, n ? `Limit: ${n} Mitglieder` : "Kein Limit"); return; }
    if (e.target.closest("#gsWelcome")) { const t = await askText({ title: "Willkommensnachricht", value: c.welcome || "", max: 400, placeholder: "Hallo und willkommen! Stell dich kurz vor 🙂" }); if (t !== null && t !== undefined) { c.welcome = t; upd({ welcome: t }, "Gespeichert"); openGroupSettings(c); } return; }
    if (e.target.closest("#gsE2e")) { closeSheet(); await toggleGroupE2E(c); return; }
    if (e.target.closest("#gsConfirm")) { c.rulesConfirm = !c.rulesConfirm; upd({ rulesConfirm: c.rulesConfirm }, c.rulesConfirm ? "Neue Mitglieder müssen die Regeln bestätigen" : "Regeln-Bestätigung aus"); openGroupSettings(c); return; }
    const ok = e.target.closest("[data-wl-ok]"), no = e.target.closest("[data-wl-no]");
    if (ok) { const u = ok.dataset.wlOk; if (c.maxMembers && c.members.length >= c.maxMembers) { toast("Die Gruppe ist voll – erhöhe zuerst das Limit.", true); return; } await upd({ members: arrayUnion(u), waitlist: arrayRemove(u) }, `${nameOf(u)} aufgenommen`); closeSheet(); return; }
    if (no) { await upd({ waitlist: arrayRemove(no.dataset.wlNo) }, "Von der Warteliste entfernt"); closeSheet(); return; }
    if (e.target.closest("#gsCommunity")) { closeSheet(); c.communityId ? unlinkCommunity(c) : pickCommunityFor(c); }
  };
}

/* 14 Mitglieder vorübergehend stummschalten, 50 Moderatoren */
function memberModActions(c, uid) {
  const until = mutedUntil(c, uid);
  const isMod = groupMods(c).includes(uid);
  return `${until > Date.now() ? `<button data-act="unmute">${ic("bell")} Stummschaltung aufheben (bis ${hhmm(new Date(until))})</button>` : `<button data-act="mutemem">${ic("bellOff")} Vorübergehend stummschalten</button>`}
    ${amAdmin(c) && !groupAdmins(c).includes(uid) ? `<button data-act="mod">${ic("shield")} ${isMod ? "Moderator-Rolle entziehen" : "Zum Moderator machen"}</button>` : ""}`;
}
async function handleMemberModAction(c, uid, act) {
  const upd = (o, msg) => updateDoc(doc(db, "chats", c.id), o).then(() => toast(msg)).catch((e) => toast(String(e?.code || "").includes("permission") ? "Bitte die neuen Firestore-Regeln veröffentlichen." : errText(e), true));
  if (act === "unmute") return upd({ [`mutedMembers.${uid}`]: deleteField() }, `${nameOf(uid)} darf wieder schreiben`);
  if (act === "mod") { const isMod = groupMods(c).includes(uid); return upd({ mods: isMod ? arrayRemove(uid) : arrayUnion(uid) }, isMod ? "Moderator-Rolle entzogen" : `${nameOf(uid)} ist jetzt Moderator`); }
  if (act === "mutemem") {
    openSheet(`<h2>${esc(nameOf(uid))} stummschalten</h2><p class="muted" style="margin-top:0">Die Person kann mitlesen, aber nicht schreiben.</p><div class="menu-list">${[[3600e3, "1 Stunde"], [8 * 3600e3, "8 Stunden"], [86400e3, "1 Tag"], [7 * 86400e3, "1 Woche"]].map(([d, l]) => `<button data-mu="${d}">${ic("bellOff")} ${l}</button>`).join("")}</div>`);
    $("#sheetBody").onclick = (e) => { const b = e.target.closest("[data-mu]"); if (!b) return; closeSheet(); upd({ [`mutedMembers.${uid}`]: Date.now() + Number(b.dataset.mu) }, `${nameOf(uid)} ist stummgeschaltet`); };
  }
}

/* 49 Regeln bestätigen & Willkommen */
function openRulesConfirm(c) {
  openSheet(`<h2>${ic("checkBox")} Willkommen in „${esc(c.name || "Gruppe")}“</h2>
    ${c.welcome ? `<div class="welcome-card">${esc(c.welcome)}</div>` : ""}
    <div class="group-desc"><b>Beschreibung & Regeln</b><p>${c.description ? esc(c.description) : '<span class="muted">Keine Regeln hinterlegt.</span>'}</p></div>
    <button class="btn-primary" id="rcOk">${ic("check")} Gelesen & akzeptiert</button>`);
  $("#rcOk").onclick = async () => {
    try { await updateDoc(doc(db, "chats", c.id), { [`confirmed.${S.uid}`]: Date.now() }); LS.set("nexa-welcomed", [...LS.get("nexa-welcomed", []), c.id]); closeSheet(); toast("Danke! Du kannst jetzt mitschreiben."); }
    catch (e) { toast(String(e?.code || "").includes("permission") ? "Bitte die neuen Firestore-Regeln veröffentlichen." : errText(e), true); }
  };
}
function welcomeHtml(c) {
  if (c?.type !== "group" || !c.welcome || LS.get("nexa-welcomed", []).includes(c.id)) return "";
  return `<div class="welcome-note">${ic("sparkle")}<span><b>Willkommen!</b><br>${esc(c.welcome)}</span><button class="icon-btn" data-welcomed>${ic("close")}</button></div>`;
}

/* 16 Gruppen-Pinnwand */
function openWall(c) {
  const w = c.wall || {};
  openSheet(`<h2>${ic("note")} Pinnwand</h2>
    <p class="muted" style="margin-top:0">Eine gemeinsame Notizseite – alle Mitglieder können sie bearbeiten.</p>
    <textarea id="wallText" class="input" rows="10" maxlength="5000" placeholder="Wichtige Infos, Adressen, Zeiten …">${esc(w.text || "")}</textarea>
    ${w.by ? `<p class="muted small">Zuletzt bearbeitet von ${esc(nameOf(w.by))} · ${chatTime(new Date(w.at || 0))} ${hhmm(new Date(w.at || 0))}</p>` : ""}
    <button class="btn-primary" id="wallSave">${ic("check")} Speichern</button>`);
  $("#wallSave").onclick = async () => {
    try { await updateDoc(doc(db, "chats", c.id), { wall: { text: $("#wallText").value.slice(0, 5000), by: S.uid, at: Date.now() } }); closeSheet(); toast("Pinnwand gespeichert"); }
    catch (e) { toast(String(e?.code || "").includes("permission") ? "Bitte die neuen Firestore-Regeln veröffentlichen." : errText(e), true); }
  };
}

/* 113 Spitzname & Kurzsteckbrief in der Gruppe */
function openGroupProfile(c) {
  const p = c.profiles?.[S.uid] || {};
  openSheet(`<h2>${ic("person")} Mein Auftritt in dieser Gruppe</h2>
    <label class="label">Spitzname (nur hier)</label><input id="gpNick" class="input" maxlength="30" value="${esc(p.nick || "")}" placeholder="${esc(S.me?.name || "")}">
    <label class="label">Kurzsteckbrief</label><textarea id="gpBio" class="input" rows="3" maxlength="160" placeholder="z. B. Zuständig für Getränke 🍹">${esc(p.bio || "")}</textarea>
    <button class="btn-primary" id="gpSave">${ic("check")} Speichern</button>`);
  $("#gpSave").onclick = async () => {
    const nick = $("#gpNick").value.trim().slice(0, 30), bio = $("#gpBio").value.trim().slice(0, 160);
    try { await updateDoc(doc(db, "chats", c.id), { [`profiles.${S.uid}`]: nick || bio ? { nick, bio } : deleteField() }); closeSheet(); toast("Gespeichert"); }
    catch (e) { toast(String(e?.code || "").includes("permission") ? "Bitte die neuen Firestore-Regeln veröffentlichen." : errText(e), true); }
  };
}

/* 114 Ankündigungs-Archiv */
async function openAnnouncements(c) {
  openSheet(`<h2>${ic("megaphone")} Ankündigungen</h2><div id="annList"><span class="spinner small"></span></div>`);
  try {
    const snap = await getDocs(query(collection(db, "chats", c.id, "messages"), where("announce", "==", true)));
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((m) => !m.deleted).sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
    if (!$("#annList")) return;
    $("#annList").innerHTML = list.length ? list.map((m) => `<button class="ann-item" data-annjump="${esc(m.id)}"><b>${esc(nameOf(m.senderId))} · ${chatTime(toDate(m.createdAt) || new Date())}</b><p>${esc(msgPreview(m))}</p></button>`).join("")
      : '<p class="muted center">Noch keine Ankündigungen. Admins können beim Senden (lange auf ➤ drücken) „Als Ankündigung“ wählen.</p>';
    $("#annList").onclick = (e) => { const b = e.target.closest("[data-annjump]"); if (b) { closeSheet(); S.pendingJump = b.dataset.annjump; tryPendingJump(); } };
  } catch { if ($("#annList")) $("#annList").innerHTML = '<p class="muted">Konnte nicht geladen werden.</p>'; }
}

/* 108 Gemeinsames Gruppen-Album */
async function openGroupAlbum(c) {
  openSheet(`<h2>${ic("image")} Gruppen-Album</h2><button class="btn-ghost full" id="gaAdd">${ic("add")} Fotos hinzufügen</button><div id="gaGrid" class="album-grid"><span class="spinner small"></span></div>`);
  $("#gaAdd").onclick = () => { closeSheet(); $("#imgInput").click(); };
  try {
    const snap = await getDocs(query(collection(db, "chats", c.id, "messages"), where("type", "==", "image")));
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((m) => !m.deleted && !m.once && !m.sticker && safeImg(m.image)).sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
    const g = $("#gaGrid"); if (!g) return;
    if (!list.length) { g.innerHTML = '<p class="muted center">Noch keine Fotos.</p>'; return; }
    g.innerHTML = `<p class="muted small" style="grid-column:1/-1">${list.length} Fotos von ${new Set(list.map((m) => m.senderId)).size} Personen</p>` + list.map((m, i) => `<button data-ga="${i}"><img src="${safeImg(m.image)}" alt="${esc(m.alt || "Foto")}" loading="lazy"></button>`).join("");
    g.onclick = (e) => {
      const b = e.target.closest("[data-ga]"); if (!b) return;
      const items = list.map((m) => ({ id: m.id, src: safeImg(m.image), hd: !!m.hd, alt: m.alt || "", mime: m.mime || "image/jpeg", from: nameOf(m.senderId), at: toDate(m.createdAt) }));
      closeSheet(); openGallery(list[Number(b.dataset.ga)].id, { list: items });
    };
  } catch { if ($("#gaGrid")) $("#gaGrid").innerHTML = '<p class="muted">Konnte nicht geladen werden.</p>'; }
}

/* 115 Unterhaltung in neue Gruppe abspalten */
async function splitConversation(m) {
  const c = S.activeChat; if (!c) return;
  const i = S.msgs.findIndex((x) => x.id === m.id);
  const part = S.msgs.slice(i, i + 25).filter((x) => !x.deleted && x.type !== "system");
  const people = [...new Set([S.uid, ...part.map((x) => x.senderId)])].filter((u) => c.members.includes(u));
  const picked = new Set(people);
  openSheet(`<h2>${ic("thread")} Unterhaltung abspalten</h2>
    <p class="muted" style="margin-top:0">Neue Gruppe mit ${part.length} Nachrichten ab hier.</p>
    <input id="spName" class="input" maxlength="40" value="${esc((c.name || "Gruppe").slice(0, 24))} – Thema">
    <div class="label">Wer kommt mit?</div>
    <div class="fwd-list">${c.members.filter((u) => u !== S.uid).map((u) => `<button class="fwd-item ${picked.has(u) ? "on" : ""}" data-sp="${esc(u)}">${avatarHtml(S.users.get(u)?.photo, nameOf(u), "s")}<span>${esc(nameOf(u))}</span><span class="check">${ic("check")}</span></button>`).join("")}</div>
    <button class="btn-primary" id="spGo">${ic("group")} Neue Gruppe erstellen</button>`);
  $("#sheetBody").onclick = async (e) => {
    const b = e.target.closest("[data-sp]");
    if (b) { picked.has(b.dataset.sp) ? picked.delete(b.dataset.sp) : picked.add(b.dataset.sp); b.classList.toggle("on"); return; }
    if (!e.target.closest("#spGo")) return;
    const name = $("#spName").value.trim() || "Neue Gruppe";
    closeSheet();
    try {
      const ref = doc(collection(db, "chats"));
      await setDoc(ref, { type: "group", name, photo: null, members: [...picked], admins: [S.uid], createdBy: S.uid, createdAt: serverTimestamp(), description: `Abgespalten aus „${c.name || "Gruppe"}“`, lastMessage: "Gruppe erstellt", lastSenderId: S.uid, lastMessageAt: serverTimestamp() });
      const text = part.map((x) => `${nameOf(x.senderId)}: ${msgPreview(x)}`).join("\n").slice(0, 3900);
      await writeMessage(ref.id, { type: "text", text: `↪ Aus „${c.name || "Gruppe"}“:\n${text}`, forwarded: true }, "↪ Unterhaltung übernommen", null, { withReply: false });
      await writeMessage(c.id, { type: "system", text: `hat die Unterhaltung in „${name}“ abgespalten` }, `Neue Gruppe „${name}“`, null, { withReply: false }).catch(() => {});
      toast(`„${name}“ erstellt`); openChatWhenReady(ref.id);
    } catch (er) { toast("Fehler: " + errText(er), true); }
  };
}

/* 116 Gruppen-Vorlagen */
const GROUP_TEMPLATES = {
  family: { l: "👨‍👩‍👧 Familie", name: "Familie", desc: "Unser Familien-Chat ❤️", welcome: "Schön, dass du da bist!" },
  wg: { l: "🏠 WG", name: "WG", desc: "Putzplan, Einkäufe und Absprachen.", welcome: "Willkommen in der WG! Schau auf die Pinnwand 📌", chores: ["Bad", "Küche", "Müll", "Staubsaugen"] },
  club: { l: "⚽ Verein", name: "Verein", desc: "Bitte freundlich bleiben. Termine werden hier angekündigt.", welcome: "Willkommen im Verein!", confirm: true, slow: 30 },
  project: { l: "💼 Projekt", name: "Projekt", desc: "Aufgaben, Termine und Entscheidungen.", welcome: "Willkommen im Projekt!", todo: ["Kick-off planen", "Aufgaben verteilen", "Nächstes Treffen"] },
  trip: { l: "✈️ Reise", name: "Reise", desc: "Planung, Ausgaben und Fotos unserer Reise.", welcome: "Ab in den Urlaub! 🌴", expense: true },
  class: { l: "🎓 Klasse/Kurs", name: "Kurs", desc: "Fragen, Termine und Unterlagen. Kein Spam bitte.", welcome: "Willkommen im Kurs!", confirm: true, slow: 10 },
};
async function applyGroupTemplate(cid, key) {
  const t = GROUP_TEMPLATES[key]; if (!t) return;
  const extra = { description: t.desc, welcome: t.welcome, ...(t.confirm ? { rulesConfirm: true } : {}), ...(t.slow ? { slowMode: t.slow } : {}) };
  await updateDoc(doc(db, "chats", cid), extra).catch(() => {});
  if (t.chores) await writeMessage(cid, { type: "chores", text: "Putzplan", tasks: t.chores, people: [S.uid], start: weekStart(Date.now()), period: 7, items: [] }, "🧹 Putzplan", null, { withReply: false }).catch(() => {});
  if (t.todo) await writeMessage(cid, { type: "todo", title: "Aufgaben", items: t.todo.map((x) => ({ t: x, done: false })) }, "☑️ Aufgaben", null, { withReply: false }).catch(() => {});
  if (t.expense) await writeMessage(cid, { type: "expense", text: "Reisekasse", items: [] }, "💶 Reisekasse", null, { withReply: false }).catch(() => {});
}

/* 48 Geteilte Ausgaben */
const eur = (cents) => (cents / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });
function expenseCalc(m) {
  const people = (S.activeChat?.members || []).slice();
  const items = m.items || [];
  const paid = {}; people.forEach((u) => { paid[u] = 0; });
  items.forEach((it) => { paid[it.by] = (paid[it.by] || 0) + (Number(it.amt) || 0); if (!people.includes(it.by)) people.push(it.by); });
  const total = items.reduce((s, it) => s + (Number(it.amt) || 0), 0);
  const share = people.length ? total / people.length : 0;
  const bal = people.map((u) => ({ u, v: Math.round((paid[u] || 0) - share) }));
  const deb = bal.filter((b) => b.v < 0).map((b) => ({ ...b, v: -b.v })).sort((a, b) => b.v - a.v), cre = bal.filter((b) => b.v > 0).sort((a, b) => b.v - a.v);
  const tx = [];
  let i = 0, j = 0;
  while (i < deb.length && j < cre.length) {
    const a = Math.min(deb[i].v, cre[j].v);
    if (a >= 1) tx.push({ from: deb[i].u, to: cre[j].u, a });
    deb[i].v -= a; cre[j].v -= a;
    if (deb[i].v < 1) i++; if (cre[j].v < 1) j++;
  }
  return { total, share, tx, count: people.length };
}
function expenseHtml(m) {
  const { total, share, tx, count } = expenseCalc(m);
  const items = m.items || [];
  return `<div class="exp-card"><div class="exp-head">💶 ${esc(m.text || "Ausgaben")}<b>${eur(total)}</b></div>
    <div class="exp-items">${items.slice(-6).map((it, k) => `<div class="exp-item"><span>${esc(it.what || "Ausgabe")}<span class="muted small"> · ${esc(it.by === S.uid ? "du" : nameOf(it.by))}</span></span><b>${eur(it.amt)}</b>${it.by === S.uid ? `<button data-exdel="${esc(m.id)}" data-k="${items.length - Math.min(6, items.length) + k}" title="Löschen">${ic("close")}</button>` : ""}</div>`).join("") || '<p class="muted small">Noch keine Ausgaben.</p>'}</div>
    ${items.length > 6 ? `<p class="muted small">… und ${items.length - 6} weitere</p>` : ""}
    <div class="muted small">${count} Personen · je ${eur(Math.round(share))}</div>
    ${tx.length ? `<div class="exp-tx">${tx.map((t) => `<div>${esc(t.from === S.uid ? "Du" : nameOf(t.from))} → ${esc(t.to === S.uid ? "dir" : nameOf(t.to))}: <b>${eur(t.a)}</b></div>`).join("")}</div>` : items.length ? '<div class="exp-tx">Alles ausgeglichen ✓</div>' : ""}
    <button class="btn-ghost" data-exadd="${esc(m.id)}">${ic("add")} Ausgabe eintragen</button></div>`;
}
function openExpenseAdd(id) {
  const c = S.activeChat;
  openSheet(`<h2>💶 Ausgabe eintragen</h2>
    <input id="exWhat" class="input" maxlength="60" placeholder="Wofür? z. B. Pizza">
    <input id="exAmt" class="input" inputmode="decimal" placeholder="Betrag in €, z. B. 23,50">
    <div class="label">Wer hat bezahlt?</div><div class="chip-row" id="exBy">${(c?.members || [S.uid]).map((u) => `<button class="chip ${u === S.uid ? "on" : ""}" data-by="${esc(u)}">${esc(u === S.uid ? "Ich" : nameOf(u))}</button>`).join("")}</div>
    <button class="btn-primary" id="exGo">${ic("check")} Eintragen</button>`);
  let by = S.uid;
  $("#exBy").onclick = (e) => { const b = e.target.closest("[data-by]"); if (!b) return; by = b.dataset.by; document.querySelectorAll("#exBy .chip").forEach((x) => x.classList.toggle("on", x === b)); };
  $("#exGo").onclick = () => {
    const amt = Math.round(parseFloat(String($("#exAmt").value).replace(/\./g, "").replace(",", ".")) * 100);
    if (!amt || amt <= 0 || amt > 10000000) { toast("Bitte einen gültigen Betrag eingeben.", true); return; }
    const what = $("#exWhat").value.trim().slice(0, 60) || "Ausgabe";
    closeSheet();
    changeTodo(id, (items) => [...items, { what, amt, by, at: Date.now() }]);
  };
}
function openExpenseCreator() {
  askText({ title: "Gemeinsame Ausgaben", max: 40, placeholder: "z. B. Reisekasse, WG-Einkauf", button: "Erstellen" }).then(async (t) => {
    if (t === null || t === undefined) return;
    S.stickBottom = true;
    try { await writeMessage(S.activeId, { type: "expense", text: t || "Ausgaben", items: [] }, "💶 " + (t || "Ausgaben"), null, { withReply: false }); } catch (e) { sendFailed(e); }
  });
}

/* 111 Rotierender Aufgabenplan */
function weekStart(t) { const d = new Date(t); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); d.setHours(0, 0, 0, 0); return d.getTime(); }
function choresPeriod(m, t = Date.now()) { return Math.max(0, Math.floor((t - (m.start || 0)) / ((m.period || 7) * 86400e3))); }
function choresHtml(m) {
  const tasks = m.tasks || [], people = (m.people && m.people.length ? m.people : S.activeChat?.members || []);
  const p = choresPeriod(m), done = m.items || [];
  const who = (ti, pp) => people.length ? people[(ti + pp) % people.length] : null;
  const label = (m.period || 7) === 1 ? "Heute" : "Diese Woche";
  return `<div class="exp-card"><div class="exp-head">🧹 ${esc(m.text || "Aufgabenplan")}<span class="muted small">${(m.period || 7) === 1 ? "täglich" : "wöchentlich"} rotierend</span></div>
    <div class="label" style="margin:2px 0">${label}</div>
    ${tasks.map((t, ti) => { const u = who(ti, p), d = done.some((x) => x.p === p && x.t === ti); return `<button class="chore ${d ? "done" : ""}" data-chore="${esc(m.id)}" data-ti="${ti}"><span class="poll-check">${d ? ic("check") : ""}</span><span style="flex:1">${esc(t)}</span><b>${esc(u === S.uid ? "Du" : u ? nameOf(u) : "–")}</b></button>`; }).join("")}
    <div class="muted small">Danach: ${tasks.map((t, ti) => `${esc(t)} → ${esc(who(ti, p + 1) === S.uid ? "du" : nameOf(who(ti, p + 1)))}`).join(" · ")}</div>
    ${!people.includes(S.uid) ? `<button class="btn-ghost" data-chorejoin="${esc(m.id)}">Mitmachen</button>` : ""}</div>`;
}
function openChoresCreator() {
  const c = S.activeChat;
  openSheet(`<h2>🧹 Aufgabenplan</h2>
    <input id="chT" class="input" maxlength="40" placeholder="Titel, z. B. Putzplan" value="Putzplan">
    <textarea id="chTasks" class="input" rows="4" maxlength="600" placeholder="Eine Aufgabe pro Zeile&#10;Bad&#10;Küche&#10;Müll"></textarea>
    <div class="label">Wechsel</div><div class="chip-row" id="chPer"><button class="chip on" data-per="7">Wöchentlich</button><button class="chip" data-per="1">Täglich</button></div>
    <div class="label">Wer macht mit?</div>
    <div class="fwd-list">${(c?.members || [S.uid]).map((u) => `<button class="fwd-item on" data-chp="${esc(u)}">${avatarHtml(S.users.get(u)?.photo, nameOf(u), "s")}<span>${esc(u === S.uid ? "Ich" : nameOf(u))}</span><span class="check">${ic("check")}</span></button>`).join("")}</div>
    <button class="btn-primary" id="chGo">${ic("send")} Plan senden</button>`);
  let per = 7; const picked = new Set(c?.members || [S.uid]);
  $("#sheetBody").onclick = async (e) => {
    const pe = e.target.closest("[data-per]"); if (pe) { per = Number(pe.dataset.per); document.querySelectorAll("#chPer .chip").forEach((x) => x.classList.toggle("on", x === pe)); return; }
    const pp = e.target.closest("[data-chp]"); if (pp) { picked.has(pp.dataset.chp) ? picked.delete(pp.dataset.chp) : picked.add(pp.dataset.chp); pp.classList.toggle("on"); return; }
    if (!e.target.closest("#chGo")) return;
    const tasks = $("#chTasks").value.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 12);
    if (!tasks.length) { toast("Bitte mindestens eine Aufgabe eintragen.", true); return; }
    const title = $("#chT").value.trim() || "Aufgabenplan";
    closeSheet(); S.stickBottom = true;
    const start = per === 7 ? weekStart(Date.now()) : new Date(new Date().setHours(0, 0, 0, 0)).getTime();
    try { await writeMessage(S.activeId, { type: "chores", text: title, tasks, people: [...picked], start, period: per, items: [] }, "🧹 " + title, null, { withReply: false }); } catch (er) { sendFailed(er); }
  };
}

/* 117 Check-in „Bin da“ */
async function sendCheckin() {
  const note = await askText({ title: "Check-in „Bin da“", max: 60, placeholder: "Wo? (optional, z. B. Eingang)", button: "Einchecken" });
  if (note === null || note === undefined) return;
  S.stickBottom = true;
  try { await writeMessage(S.activeId, { type: "checkin", text: note, items: [{ by: S.uid, at: Date.now() }] }, "📍 Bin da" + (note ? `: ${note}` : ""), null, { withReply: false }); } catch (e) { sendFailed(e); }
}
function checkinHtml(m) {
  const items = m.items || [];
  const me = items.some((x) => x.by === S.uid);
  return `<div class="exp-card"><div class="exp-head">✅ Bin da${m.text ? ` · ${esc(m.text)}` : ""}</div>
    ${items.map((x) => `<div class="exp-item"><span>${esc(x.by === S.uid ? "Du" : nameOf(x.by))}</span><span class="muted small">${hhmm(new Date(x.at))}</span></div>`).join("")}
    ${me ? "" : `<button class="btn-ghost" data-checkin="${esc(m.id)}">${ic("check")} Ich bin auch da</button>`}</div>`;
}

/* 47 Terminfindung */
function openDatePoll() {
  const pad2 = (n) => String(n).padStart(2, "0");
  const loc = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  const base = new Date(); base.setDate(base.getDate() + 1); base.setHours(18, 0, 0, 0);
  let n = 3;
  const render = (keep = []) => {
    openSheet(`<h2>${ic("event")} Terminfindung</h2>
      <input id="dpT" class="input" maxlength="80" placeholder="Wofür? z. B. Teamessen" value="${esc(keep.title || "")}">
      <div class="label">Vorschläge</div>
      ${Array.from({ length: n }, (_, i) => { const d = new Date(base.getTime() + i * 86400e3); return `<input class="input" type="datetime-local" data-dp="${i}" value="${keep[i] || loc(d)}">`; }).join("")}
      ${n < 6 ? `<button class="btn-ghost" id="dpAdd">${ic("add")} Weiterer Vorschlag</button>` : ""}
      <button class="btn-primary" id="dpGo">${ic("send")} Abfrage senden</button>`);
    $("#dpAdd")?.addEventListener("click", () => { const k = [...document.querySelectorAll("[data-dp]")].map((x) => x.value); k.title = $("#dpT").value; n++; render(k); });
    $("#dpGo").onclick = async () => {
      const title = $("#dpT").value.trim() || "Termin";
      const ats = [...new Set([...document.querySelectorAll("[data-dp]")].map((x) => new Date(x.value).getTime()).filter((t) => t > Date.now()))].sort((a, b) => a - b);
      if (ats.length < 2) { toast("Bitte mindestens 2 Zeiten in der Zukunft.", true); return; }
      const opts = ats.map((t) => new Date(t).toLocaleString("de-DE", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }));
      closeSheet(); S.stickBottom = true;
      try { await writeMessage(S.activeId, { type: "poll", question: title, options: opts, optAt: ats, dates: true, multi: true, votes: {} }, "🗓️ " + title, null, { withReply: false }); } catch (e) { sendFailed(e); }
    };
  };
  render();
}

/* 110 Wiederkehrende Termine */
const EV_REPEAT = { "": "Einmalig", weekly: "Jede Woche", biweekly: "Alle 2 Wochen", monthly: "Jeden Monat" };
function eventOcc(m) {
  if (!m.repeat) return m.at;
  let t = m.at;
  for (let i = 0; i < 600 && t < Date.now() - 3 * 3600e3; i++) {
    const d = new Date(t);
    if (m.repeat === "weekly") d.setDate(d.getDate() + 7); else if (m.repeat === "biweekly") d.setDate(d.getDate() + 14); else d.setMonth(d.getMonth() + 1);
    t = d.getTime();
  }
  return t;
}
function rsvpOf(m, v) { if (!m.repeat) return v; if (typeof v !== "string") return null; const [k, o] = v.split("@"); return Number(o) === eventOcc(m) ? k : null; }

/* 15 Communitys */
async function createCommunity() {
  const name = await askText({ title: "Neue Community", max: 40, placeholder: "z. B. Sportverein Nord", button: "Erstellen" });
  if (!name) return;
  try {
    const ref = doc(collection(db, "chats"));
    await setDoc(ref, { type: "group", community: true, channel: true, name, photo: null, members: [S.uid], admins: [S.uid], createdBy: S.uid, createdAt: serverTimestamp(), groups: [], description: "Ankündigungen für alle Gruppen dieser Community.", lastMessage: "Community erstellt", lastSenderId: S.uid, lastMessageAt: serverTimestamp() });
    closeSheet(); toast(`Community „${name}“ erstellt – füge Gruppen über die Gruppeneinstellungen hinzu.`); openChatWhenReady(ref.id);
  } catch (e) { toast("Fehler: " + errText(e), true); }
}
function pickCommunityFor(c) {
  const comms = S.chats.filter((x) => x.community && amAdmin(x));
  if (!comms.length) { toast("Du hast noch keine Community. Erstelle eine über „Neu“.", true); return; }
  openSheet(`<h2>${ic("people")} Zu Community hinzufügen</h2><div class="menu-list">${comms.map((x) => `<button data-cm="${esc(x.id)}">${avatarHtml(x.photo, x.name, "s", { group: true })} ${esc(x.name)}</button>`).join("")}</div>`);
  $("#sheetBody").onclick = async (e) => {
    const b = e.target.closest("[data-cm]"); if (!b) return;
    const comm = comms.find((x) => x.id === b.dataset.cm);
    closeSheet();
    try {
      let code = c.inviteCode;
      if (!code) { code = randomSalt().replace(/[^A-Za-z0-9]/g, "").slice(0, 12); await refreshInvite(c, code); await updateDoc(doc(db, "chats", c.id), { inviteCode: code }); }
      await updateDoc(doc(db, "chats", c.id), { communityId: comm.id, communityName: comm.name });
      await updateDoc(doc(db, "chats", comm.id), { groups: [...(comm.groups || []).filter((g) => g.id !== c.id), { id: c.id, name: c.name || "Gruppe", code }] });
      toast(`„${c.name}“ gehört jetzt zu „${comm.name}“`);
    } catch (er) { toast("Fehler: " + errText(er), true); }
  };
}
async function unlinkCommunity(c) {
  try {
    const comm = S.chats.find((x) => x.id === c.communityId);
    await updateDoc(doc(db, "chats", c.id), { communityId: deleteField(), communityName: deleteField() });
    if (comm && amAdmin(comm)) await updateDoc(doc(db, "chats", comm.id), { groups: (comm.groups || []).filter((g) => g.id !== c.id) });
    toast("Verknüpfung gelöst");
  } catch (e) { toast(errText(e), true); }
}
function openCommunity(c) {
  const groups = c.groups || [];
  openSheet(`<h2>${ic("people")} ${esc(c.name || "Community")}</h2>
    <p class="muted" style="margin-top:0">${esc(c.description || "")}</p>
    <div class="label">Gruppen (${groups.length})</div>
    <div class="menu-list">${groups.map((g) => { const inside = S.chats.some((x) => x.id === g.id); return `<button data-cg="${esc(g.id)}" data-code="${esc(g.code || "")}">${avatarHtml(null, g.name, "s", { group: true })}<span style="flex:1">${esc(g.name)}</span><span class="muted small">${inside ? "Öffnen" : "Beitreten"}</span></button>`; }).join("") || '<p class="muted">Noch keine Gruppen verknüpft.</p>'}</div>
    ${amAdmin(c) ? `<button class="btn-ghost full" id="cmInv">${ic("link")} Einladungslink zur Community</button>` : ""}`);
  $("#sheetBody").onclick = (e) => {
    const b = e.target.closest("[data-cg]");
    if (b) { closeSheet(); if (S.chats.some((x) => x.id === b.dataset.cg)) openChat(b.dataset.cg); else if (b.dataset.code) openJoin(b.dataset.code); else toast("Für diese Gruppe gibt es keinen Link.", true); return; }
    if (e.target.closest("#cmInv")) shareGroupInvite(c);
  };
}

/* 137 ID in Gruppen verbergen */
const showIdOf = (uid) => !S.users.get(uid)?.hideId;

/* ============================ Paket G: Anrufe ============================ */
const CALL_EMOJIS = ["👍", "❤️", "😂", "😮", "👏", "🎉", "🙏", "👋"];
function callStage() { return G.on ? $("#gcall") : $("#call"); }
function callDocRef() { return G.on && G.cid ? doc(db, "groupCalls", G.cid) : C.ref; }

/* 121 Emoji-Reaktionen */
function floatReact(e, who = "") {
  const st = callStage(); if (!st) return;
  const el = document.createElement("div");
  el.className = "float-react"; el.style.left = 15 + Math.random() * 65 + "%";
  el.innerHTML = `<span>${esc(e)}</span>${who ? `<small>${esc(who)}</small>` : ""}`;
  st.appendChild(el); setTimeout(() => el.remove(), 2600);
}
function openCallReactions() {
  const st = callStage(); if (!st) return;
  st.querySelector(".react-pop")?.remove();
  const pop = document.createElement("div"); pop.className = "react-pop";
  pop.innerHTML = CALL_EMOJIS.map((e) => `<button data-ce="${e}">${e}</button>`).join("");
  st.appendChild(pop);
  pop.onclick = (ev) => {
    const b = ev.target.closest("[data-ce]"); if (!b) return;
    pop.remove(); floatReact(b.dataset.ce);
    const ref = callDocRef(); if (ref) updateDoc(ref, { react: { from: S.uid, e: b.dataset.ce, k: randomSalt().slice(0, 8) } }).catch(() => {});
  };
  setTimeout(() => pop.remove(), 5000);
}
const seenReacts = new Set();
function handleCallExtras(d) {
  if (!d) return;
  const r = d.react;
  if (r?.k && !seenReacts.has(r.k)) { seenReacts.add(r.k); if (r.from !== S.uid) floatReact(r.e, nameOf(r.from)); }
  // Untertitel der anderen
  const caps = d.cap || {};
  for (const [u, c] of Object.entries(caps)) if (u !== S.uid && c?.t && Date.now() - (c.at || 0) < 8000) showCaption(nameOf(u), c.t);
  if (d.cc && !CC.on && CC.supported) startCaptions(true);
  if (d.cc === false && CC.on) stopCaptions();
  // Halten
  if (!G.on) {
    const peerHold = d.hold?.[C.peer];
    $("#call")?.classList.toggle("peer-hold", !!peerHold);
    if (C.status === "connected" && $("#callHoldNote")) $("#callHoldNote").hidden = !peerHold;
    if (d.upgrade && d.upgrade.by !== S.uid && !C.upgraded) {
      C.upgraded = true;
      const c = S.chats.find((x) => x.id === d.upgrade.cid);
      toast("Weitere Person wird hinzugefügt …");
      finishCall("Wechsel zum Gruppenanruf", 0);
      setTimeout(() => { const cc = S.chats.find((x) => x.id === d.upgrade.cid) || c; if (cc) startGroupCall(cc, !!d.upgrade.video, true); else toast("Gruppenanruf: Öffne die neue Gruppe, um beizutreten."); }, 1500);
    }
  }
  // Hand heben (Gruppe)
  if (G.on) { G.hands = d.hands || {}; renderGroupTiles(); }
}

/* 44 Live-Untertitel */
const CC = { on: false, rec: null, supported: !!(window.SpeechRecognition || window.webkitSpeechRecognition), last: 0, buf: "" };
function showCaption(who, text) {
  const st = callStage(); if (!st) return;
  let box = st.querySelector(".call-caption");
  if (!box) { box = document.createElement("div"); box.className = "call-caption"; st.appendChild(box); }
  box.innerHTML = `<b>${esc(who)}</b> ${esc(text.slice(-160))}`;
  box.hidden = false;
  clearTimeout(box._t); box._t = setTimeout(() => { box.hidden = true; }, 5000);
}
function startCaptions(fromRemote = false) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { if (!fromRemote) toast("Untertitel werden auf diesem Gerät nicht unterstützt.", true); return; }
  CC.on = true; $("#ccBtn")?.classList.add("on"); $("#gCc")?.classList.add("on");
  const run = () => {
    if (!CC.on) return;
    const r = new SR(); r.lang = "de-DE"; r.continuous = true; r.interimResults = true;
    r.onresult = (e) => {
      let t = ""; for (let i = e.resultIndex; i < e.results.length; i++) t += e.results[i][0].transcript;
      t = t.trim(); if (!t) return;
      if (Date.now() - CC.last > 700) {
        CC.last = Date.now();
        const ref = callDocRef(); if (ref) updateDoc(ref, { [`cap.${S.uid}`]: { t: t.slice(-200), at: Date.now() } }).catch(() => {});
      }
    };
    r.onend = () => { if (CC.on) setTimeout(run, 300); };
    r.onerror = () => {};
    try { r.start(); CC.rec = r; } catch {}
  };
  run();
  if (!fromRemote) { const ref = callDocRef(); if (ref) updateDoc(ref, { cc: true }).catch(() => {}); toast("Untertitel an – die Sprache der anderen erscheint unten"); }
}
function stopCaptions(local = false) {
  CC.on = false; try { CC.rec?.stop(); } catch {} CC.rec = null;
  $("#ccBtn")?.classList.remove("on"); $("#gCc")?.classList.remove("on");
  if (local) { const ref = callDocRef(); if (ref) updateDoc(ref, { cc: false }).catch(() => {}); }
}

/* 119 Anruf halten */
function toggleHold() {
  if (!C.active || !C.local) return;
  C.hold = !C.hold;
  C.local.getTracks().forEach((t) => { t.enabled = !C.hold && !(t.kind === "audio" && C.muted) && !(t.kind === "video" && C.camOff); });
  $("#remoteVideo").muted = C.hold;
  $("#holdBtn").classList.toggle("on", C.hold);
  $("#call").classList.toggle("on-hold", C.hold);
  if (C.ref) updateDoc(C.ref, { [`hold.${S.uid}`]: C.hold }).catch(() => {});
  toast(C.hold ? "Anruf gehalten – die andere Person hört dich nicht" : "Anruf fortgesetzt");
}

/* 45 Hintergrund unscharf */
const BLUR = { on: false, seg: null, raf: 0, track: null, src: null };
async function toggleBlur() {
  const pcs = G.on ? [...G.peers.values()].map((p) => p.pc) : [C.pc];
  const local = G.on ? G.local : C.local;
  const cam = local?.getVideoTracks()[0];
  if (!cam) return;
  const replaceAll = async (track) => { for (const pc of pcs) { const s = pc?.getSenders().find((x) => x.track?.kind === "video"); if (s) await s.replaceTrack(track).catch(() => {}); } };
  if (BLUR.on) {
    BLUR.on = false; cancelAnimationFrame(BLUR.raf); BLUR.track?.stop(); BLUR.track = null;
    await replaceAll(cam); $("#blurBtn")?.classList.remove("on"); $("#gBlur")?.classList.remove("on");
    if (!G.on) $("#localVideo").srcObject = C.local;
    return;
  }
  toast("Hintergrund wird unscharf … (beim ersten Mal wird ein Modell geladen)");
  try {
    if (!BLUR.seg) {
      const base = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
      const vision = await import(base + "/vision_bundle.mjs");
      const fs = await vision.FilesetResolver.forVisionTasks(base + "/wasm");
      BLUR.seg = await vision.ImageSegmenter.createFromOptions(fs, {
        baseOptions: { modelAssetPath: "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite", delegate: "GPU" },
        runningMode: "VIDEO", outputConfidenceMasks: true, outputCategoryMask: false,
      });
    }
    const v = document.createElement("video"); v.srcObject = new MediaStream([cam]); v.muted = true; v.playsInline = true; await v.play();
    const W = 640, H = Math.round(640 * ((v.videoHeight || 480) / (v.videoWidth || 640)) / 2) * 2;
    const out = document.createElement("canvas"); out.width = W; out.height = H;
    const ox = out.getContext("2d");
    const mk = document.createElement("canvas"), mx = mk.getContext("2d");
    const per = document.createElement("canvas"); per.width = W; per.height = H; const px = per.getContext("2d");
    let lastT = 0;
    const frame = (now) => {
      if (!BLUR.on) return;
      BLUR.raf = requestAnimationFrame(frame);
      if (now - lastT < 55 || v.readyState < 2) return;
      lastT = now;
      BLUR.seg.segmentForVideo(v, now, (res) => {
        const m = res.confidenceMasks?.[0]; if (!m) return;
        const a = m.getAsFloat32Array(), mw = m.width, mh = m.height;
        if (mk.width !== mw || mk.height !== mh) { mk.width = mw; mk.height = mh; }
        const img = mx.createImageData(mw, mh);
        for (let i = 0; i < a.length; i++) img.data[i * 4 + 3] = Math.min(255, a[i] * 300);
        mx.putImageData(img, 0, 0);
        ox.filter = "blur(12px)"; ox.drawImage(v, 0, 0, W, H); ox.filter = "none";
        px.globalCompositeOperation = "source-over"; px.clearRect(0, 0, W, H); px.drawImage(mk, 0, 0, W, H);
        px.globalCompositeOperation = "source-in"; px.drawImage(v, 0, 0, W, H);
        ox.drawImage(per, 0, 0);
      });
    };
    BLUR.on = true; BLUR.raf = requestAnimationFrame(frame);
    BLUR.track = out.captureStream(18).getVideoTracks()[0];
    await replaceAll(BLUR.track);
    if (!G.on) $("#localVideo").srcObject = new MediaStream([BLUR.track]);
    $("#blurBtn")?.classList.add("on"); $("#gBlur")?.classList.add("on");
  } catch (e) { console.warn(e); BLUR.on = false; toast("Unscharfer Hintergrund klappt auf diesem Gerät nicht.", true); }
}

/* 46 Datensparmodus & Qualitätsanzeige */
async function applyCallSaver(pc) {
  if (!pc) return;
  const save = !!prefs().callSaver;
  for (const s of pc.getSenders()) {
    if (!s.track) continue;
    try {
      const p = s.getParameters(); if (!p.encodings || !p.encodings.length) p.encodings = [{}];
      if (s.track.kind === "video") { p.encodings[0].maxBitrate = save ? 250000 : 1500000; p.encodings[0].scaleResolutionDownBy = save ? 2 : 1; p.encodings[0].maxFramerate = save ? 15 : 30; }
      else p.encodings[0].maxBitrate = save ? 24000 : 64000;
      await s.setParameters(p);
    } catch {}
  }
}
let qualityTimer = null;
function startQualityMonitor() {
  clearInterval(qualityTimer);
  let prev = null;
  qualityTimer = setInterval(async () => {
    if (!C.active || !C.pc) { clearInterval(qualityTimer); return; }
    try {
      const st = await C.pc.getStats();
      let rtt = 0, lost = 0, recv = 0;
      st.forEach((r) => {
        if (r.type === "candidate-pair" && r.state === "succeeded" && r.nominated) rtt = r.currentRoundTripTime || rtt;
        if (r.type === "inbound-rtp") { lost += r.packetsLost || 0; recv += r.packetsReceived || 0; }
      });
      const dl = prev ? lost - prev.lost : 0, dr = prev ? recv - prev.recv : 1;
      prev = { lost, recv };
      const loss = dr > 0 ? dl / (dl + dr) : 0;
      const q = rtt > 0.45 || loss > 0.08 ? 1 : rtt > 0.2 || loss > 0.03 ? 2 : 3;
      const el = $("#callQuality"); if (!el) return;
      el.hidden = C.status !== "connected";
      el.className = "call-quality q" + q;
      el.title = `Verbindung: ${["", "schwach", "mittel", "gut"][q]} · ${Math.round(rtt * 1000)} ms`;
      el.innerHTML = `<i></i><i></i><i></i><span>${["", "Schwach", "Mittel", "Gut"][q]}${prefs().callSaver ? " · Sparmodus" : ""}</span>`;
      if (q === 1 && !prefs().callSaver && !C.saverHinted) { C.saverHinted = true; toast("Schwache Verbindung – tipp auf ⋯ → Datensparmodus"); }
    } catch {}
  }, 2000);
}

/* 123 Audioausgabe wählen, 120 Person hinzufügen – Menü im Anruf */
async function openCallMore() {
  const outs = navigator.mediaDevices?.enumerateDevices ? (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter((d) => d.kind === "audiooutput") : [];
  openSheet(`<h2>Anruf</h2><div class="menu-list">
    ${!G.on ? `<button data-cm="add">${ic("userAdd")} Person hinzufügen</button>` : ""}
    <button data-cm="saver">${ic("wifiOff")} Datensparmodus: ${prefs().callSaver ? "an" : "aus"}</button>
    ${NATIVE?.setSpeaker ? `<button data-cm="spk">${ic("speak")} Lautsprecher ${C.speaker ? "aus" : "an"}</button>` : ""}
    ${outs.length > 1 && "setSinkId" in HTMLMediaElement.prototype ? `<div class="label">Audioausgabe</div>${outs.map((o, i) => `<button data-out="${esc(o.deviceId)}">${ic("speak")} ${esc(o.label || `Ausgabe ${i + 1}`)}</button>`).join("")}` : ""}
    ${navigator.mediaDevices?.selectAudioOutput ? `<button data-cm="pickout">${ic("speak")} Audioausgabe wählen …</button>` : ""}
  </div>`);
  $("#sheetBody").onclick = async (e) => {
    const b = e.target.closest("[data-cm],[data-out]"); if (!b) return;
    const sinks = G.on ? [...document.querySelectorAll("#gcall video")] : [$("#remoteVideo")];
    if (b.dataset.out) { for (const el of sinks) await el.setSinkId?.(b.dataset.out).catch(() => {}); closeSheet(); toast("Audioausgabe geändert"); return; }
    const k = b.dataset.cm; closeSheet();
    if (k === "add") addPersonToCall();
    if (k === "saver") { setPref("callSaver", !prefs().callSaver); if (G.on) [...G.peers.values()].forEach((p) => applyCallSaver(p.pc)); else applyCallSaver(C.pc); toast(prefs().callSaver ? "Datensparmodus für Anrufe an" : "Datensparmodus aus"); }
    if (k === "spk") { C.speaker = !C.speaker; try { NATIVE.setSpeaker(C.speaker); } catch {} toast(C.speaker ? "Lautsprecher an" : "Hörer"); }
    if (k === "pickout") { try { const d = await navigator.mediaDevices.selectAudioOutput(); for (const el of sinks) await el.setSinkId?.(d.deviceId); toast("Audioausgabe: " + (d.label || "geändert")); } catch {} }
  };
}
function addPersonToCall() {
  const cands = S.chats.filter((c) => c.type === "direct" && !isRequest(c) && otherMember(c) && otherMember(c) !== C.peer && !isBlocked(otherMember(c)));
  if (!cands.length) { toast("Keine weiteren Kontakte gefunden.", true); return; }
  openSheet(`<h2>${ic("userAdd")} Person hinzufügen</h2><p class="muted" style="margin-top:0">Der Anruf wird zu einem Gruppenanruf in einer neuen kleinen Gruppe.</p>
    <div class="menu-list">${cands.map((c) => { const d = chatDisplay(c); return `<button data-ap="${esc(otherMember(c))}">${avatarHtml(d.photo, d.title, "s")} ${esc(d.title)}</button>`; }).join("")}</div>`);
  $("#sheetBody").onclick = async (e) => {
    const b = e.target.closest("[data-ap]"); if (!b) return;
    closeSheet();
    const add = b.dataset.ap, members = [S.uid, C.peer, add];
    try {
      const ref = doc(collection(db, "chats"));
      const name = `Anruf: ${[S.me?.name, nameOf(C.peer), nameOf(add)].filter(Boolean).join(", ")}`.slice(0, 40);
      await setDoc(ref, { type: "group", name, photo: null, members, admins: [S.uid], createdBy: S.uid, createdAt: serverTimestamp(), adhoc: true, lastMessage: "📞 Gruppenanruf", lastSenderId: S.uid, lastMessageAt: serverTimestamp() });
      const video = !!C.video;
      await updateDoc(C.ref, { upgrade: { cid: ref.id, by: S.uid, video } }).catch(() => {});
      await writeMessage(ref.id, { type: "system", text: video ? "lädt euch zum Gruppen-Videoanruf ein 📹 – tippe oben auf „Beitreten“" : "lädt euch zum Gruppenanruf ein 📞 – tippe oben auf „Beitreten“" }, "📞 Komm in den Anruf!", null, { withReply: false }).catch(() => {});
      C.upgraded = true;
      finishCall("Wechsel zum Gruppenanruf", 0);
      const wait = () => { const c = S.chats.find((x) => x.id === ref.id); if (c) startGroupCall(c, video, true); else setTimeout(wait, 400); };
      setTimeout(wait, 800);
    } catch (er) { toast("Fehler: " + errText(er), true); }
  };
}

/* 43 Anruf mit Nachricht ablehnen */
const DECLINE_TEXTS = ["Kann gerade nicht – ich ruf dich gleich zurück.", "Bin unterwegs, melde mich später.", "Schreib mir bitte kurz, worum es geht.", "Bin in einem Termin."];
function declineWithMessage() {
  if (!incoming) return;
  const inc = incoming;
  openSheet(`<h2>Mit Nachricht ablehnen</h2><div class="menu-list">${DECLINE_TEXTS.map((t, i) => `<button data-dt="${i}">${ic("chat")} ${esc(t)}</button>`).join("")}<button data-dt="own">${ic("edit")} Eigene Nachricht …</button></div>`);
  $("#sheetBody").onclick = async (e) => {
    const b = e.target.closest("[data-dt]"); if (!b) return;
    let text = b.dataset.dt === "own" ? await askText({ title: "Nachricht", max: 300, placeholder: "Deine Nachricht", button: "Ablehnen & senden" }) : DECLINE_TEXTS[Number(b.dataset.dt)];
    if (!text) return;
    closeSheet();
    updateDoc(doc(db, "calls", inc.id), { status: "declined", declineMsg: text.slice(0, 120) }).catch(() => {});
    if (incoming?.id === inc.id) hideIncoming();
    try { const cid = inc.data.chatId || (await openDirectChat(inc.data.callerId)); await writeMessage(cid, { type: "text", text }, text.slice(0, 120), null, { withReply: false }); toast("Abgelehnt – Nachricht gesendet"); }
    catch (er) { toast(errText(er), true); }
  };
}

/* 79 „Bitte ruf mich an“ */
async function sendCallMe() {
  const note = await askText({ title: "„Bitte ruf mich an“", max: 80, placeholder: "Wann? z. B. nach 18 Uhr (optional)", button: "Senden" });
  if (note === null || note === undefined) return;
  S.stickBottom = true;
  try { await writeMessage(S.activeId, { type: "callme", text: note }, "📞 Bitte ruf mich an" + (note ? ` (${note})` : ""), null, { withReply: false }); } catch (e) { sendFailed(e); }
}
function callMeHtml(m, mine) {
  return `<div class="callme-card"><span class="cm-ic">${ic("call")}</span><div><b>Bitte ruf mich an</b>${m.text ? `<span>${esc(m.text)}</span>` : ""}</div>
    ${mine ? "" : `<div class="cm-btns"><button class="chip" data-callme="audio">${ic("call")} Anrufen</button><button class="chip" data-callme="video">${ic("videocam")} Video</button></div>`}</div>`;
}

/* 80 Klingelton & Vibration für Anrufe, auch pro Kontakt */
const RINGTONES = { classic: "Klassisch", soft: "Sanft", pulse: "Puls", melody: "Melodie", silent: "Nur Vibration" };
const ringtoneFor = (uid) => LS.get("nexa-ringtones", {})[uid] || prefs().ringtone || "classic";
function ringPattern(kind) {
  return {
    classic: { notes: [[880, 0], [880, 0.35]], every: 2000, vib: [300, 150, 300] },
    soft: { notes: [[523, 0], [659, 0.25], [784, 0.5]], every: 2600, vib: [120, 200, 120] },
    pulse: { notes: [[660, 0], [660, 0.18], [660, 0.36], [660, 0.54]], every: 1800, vib: [80, 60, 80, 60, 80] },
    melody: { notes: [[659, 0], [784, 0.2], [988, 0.4], [784, 0.6], [880, 0.8]], every: 2800, vib: [400, 200, 400] },
    silent: { notes: [], every: 1800, vib: [500, 300, 500] },
  }[kind] || null;
}
function openRingtoneSheet(uid = null) {
  const cur = uid ? LS.get("nexa-ringtones", {})[uid] || "" : prefs().ringtone || "classic";
  openSheet(`<h2>${ic("call")} Klingelton ${uid ? `für ${esc(nameOf(uid))}` : "für Anrufe"}</h2><div class="menu-list">
    ${uid ? `<button data-rt="">${ic(cur === "" ? "radioOn" : "radioOff")} Standard</button>` : ""}
    ${Object.entries(RINGTONES).map(([k, l]) => `<button data-rt="${k}">${ic(cur === k ? "radioOn" : "radioOff")} ${l}</button>`).join("")}</div>`);
  $("#sheetBody").onclick = (e) => {
    const b = e.target.closest("[data-rt]"); if (!b) return;
    const k = b.dataset.rt;
    if (uid) { const map = LS.get("nexa-ringtones", {}); if (k) map[uid] = k; else delete map[uid]; LS.set("nexa-ringtones", map); }
    else setPref("ringtone", k);
    previewRing(k || prefs().ringtone || "classic");
    syncNative?.();
    openRingtoneSheet(uid);
  };
}
function previewRing(kind) {
  const p = ringPattern(kind); if (!p) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    p.notes.forEach(([f, off]) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.0001, ctx.currentTime + off); g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + off + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + off + 0.25); o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + off); o.stop(ctx.currentTime + off + 0.27); });
    navigator.vibrate?.(p.vib);
    setTimeout(() => ctx.close().catch(() => {}), 1500);
  } catch {}
}

/* 124 Verbindungstest */
async function openCallTest() {
  openSheet(`<h2>${ic("call")} Verbindungstest</h2>
    <video id="ctV" class="ct-video" autoplay playsinline muted></video>
    <div class="ct-row"><span>Mikrofon</span><div class="ct-meter"><i id="ctMeter"></i></div></div>
    <div class="ct-list" id="ctList"><div>⏳ Prüfe Kamera und Mikrofon …</div></div>
    <div class="inline-row"><button class="btn-ghost" id="ctSpk" style="flex:1">${ic("speak")} Lautsprecher testen</button><button class="btn-ghost" id="ctEcho" style="flex:1">${ic("mic")} Echo-Test (3 s)</button></div>`);
  const list = $("#ctList");
  const line = (ok, t) => { list.insertAdjacentHTML("beforeend", `<div>${ok === true ? "✅" : ok === false ? "❌" : "⚠️"} ${esc(t)}</div>`); };
  list.innerHTML = "";
  let stream = null, ctx = null, raf = 0;
  const cleanup = () => { cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); ctx?.close().catch(() => {}); };
  const obs = new MutationObserver(() => { if ($("#sheet").hidden) { obs.disconnect(); cleanup(); } });
  obs.observe($("#sheet"), { attributes: true, attributeFilter: ["hidden"] });
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true }, video: { facingMode: "user", width: { ideal: 640 } } }); line(true, "Kamera und Mikrofon erlaubt"); }
  catch { try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); line(null, "Nur Mikrofon verfügbar (keine Kamera)"); } catch { line(false, "Kein Zugriff auf Mikrofon – bitte in den Einstellungen erlauben"); } }
  if (stream && $("#ctV")) {
    $("#ctV").srcObject = stream;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const an = ctx.createAnalyser(); an.fftSize = 512; ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize);
    const tick = () => { an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128)); if ($("#ctMeter")) $("#ctMeter").style.width = Math.min(100, m * 1.6) + "%"; raf = requestAnimationFrame(tick); };
    tick();
  }
  line(navigator.onLine, navigator.onLine ? "Mit dem Internet verbunden" : "Kein Internet");
  try {
    const pc = new RTCPeerConnection(ICE); pc.createDataChannel("t");
    const types = new Set();
    pc.onicecandidate = (e) => { if (e.candidate) types.add(e.candidate.type || (/ typ (\w+)/.exec(e.candidate.candidate) || [])[1]); };
    await pc.setLocalDescription(await pc.createOffer());
    await new Promise((r) => { const t = setTimeout(r, 4000); pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === "complete") { clearTimeout(t); r(); } }; });
    pc.close();
    if (types.has("srflx") || types.has("relay")) line(true, "Anrufe übers Internet sind möglich");
    else if (types.has("host")) line(null, "Nur lokales Netz erkannt – Anrufe klappen evtl. nur im selben WLAN");
    else line(false, "Keine Verbindungswege gefunden – Firewall oder VPN prüfen");
  } catch { line(false, "Anruf-Technik (WebRTC) nicht verfügbar"); }
  const c = navigator.connection; if (c?.effectiveType) line(/4g|5g/.test(c.effectiveType) ? true : null, `Netz: ${c.effectiveType.toUpperCase()}${c.downlink ? ` · ca. ${c.downlink} Mbit/s` : ""}`);
  $("#ctSpk").onclick = () => previewRing("melody");
  $("#ctEcho").onclick = async () => {
    if (!stream || !window.MediaRecorder) return;
    const rec = new MediaRecorder(new MediaStream(stream.getAudioTracks())); const parts = [];
    rec.ondataavailable = (e) => parts.push(e.data);
    rec.onstop = () => { const a = new Audio(URL.createObjectURL(new Blob(parts))); a.play(); toast("Wiedergabe …"); };
    rec.start(); toast("Sprich jetzt 3 Sekunden …"); setTimeout(() => rec.stop(), 3000);
  };
}

/* 17 Sprachräume & 18 Walkie-Talkie (offener Audioraum in Gruppen) */
async function openVoiceRoom(c, ptt = false) {
  if (G.on || C.active) { toast("Es läuft schon ein Anruf.", true); return; }
  G.room = ptt ? "ptt" : "room";
  await startGroupCall(c, false, true);
  if (!G.on) return;
  if (ptt) {
    G.local.getAudioTracks().forEach((t) => { t.enabled = false; });
    $("#gcall")?.classList.add("ptt-mode");
    const btn = document.createElement("button");
    btn.className = "ptt-btn"; btn.id = "pttBtn"; btn.innerHTML = `${ic("mic")}<span>Gedrückt halten zum Sprechen</span>`;
    $("#gcall .call-controls").before(btn);
    const on = (v) => { G.local?.getAudioTracks().forEach((t) => { t.enabled = v; }); btn.classList.toggle("on", v); navigator.vibrate?.(v ? 20 : 10); updateDoc(doc(db, "groupCalls", c.id), { [`talk.${S.uid}`]: v ? Date.now() : 0 }).catch(() => {}); };
    btn.addEventListener("pointerdown", (e) => { e.preventDefault(); btn.setPointerCapture(e.pointerId); on(true); });
    ["pointerup", "pointercancel"].forEach((ev) => btn.addEventListener(ev, () => on(false)));
    btn.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  if ($("#gcall .gcall-head b")) $("#gcall .gcall-head b").textContent = `${ptt ? "📻 Walkie-Talkie" : "🎙️ Sprachraum"} · ${c.name || "Gruppe"}`;
}

/* ============================ Paket H: Momente, Konto & Privatsphäre ============================ */
/* 78 Online-Status mit Ausnahmen */
function presenceVisible(u) {
  if (!u || u.hidePresence || S.me?.hidePresence) return false;
  const list = u.presenceList || [];
  if (u.presenceMode === "except" && list.includes(S.uid)) return false;
  if (u.presenceMode === "only" && !list.includes(S.uid)) return false;
  return true;
}
function directContacts() {
  return S.chats.filter((c) => c.type === "direct" && !isRequest(c) && otherMember(c) && !S.users.get(otherMember(c))?.deleted).map((c) => otherMember(c));
}
function openPresenceRules() {
  const me = S.me || {};
  let mode = me.presenceMode || "all";
  const picked = new Set(me.presenceList || []);
  const render = () => {
    openSheet(`<h2>${ic("eye")} Wer sieht, dass ich online bin?</h2>
      <div class="chip-row" id="prMode">${[["all", "Alle"], ["except", "Alle außer …"], ["only", "Nur …"]].map(([k, l]) => `<button class="chip ${mode === k ? "on" : ""}" data-pm="${k}">${l}</button>`).join("")}</div>
      ${mode === "all" ? '<p class="muted small">Alle Kontakte sehen „online“ und „zuletzt online“. Ganz verbergen kannst du es mit dem Schalter „Online-Status verbergen“.</p>' : `<div class="fwd-list">${directContacts().map((u) => `<button class="fwd-item ${picked.has(u) ? "on" : ""}" data-pu="${esc(u)}">${avatarHtml(S.users.get(u)?.photo, nameOf(u), "s")}<span>${esc(nameOf(u))}</span><span class="check">${ic("check")}</span></button>`).join("") || '<p class="muted">Noch keine Kontakte.</p>'}</div>`}
      <p class="muted small">Wird von allen Nexa-Apps beachtet.</p>
      <button class="btn-primary" id="prSave">${ic("check")} Speichern</button>`);
    $("#sheetBody").onclick = async (e) => {
      const m = e.target.closest("[data-pm]"); if (m) { mode = m.dataset.pm; render(); return; }
      const u = e.target.closest("[data-pu]"); if (u) { picked.has(u.dataset.pu) ? picked.delete(u.dataset.pu) : picked.add(u.dataset.pu); u.classList.toggle("on"); return; }
      if (e.target.closest("#prSave")) {
        try { await updateDoc(doc(db, "users", S.uid), { presenceMode: mode, presenceList: mode === "all" ? [] : [...picked].slice(0, 500) }); S.me = { ...S.me, presenceMode: mode, presenceList: [...picked] }; closeSheet(); renderSettings(); toast("Gespeichert"); }
        catch (er) { toast(errText(er), true); }
      }
    };
  };
  render();
}

/* 136 Kontakt-PIN zusätzlich zur ID */
const pinDocId = async (id, pin) => `${id}~${(await sha256("nexa-pin:" + id + ":" + pin)).slice(0, 32)}`;
async function lookupWithPin(id) {
  const pin = await askText({ title: "Kontakt-PIN nötig", max: 8, placeholder: "PIN dieser Person", hint: "Diese Person hat eine Kontakt-PIN. Frag sie danach.", button: "Weiter" });
  if (!pin) return { error: "Ohne PIN kannst du diese Person nicht finden." };
  const s = await getDoc(doc(db, "publicIds", await pinDocId(id, pin.trim()))).catch(() => null);
  if (!s?.exists()) return { error: "Die PIN stimmt nicht." };
  return { uid: s.data().uid };
}
function openContactPin() {
  const has = !!S.me?.contactPin;
  openSheet(`<h2>${ic("fingerprint")} Kontakt-PIN</h2>
    <p class="muted" style="margin-top:0">Wer dich neu über deine ID sucht, braucht zusätzlich diese PIN. Bestehende Chats bleiben, wie sie sind.</p>
    <input id="cpPin" class="input" inputmode="numeric" maxlength="8" placeholder="4–8 Ziffern (6+ empfohlen)">
    <button class="btn-primary" id="cpSave">${ic("check")} ${has ? "PIN ändern" : "PIN festlegen"}</button>
    ${has ? `<button class="btn-ghost full" id="cpOff" style="color:var(--danger)">Kontakt-PIN entfernen</button>` : ""}`);
  $("#cpSave").onclick = async () => {
    const pin = $("#cpPin").value.trim();
    if (!/^\d{4,8}$/.test(pin)) { toast("Bitte 4 bis 8 Ziffern.", true); return; }
    await setContactPin(pin);
  };
  $("#cpOff")?.addEventListener("click", () => setContactPin(null));
}
async function setContactPin(pin) {
  const id = S.me.publicId;
  try {
    if (S.me.contactPinDoc) await deleteDoc(doc(db, "publicIds", S.me.contactPinDoc)).catch(() => {});
    let pinDoc = null;
    if (pin) { pinDoc = await pinDocId(id, pin); await setDoc(doc(db, "publicIds", pinDoc), { uid: S.uid }); }
    await setDoc(doc(db, "publicIds", id), pin ? { uid: S.uid, pin: true } : { uid: S.uid });
    await updateDoc(doc(db, "users", S.uid), { contactPin: !!pin, contactPinDoc: pinDoc || null });
    S.me = { ...S.me, contactPin: !!pin, contactPinDoc: pinDoc };
    closeSheet(); renderSettings(); toast(pin ? "Kontakt-PIN festgelegt" : "Kontakt-PIN entfernt");
  } catch (e) { toast(String(e?.code || "").includes("permission") ? "Bitte die neuen Firestore-Regeln veröffentlichen." : errText(e), true); }
}

/* 76 Neue ID anfordern */
async function requestNewId() {
  const last = LS.get("nexa-newid-at", 0);
  if (Date.now() - last < 24 * 3600e3) { toast("Eine neue ID geht höchstens einmal am Tag.", true); return; }
  const old = S.me.publicId;
  const ok = await askConfirm({ title: "Neue Nexa-ID?", text: `Deine ID ${old} wird ungültig. Bestehende Chats bleiben erhalten, aber über die alte ID findet dich niemand mehr.${S.me.hasPassword ? ` Zum Anmelden auf anderen Geräten nutzt du weiter ${S.me.loginId || old} mit deinem Passwort.` : ""}${S.me.contactPin ? " Deine Kontakt-PIN wird dabei entfernt." : ""}`, button: "Neue ID" });
  if (!ok) return;
  try {
    if (S.me.contactPinDoc) await deleteDoc(doc(db, "publicIds", S.me.contactPinDoc)).catch(() => {});
    let id = null;
    for (let i = 0; i < 8 && !id; i++) {
      const cand = genId();
      const done = await runTransaction(db, async (tx) => {
        const ref = doc(db, "publicIds", cand);
        if ((await tx.get(ref)).exists()) return false;
        tx.set(ref, { uid: S.uid });
        tx.update(doc(db, "users", S.uid), { publicId: cand, contactPin: false, contactPinDoc: null, ...(S.me.hasPassword && !S.me.loginId ? { loginId: old } : {}) });
        return true;
      });
      if (done) id = cand;
    }
    if (!id) throw new Error("Keine freie ID gefunden");
    await deleteDoc(doc(db, "publicIds", old)).catch(() => {});
    LS.set("nexa-newid-at", Date.now());
    toast(`Deine neue ID: ${id}`);
    renderSettings();
  } catch (e) { toast("Fehler: " + errText(e), true); }
}

/* 25 Wiederherstellungscode */
const B32 = "ABCDEFGHJKMNPQRSTVWXYZ0123456789";
function genRecoveryCode() { const r = crypto.getRandomValues(new Uint8Array(20)); return [...r].map((x) => B32[x % 32]).join("").match(/.{4}/g).join("-"); }
async function codeKey(code, salt) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(code.replace(/-/g, "").toUpperCase()), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: base64ToBytes(salt), iterations: 150000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
const recDocId = async (code) => (await sha256("nexa-rec:" + code.replace(/-/g, "").toUpperCase())).slice(0, 40);
async function openRecoverySetup() {
  if (!S.me?.hasPassword) { toast("Lege zuerst ein Konto-Passwort fest.", true); openPasswordSheet(); return; }
  const pw = await askText({ title: "Konto-Passwort bestätigen", max: 100, placeholder: "Dein Konto-Passwort", hint: "Wird nur verschlüsselt mit deinem Code gespeichert.", button: "Weiter" });
  if (!pw) return;
  const email = idEmail(S.me.loginId || S.me.publicId);
  try { await reauthenticateWithCredential(auth.currentUser, EmailAuthProvider.credential(email, pw)); }
  catch { toast("Das Passwort stimmt nicht.", true); return; }
  try {
    if (S.me.recId) await deleteDoc(doc(db, "recovery", S.me.recId)).catch(() => {});
    const code = genRecoveryCode(), salt = bytesToB64(crypto.getRandomValues(new Uint8Array(16)));
    const key = await codeKey(code, salt), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify({ e: email, p: pw }))));
    const rid = await recDocId(code);
    await setDoc(doc(db, "recovery", rid), { uid: S.uid, salt, iv: bytesToB64(iv), ct: bytesToB64(ct), at: Date.now() });
    await updateDoc(doc(db, "users", S.uid), { recId: rid });
    S.me = { ...S.me, recId: rid };
    openSheet(`<h2>${ic("key")} Dein Wiederherstellungscode</h2>
      <p class="muted" style="margin-top:0">Damit kommst du wieder in dein Konto, wenn du dein Passwort vergisst. Schreib ihn auf und bewahre ihn sicher auf – er wird nur jetzt angezeigt.</p>
      <div class="rec-code mono">${code}</div>
      <button class="btn-primary" id="rcCopy">${ic("copy")} Kopieren</button><button class="btn-ghost full" data-close>Ich habe ihn notiert</button>`);
    $("#rcCopy").onclick = () => navigator.clipboard?.writeText(code).then(() => toast("Kopiert"));
  } catch (e) { toast(String(e?.code || "").includes("permission") ? "Bitte die neuen Firestore-Regeln veröffentlichen." : errText(e), true); }
}
function openRecoveryLogin() {
  openSheet(`<h2>${ic("key")} Mit Wiederherstellungscode anmelden</h2>
    <input id="rlCode" class="input mono" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" maxlength="24" autocomplete="off">
    <div id="rlErr"></div><button class="btn-primary" id="rlGo">Anmelden</button>`);
  $("#rlGo").onclick = async () => {
    const code = $("#rlCode").value.trim().toUpperCase();
    const err = (t) => { $("#rlErr").innerHTML = `<div class="error">${esc(t)}</div>`; };
    if (code.replace(/-/g, "").length !== 20) return err("Der Code hat 20 Zeichen.");
    $("#rlGo").disabled = true;
    try {
      const s = await getDoc(doc(db, "recovery", await recDocId(code)));
      if (!s.exists()) throw new Error("Code unbekannt");
      const d = s.data(), key = await codeKey(code, d.salt);
      const cred = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: base64ToBytes(d.iv) }, key, base64ToBytes(d.ct))));
      await signInWithEmailAndPassword(auth, cred.e, cred.p);
      LS.set("nexa-recovered", true);
      try { sessionStorage.setItem("nexa-rec-pw", cred.p); } catch {}
      closeSheet(); toast("Angemeldet! Bitte lege gleich ein neues Passwort und einen neuen Code fest.");
    } catch { err("Der Code ist ungültig."); $("#rlGo").disabled = false; }
  };
}

/* 26 Geräteübersicht & 141 Hinweis bei neuer Anmeldung */
function deviceName() {
  const ua = navigator.userAgent;
  const os = /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iPhone/iPad" : /Windows/i.test(ua) ? "Windows" : /Mac OS/i.test(ua) ? "Mac" : /Linux/i.test(ua) ? "Linux" : "Gerät";
  const app = NATIVE ? "Nexa-App" : /Edg\//.test(ua) ? "Edge" : /Firefox/.test(ua) ? "Firefox" : /Chrome/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "Browser";
  return `${os} · ${app}`;
}
let devUnsub = null;
async function startDevices() {
  if (!S.uid || devUnsub) return;
  let id = LS.get("nexa-device-id", "");
  if (!id) { id = randomSalt().slice(0, 16); LS.set("nexa-device-id", id); }
  const ref = doc(db, "users", S.uid, "devices", id);
  const beat = () => setDoc(ref, { name: deviceName(), at: Date.now(), ...(LS.get("nexa-device-created", 0) ? {} : { created: Date.now() }) }, { merge: true }).then(() => { if (!LS.get("nexa-device-created", 0)) LS.set("nexa-device-created", Date.now()); }).catch(() => {});
  beat(); setInterval(beat, 15 * 60e3);
  devUnsub = onSnapshot(collection(db, "users", S.uid, "devices"), (snap) => {
    S.devices = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const mine = S.devices.find((d) => d.id === id);
    if (mine?.signOut) { toast("Dieses Gerät wurde abgemeldet."); setTimeout(async () => { try { NATIVE?.syncConfig?.("{}"); } catch {} LS.del?.("nexa-device-id"); await signOut(auth).catch(() => {}); location.reload(); }, 1200); return; }
    const known = new Set(LS.get("nexa-known-devices", []));
    const myCreated = LS.get("nexa-device-created", 0);
    const fresh = S.devices.filter((d) => d.id !== id && !known.has(d.id) && (d.created || 0) > myCreated && Date.now() - (d.created || 0) < 7 * 86400e3);
    S.devices.forEach((d) => known.add(d.id));
    LS.set("nexa-known-devices", [...known]);
    for (const d of fresh) {
      notify({ title: "🔐 Neue Anmeldung", body: `${d.name} · ${chatTime(new Date(d.created))} ${hhmm(new Date(d.created))}. Warst du das?`, tag: "dev-" + d.id });
      openSheet(`<h2>🔐 Neue Anmeldung</h2><p>Dein Konto wurde gerade auf <b>${esc(d.name)}</b> geöffnet (${chatTime(new Date(d.created))} ${hhmm(new Date(d.created))}).</p>
        <button class="btn-primary" data-close>Das war ich</button><button class="btn-ghost full" id="ndOut" style="color:var(--danger)">Nein – dieses Gerät abmelden</button>
        <p class="muted small">Ändere danach am besten dein Konto-Passwort.</p>`);
      $("#ndOut").onclick = async () => { await updateDoc(doc(db, "users", S.uid, "devices", d.id), { signOut: true }).catch(() => {}); closeSheet(); toast("Das Gerät wird abgemeldet."); openPasswordSheet(); };
    }
    if (S.tab === "settings") renderSettings();
  }, () => {});
}
function openDevices() {
  const me = LS.get("nexa-device-id", "");
  const list = [...(S.devices || [])].sort((a, b) => (b.at || 0) - (a.at || 0));
  openSheet(`<h2>${ic("screen")} Geräte</h2>
    <p class="muted" style="margin-top:0">Hier ist dein Konto angemeldet.</p>
    <div class="menu-list">${list.map((d) => `<div class="dev-row"><span class="sic">${ic(d.name?.startsWith("Android") || d.name?.startsWith("iPhone") ? "person" : "screen")}</span><span class="stxt"><b>${esc(d.name || "Gerät")}${d.id === me ? " · dieses Gerät" : ""}</b><span>Zuletzt aktiv ${chatTime(new Date(d.at || 0))} ${hhmm(new Date(d.at || 0))}${d.signOut ? " · wird abgemeldet" : ""}</span></span>${d.id !== me && !d.signOut ? `<button class="btn-ghost small" data-devout="${esc(d.id)}">Abmelden</button>` : ""}</div>`).join("") || '<p class="muted">Keine Geräte gefunden.</p>'}</div>
    ${!S.me?.hasPassword ? '<p class="muted small">Ohne Konto-Passwort ist Nexa nur auf diesem Gerät angemeldet.</p>' : ""}`);
  $("#sheetBody").onclick = async (e) => {
    const b = e.target.closest("[data-devout]"); if (!b) return;
    if (!confirm("Dieses Gerät abmelden?")) return;
    await updateDoc(doc(db, "users", S.uid, "devices", b.dataset.devout), { signOut: true }).catch((er) => toast(errText(er), true));
    toast("Wird abgemeldet, sobald das Gerät online ist."); openDevices();
  };
}

/* 24 Verschlüsselte Cloud-Sicherung (inklusive Schlüssel) */
async function cloudBackupKey(pw, salt) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: base64ToBytes(salt), iterations: 210000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function cloudBackupSave() {
  const pw = await askText({ title: "Passwort für die Sicherung", max: 100, placeholder: "Mindestens 8 Zeichen", hint: "Ohne dieses Passwort kann niemand die Sicherung öffnen – auch Nexa nicht.", button: "Sichern" });
  if (!pw) return;
  if (pw.length < 8) { toast("Bitte mindestens 8 Zeichen.", true); return; }
  toast("Sicherung wird verschlüsselt …");
  try {
    const data = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith("nexa-") && !BACKUP_SKIP.has(k) && k !== "nexa-device-id" && k !== "nexa-device-created") data[k] = localStorage.getItem(k); }
    const salt = bytesToB64(crypto.getRandomValues(new Uint8Array(16))), key = await cloudBackupKey(pw, salt), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify({ v: VERSION, data }))));
    const b64 = bytesToB64(ct), size = 700000, n = Math.ceil(b64.length / size);
    const old = await getDocs(collection(db, "backups", S.uid, "parts")).catch(() => null);
    for (const d of old?.docs || []) await deleteDoc(d.ref).catch(() => {});
    for (let i = 0; i < n; i++) await setDoc(doc(db, "backups", S.uid, "parts", String(i).padStart(3, "0")), { d: b64.slice(i * size, (i + 1) * size) });
    await setDoc(doc(db, "backups", S.uid), { at: Date.now(), salt, iv: bytesToB64(iv), n, size: ct.length, device: deviceName() });
    closeSheet(); toast(`Cloud-Sicherung gespeichert (${fmtSize(ct.length)})`);
  } catch (e) { toast(String(e?.code || "").includes("permission") ? "Bitte die neuen Firestore-Regeln veröffentlichen." : "Sicherung fehlgeschlagen: " + errText(e), true); }
}
async function cloudBackupRestore() {
  try {
    const meta = await getDoc(doc(db, "backups", S.uid));
    if (!meta.exists()) { toast("Es gibt noch keine Cloud-Sicherung.", true); return; }
    const m = meta.data();
    const pw = await askText({ title: "Sicherung einspielen", max: 100, placeholder: "Passwort der Sicherung", hint: `Vom ${new Date(m.at).toLocaleString("de-DE")} · ${m.device || ""}`, button: "Einspielen" });
    if (!pw) return;
    const parts = await getDocs(collection(db, "backups", S.uid, "parts"));
    const b64 = parts.docs.sort((a, b) => a.id.localeCompare(b.id)).map((d) => d.data().d).join("");
    const key = await cloudBackupKey(pw, m.salt);
    let j;
    try { j = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: base64ToBytes(m.iv) }, key, base64ToBytes(b64)))); }
    catch { toast("Falsches Passwort.", true); return; }
    Object.entries(j.data || {}).forEach(([k, v]) => { if (k.startsWith("nexa-") && !BACKUP_SKIP.has(k)) localStorage.setItem(k, String(v)); });
    toast("Sicherung eingespielt – Nexa startet neu …"); setTimeout(() => location.reload(), 900);
  } catch (e) { toast(String(e?.code || "").includes("permission") ? "Bitte die neuen Firestore-Regeln veröffentlichen." : errText(e), true); }
}

/* 54 Kompletter Datenexport als ZIP */
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (u8) => { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function buildZip(files) {
  const enc = new TextEncoder(), parts = [], central = [];
  let off = 0;
  const u16 = (v) => [v & 255, (v >>> 8) & 255], u32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
  for (const f of files) {
    const name = enc.encode(f.name), data = typeof f.data === "string" ? enc.encode(f.data) : f.data, crc = crc32(data);
    const head = new Uint8Array([...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0)]);
    parts.push(head, name, data);
    central.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), name);
    off += head.length + name.length + data.length;
  }
  const cdSize = central.reduce((s, x) => s + x.length, 0);
  const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cdSize), ...u32(off), ...u16(0)]);
  return new Blob([...parts, ...central, end], { type: "application/zip" });
}
async function exportAllData() {
  const withMedia = await askConfirm({ title: "Alle Daten exportieren", text: "Erstellt eine ZIP-Datei mit deinem Profil, allen Chats als Text, Fotos und deinen Einstellungen. Sollen auch Videos, Sprachnachrichten und Dateien hinein? (Kann groß werden.)", button: "Mit Medien", cancel: "Ohne Medien" });
  toast("Export läuft … das kann etwas dauern.");
  const files = [], safe = (s) => String(s || "").replace(/[^\wäöüÄÖÜß .-]/g, "_").slice(0, 40) || "Chat";
  try {
    files.push({ name: "profil.json", data: JSON.stringify({ ...S.me, pubKey: undefined }, null, 2) });
    const local = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith("nexa-") && !["nexa-lock", "nexa-e2e-key", "nexa-vault-meta"].includes(k)) local[k] = localStorage.getItem(k); }
    files.push({ name: "einstellungen.json", data: JSON.stringify(local, null, 1) });
    let n = 0;
    for (const c of S.chats) {
      n++; setProgress(n / S.chats.length);
      const title = chatDisplay(c).title, dir = `chats/${String(n).padStart(3, "0")} ${safe(title)}/`;
      const snap = await getDocs(query(collection(db, "chats", c.id, "messages"), orderBy("createdAt", "asc"), limit(10000))).catch(() => null);
      if (!snap) continue;
      const key = await readKey(c).catch(() => null);
      const lines = [`Chat: ${title}`, `Exportiert am ${new Date().toLocaleString("de-DE")}`, ""];
      for (const d of snap.docs) {
        let m = { id: d.id, ...d.data() };
        if (m.deleted) continue;
        if (m.enc) { try { const k2 = c.type === "group" ? await readKey(c, m.enc.kid) : key; const v = k2 ? await decFields(k2, m.enc) : null; if (v) m = { ...m, ...(v.text !== undefined ? { text: v.text } : {}), ...(v.image ? { image: v.image } : {}) }; else m.text = "🔒 (nicht entschlüsselbar)"; } catch { m.text = "🔒 (nicht entschlüsselbar)"; } }
        const t = toDate(m.createdAt) || new Date();
        lines.push(`[${t.toLocaleString("de-DE")}] ${m.senderId === S.uid ? "Du" : nameOf(m.senderId)}: ${m.type === "text" ? m.text : msgPreview(m)}`);
        if (m.type === "image" && safeImg(m.image)) { const b = base64ToBytes(m.image.split(",")[1] || ""); files.push({ name: `${dir}fotos/${d.id}.jpg`, data: b }); }
        if (withMedia && m.chunks && !m.once && ["video", "audio", "file"].includes(m.type)) {
          try {
            const ps = await getDocs(collection(db, "chats", c.id, "videos", d.id, "chunks"));
            let parts = ps.docs.sort((a, b) => a.id.localeCompare(b.id)).map((x) => base64ToBytes(x.data().data));
            if (m.encMedia) parts = [await decryptBytes(c.id, parts, typeof m.encMedia === "string" ? m.encMedia : undefined)];
            const ext = m.type === "file" ? (m.name || "datei").split(".").pop() : (m.mime || "").includes("mp4") ? "mp4" : "webm";
            files.push({ name: `${dir}medien/${d.id}${m.type === "file" ? "-" + safe(m.name) : "." + ext}`, data: new Uint8Array(await new Blob(parts).arrayBuffer()) });
          } catch {}
        }
      }
      files.push({ name: `${dir}chat.txt`, data: lines.join("\n") });
    }
    setProgress(null);
    files.push({ name: "LIESMICH.txt", data: `Nexa-Datenexport vom ${new Date().toLocaleString("de-DE")}\nNexa-ID: ${S.me?.publicId}\n\nEnthalten: Profil, alle Chats als Text${withMedia ? ", Fotos, Videos, Sprachnachrichten und Dateien" : " und Fotos"}, Einstellungen.\nNicht enthalten: dein Verschlüsselungsschlüssel und deine App-Sperre.` });
    const zip = buildZip(files);
    const d = new Date();
    await saveBlobUrl(URL.createObjectURL(zip), `Nexa-Export-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.zip`, "application/zip");
    toast(`Export fertig (${fmtSize(zip.size)})`);
  } catch (e) { setProgress(null); toast("Export fehlgeschlagen: " + errText(e), true); }
}

/* 23 Verschlüsselte Gruppen */
E2E.kidOf = new WeakMap();
E2E.gk = new Map();
async function unwrapGroupKey(c, kid) {
  const ck = c.id + ":" + kid;
  if (E2E.gk.has(ck)) return E2E.gk.get(ck);
  const w = c.gkeys?.[kid]?.[S.uid];
  if (!w || !E2E.priv) return null;
  const pk = w.from === S.uid ? E2E.pubJwk : S.users.get(w.from)?.pubKey;
  if (!pk?.x) { watchUser(w.from); return null; }
  try {
    const pair = await keyFor("gk", pk);
    const raw = base64ToBytes((await decFields(pair, w)).k);
    const key = await crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, true, ["encrypt", "decrypt"]);
    E2E.kidOf.set(key, kid); E2E.gk.set(ck, key);
    return key;
  } catch { return null; }
}
async function wrapGroupKeyFor(key, uid) {
  const pk = uid === S.uid ? E2E.pubJwk : S.users.get(uid)?.pubKey;
  if (!pk?.x) return null;
  const pair = await keyFor("gk", pk);
  const raw = bytesToB64(new Uint8Array(await crypto.subtle.exportKey("raw", key)));
  return { from: S.uid, ...(await encFields(pair, { k: raw })) };
}
async function newGroupKey(c) {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const kid = randomSalt().slice(0, 10);
  const wraps = {};
  for (const u of c.members) { const w = await wrapGroupKeyFor(key, u); if (w) wraps[u] = w; }
  E2E.kidOf.set(key, kid); E2E.gk.set(c.id + ":" + kid, key);
  return { kid, wraps };
}
let ensuringGK = false;
async function ensureGroupKey(c) {
  if (!c || c.type !== "group" || !c.e2e || !amAdmin(c) || !E2E.priv || ensuringGK) return;
  ensuringGK = true;
  try {
    const cur = c.gkeys?.[c.gkid] || {};
    const removed = Object.keys(cur).some((u) => !c.members.includes(u));
    if (!c.gkid || removed) {
      const { kid, wraps } = await newGroupKey(c);
      await updateDoc(doc(db, "chats", c.id), { gkid: kid, [`gkeys.${kid}`]: wraps });
      return;
    }
    const key = await unwrapGroupKey(c, c.gkid);
    if (!key) return;
    const upd = {};
    for (const u of c.members) if (!cur[u]) { const w = await wrapGroupKeyFor(key, u); if (w) upd[`gkeys.${c.gkid}.${u}`] = w; }
    if (Object.keys(upd).length) await updateDoc(doc(db, "chats", c.id), upd);
  } catch {} finally { ensuringGK = false; }
}
async function toggleGroupE2E(c) {
  if (!amAdmin(c)) return;
  if (c.e2e) { await updateDoc(doc(db, "chats", c.id), { e2e: false }).catch((e) => toast(errText(e), true)); toast("Neue Nachrichten werden nicht mehr verschlüsselt."); return; }
  if (!E2E.priv) { toast("Verschlüsselung ist auf diesem Gerät nicht verfügbar.", true); return; }
  const missing = c.members.filter((u) => u !== S.uid && !S.users.get(u)?.pubKey?.x);
  if (missing.length && !confirm(`${missing.length} Mitglied(er) nutzen eine ältere Nexa-Version und können verschlüsselte Nachrichten erst nach einem Update lesen. Trotzdem einschalten?`)) return;
  try {
    const { kid, wraps } = await newGroupKey(c);
    await updateDoc(doc(db, "chats", c.id), { e2e: true, gkid: kid, [`gkeys.${kid}`]: wraps });
    await writeMessage(c.id, { type: "system", text: "hat die Ende-zu-Ende-Verschlüsselung eingeschaltet 🔒" }, "🔒 Verschlüsselung an", null, { withReply: false }).catch(() => {});
    toast("🔒 Gruppe ist jetzt Ende-zu-Ende-verschlüsselt");
  } catch (e) { toast(errText(e), true); }
}

/* 22 / 125 / 126 / 127 – Momente mit Video, Reaktionen, Stickern, Zielgruppen und Archiv */
const closeFriends = () => LS.get("nexa-close-friends", []);
function openCloseFriends() {
  const picked = new Set(closeFriends());
  openSheet(`<h2>💚 Enge Freunde</h2><p class="muted" style="margin-top:0">Für Momente, die nur diese Personen sehen sollen.</p>
    <div class="fwd-list">${directContacts().map((u) => `<button class="fwd-item ${picked.has(u) ? "on" : ""}" data-cf="${esc(u)}">${avatarHtml(S.users.get(u)?.photo, nameOf(u), "s")}<span>${esc(nameOf(u))}</span><span class="check">${ic("check")}</span></button>`).join("") || '<p class="muted">Noch keine Kontakte.</p>'}</div>
    <button class="btn-primary" id="cfSave">${ic("check")} Speichern (${picked.size})</button>`);
  $("#sheetBody").onclick = (e) => {
    const b = e.target.closest("[data-cf]"); if (b) { picked.has(b.dataset.cf) ? picked.delete(b.dataset.cf) : picked.add(b.dataset.cf); b.classList.toggle("on"); $("#cfSave").innerHTML = `${ic("check")} Speichern (${picked.size})`; return; }
    if (e.target.closest("#cfSave")) { LS.set("nexa-close-friends", [...picked]); closeSheet(); toast("Enge Freunde gespeichert"); }
  };
}
function storyAudiences() {
  const out = [{ k: "all", l: "Alle Kontakte", allow: null }];
  if (closeFriends().length) out.push({ k: "close", l: `💚 Enge Freunde (${closeFriends().length})`, allow: closeFriends() });
  else out.push({ k: "close", l: "💚 Enge Freunde …", allow: [] });
  for (const f of LS.get("nexa-folders", [])) {
    const uids = (f.chats || []).map((id) => S.chats.find((c) => c.id === id)).filter((c) => c?.type === "direct").map((c) => otherMember(c)).filter(Boolean);
    if (uids.length) out.push({ k: "f:" + f.name, l: `📁 ${f.name}`, allow: uids });
  }
  for (const g of S.chats.filter((c) => c.type === "group" && !c.channel)) out.push({ k: "g:" + g.id, l: `👥 ${g.name || "Gruppe"}`, allow: g.members.filter((u) => u !== S.uid) });
  return out;
}
function archiveDb() {
  return new Promise((res, rej) => { const r = indexedDB.open("nexa-moments", 1); r.onupgradeneeded = () => r.result.createObjectStore("m", { keyPath: "id" }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
async function archiveStory(entry) {
  try { const d = await archiveDb(); await new Promise((res) => { const tx = d.transaction("m", "readwrite"); tx.objectStore("m").put(entry); tx.oncomplete = res; tx.onerror = res; }); } catch {}
}
async function openStoryArchive() {
  let list = [];
  try { const d = await archiveDb(); list = await new Promise((res) => { const r = d.transaction("m").objectStore("m").getAll(); r.onsuccess = () => res(r.result || []); r.onerror = () => res([]); }); } catch {}
  list.sort((a, b) => b.at - a.at);
  openSheet(`<h2>${ic("history")} Momente-Archiv</h2><p class="muted" style="margin-top:0">Deine früheren Momente – nur auf diesem Gerät gespeichert.</p>
    <div class="arch-grid">${list.map((s, i) => `<button class="arch-item" data-ar="${i}" style="${s.kind === "text" ? `background:${STORY_BGS[s.bg] || STORY_BGS[0]}` : ""}">${s.kind === "image" ? `<img src="${s.image}" alt="">` : s.kind === "video" ? `<span class="arch-v">${ic("play")}</span>` : `<span>${esc((s.text || "").slice(0, 60))}</span>`}<small>${new Date(s.at).toLocaleDateString("de-DE")}</small></button>`).join("") || '<p class="muted">Noch nichts archiviert.</p>'}</div>`);
  $("#sheetBody").onclick = async (e) => {
    const b = e.target.closest("[data-ar]"); if (!b) return;
    const s = list[Number(b.dataset.ar)];
    const act = await askConfirm({ title: "Moment aus dem Archiv", text: s.text || (s.kind === "video" ? "Video" : "Foto"), button: "Erneut teilen", cancel: "Löschen" });
    if (act === true) { closeSheet(); repostStory(s); }
    else if (act === false && confirm("Aus dem Archiv löschen?")) { const d = await archiveDb(); d.transaction("m", "readwrite").objectStore("m").delete(s.id); openStoryArchive(); }
  };
}
async function repostStory(s) {
  try {
    const ref = doc(collection(db, "stories"));
    let chunks = 0;
    if (s.kind === "video" && s.blob) chunks = await uploadStoryVideo(ref.id, s.blob);
    await setDoc(ref, { uid: S.uid, kind: s.kind, text: s.text || "", bg: s.bg || 0, image: s.kind === "image" ? s.image : null, chunks, mime: s.mime || null, aud: "all", views: {}, createdAt: serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + 24 * 3600e3) });
    toast("Moment erneut geteilt ✨");
  } catch (e) { toast(errText(e), true); }
}
async function uploadStoryVideo(sid, blob) {
  const count = Math.ceil(blob.size / CHUNK);
  for (let i = 0; i < count; i++) { await setDoc(doc(db, "stories", sid, "chunks", String(i).padStart(3, "0")), { uid: S.uid, d: await blobToBase64(blob.slice(i * CHUNK, (i + 1) * CHUNK)) }); setProgress((i + 1) / count); }
  setProgress(null);
  return count;
}
async function loadStoryVideo(s) {
  const key = "story:" + s.id;
  if (mediaCache.has(key)) return mediaCache.get(key);
  const snap = await getDocs(collection(db, "stories", s.id, "chunks"));
  const parts = snap.docs.sort((a, b) => a.id.localeCompare(b.id)).map((d) => base64ToBytes(d.data().d));
  const url = URL.createObjectURL(new Blob(parts, { type: s.mime || "video/webm" }));
  mediaCache.set(key, url);
  return url;
}
const STORY_REACTS = ["❤️", "😂", "😮", "😢", "👏", "🔥"];
function storyExtrasHtml(s, mine) {
  let h = "";
  if (s.poll?.q) {
    const ans = s.answers || {}, counts = (s.poll.o || []).map((_, i) => Object.values(ans).filter((v) => v === i).length), tot = counts.reduce((a, b) => a + b, 0), my = ans[S.uid];
    h += `<div class="st-poll"><b>${esc(s.poll.q)}</b>${(s.poll.o || []).map((o, i) => `<button data-spv="${i}" class="${my === i ? "on" : ""}"><span>${esc(o)}</span>${mine || my !== undefined ? `<i>${tot ? Math.round((counts[i] / tot) * 100) : 0} %</i>` : ""}</button>`).join("")}</div>`;
  }
  if (s.ask?.q) h += `<div class="st-ask"><b>${esc(s.ask.q)}</b>${mine ? '<span class="muted small">Antworten kommen als Nachricht bei dir an</span>' : '<input id="stAskIn" maxlength="200" placeholder="Deine Antwort …"><button id="stAskGo">Senden</button>'}</div>`;
  return h;
}

/* ============================ Paket I: Android & Benachrichtigungen ============================ */
/* 88 Vorschau in Benachrichtigungen */
const NOTIF_PREVIEW = { full: "Name und Text anzeigen", name: "Nur Name – „Neue Nachricht“", none: "Nichts – nur „Nexa: Neue Nachricht“" };

/* 135 Screenshot-Schutz pro Chat */
const secureChats = () => new Set(LS.get("nexa-secure-chats", []));
function applySecureFor(chatId) {
  if (!NATIVE?.setSecure) return;
  try { NATIVE.setSecure(!!prefs().secure || (!!chatId && secureChats().has(chatId))); } catch {}
}

/* 29 App-Symbol */
const APP_ICONS = { default: "Standard (dunkel)", light: "Hell", discreet: "Unauffällig („Notizen“)" };
function openAppIconSheet() {
  const cur = NATIVE.appIcon?.() || "default";
  openSheet(`<h2>${ic("palette")} App-Symbol</h2>
    <p class="muted" style="margin-top:0">Das unauffällige Symbol erscheint auf dem Startbildschirm als „Notizen“. Der Wechsel kann ein paar Sekunden dauern; vorhandene Verknüpfungen auf dem Startbildschirm müssen eventuell neu angelegt werden.</p>
    <div class="menu-list">${Object.entries(APP_ICONS).map(([k, l]) => `<button data-icon-k="${k}">${ic(k === cur ? "checkBox" : "palette")} ${l}</button>`).join("")}</div>`);
  $("#sheetBody").onclick = (e) => {
    const b = e.target.closest("[data-icon-k]"); if (!b) return;
    try { NATIVE.setAppIcon(b.dataset.iconK); } catch {}
    closeSheet(); renderSettings(); toast(`App-Symbol: ${APP_ICONS[b.dataset.iconK]}`);
  };
}

/* 70 Fotos automatisch in der Galerie speichern */
function autoSaveGallery(list) {
  if (!prefs().gallery || !NATIVE?.saveToGallery) return;
  const since = LS.get("nexa-gallery-since", Date.now());
  const saved = new Set(LS.get("nexa-gallery-saved", []));
  let changed = false;
  for (const m of list) {
    if (m.type !== "image" || m.senderId === S.uid || m.once || m.sticker || m.deleted || saved.has(m.id)) continue;
    if (ms(m.createdAt) < since) continue;
    const img = safeImg(m.image);
    const mt = img && img.match(/^data:(image\/[\w.+-]+);base64,(.+)$/);
    if (!mt) continue;
    const d = toDate(m.createdAt) || new Date();
    const ext = mt[1].split("/")[1].replace("jpeg", "jpg");
    try { if (NATIVE.saveToGallery(`Nexa-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${m.id.slice(0, 6)}.${ext}`, mt[1], mt[2])) { saved.add(m.id); changed = true; } } catch {}
  }
  if (changed) LS.set("nexa-gallery-saved", [...saved].slice(-800));
}

/* 55 Teilen aus anderen Apps */
window.nexaCheckShare = () => {
  let obj = S.pendingShare || null;
  S.pendingShare = null;
  if (!obj && NATIVE?.takeShared) { try { const raw = NATIVE.takeShared(); if (raw) obj = JSON.parse(raw); } catch {} }
  if (!obj || !S.uid) return;
  if (obj.error) { toast(obj.error, true); return; }
  handleShared(obj);
};
function handleShared(obj) {
  const list = S.chats.filter((c) => !isRequest(c) && !declinedSet().has(c.id)).sort((a, b) => ms(b.lastMessageAt) - ms(a.lastMessageAt)).slice(0, 40);
  const what = obj.data ? (obj.mime?.startsWith("image/") ? "📷 Foto" : obj.mime?.startsWith("video/") ? "🎬 Video" : "📎 " + (obj.name || "Datei")) : "💬 " + String(obj.text || "").slice(0, 80);
  openSheet(`<h2>${ic("share")} Teilen mit …</h2><div class="menu-preview">${esc(what)}</div>
    <div class="fwd-list">${list.map((c) => { const d = chatDisplay(c); return `<button class="fwd-item" data-share-to="${esc(c.id)}">${avatarHtml(d.photo, d.title, "s", { group: d.group })}<span>${esc(d.title)}</span></button>`; }).join("")}</div>`);
  $("#sheetBody").onclick = (e) => {
    const b = e.target.closest("[data-share-to]"); if (!b) return;
    closeSheet(); setTab?.("chats"); openChat(b.dataset.shareTo);
    setTimeout(() => {
      if (obj.data) {
        const bytes = base64ToBytes(obj.data);
        const file = new File([bytes], obj.name || "Datei", { type: obj.mime || "application/octet-stream" });
        if (file.type.startsWith("image/")) openImageEditor(file);
        else if (file.type.startsWith("video/")) sendVideo(file);
        else sendFile(file);
        if (obj.text) { $("#msgInput").value = obj.text; $("#msgInput").dispatchEvent(new Event("input")); }
      } else if (obj.text) {
        const inp = $("#msgInput"); inp.value = obj.text; inp.focus(); inp.dispatchEvent(new Event("input"));
      }
    }, 500);
  };
}

/* 148 Update-Hinweis in der Android-App */
async function checkAppUpdate() {
  if (!NATIVE?.appBuild || !/\.github\.io$/.test(location.hostname)) return;
  const owner = location.hostname.split(".")[0], repo = location.pathname.split("/")[1];
  if (!repo) return;
  try {
    const r = await fetch(`https://api.github.com/repos/${owner}/${repo}/releases/latest`, { cache: "no-store" });
    if (!r.ok) return;
    const j = await r.json();
    const latest = Number((String(j.name || "").match(/Build (\d+)/) || [])[1] || 0);
    const mine = Number(NATIVE.appBuild() || 0);
    if (!latest || !mine || latest <= mine || LS.get("nexa-update-later", 0) === latest) return;
    const url = `https://github.com/${owner}/${repo}/releases/latest/download/Nexa.apk`;
    openSheet(`<div class="center-col"><h2>${ic("download")} Neue App-Version</h2>
      <p class="muted" style="margin-top:0">Für Nexa gibt es eine neue Android-App (Build ${latest}, du hast ${mine}). Herunterladen, öffnen und installieren – deine Chats bleiben erhalten.</p>
      <button class="btn-primary" id="updGo">${ic("download")} Herunterladen</button>
      <button class="btn-ghost full" id="updLater">Später</button></div>`);
    $("#updGo").onclick = () => { closeSheet(); NATIVE.openExternal?.(url); };
    $("#updLater").onclick = () => { LS.set("nexa-update-later", latest); closeSheet(); };
  } catch {}
}

/* ============================ Los geht's ============================ */
init();

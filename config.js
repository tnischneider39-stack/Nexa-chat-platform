// ============================================================
//  NUR DIESE DATEI MUSST DU ANPASSEN
//  Ersetze den Block unten durch den Block "const firebaseConfig = { ... };"
//  aus deiner Firebase-Konsole (Projekteinstellungen -> Deine Apps -> Web-App).
// ============================================================

const firebaseConfig = {
  apiKey: "HIER_EINFUEGEN",
  authDomain: "HIER_EINFUEGEN",
  projectId: "HIER_EINFUEGEN",
  storageBucket: "HIER_EINFUEGEN",
  messagingSenderId: "HIER_EINFUEGEN",
  appId: "HIER_EINFUEGEN"
};

// Optional: TURN-Server für Anrufe über Mobilfunk. Sonst so lassen.
// Beispiel: const turnServer = { urls: "turn:turn.example.com:3478", username: "name", credential: "passwort" };
const turnServer = null;

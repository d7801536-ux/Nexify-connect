import { initializeApp } from "./vendor/firebase/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  browserLocalPersistence,
  browserSessionPersistence,
  setPersistence
} from "./vendor/firebase/firebase-auth.js";
import { getFirestore } from "./vendor/firebase/firebase-firestore.js";

const DEFAULT_FIREBASE_CONFIG = {
  apiKey: "AIzaSyAhZXEXJmLaxcnz7nTKuwhDhSuYQSKtBQs",
  authDomain: "z-chat11.firebaseapp.com",
  databaseURL: "https://z-chat11-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "z-chat11",
  storageBucket: "z-chat11.firebasestorage.app",
  messagingSenderId: "373379915510",
  appId: "1:373379915510:web:8b4b4502f6facb40c6d6d7",
  measurementId: "G-BWFRPKTYJM"
};

const DEFAULT_RTC_CONFIG = {
  // Stage 1 for beginners:
  // - localhost calling works on your own machine
  // - hosted calling works on HTTPS
  // - STUN fallback is enough to begin testing with 2 devices
  //
  // Stage 2 for production:
  // Paste real TURN credentials in a runtime config block like this:
  // window.__ZCHAT_RTC_CONFIG__ = {
  //   iceServers: [
  //     { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
  //     { urls: ["turn:your-turn-host:3478?transport=udp"], username: "TURN_USERNAME", credential: "TURN_PASSWORD" },
  //     { urls: ["turns:your-turn-host:5349?transport=tcp"], username: "TURN_USERNAME", credential: "TURN_PASSWORD" }
  //   ],
  //   iceCandidatePoolSize: 10,
  //   iceTransportPolicy: "all"
  // };
  // Production note:
  // public STUN alone is not reliable enough across strict NAT/firewall conditions.
  // Keep this section modular now, then paste TURN credentials later when you are ready.
  iceServers: [
    { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }
  ],
  iceCandidatePoolSize: 10,
  iceTransportPolicy: "all"
};

function getRuntimeFirebaseConfig() {
  const runtimeConfig =
    typeof globalThis !== "undefined" && globalThis.__ZCHAT_FIREBASE_CONFIG__
      ? globalThis.__ZCHAT_FIREBASE_CONFIG__
      : null;

  if (!runtimeConfig || typeof runtimeConfig !== "object") {
    return DEFAULT_FIREBASE_CONFIG;
  }

  return {
    ...DEFAULT_FIREBASE_CONFIG,
    ...runtimeConfig
  };
}

function validateFirebaseConfig(config) {
  const requiredKeys = ["apiKey", "authDomain", "projectId", "messagingSenderId", "appId"];
  const missing = requiredKeys.filter((key) => !config[key] || String(config[key]).includes("YOUR_"));
  if (missing.length && typeof console !== "undefined" && console.warn) {
    console.warn(`[Nexify Connect] Firebase config is missing: ${missing.join(", ")}.`);
  }
}

function getRuntimeRtcConfig() {
  const runtimeConfig =
    typeof globalThis !== "undefined" && globalThis.__ZCHAT_RTC_CONFIG__
      ? globalThis.__ZCHAT_RTC_CONFIG__
      : null;

  if (!runtimeConfig || typeof runtimeConfig !== "object") {
    return DEFAULT_RTC_CONFIG;
  }

  return {
    ...DEFAULT_RTC_CONFIG,
    ...runtimeConfig,
    iceServers: Array.isArray(runtimeConfig.iceServers) && runtimeConfig.iceServers.length
      ? runtimeConfig.iceServers
      : DEFAULT_RTC_CONFIG.iceServers
  };
}

export const firebaseConfig = getRuntimeFirebaseConfig();
export const rtcConfig = getRuntimeRtcConfig();
validateFirebaseConfig(firebaseConfig);

let firebaseApp = null;
let auth = null;
let db = null;
let firebaseInitError = null;

try {
  firebaseApp = initializeApp(firebaseConfig);
  auth = getAuth(firebaseApp);
  db = getFirestore(firebaseApp);
  console.info("[Nexify Connect] Firebase initialized");
} catch (error) {
  firebaseInitError = error;
  console.error("[Nexify Connect] Firebase initialization failed", error);
}

export { firebaseApp, auth, db, firebaseInitError };
export const googleProvider = new GoogleAuthProvider();

googleProvider.setCustomParameters({
  prompt: "select_account"
});

if (auth) {
  setPersistence(auth, browserLocalPersistence).catch((error) => {
    console.warn("[Nexify Connect] Firebase persistence setup failed", error);
  });
}

export async function setAuthPersistenceMode(rememberMe = true) {
  if (!auth) {
    return;
  }

  await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
}

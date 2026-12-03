import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyAJdSuCgIVEoDpVVs0u8rNphONiq1wtc3Q",
  authDomain: "carbon-tracker-331f5.firebaseapp.com",
  projectId: "carbon-tracker-331f5",
  storageBucket: "carbon-tracker-331f5.firebasestorage.app",
  messagingSenderId: "113181631954",
  appId: "1:113181631954:web:a2eaac5b8d0fa8955ad40b",
  measurementId: "G-4XK3XMVKKX",
};

if (!firebaseConfig.apiKey) {
  throw new Error("Firebase API key is missing. Check .env.local");
}

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);

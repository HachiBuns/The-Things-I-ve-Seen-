import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";

const firebaseConfig = {
  apiKey: "AIzaSyCaqqmKv22_k9HtwhoXoZPB9Ga_RXIgLxI",
  authDomain: "cmsdemo-6d17f.firebaseapp.com",
  projectId: "cmsdemo-6d17f",
  storageBucket: "cmsdemo-6d17f.firebasestorage.app",
  messagingSenderId: "236533257836",
  appId: "1:236533257836:web:e674f587f8c9115d0f2a49"
};

export const hasFirebaseConfig = Object.values(firebaseConfig).every(value =>
  value && !value.startsWith("YOUR_") && !value.includes("YOUR_PROJECT_ID")
);

const firebaseApp = hasFirebaseConfig ? initializeApp(firebaseConfig) : null;

export const auth = firebaseApp ? getAuth(firebaseApp) : null;
export const db = firebaseApp ? getDatabase(firebaseApp) : null;
export const storage = firebaseApp ? getStorage(firebaseApp) : null;

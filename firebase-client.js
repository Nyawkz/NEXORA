import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import { getAuth, setPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

export const firebaseConfig = {
  "apiKey": "AIzaSyCoe3EkTUE6dEqNnLVxiNLYPS_P-h28cl8",
  "authDomain": "nexora-15a7f.firebaseapp.com",
  "projectId": "nexora-15a7f",
  "appId": "1:125049170947:web:93de0d54bf665227fc3236",
  "messagingSenderId": "125049170947",
  "storageBucket": "nexora-15a7f.firebasestorage.app"
};
export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
await setPersistence(auth, browserLocalPersistence);

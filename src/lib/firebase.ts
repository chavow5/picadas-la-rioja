import { getApp, getApps, initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyCMuq7-XUeYRHBljPdVqMCCn_w3XM1_apQ",
  authDomain: "picadaslarioja.firebaseapp.com",
  projectId: "picadaslarioja",
  storageBucket: "picadaslarioja.firebasestorage.app",
  messagingSenderId: "318418710685",
  appId: "1:318418710685:web:92d7428e1fc12892582474",
};

export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app);

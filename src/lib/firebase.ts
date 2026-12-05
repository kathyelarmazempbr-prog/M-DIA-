import { initializeApp, getApps, getApp } from 'firebase/app';
import { initializeFirestore, getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { getAuth } from 'firebase/auth';

// Configuração oficial e exclusiva do Firebase (Media Plus - media-plus-3ce69)
export const firebaseConfig = {
  apiKey: "AIzaSyA7umu8vftacc6Rh_JbiN-tiNL3rghjjjM",
  authDomain: "media-plus-3ce69.firebaseapp.com",
  projectId: "media-plus-3ce69",
  storageBucket: "media-plus-3ce69.firebasestorage.app",
  messagingSenderId: "935592312397",
  appId: "1:935592312397:web:03f4015be370c3d46ea604",
  measurementId: "G-K18PZQF4GS",
  firestoreDatabaseId: "(default)"
};

let app: any = null;
let dbInstance: any = null;
let storageInstance: any = null;
let authInstance: any = null;

try {
  app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
  try {
    dbInstance = initializeFirestore(app, {
      experimentalAutoDetectLongPolling: true
    });
  } catch (e) {
    dbInstance = getFirestore(app);
  }
  storageInstance = getStorage(app);
  authInstance = getAuth(app);
  console.log(`[FIREBASE CONECTADO EXCLUSIVO] Projeto ativo: ${firebaseConfig.projectId}`);
} catch (err) {
  console.warn("Erro ao conectar ao Firebase exclusivo:", err);
}

export const db = dbInstance;
export const storage = storageInstance;
export const auth = authInstance;

export default app;

// Connexion Firebase (même projet et mêmes chemins de données que l'ancienne version).
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import {
    initializeFirestore, getFirestore, persistentLocalCache, persistentSingleTabManager,
    collection, doc, addDoc, setDoc, updateDoc, deleteDoc, onSnapshot, query, where, getDocs, orderBy, limit,
} from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';

const firebaseConfig = {
    apiKey: 'AIzaSyCoMV_kNz-eI1JlLp33h0iJ4MZR7NnoI-w',
    authDomain: 'epack-hygiene-99e64.firebaseapp.com',
    projectId: 'epack-hygiene-99e64',
    storageBucket: 'epack-hygiene-99e64.firebasestorage.app',
    messagingSenderId: '917463324646',
    appId: '1:917463324646:web:14856a7207be0353aca827',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Cache local persistant (mode « un seul onglet », comme l'ancienne version) : données lisibles et saisies gardées hors connexion.
// Le mode multi-onglets bloque l'affichage des jours contenant d'anciennes photos stockées en texte.
let _db;
try {
    _db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentSingleTabManager() }) });
} catch (e) {
    console.warn('Cache hors-ligne indisponible', e);
    _db = getFirestore(app);
}
export const db = _db;

export const storage = getStorage(app);
// Ne pas bloquer 2 minutes quand le réseau est mauvais : on réessaie plus tard via la file d'attente.
storage.maxOperationRetryTime = 20000;
storage.maxUploadRetryTime = 60000;

export const dataCol = (rid, category) => collection(db, 'haccp_data', rid, category);
export const logsCol = (rid, category) => collection(db, 'haccp_logs', rid, category);
export const settingsCol = () => collection(db, 'haccp_settings');

export {
    signInAnonymously, onAuthStateChanged,
    collection, doc, addDoc, setDoc, updateDoc, deleteDoc, onSnapshot, query, where, getDocs, orderBy, limit,
    ref, uploadBytes, getDownloadURL,
};

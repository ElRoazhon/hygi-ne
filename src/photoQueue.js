// File d'attente des photos : chaque photo est d'abord rangée sur le téléphone (IndexedDB),
// puis envoyée vers Firebase Storage dès que le réseau le permet. Elle n'est retirée du
// téléphone qu'APRÈS l'envoi réussi et l'enregistrement de son lien dans la fiche.
import { db, storage, ref, uploadBytes, getDownloadURL, doc, updateDoc } from './firebase.js';

const DB_NAME = 'ehygiene-photos';
const STORE = 'pending';
let dbPromise = null;

const openDb = () => {
    if (!dbPromise) {
        dbPromise = new Promise((resolve, reject) => {
            const req = indexedDB.open(DB_NAME, 1);
            req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => { dbPromise = null; reject(req.error); };
        });
    }
    return dbPromise;
};

const tx = async (mode, fn) => {
    const idb = await openDb();
    return new Promise((resolve, reject) => {
        const t = idb.transaction(STORE, mode);
        const store = t.objectStore(STORE);
        let result;
        Promise.resolve(fn(store)).then((r) => { result = r; });
        t.oncomplete = () => resolve(result);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error || new Error('Transaction annulée'));
    });
};
const reqP = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export const queueGetAll = () => tx('readonly', (s) => reqP(s.getAll()));
export const queueGet = (id) => tx('readonly', (s) => reqP(s.get(id)));
const queuePut = (item) => tx('readwrite', (s) => reqP(s.put(item)));
const queueDelete = (id) => tx('readwrite', (s) => reqP(s.delete(id)));

// Prévenir l'interface (compteur « photos en attente »).
const listeners = new Set();
export const onQueueChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const notify = async () => {
    try { const n = (await queueGetAll()).length; listeners.forEach((fn) => fn(n)); } catch (e) { /* ignore */ }
};

export const enqueuePhoto = async ({ id, docPath, storagePath, blob }) => {
    const buffer = await blob.arrayBuffer(); // ArrayBuffer : le plus fiable sur iPhone
    await queuePut({ id, docPath, storagePath, type: blob.type || 'image/jpeg', buffer, createdAt: Date.now(), tries: 0 });
    // Vérification : relire pour être sûr que la photo est bien sur le téléphone.
    const check = await queueGet(id);
    if (!check || !check.buffer || check.buffer.byteLength !== buffer.byteLength) throw new Error('Photo non enregistrée sur le téléphone');
    notify();
};

export const localPhotoUrl = async (id) => {
    try {
        const item = await queueGet(id);
        if (!item) return null;
        return URL.createObjectURL(new Blob([item.buffer], { type: item.type }));
    } catch (e) { return null; }
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let running = false;

export const processQueue = async () => {
    if (running) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    running = true;
    try {
        const items = await queueGetAll();
        items.sort((a, b) => a.createdAt - b.createdAt);
        for (const item of items) {
            const sref = ref(storage, item.storagePath);
            let url;
            try {
                try {
                    url = await getDownloadURL(sref); // déjà envoyée lors d'un essai précédent ?
                } catch (e) {
                    if (e.code !== 'storage/object-not-found') throw e;
                    await uploadBytes(sref, new Blob([item.buffer], { type: item.type }), { contentType: item.type });
                    url = await getDownloadURL(sref);
                }
            } catch (e) {
                console.warn('Envoi photo reporté', e.code || e);
                await queuePut({ ...item, tries: (item.tries || 0) + 1, lastError: String(e.code || e.message || e) }).catch(() => {});
                break; // réseau mauvais : on réessaiera plus tard
            }
            // La photo est sur Firebase. On écrit son lien dans la fiche (écriture gardée par Firestore
            // même si le réseau tombe juste après), puis seulement on libère la copie du téléphone.
            let docMissing = false;
            const write = updateDoc(doc(db, item.docPath), { photo: url, photoPending: false })
                .catch((e) => { if (e.code === 'not-found') docMissing = true; else throw e; });
            await Promise.race([write, sleep(8000)]);
            if (docMissing) console.warn('Fiche supprimée entre-temps, photo gardée dans Storage :', item.storagePath);
            await queueDelete(item.id);
            notify();
        }
    } catch (e) {
        console.warn('File photos', e);
    } finally {
        running = false;
        notify();
    }
};

let started = false;
export const startQueue = () => {
    if (started) return;
    started = true;
    try { navigator.storage?.persist?.(); } catch (e) { /* ignore */ }
    window.addEventListener('online', () => processQueue());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') processQueue(); });
    setInterval(() => processQueue(), 20000);
    processQueue();
    notify();
};

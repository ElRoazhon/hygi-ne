// Lecture / écriture des données. Mêmes collections que l'ancienne version :
// haccp_data/<restaurant>/<catégorie> et haccp_logs/<restaurant>/<catégorie>.
import { useEffect, useState } from 'react';
import {
    db, dataCol, logsCol, doc, setDoc, updateDoc, deleteDoc, onSnapshot, query, where, getDocs, orderBy, limit,
    ref, storage, uploadBytes, getDownloadURL,
} from './firebase.js';
import { enqueuePhoto, processQueue } from './photoQueue.js';
import { preparePhoto, blobToDataUrl } from './images.js';

const sortItems = (items, sortField) => items.sort((a, b) => {
    if (a.order !== undefined && b.order !== undefined) return a.order - b.order;
    return (b[sortField] || 0) - (a[sortField] || 0);
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Les écritures Firestore sont gardées sur le téléphone tout de suite ; on n'attend
// l'accord du serveur que quelques secondes pour ne pas bloquer l'écran hors connexion.
const softAwait = (p, ms = 1500) => Promise.race([p, sleep(ms)]);

// Enregistre une fiche. Si elle a une photo : photo d'abord rangée sur le téléphone,
// fiche créée tout de suite (avec miniature), envoi de la photo en arrière-plan.
export const saveItem = async (rid, category, item) => {
    const { rawFile, photo, ...fields } = item;
    const dref = doc(dataCol(rid, category));
    const now = Date.now();
    const base = { createdAt: now, order: fields.order ?? now, ...fields };

    if (rawFile) {
        const { blob, thumb } = await preparePhoto(rawFile);
        const storagePath = `${rid}/${category}/${now}_${dref.id}.jpg`;
        try {
            await enqueuePhoto({ id: dref.id, docPath: dref.path, storagePath, blob });
        } catch (e) {
            // Téléphone sans stockage local (navigation privée…) : ancien fonctionnement.
            console.warn('File photo indisponible, envoi direct', e);
            let url = null;
            try {
                const sref = ref(storage, storagePath);
                await uploadBytes(sref, blob, { contentType: 'image/jpeg' });
                url = await getDownloadURL(sref);
            } catch (e2) {
                url = await blobToDataUrl(blob); // dernier recours : photo gardée dans la fiche
            }
            await softAwait(setDoc(dref, { ...base, photo: url, thumb: thumb || null }));
            return dref.id;
        }
        await softAwait(setDoc(dref, { ...base, photo: null, thumb: thumb || null, photoPending: true, photoLocalId: dref.id }));
        processQueue();
        return dref.id;
    }
    await softAwait(setDoc(dref, { ...base, ...(photo ? { photo } : {}) }));
    return dref.id;
};

export const updateItem = (rid, category, id, data) =>
    softAwait(updateDoc(doc(db, 'haccp_data', rid, category, id), data)).catch((e) => console.error('Update error', e));
export const deleteItem = (rid, category, id) =>
    softAwait(deleteDoc(doc(db, 'haccp_data', rid, category, id))).catch((e) => { console.error('Delete error', e); alert('Suppression impossible : ' + (e.code || e.message)); });

// Écoute une collection. Avec `date`, ne charge QUE les fiches de ce jour (beaucoup plus rapide).
export const useCollection = (rid, category, { sortField = 'createdAt', date = null } = {}) => {
    const [data, setData] = useState([]);
    const [loading, setLoading] = useState(true);
    useEffect(() => {
        if (!rid) return undefined;
        setLoading(true);
        setData([]); // ne jamais montrer les fiches d'un autre jour pendant le chargement
        const q = date ? query(dataCol(rid, category), where('sortDate', '==', date)) : dataCol(rid, category);
        const unsub = onSnapshot(q, (snap) => {
            setData(sortItems(snap.docs.map((d) => ({ id: d.id, ...d.data() })), sortField));
            setLoading(false);
        }, (err) => { console.error('Sync error:', err); setLoading(false); });
        return () => unsub();
    }, [rid, category, date, sortField]);

    return {
        data, loading,
        addItem: (item) => saveItem(rid, category, item),
        updateItem: (id, d) => updateItem(rid, category, id, d),
        deleteItem: (id) => deleteItem(rid, category, id),
    };
};

// Liste des noms déjà saisis (pour l'autocomplétion), sans recharger tout l'historique.
export const useNameHistory = (rid, category, fields) => {
    const key = `ehyg_hist_${rid}_${category}`;
    const [hist, setHist] = useState(() => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { return {}; } });
    useEffect(() => {
        if (!rid) return;
        const stamp = localStorage.getItem(key + '_t');
        if (stamp && Date.now() - Number(stamp) < 6 * 3600 * 1000) return;
        getDocs(query(dataCol(rid, category), orderBy('createdAt', 'desc'), limit(200))).then((snap) => {
            const next = {};
            fields.forEach((f) => { next[f] = [...new Set(snap.docs.map((d) => d.data()[f]).filter(Boolean))]; });
            setHist(next);
            localStorage.setItem(key, JSON.stringify(next));
            localStorage.setItem(key + '_t', String(Date.now()));
        }).catch(() => {});
    }, [rid, category]);
    return (field, extra = []) => [...new Set([...(extra || []), ...(hist[field] || [])])];
};

// Fiches d'un mois (pour les exports).
export const fetchMonth = async (rid, category, month) => {
    const snap = await getDocs(query(dataCol(rid, category), where('sortDate', '>=', `${month}-01`), where('sortDate', '<=', `${month}-31`)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

// Journaux par jour (températures, nettoyage) : un document par date.
export const useLogs = (rid, logCategory) => {
    const [logs, setLogs] = useState({});
    useEffect(() => {
        if (!rid) return undefined;
        const unsub = onSnapshot(logsCol(rid, logCategory), (snap) => {
            const loaded = {};
            snap.docs.forEach((d) => { loaded[d.id] = d.data().data; });
            setLogs(loaded);
        }, (err) => console.error('Logs error', err));
        return () => unsub();
    }, [rid, logCategory]);

    const updateLog = (dateStr, dataToMerge) => {
        const newData = { ...(logs[dateStr] || {}), ...dataToMerge };
        setLogs((l) => ({ ...l, [dateStr]: newData }));
        return softAwait(setDoc(doc(db, 'haccp_logs', rid, logCategory, dateStr), { data: newData }, { merge: true }))
            .catch((e) => alert('Erreur sauvegarde : ' + (e.code || e.message)));
    };
    return { logs, updateLog };
};

// Recherche dans tout l'historique : on charge la collection une fois (gardée 5 min en mémoire),
// puis on filtre sur le téléphone (Firestore ne sait pas chercher un mot dans un texte).
const _all = {};
export const fetchAll = async (rid, category, force = false) => {
    const key = `${rid}/${category}`;
    const hit = _all[key];
    if (!force && hit && Date.now() - hit.at < 5 * 60 * 1000) return hit.items;
    const snap = await getDocs(dataCol(rid, category));
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    _all[key] = { at: Date.now(), items };
    return items;
};
export const normalize = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

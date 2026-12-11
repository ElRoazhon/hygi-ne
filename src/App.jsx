import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Icon } from './icons.jsx';
import { auth, signInAnonymously, onAuthStateChanged, settingsCol, query, where, onSnapshot, getDocs, updateDoc, addDoc } from './firebase.js';
import { startQueue, onQueueChange, processQueue } from './photoQueue.js';
import { preparePhoto } from './images.js';
import { TraceabilityModule } from './Traceability.jsx';
import { TemperatureModule } from './Temperature.jsx';
import { MonitoringModule } from './Monitoring.jsx';

// Empreinte du code PIN (le code lui-même n'est plus écrit dans le code public).
const PIN_HASH = '7f0a914c5fc01b898da7a616cddf4afa5d5b44bcd00cdff49fa44ce9751e51fe';
const sha256 = async (text) => {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
};

// Aperçu en local : on travaille sur un restaurant de TEST, jamais sur les vraies données.
const params = new URLSearchParams(location.search);
const IS_PREVIEW = ['localhost', '127.0.0.1'].includes(location.hostname);
const initialRestaurant = () => params.get('resto') || (IS_PREVIEW ? 'test-apercu' : (localStorage.getItem('haccp_restaurant_id') || 'mon-restaurant'));

const useOnline = () => {
    const [online, setOnline] = useState(navigator.onLine);
    useEffect(() => {
        const on = () => setOnline(true); const off = () => setOnline(false);
        window.addEventListener('online', on); window.addEventListener('offline', off);
        return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
    }, []);
    return online;
};

const usePendingCount = () => {
    const [n, setN] = useState(0);
    useEffect(() => onQueueChange(setN), []);
    return n;
};

// Logo intégré à l'application : toujours disponible, même sans réseau.
const LOCAL_LOGO = './icons/logo.png';
const LogoUploader = ({ restaurantId, className = '' }) => {
    // Logo personnalisé : petite image (240 px) rangée directement dans les réglages → disponible hors connexion.
    const key = `ehyg_logo_v2_${restaurantId}`;
    const [logo, setLogo] = useState(() => localStorage.getItem(key));
    const [loading, setLoading] = useState(false);
    const inputRef = useRef(null);
    useEffect(() => {
        const q = query(settingsCol(), where('restaurantId', '==', restaurantId));
        return onSnapshot(q, (snap) => {
            const data = snap.empty ? null : snap.docs[0].data().logoData;
            if (data) { setLogo(data); try { localStorage.setItem(key, data); } catch { /* plein */ } }
        }, () => {});
    }, [restaurantId]);
    const upload = async (e) => {
        const file = e.target.files[0];
        e.target.value = '';
        if (!file) return;
        setLoading(true);
        try {
            const { thumb } = await preparePhoto(file);
            if (!thumb) throw new Error('image illisible');
            setLogo(thumb);
            localStorage.setItem(key, thumb);
            const snap = await getDocs(query(settingsCol(), where('restaurantId', '==', restaurantId)));
            if (!snap.empty) await updateDoc(snap.docs[0].ref, { logoData: thumb }); else await addDoc(settingsCol(), { restaurantId, logoData: thumb });
        } catch (err) {
            alert("Erreur lors de l'envoi du logo. Vérifiez votre connexion.");
        } finally { setLoading(false); }
    };
    return (
        <div className={`relative group cursor-pointer flex-shrink-0 ${className}`} onClick={(e) => { e.stopPropagation(); inputRef.current?.click(); }} title="Changer le logo">
            <input type="file" ref={inputRef} onChange={upload} accept="image/*" className="hidden" />
            {loading ? <div className="w-10 h-10 rounded-lg border-2 border-green-500 border-t-transparent animate-spin bg-white" />
                : <img src={logo || LOCAL_LOGO} alt="Logo" data-testid="logo" className="w-12 h-12 object-contain rounded-lg bg-white border border-gray-200 shadow-sm"
                    onError={(e) => { if (!e.currentTarget.src.endsWith('/icons/logo.png')) e.currentTarget.src = LOCAL_LOGO; }} />}
        </div>
    );
};

const PinScreen = ({ onLogin }) => {
    const [code, setCode] = useState('');
    const [error, setError] = useState(false);
    const press = async (n) => {
        if (code.length >= 6) return;
        const next = code + n;
        setCode(next); setError(false);
        if (next.length === 6) {
            if (await onLogin(next)) return;
            setError(true); setTimeout(() => setCode(''), 600);
        }
    };
    return (
        <div className="flex flex-col items-center justify-center h-full bg-green-50 p-6 fade-in-element">
            <div className="bg-white p-8 rounded-3xl shadow-2xl w-full max-w-sm text-center border border-green-100">
                <div className="mb-6"><div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4 text-green-600"><Icon name="Lock" className="w-8 h-8" /></div><h2 className="text-2xl font-bold text-gray-800">Verrouillé</h2><p className="text-gray-500 text-sm mt-1">Entrez le code de sécurité (6 chiffres)</p></div>
                <div className="flex justify-center gap-4 mb-8">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className={`w-4 h-4 rounded-full ${i < code.length ? (error ? 'bg-red-500' : 'bg-green-500') : 'bg-gray-200'}`} />)}</div>
                <div className="grid grid-cols-3 gap-4 mb-4">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <button key={n} onClick={() => press(String(n))} className="h-16 rounded-2xl bg-gray-50 text-2xl font-bold text-gray-700 active:bg-gray-200 active:scale-95 touch-manipulation">{n}</button>)}
                    <div className="h-16" />
                    <button onClick={() => press('0')} className="h-16 rounded-2xl bg-gray-50 text-2xl font-bold text-gray-700 active:bg-gray-200 active:scale-95 touch-manipulation">0</button>
                    <button onClick={() => setCode((p) => p.slice(0, -1))} className="h-16 rounded-2xl flex items-center justify-center text-gray-400 active:scale-95"><Icon name="Delete" className="w-8 h-8" /></button>
                </div>
                {error && <p className="text-red-500 font-bold text-sm animate-bounce">Code incorrect</p>}
            </div>
        </div>
    );
};

// Installation sur l'écran d'accueil + mise à jour de l'application.
const useAppShell = () => {
    const [installEvt, setInstallEvt] = useState(null);
    const [update, setUpdate] = useState(null);
    const [offlineReady, setOfflineReady] = useState(false);
    useEffect(() => {
        const h = (e) => { e.preventDefault(); setInstallEvt(e); };
        window.addEventListener('beforeinstallprompt', h);
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register('./sw.js').then((reg) => {
                const watch = (w) => w && w.addEventListener('statechange', () => {
                    if (w.state === 'installed') { if (navigator.serviceWorker.controller) setUpdate(w); else setOfflineReady(true); }
                });
                if (reg.waiting && navigator.serviceWorker.controller) setUpdate(reg.waiting);
                watch(reg.installing);
                reg.addEventListener('updatefound', () => watch(reg.installing));
                if (reg.active) setOfflineReady(true);
                setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
            }).catch((e) => console.warn('Service worker', e));
            // Recharger seulement lors d'une MISE À JOUR (pas lors de la toute première installation).
            const hadController = !!navigator.serviceWorker.controller;
            let reloaded = false;
            navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } });
        }
        return () => window.removeEventListener('beforeinstallprompt', h);
    }, []);
    const applyUpdate = () => update?.postMessage('skipWaiting');
    const install = async () => {
        if (installEvt) { installEvt.prompt(); setInstallEvt(null); return; }
        if (/iPhone|iPad|iPod/i.test(navigator.userAgent)) alert("Sur iPhone : touchez le bouton Partager (carré avec une flèche), puis « Sur l'écran d'accueil ».");
        else alert(offlineReady ? "✅ L'application est prête à fonctionner hors connexion. Pour l'ajouter à l'écran d'accueil : menu du navigateur → « Installer l'application »." : "Préparation du mode hors connexion en cours… réessayez dans quelques secondes.");
    };
    return { update, applyUpdate, install, offlineReady };
};

const App = () => {
    const [user, setUser] = useState(null);
    const [authLoading, setAuthLoading] = useState(true);
    const [restaurantId] = useState(initialRestaurant);
    const [tab, setTab] = useState('traceability');
    // Menu : 5 onglets, mêmes noms sur téléphone et ordinateur.
    const TABS = [
        ['traceability', 'Traçabilité', 'Traçabilité', 'ScanBarcode'],
        ['temperature', 'Températures', 'Temp.', 'Thermometer'],
        ['cleaning', 'Plan de nettoyage', 'Nettoyage', 'ClipboardCheck'],
        ['reception', 'Réception marchandises', 'Réception', 'Truck'],
        ['cooling', 'Refroidissement', 'Froid', 'Snowflake'],
    ];
    const [locked, setLocked] = useState(!localStorage.getItem('haccp_app_unlocked'));
    const online = useOnline();
    const pending = usePendingCount();
    const shell = useAppShell();

    useEffect(() => {
        document.getElementById('static-loader')?.remove();
        // Hors connexion, Firebase redonne l'utilisateur déjà connecté ; on n'attend pas plus de 4 s.
        const t = setTimeout(() => setAuthLoading(false), 4000);
        const unsub = onAuthStateChanged(auth, (u) => {
            if (u) { setUser(u); setAuthLoading(false); clearTimeout(t); startQueue(); }
            else signInAnonymously(auth).catch((e) => { console.error('Erreur Auth', e); setAuthLoading(false); });
        });
        return () => { unsub(); clearTimeout(t); };
    }, []);
    useEffect(() => { if (!IS_PREVIEW && !params.get('resto')) localStorage.setItem('haccp_restaurant_id', restaurantId); }, [restaurantId]);

    const login = async (code) => {
        if ((await sha256(code)) === PIN_HASH) { localStorage.setItem('haccp_app_unlocked', 'true'); setLocked(false); return true; }
        return false;
    };
    const lock = () => { localStorage.removeItem('haccp_app_unlocked'); setLocked(true); };

    if (authLoading) return <div className="flex items-center justify-center h-full text-green-700 font-bold animate-pulse">Chargement de vos données...</div>;
    if (locked) return <PinScreen onLogin={login} />;

    const MenuBtn = ({ id, label, icon }) => (
        <button onClick={() => setTab(id)} className={`w-full flex items-center gap-4 px-4 py-4 rounded-xl transition-all ${tab === id ? 'bg-green-600 text-white shadow-lg' : 'text-gray-600 hover:bg-green-50'}`}><Icon name={icon} className="w-6 h-6" /><span className="font-semibold text-lg">{label}</span></button>
    );
    const PendingBadge = () => pending > 0 && (
        <button data-testid="pending-count" onClick={() => processQueue()} className="bg-orange-100 text-orange-700 px-3 py-1 rounded-full text-xs font-bold border border-orange-200 flex items-center gap-1 shadow-sm" title="Photos gardées sur ce téléphone, envoyées automatiquement dès que le réseau revient">
            <Icon name="CloudUpload" className="w-4 h-4" /> {pending} photo{pending > 1 ? 's' : ''} à envoyer
        </button>
    );

    return (
        <div className="flex h-[100dvh] bg-green-50/50 w-full overflow-hidden flex-col md:flex-row fade-in-element">
            <div className="md:w-72 bg-white border-r border-gray-200 z-50 flex flex-col md:h-full shadow-xl order-2 md:order-1">
                <div className="p-6 border-b hidden md:flex justify-start items-center gap-4">
                    <LogoUploader restaurantId={restaurantId} />
                    <div><h1 className="text-2xl font-extrabold text-green-700 leading-none">eHygiène<span className="text-green-400">.</span></h1><p className="text-xs text-gray-400 font-medium">So'Chris</p></div>
                </div>
                <div className="p-4 bg-green-50 border-b hidden md:block"><p className="text-xs text-green-600 font-bold uppercase tracking-wider">Restaurant</p><p className="font-bold text-gray-800 truncate">{restaurantId}</p></div>
                <nav className="p-2 space-y-2 flex-1 overflow-y-auto hidden md:block">
                    {TABS.map(([id, label, , icon]) => <MenuBtn key={id} id={id} label={label} icon={icon} />)}
                    <div className="pt-4 mt-4 border-t px-2">
                        <button onClick={shell.install} className="w-full py-3 px-3 text-sm bg-orange-50 text-orange-700 hover:bg-orange-100 rounded-lg flex items-center gap-2 border border-orange-200 font-semibold">
                            <Icon name="Smartphone" className="w-5 h-5" /> {shell.offlineReady ? 'Hors-ligne prêt ✓ / Installer' : 'Installer l\'application'}
                        </button>
                    </div>
                </nav>
                <div className="p-4 border-t hidden md:block"><button onClick={lock} className="w-full py-2 text-sm text-red-500 hover:bg-red-50 rounded flex items-center justify-center gap-2"><Icon name="LogOut" className="w-4 h-4" /> Verrouiller</button></div>
                <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 grid grid-cols-5 gap-1 px-1 pt-1.5 pb-2 z-50 pb-safe">
                    {TABS.map(([id, , short, icon]) => (
                        <button key={id} data-testid={`tab-${id}`} onClick={() => setTab(id)} aria-label={short}
                            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl min-h-[52px] transition-colors ${tab === id ? 'bg-green-600 text-white shadow-md' : 'text-gray-500 active:bg-green-50'}`}>
                            <Icon name={icon} className="w-6 h-6" /><span className="text-[11px] font-semibold leading-tight">{short}</span>
                        </button>
                    ))}
                </nav>
            </div>
            <main className="flex-1 flex flex-col h-full overflow-hidden relative w-full order-1 md:order-2 pb-[76px] md:pb-0">
                {IS_PREVIEW && <div className="bg-yellow-300 text-yellow-900 text-center text-xs font-bold py-1">APERÇU LOCAL — restaurant de test « {restaurantId} »</div>}
                {shell.update && <button onClick={shell.applyUpdate} className="bg-blue-600 text-white text-sm font-bold py-2">Nouvelle version disponible — toucher pour mettre à jour</button>}
                <div className="md:hidden bg-white p-4 border-b flex justify-between items-center gap-2">
                    <div className="flex items-center gap-3"><LogoUploader restaurantId={restaurantId} className="w-10 h-10" /><h1 className="text-xl font-extrabold text-green-700">eHygiène<span className="text-green-400">.</span></h1></div>
                    <div className="flex flex-col items-center gap-1">
                        {!online && <div data-testid="offline-badge" className="bg-orange-100 text-orange-600 px-3 py-1 rounded-full text-xs font-bold border border-orange-200 flex items-center gap-1"><Icon name="WifiOff" className="w-3 h-3" /> Hors Ligne</div>}
                        <PendingBadge />
                    </div>
                    <div className="flex items-center gap-3">
                        <button onClick={shell.install} className={shell.offlineReady ? 'text-green-600' : 'text-orange-500'} aria-label="Installer l'application" title={shell.offlineReady ? 'Hors-ligne prêt' : "Installer l'application"}><Icon name="Smartphone" className="w-6 h-6" /></button>
                        <button onClick={lock} className="text-red-500" aria-label="Verrouiller"><Icon name="LogOut" className="w-6 h-6" /></button>
                    </div>
                </div>
                <div className="hidden md:flex absolute top-4 right-10 z-50 gap-2 items-center">
                    <PendingBadge />
                    {!online && <div className="offline-badge"><Icon name="WifiOff" className="w-4 h-4" /> Mode Hors Ligne</div>}
                </div>
                <div className="flex-1 overflow-y-auto p-4 lg:p-10 w-full">
                    <div className="max-w-5xl mx-auto w-full">
                        {tab === 'traceability' && <TraceabilityModule restaurantId={restaurantId} />}
                        {tab === 'temperature' && <TemperatureModule restaurantId={restaurantId} />}
                        {['reception', 'cooling', 'cleaning'].includes(tab) && <MonitoringModule key={tab} section={tab} restaurantId={restaurantId} />}
                    </div>
                </div>
            </main>
        </div>
    );
};

createRoot(document.getElementById('root')).render(<App />);

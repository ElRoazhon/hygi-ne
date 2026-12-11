import React, { useEffect, useRef, useState } from 'react';
import { Icon } from './icons.jsx';
import { Card, Button, AutocompleteInput, ItemPhoto, FullscreenPhoto, DateNav, Modal } from './ui.jsx';
import { CameraOverlay } from './Camera.jsx';
import { useCollection, useLogs, useNameHistory, saveItem } from './data.js';
import { todayStr, addDays, daysBetween, frDate } from './dates.js';
import { isFryerTask, oilKey, OIL_STATUS } from './fryer.js';
import { FryerCheckModal, lastOilCheck, ShadeDot, OilEntryLine } from './Fryer.jsx';

const FrozenStockView = ({ restaurantId, onBack }) => {
    const { data: stock, deleteItem } = useCollection(restaurantId, 'frozen_stock', { sortField: 'date' });
    const [sortBy, setSortBy] = useState('date');
    const sorted = [...stock].sort((a, b) => sortBy === 'alpha' ? (a.product || '').localeCompare(b.product || '') : (b.date || '').localeCompare(a.date || ''));
    return (
        <div className="space-y-6 fade-in-element">
            <div className="flex items-center gap-4">
                <button onClick={onBack} className="p-2 bg-white rounded-lg border hover:bg-gray-50"><Icon name="ChevronLeft" className="w-6 h-6 text-gray-600" /></button>
                <h2 className="text-2xl font-bold text-blue-800 flex items-center gap-2"><Icon name="Snowflake" className="w-8 h-8" /> Stock Congelé</h2>
            </div>
            <div className="flex justify-between items-center bg-blue-50 p-3 rounded-lg border border-blue-100">
                <span className="font-bold text-blue-800">{sorted.length} produits en stock</span>
                <div className="flex gap-2">
                    <button onClick={() => setSortBy('date')} className={`px-3 py-1 rounded-md text-sm font-bold ${sortBy === 'date' ? 'bg-blue-600 text-white' : 'bg-white text-blue-600'}`}>Date</button>
                    <button onClick={() => setSortBy('alpha')} className={`px-3 py-1 rounded-md text-sm font-bold flex items-center gap-1 ${sortBy === 'alpha' ? 'bg-blue-600 text-white' : 'bg-white text-blue-600'}`}>A-Z <Icon name="SortAsc" className="w-4 h-4" /></button>
                </div>
            </div>
            <div className="grid gap-3">
                {sorted.map((item) => (
                    <div key={item.id} className="bg-white p-4 rounded-xl border shadow-sm flex justify-between items-center">
                        <div>
                            <div className="font-bold text-lg text-gray-800">{item.product}</div>
                            <div className="text-sm text-gray-500 flex gap-3">
                                <span className="flex items-center gap-1"><Icon name="Calendar" className="w-3 h-3" /> Ajouté le {item.date ? frDate(item.date) : '?'}</span>
                                {item.quantity && <span className="font-bold text-blue-600 bg-blue-50 px-2 rounded">Qté: {item.quantity}</span>}
                            </div>
                        </div>
                        <button onClick={() => { if (confirm('Sortir ce produit du stock ?')) deleteItem(item.id); }} className="px-4 py-2 bg-red-50 text-red-600 rounded-lg font-bold border border-red-100 hover:bg-red-100 flex items-center gap-2"><Icon name="LogOut" className="w-4 h-4" /> Sortir</button>
                    </div>
                ))}
                {sorted.length === 0 && <div className="text-center py-12 text-gray-400"><Icon name="Archive" className="w-12 h-12 mx-auto mb-2 opacity-20" /><p>Le congélateur est vide.</p></div>}
            </div>
        </div>
    );
};

const emptyCooling = { type: 'Refroidissement', start: '', end: '', product: '', tempIn: '', tempOut: '', quantity: '', addToStock: false };
const emptyDelivery = { supplier: '', product: '', batch: '', dlc: '', temp: '', compliant: 'Oui', comment: '', preview: null, rawFile: null };
const FREQS = ['Journalier', 'Hebdomadaire', 'Mensuel', 'Biannuel', 'Annuel'];
const isMobile = () => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

const SECTIONS = {
    reception: { title: 'Réception', icon: 'Truck', color: 'text-orange-700' },
    cooling: { title: 'Refroidissement', icon: 'Snowflake', color: 'text-blue-800' },
    cleaning: { title: 'Nettoyage', icon: 'ClipboardCheck', color: 'text-green-800' },
};

// Un seul module, trois onglets : seules les données de l'onglet affiché sont chargées.
export const MonitoringModule = ({ restaurantId, section = 'cleaning' }) => {
    const [date, setDate] = useState(todayStr());
    const ridCool = section === 'cooling' ? restaurantId : null;
    const ridDel = section === 'reception' ? restaurantId : null;
    const ridClean = section === 'cleaning' ? restaurantId : null;
    const sec = SECTIONS[section];

    // 1. Refroidissement / congélation (seulement le jour affiché)
    const { data: coolings, addItem: addCooling, deleteItem: removeCooling, updateItem: updateCooling } = useCollection(ridCool, 'cooling_logs', { sortField: 'startTime', date });
    const coolHist = useNameHistory(ridCool, 'cooling_logs', ['product']);
    const [showStock, setShowStock] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [cooling, setCooling] = useState(emptyCooling);

    // 2. Livraisons (seulement le jour affiché)
    const { data: deliveries, addItem: addDelivery, deleteItem: removeDelivery } = useCollection(ridDel, 'delivery_logs', { sortField: 'timestamp', date });
    const delHist = useNameHistory(ridDel, 'delivery_logs', ['supplier', 'product']);
    const [delivery, setDelivery] = useState(emptyDelivery);
    const [savingDelivery, setSavingDelivery] = useState(false);
    const deliveryInputRef = useRef(null);
    const [camera, setCamera] = useState(false);
    const [fullscreen, setFullscreen] = useState(null);

    // 3. Plan de nettoyage
    const { data: zones, addItem: addZone, deleteItem: removeZone, updateItem: updateZone } = useCollection(ridClean, 'cleaning');
    const { logs, updateLog } = useLogs(ridClean, 'cleaning_logs');
    const [showAddZone, setShowAddZone] = useState(false);
    const [newZone, setNewZone] = useState({ name: '', freq: 'Journalier', kind: 'auto' });
    const [editingZoneId, setEditingZoneId] = useState(null);
    const [historyTask, setHistoryTask] = useState(null);
    const [fryerTask, setFryerTask] = useState(null);
    const [comment, setComment] = useState('');
    const [savingComment, setSavingComment] = useState(false);

    useEffect(() => { setComment(logs[date]?.comment || ''); }, [date, logs]);
    const onCommentBlur = async () => {
        if (comment !== (logs[date]?.comment || '')) { setSavingComment(true); await updateLog(date, { comment }); setTimeout(() => setSavingComment(false), 1500); }
    };

    const getTaskStatus = (task, target) => {
        const dates = Object.keys(logs).sort().reverse();
        const last = dates.find((d) => d <= target && logs[d]?.[task.id]);
        if (!last) return { isValid: false, label: 'Jamais fait', color: 'text-gray-400', bg: 'bg-white', border: 'border-gray-200' };
        const diff = daysBetween(last, target);
        const limit = { Journalier: 1, Hebdomadaire: 7, Mensuel: 30, Biannuel: 182, Annuel: 365 }[task.freq] || 1;
        const isValid = diff < limit;
        let shown = last.split('-').reverse().slice(0, 2).join('/');
        if (diff === 0) shown = "Aujourd'hui"; else if (diff === 1) shown = 'Hier';
        return { isValid, label: isValid ? `✅ Fait le ${shown}` : `⚠️ Dernier : ${shown}`, color: isValid ? 'text-green-600' : 'text-orange-500', bg: isValid ? 'bg-green-50' : 'bg-white', border: isValid ? 'border-green-600' : 'border-gray-200' };
    };
    const progress = zones.length === 0 ? 0 : Math.round((zones.filter((z) => getTaskStatus(z, date).isValid).length / zones.length) * 100);

    const onTaskClick = (z) => {
        if (isFryerTask(z)) setFryerTask(z);
        else updateLog(date, { [z.id]: !logs[date]?.[z.id] });
    };
    const saveFryerCheck = (task, entry) => {
        const list = Array.isArray(logs[date]?.[oilKey(task.id)]) ? logs[date][oilKey(task.id)] : [];
        updateLog(date, { [task.id]: true, [oilKey(task.id)]: [...list, entry] });
    };

    const startEditZone = (z) => { setEditingZoneId(z.id); setNewZone({ name: z.name, freq: z.freq, kind: z.kind || 'auto' }); setShowAddZone(true); setTimeout(() => document.getElementById('zone-form')?.scrollIntoView({ behavior: 'smooth' }), 100); };
    const cancelEditZone = () => { setEditingZoneId(null); setNewZone({ name: '', freq: 'Journalier', kind: 'auto' }); setShowAddZone(false); };
    const submitZone = () => {
        if (!newZone.name) return;
        const payload = { name: newZone.name, freq: newZone.freq, kind: newZone.kind === 'auto' ? (/friteuse|friture/i.test(newZone.name) ? 'friteuse' : 'normal') : newZone.kind };
        if (editingZoneId) updateZone(editingZoneId, payload); else addZone(payload);
        cancelEditZone();
    };

    const startEdit = (c) => { setEditingId(c.id); setCooling({ ...emptyCooling, ...c, addToStock: false }); document.querySelector('.cooling-form')?.scrollIntoView({ behavior: 'smooth' }); };
    const cancelEdit = () => { setEditingId(null); setCooling(emptyCooling); };
    const submitCooling = async (e) => {
        e.preventDefault();
        const { type, start, end, product, tempIn, tempOut, quantity } = cooling;
        if (editingId) { await updateCooling(editingId, { type, start, end, product, tempIn, tempOut, quantity }); cancelEdit(); return; }
        await addCooling({ type, start, end, product, tempIn, tempOut, quantity, addToStock: cooling.addToStock, sortDate: date, timestamp: Date.now() });
        if (type === 'Congélation' && cooling.addToStock) await saveItem(restaurantId, 'frozen_stock', { product, quantity: quantity || '1', date });
        setCooling(emptyCooling);
    };

    const onDeliveryFile = (e) => { const f = e.target.files[0]; if (f) setDelivery((d) => ({ ...d, preview: URL.createObjectURL(f), rawFile: f })); e.target.value = ''; };
    const submitDelivery = async (e) => {
        e.preventDefault();
        setSavingDelivery(true);
        try {
            const { preview, ...rest } = delivery;
            await addDelivery({ ...rest, sortDate: date, timestamp: Date.now() });
            setDelivery(emptyDelivery);
        } catch (err) { alert("Erreur d'enregistrement : " + (err.message || err)); } finally { setSavingDelivery(false); }
    };

    if (showStock) return <FrozenStockView restaurantId={restaurantId} onBack={() => setShowStock(false)} />;

    // Friteuses dont la dernière bandelette dit « à changer » (et huile pas encore changée).
    const fryerAlerts = zones.filter(isFryerTask).map((z) => ({ z, last: lastOilCheck(logs, z.id, date) }))
        .filter(({ last }) => last && last.status === 'change' && !last.oilChanged);

    return (
        <div className="space-y-6 fade-in-element pb-24">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <h2 className={`text-xl sm:text-2xl font-bold flex items-center gap-2 ${sec.color}`}><Icon name={sec.icon} className="w-7 h-7 shrink-0" /> {section === 'reception' ? 'Réception marchandises' : section === 'cooling' ? 'Refroidissement / Congélation' : 'Plan de nettoyage'}</h2>
                <div className="bg-white p-2 rounded-lg border ml-auto w-full sm:w-auto"><DateNav date={date} onChange={setDate} onShift={(n) => setDate(addDays(date, n))} className="justify-between" /></div>
            </div>

            {section === 'cleaning' && fryerAlerts.map(({ z, last }) => (
                <div key={z.id} data-testid="fryer-alert" className="p-4 rounded-xl bg-red-50 border-2 border-red-400 flex items-center gap-3 cursor-pointer" onClick={() => setFryerTask(z)}>
                    <Icon name="AlertTriangle" className="w-8 h-8 text-red-600" />
                    <div><p className="font-extrabold text-red-700">Changer l'huile : {z.name}</p><p className="text-sm text-red-600">Dernier test le {frDate(last.date)} à {last.time}. Toucher pour noter le changement.</p></div>
                </div>
            ))}

            {section === 'cooling' && (<>
            <button onClick={() => setShowStock(true)} className="w-full py-3 bg-blue-100 text-blue-700 font-bold rounded-xl hover:bg-blue-200 flex items-center justify-center gap-2 border border-blue-200"><Icon name="Snowflake" className="w-5 h-5" /> Voir le stock congelé</button>
            <Card className="border-l-4 border-l-blue-500 relative cooling-form !p-4">
                <form onSubmit={submitCooling} className={`grid grid-cols-1 md:grid-cols-2 gap-4 mb-4 bg-blue-50 p-4 rounded-xl border border-blue-100 ${editingId ? 'ring-2 ring-orange-400' : ''}`}>
                    <div className="flex gap-2 col-span-full">
                        {['Refroidissement', 'Congélation'].map((t) => (
                            <label key={t} className={`flex-1 p-2 text-center rounded-lg cursor-pointer border font-bold ${cooling.type === t ? 'bg-blue-600 text-white border-blue-600 shadow-md' : 'bg-white text-gray-600 hover:bg-gray-50'}`}>
                                <input type="radio" className="hidden" name="type" checked={cooling.type === t} onChange={() => setCooling({ ...cooling, type: t })} /> {t}
                            </label>
                        ))}
                    </div>
                    <div className="col-span-full"><AutocompleteInput placeholder="Produit..." value={cooling.product} onChange={(e) => setCooling({ ...cooling, product: e.target.value })} options={coolHist('product', coolings.map((c) => c.product))} required /></div>
                    <div className="flex gap-2">
                        <div className="flex-1"><label className="text-xs font-bold text-gray-500 ml-1">T° Départ</label><input type="number" step="any" placeholder="°C" className="w-full p-3 rounded-lg border bg-white" value={cooling.tempIn} onChange={(e) => setCooling({ ...cooling, tempIn: e.target.value })} /></div>
                        <div className="flex-1"><label className="text-xs font-bold text-gray-500 ml-1">T° Fin</label><input type="number" step="any" placeholder="°C" className="w-full p-3 rounded-lg border bg-white" value={cooling.tempOut} onChange={(e) => setCooling({ ...cooling, tempOut: e.target.value })} /></div>
                    </div>
                    <div className="flex gap-2">
                        <div className="flex-1"><label className="text-xs font-bold text-gray-500 ml-1">Heure Début</label><input type="time" className="w-full p-3 rounded-lg border bg-white" value={cooling.start} onChange={(e) => setCooling({ ...cooling, start: e.target.value })} required /></div>
                        <div className="flex-1"><label className="text-xs font-bold text-gray-500 ml-1">Heure Fin</label><input type="time" className="w-full p-3 rounded-lg border bg-white" value={cooling.end} onChange={(e) => setCooling({ ...cooling, end: e.target.value })} /></div>
                    </div>
                    {cooling.type === 'Congélation' && !editingId && (
                        <div className="col-span-full bg-blue-100/50 p-3 rounded-lg border border-blue-200">
                            <div className="flex items-center gap-4">
                                <div className="flex-1"><label className="text-xs font-bold text-blue-700 ml-1">Quantité (facultatif)</label><input type="text" placeholder="Ex: 2kg, 3 bacs..." className="w-full p-2 rounded-lg border border-blue-200 text-sm" value={cooling.quantity} onChange={(e) => setCooling({ ...cooling, quantity: e.target.value })} /></div>
                                <label className="flex items-center gap-2 font-bold text-blue-800 cursor-pointer select-none bg-white px-3 py-2 rounded-lg border border-blue-200 mt-4"><input type="checkbox" className="w-5 h-5" checked={cooling.addToStock} onChange={(e) => setCooling({ ...cooling, addToStock: e.target.checked })} />Ajouter au stock</label>
                            </div>
                        </div>
                    )}
                    <div className="col-span-full flex gap-2">
                        <Button type="submit" className={`flex-1 ${editingId ? 'bg-orange-500 hover:bg-orange-600' : 'bg-blue-600 hover:bg-blue-700'} text-white`}>{editingId ? 'Mettre à jour' : 'Ajouter cycle'}</Button>
                        {editingId && <Button variant="ghost" onClick={cancelEdit} className="bg-gray-200 text-gray-700 hover:bg-gray-300">Annuler</Button>}
                    </div>
                </form>
                <div className="space-y-2">
                    {coolings.map((c) => (
                        <div key={c.id} className={`flex justify-between items-center bg-gray-50 p-3 rounded-lg border ${editingId === c.id ? 'border-orange-400 bg-orange-50' : ''}`}>
                            <div>
                                <div className="font-bold text-gray-800">{c.product} <span className="text-xs font-normal text-blue-600 bg-blue-100 px-2 py-0.5 rounded-full">{c.type}</span></div>
                                <div className="text-sm text-gray-500">{c.start} ➝ {c.end || 'En cours'} {c.tempIn && c.tempOut && <span className="ml-2 font-mono text-xs bg-gray-200 px-1 rounded">({c.tempIn}°C ➝ {c.tempOut}°C)</span>}</div>
                            </div>
                            <div className="flex gap-2">
                                <button onClick={() => startEdit(c)} className="p-2 text-blue-400 hover:text-blue-600 rounded-full" title="Modifier"><Icon name="Edit" className="w-5 h-5" /></button>
                                <button onClick={() => { if (confirm('Supprimer ce cycle ?')) removeCooling(c.id); }} className="p-2 text-red-300 hover:text-red-500 rounded-full" title="Supprimer"><Icon name="Trash2" className="w-5 h-5" /></button>
                            </div>
                        </div>
                    ))}
                    {coolings.length === 0 && <p className="text-center text-gray-400 italic text-sm">Aucun cycle enregistré ce jour.</p>}
                </div>
            </Card>
            </>)}

            {section === 'reception' && (
            <Card className="border-l-4 border-l-orange-500 !p-4">
                <form onSubmit={submitDelivery} className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-6 bg-orange-50 p-4 rounded-xl">
                    <AutocompleteInput placeholder="Fournisseur" value={delivery.supplier} onChange={(e) => setDelivery({ ...delivery, supplier: e.target.value })} options={delHist('supplier', deliveries.map((d) => d.supplier))} required />
                    <AutocompleteInput placeholder="Produit" value={delivery.product} onChange={(e) => setDelivery({ ...delivery, product: e.target.value })} options={delHist('product', deliveries.map((d) => d.product))} required />
                    <div className="flex gap-2"><input placeholder="N° Lot" className="p-2 rounded border flex-1" value={delivery.batch} onChange={(e) => setDelivery({ ...delivery, batch: e.target.value })} /><input placeholder="T°C" type="number" step="any" className="p-2 rounded border w-24" value={delivery.temp} onChange={(e) => setDelivery({ ...delivery, temp: e.target.value })} /></div>
                    <div className="flex gap-2">
                        <select className={`p-2 rounded border flex-1 font-bold ${delivery.compliant === 'Non' ? 'bg-red-50 text-red-600 border-red-300' : 'bg-white'}`} value={delivery.compliant} onChange={(e) => setDelivery({ ...delivery, compliant: e.target.value })}><option value="Oui">Conforme</option><option value="Non">Non Conforme</option></select>
                        <input type="file" data-testid="delivery-file" ref={deliveryInputRef} onChange={onDeliveryFile} accept="image/*" capture="environment" className="hidden" />
                        <button type="button" onClick={() => (isMobile() ? deliveryInputRef.current?.click() : setCamera(true))} className={`flex-1 border rounded flex items-center justify-center gap-2 font-medium ${delivery.rawFile ? 'bg-green-100 text-green-700 border-green-300' : 'bg-white text-gray-500 border-gray-300 hover:bg-gray-50'}`}><Icon name="Camera" className="w-5 h-5" /> {delivery.rawFile ? 'Photo OK' : 'Photo'}</button>
                    </div>
                    {delivery.compliant === 'Non' && <textarea placeholder="Motif de non-conformité..." className="col-span-full p-3 rounded-lg border border-red-200 bg-red-50 text-red-700 outline-none" rows="2" value={delivery.comment} onChange={(e) => setDelivery({ ...delivery, comment: e.target.value })} required />}
                    <Button type="submit" disabled={savingDelivery} className="col-span-full bg-orange-600 hover:bg-orange-700 text-white">{savingDelivery ? 'Enregistrement...' : 'Valider réception'}</Button>
                </form>
                <div className="space-y-2">
                    {deliveries.map((d) => (
                        <div key={d.id} className={`flex justify-between items-start bg-white p-3 rounded-lg border shadow-sm ${d.compliant === 'Non' ? 'border-l-4 border-l-red-500' : ''}`}>
                            <div className="flex gap-3">
                                {(d.photo || d.thumb || d.photoPending) && <ItemPhoto item={d} className="w-12 h-12 object-cover rounded bg-gray-200 cursor-zoom-in" onOpen={() => setFullscreen(d)} />}
                                <div>
                                    <div className="font-bold text-gray-800">{d.product} <span className="text-xs text-gray-500">({d.supplier})</span></div>
                                    <div className="text-sm text-gray-600">Lot: {d.batch || '-'}{d.temp !== '' && d.temp != null ? ` • ${d.temp}°C` : ''} • <span className={d.compliant === 'Oui' ? 'text-green-600 font-bold' : 'text-red-600 font-bold'}>{d.compliant === 'Oui' ? 'Conforme' : 'Non Conforme'}</span></div>
                                    {d.comment && <div className="text-xs text-red-500 mt-1 italic">⚠️ {d.comment}</div>}
                                </div>
                            </div>
                            <button onClick={() => { if (confirm('Supprimer cette réception ?')) removeDelivery(d.id); }} className="text-gray-300 hover:text-red-500"><Icon name="Trash2" /></button>
                        </div>
                    ))}
                    {deliveries.length === 0 && <p className="text-center text-gray-400 italic text-sm">Aucune livraison scannée ce jour.</p>}
                </div>
            </Card>
            )}

            {section === 'cleaning' && (
            <div>
                <div className="flex justify-between items-end mb-2"><span className="text-sm font-bold text-gray-500 uppercase tracking-wider">Avancement</span><span className={`text-2xl font-bold ${progress === 100 ? 'text-green-600' : 'text-orange-500'}`}>{progress}%</span></div>
                <div className="w-full bg-gray-200 rounded-full h-2 mb-6"><div className={`h-2 rounded-full transition-all duration-500 ${progress === 100 ? 'bg-green-600' : 'bg-orange-400'}`} style={{ width: `${progress}%` }} /></div>
                <div className="mb-6">
                    <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 flex justify-between items-center">
                        <span>Observation du {frDate(date)}</span>
                        {savingComment && <span className="text-green-600 flex items-center gap-1 bg-green-50 px-2 rounded-full animate-pulse"><Icon name="CheckCircle" className="w-3 h-3" /> Enregistré</span>}
                    </label>
                    <textarea value={comment} onChange={(e) => setComment(e.target.value)} onBlur={onCommentBlur} placeholder="R.A.S, problème technique, grand nettoyage... (Repart à zéro chaque jour)" className="w-full p-3 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:ring-2 focus:ring-green-500 outline-none resize-none text-gray-700" rows="2" />
                </div>
                <div className="grid gap-3">
                    {zones.map((z) => {
                        const st = getTaskStatus(z, date);
                        const fryer = isFryerTask(z);
                        const last = fryer ? lastOilCheck(logs, z.id, date) : null;
                        const lastSt = last?.status ? OIL_STATUS[last.status] : null;
                        return (
                            <div key={z.id} data-testid="cleaning-task" onClick={() => onTaskClick(z)} className={`p-4 rounded-xl border cursor-pointer flex justify-between items-center shadow-sm active:scale-[0.98] ${st.bg} ${st.border} ${editingZoneId === z.id ? 'ring-2 ring-orange-400' : ''}`}>
                                <div className="flex flex-col gap-1 min-w-0">
                                    <h4 onClick={(e) => { e.stopPropagation(); setHistoryTask(z); }} className="font-bold text-lg text-gray-800 hover:text-blue-600 hover:underline flex items-center gap-2" title="Voir l'historique">
                                        {fryer && <Icon name="Droplet" className="w-5 h-5 text-amber-500 shrink-0" />}{z.name}
                                    </h4>
                                    <div className="flex gap-2 items-center flex-wrap">
                                        <span className="text-xs text-gray-400 font-medium bg-gray-100 px-2 py-0.5 rounded-full w-fit">{z.freq}</span>
                                        {fryer && last && (
                                            <span data-testid="fryer-last" className="text-xs flex items-center gap-1">
                                                {last.level && <ShadeDot level={last.level} size="w-4 h-4" />}
                                                {lastSt && <span className={`font-bold ${lastSt.text}`}>{lastSt.short}</span>}
                                                {last.oilChanged && <span className="text-amber-700 font-bold">• huile changée</span>}
                                                <span className="text-gray-400">({last.date === date ? last.time : frDate(last.date, { day: '2-digit', month: '2-digit' })})</span>
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <div className="flex items-center gap-3 text-right">
                                    <div className="flex flex-col items-end">
                                        <span className={`text-sm font-bold ${st.color}`}>{st.label}</span>
                                        <span className="text-[10px] text-gray-400">{fryer ? 'Toucher pour le contrôle huile' : `Cliquez pour ${st.isValid ? 'refaire' : 'valider'}`}</span>
                                    </div>
                                    <div className={`w-8 h-8 rounded-full flex items-center justify-center ${st.isValid ? 'bg-green-600 text-white shadow-lg shadow-green-200' : 'bg-gray-200 text-gray-400'}`}>{st.isValid && <Icon name="CheckCircle" />}</div>
                                    <div className="flex gap-1 ml-1">
                                        <button onClick={(e) => { e.stopPropagation(); startEditZone(z); }} className="p-2 hover:bg-blue-50 text-gray-300 hover:text-blue-500 rounded-full" title="Modifier"><Icon name="Edit" className="w-5 h-5" /></button>
                                        <button onClick={(e) => { e.stopPropagation(); if (confirm(`Supprimer la tâche « ${z.name} » ?`)) removeZone(z.id); }} className="p-2 hover:bg-red-50 text-gray-300 hover:text-red-500 rounded-full" title="Supprimer"><Icon name="Trash2" className="w-5 h-5" /></button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                    {showAddZone ? (
                        <Card id="zone-form" className={editingZoneId ? 'bg-orange-50 border-dashed border-2 border-orange-300' : 'bg-green-50 border-dashed border-2 border-green-300'}>
                            <div className="flex flex-col gap-2">
                                <div className="font-bold text-sm mb-1 text-gray-500">{editingZoneId ? 'Modification de la tâche' : 'Nouvelle tâche'}</div>
                                <AutocompleteInput name="zone-name" placeholder="Nom de la tâche... (ex : Friteuse 1)" value={newZone.name} onChange={(e) => setNewZone({ ...newZone, name: e.target.value })} options={zones.map((z) => z.name)} />
                                <div className="flex gap-2 flex-wrap">
                                    <select name="zone-freq" className="p-2 rounded border border-gray-300 bg-white flex-1" value={newZone.freq} onChange={(e) => setNewZone({ ...newZone, freq: e.target.value })}>{FREQS.map((f) => <option key={f} value={f}>{f}</option>)}</select>
                                    <select name="zone-kind" className="p-2 rounded border border-gray-300 bg-white flex-1" value={newZone.kind} onChange={(e) => setNewZone({ ...newZone, kind: e.target.value })}>
                                        <option value="auto">Type : automatique</option>
                                        <option value="normal">Tâche simple (cocher)</option>
                                        <option value="friteuse">Friteuse (contrôle huile)</option>
                                    </select>
                                    <Button className={`flex-1 ${editingZoneId ? 'bg-orange-500 hover:bg-orange-600' : ''}`} onClick={submitZone}>{editingZoneId ? 'Modifier' : 'Ajouter'}</Button>
                                </div>
                                <Button variant="ghost" onClick={cancelEditZone} className="w-full text-sm py-1">Annuler</Button>
                            </div>
                        </Card>
                    ) : <button onClick={() => setShowAddZone(true)} className="w-full py-4 border-2 border-dashed border-gray-300 rounded-xl text-gray-500 font-bold hover:bg-green-50">+ Nouvelle tâche</button>}
                </div>
            </div>
            )}

            {historyTask && (
                <Modal onClose={() => setHistoryTask(null)}>
                    <div className="flex justify-between items-center mb-4 border-b pb-2"><h3 className="text-xl font-bold text-gray-800 flex items-center gap-2"><Icon name="Calendar" className="text-blue-600" /> Historique</h3><button onClick={() => setHistoryTask(null)} className="text-gray-400"><Icon name="X" /></button></div>
                    <p className="font-bold text-lg text-blue-800">{historyTask.name}</p>
                    <p className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded w-fit mt-1 mb-4 font-medium">{historyTask.freq}</p>
                    <div className="space-y-2" data-testid="history-list">
                        {Object.keys(logs).filter((d) => logs[d]?.[historyTask.id]).sort((a, b) => b.localeCompare(a)).map((d) => {
                            const oil = logs[d]?.[oilKey(historyTask.id)];
                            return (
                                <div key={d} className="p-3 bg-green-50 rounded-lg border border-green-100">
                                    <div className="flex justify-between items-center">
                                        <span className="font-bold text-gray-700">{frDate(d, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</span>
                                        <span className="text-green-600 text-xs font-bold bg-white px-2 py-1 rounded-full border border-green-200">Fait</span>
                                    </div>
                                    {Array.isArray(oil) && oil.map((e, i) => <OilEntryLine key={i} entry={e} />)}
                                </div>
                            );
                        })}
                        {Object.keys(logs).filter((d) => logs[d]?.[historyTask.id]).length === 0 && <p className="text-center text-gray-400 italic py-8">Aucun historique disponible.</p>}
                    </div>
                    <button onClick={() => setHistoryTask(null)} className="mt-4 w-full py-3 bg-gray-100 text-gray-600 font-bold rounded-xl hover:bg-gray-200">Fermer</button>
                </Modal>
            )}
            {fryerTask && <FryerCheckModal task={fryerTask} date={date} existing={Array.isArray(logs[date]?.[oilKey(fryerTask.id)]) ? logs[date][oilKey(fryerTask.id)] : []} onSave={(entry) => saveFryerCheck(fryerTask, entry)} onClose={() => setFryerTask(null)} />}
            {camera && <CameraOverlay onClose={() => setCamera(false)} onConfirm={(blob, preview) => setDelivery((d) => ({ ...d, preview, rawFile: blob }))} />}
            {fullscreen && <FullscreenPhoto item={fullscreen} onClose={() => setFullscreen(null)} />}
        </div>
    );
};

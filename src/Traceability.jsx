import React, { useRef, useState } from 'react';
import { Icon } from './icons.jsx';
import { Card, Button, Input, AutocompleteInput, ItemPhoto, FullscreenPhoto, DateNav, Modal } from './ui.jsx';
import { CameraOverlay } from './Camera.jsx';
import { useCollection, useNameHistory, fetchMonth } from './data.js';
import { todayStr, monthStr, addDays, frDate } from './dates.js';
import { downloadBlob } from './images.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const empty = { name: '', quantity: '', batch: '', preview: null, rawFile: null };

export const TraceabilityModule = ({ restaurantId }) => {
    const [date, setDate] = useState(todayStr());
    const { data: products, loading, addItem, deleteItem } = useCollection(restaurantId, 'traceability', { sortField: 'timestamp', date });
    const history = useNameHistory(restaurantId, 'traceability', ['name']);
    const [form, setForm] = useState(empty);
    const [camera, setCamera] = useState(false);
    const [saving, setSaving] = useState(false);
    const [fullscreen, setFullscreen] = useState(null);
    const [exportOpen, setExportOpen] = useState(false);
    const [exportMonth, setExportMonth] = useState(monthStr());
    const [generating, setGenerating] = useState(false);
    const fileRef = useRef(null);

    const onFile = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        setForm((f) => ({ ...f, preview: URL.createObjectURL(file), rawFile: file }));
        e.target.value = '';
    };

    const submit = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            await addItem({ name: form.name, quantity: form.quantity, batch: form.batch, rawFile: form.rawFile, sortDate: todayStr() });
            setForm(empty);
            if (date !== todayStr()) setDate(todayStr());
        } catch (err) {
            console.error(err);
            alert("Erreur d'enregistrement : " + (err.message || err));
        } finally { setSaving(false); }
    };

    const remove = (item) => { if (confirm(`Supprimer « ${item.name} » ?`)) deleteItem(item.id); };

    const generateReport = async () => {
        setGenerating(true);
        try {
            const [year, month] = exportMonth.split('-');
            const items = (await fetchMonth(restaurantId, 'traceability', exportMonth)).sort((a, b) => (a.sortDate + (a.createdAt || 0)).localeCompare(b.sortDate + (b.createdAt || 0)));
            if (!items.length) { alert('Aucune donnée trouvée pour ce mois.'); return; }
            let html = `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><title>Rapport Traçabilité - ${month}/${year}</title><style>body{font-family:'Segoe UI',Tahoma,sans-serif;background:#f3f4f6;color:#1f2937;margin:0;padding:20px}.container{max-width:1000px;margin:0 auto;background:#fff;padding:40px;border-radius:10px}h1{color:#166534;text-align:center;border-bottom:2px solid #bbf7d0;padding-bottom:20px}.header-info{text-align:center;margin-bottom:40px;color:#4b5563}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:20px}.card{border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;break-inside:avoid;page-break-inside:avoid}.card img{width:100%;height:auto;max-height:420px;object-fit:contain;background:#f9fafb;border-bottom:1px solid #e5e7eb}.c{padding:15px}.date{font-size:.8em;color:#6b7280;font-weight:bold}.name{font-size:1.1em;font-weight:bold}.tag{display:inline-block;background:#dcfce7;color:#166534;padding:2px 8px;border-radius:999px;font-size:.8em;font-weight:bold;margin-right:5px}@media print{body{background:#fff;padding:0}.container{padding:0}.no-print{display:none}}</style></head><body><div class="no-print" style="text-align:center;margin-bottom:20px"><button onclick="window.print()" style="background:#166534;color:#fff;border:none;padding:10px 20px;border-radius:5px;font-size:16px;font-weight:bold">🖨️ Imprimer / Enregistrer en PDF</button></div><div class="container"><h1>Rapport de Traçabilité</h1><div class="header-info">Période : <strong>${month}/${year}</strong><br>Nombre d'étiquettes : <strong>${items.length}</strong></div><div class="grid">`;
            items.forEach((it) => {
                const src = it.photo || it.thumb || '';
                html += `<div class="card">${src ? `<img src="${esc(src)}" alt="${esc(it.name)}">` : '<p style="padding:20px;color:#b45309">Photo en attente d\'envoi</p>'}<div class="c"><div class="date">📅 ${it.sortDate.split('-').reverse().join('/')}</div><div class="name">${esc(it.name)}</div><div>${it.quantity ? `<span class="tag">Qté: ${esc(it.quantity)}</span>` : ''} Lot/DLC : <strong>${esc(it.batch || 'N/A')}</strong></div></div></div>`;
            });
            html += `</div><p style="margin-top:40px;text-align:center;font-size:.8em;color:#9ca3af">Généré par eHygiène So'Chris le ${new Date().toLocaleDateString('fr-FR')}</p></div></body></html>`;
            downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), `Rapport_Tracabilite_${restaurantId}_${exportMonth}.html`);
            setExportOpen(false);
        } catch (e) {
            alert('Erreur lors de la création du rapport : ' + (e.message || e) + (navigator.onLine ? '' : ' (pas de connexion)'));
        } finally { setGenerating(false); }
    };

    return (
        <div className="space-y-6 fade-in-element pb-24">
            <div className="flex justify-between items-center">
                <h2 className="text-2xl font-bold text-green-800 flex items-center gap-2"><Icon name="ScanBarcode" className="w-8 h-8" /> Traçabilité</h2>
                <button onClick={() => setExportOpen(true)} className="px-4 py-2 bg-green-100 text-green-700 rounded-lg font-bold flex items-center gap-2 hover:bg-green-200"><Icon name="Download" className="w-5 h-5" /> Exporter</button>
            </div>
            <div className="grid lg:grid-cols-12 gap-6">
                <div className="lg:col-span-4">
                    <Card className="border-2 border-green-100">
                        <form onSubmit={submit} data-testid="trace-form">
                            <div className="mb-4">
                                {form.preview ? (
                                    <div onClick={() => setForm({ ...form, preview: null, rawFile: null })} className="relative cursor-pointer group">
                                        <img src={form.preview} alt="aperçu" className="w-full rounded-lg" />
                                        <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 rounded-lg text-white font-bold"><Icon name="Trash2" className="mr-2" /> Retirer</div>
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        <button type="button" onClick={() => setCamera(true)} className="w-full py-8 bg-green-50 text-green-700 rounded-xl border-2 border-dashed border-green-300 flex flex-col items-center justify-center hover:bg-green-100"><Icon name="Aperture" className="w-8 h-8 mb-2" /> Scanner / Photo (App)</button>
                                        <div onClick={() => fileRef.current?.click()} className="text-center text-sm text-gray-400 underline cursor-pointer">Importer fichier</div>
                                        <input type="file" data-testid="trace-file" ref={fileRef} onChange={onFile} accept="image/*" className="hidden" />
                                    </div>
                                )}
                            </div>
                            <AutocompleteInput name="product" label="Produit" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} options={history('name', products.map((p) => p.name))} required />
                            <Input label="Quantité" name="quantity" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} placeholder="Ex: 5 kg, 2 cartons..." />
                            <Input label="Lot / DLC" name="batch" value={form.batch} onChange={(e) => setForm({ ...form, batch: e.target.value })} />
                            <Button type="submit" className="w-full" disabled={!form.name || !form.rawFile || saving}>{saving ? 'Enregistrement...' : 'Enregistrer'}</Button>
                            <p className="text-xs text-gray-400 mt-2 text-center">La photo est gardée sur le téléphone puis envoyée dès qu'il y a du réseau.</p>
                        </form>
                    </Card>
                </div>
                <div className="lg:col-span-8">
                    <div className="bg-white p-4 rounded-xl border flex justify-between items-center mb-4">
                        <DateNav date={date} onChange={setDate} onShift={(n) => setDate(addDays(date, n))} />
                        <span className="text-sm text-gray-500" data-testid="trace-count">{products.length} produit(s)</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4" data-testid="trace-list">
                        {products.length === 0 && <div className="col-span-full text-center py-10 text-gray-400">{loading ? 'Chargement…' : 'Rien ce jour.'}</div>}
                        {products.map((item) => (
                            <div key={item.id} data-testid="trace-item" className="bg-white rounded-lg border p-3 flex justify-between items-start">
                                <div className="flex gap-3 w-full cursor-zoom-in" onClick={() => setFullscreen(item)}>
                                    <ItemPhoto item={item} className="w-20 h-20 object-cover rounded-lg bg-gray-100" />
                                    <div>
                                        <p className="font-bold">{item.name}</p>
                                        <p className="text-sm text-green-600">{item.quantity ? <span className="font-bold text-gray-700">Qté: {item.quantity}</span> : ''} {item.quantity && item.batch ? '•' : ''} {item.batch}</p>
                                    </div>
                                </div>
                                <button aria-label="Supprimer" onClick={() => remove(item)} className="text-gray-300 hover:text-red-500"><Icon name="Trash2" /></button>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {exportOpen && (
                <Modal onClose={() => !generating && setExportOpen(false)}>
                    <h3 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-2"><Icon name="Download" className="text-green-600" /> Générer Rapport</h3>
                    <p className="text-gray-600 mb-4">Choisissez le mois :</p>
                    <input type="month" value={exportMonth} onChange={(e) => setExportMonth(e.target.value)} className="w-full p-3 border border-gray-300 rounded-lg mb-6 text-lg" disabled={generating} />
                    <div className="flex gap-3"><Button onClick={generateReport} className="flex-1" disabled={generating}>{generating ? 'Génération...' : 'Créer Rapport'}</Button><Button variant="ghost" onClick={() => setExportOpen(false)} disabled={generating}>Annuler</Button></div>
                </Modal>
            )}
            {camera && <CameraOverlay onClose={() => setCamera(false)} onConfirm={(blob, preview) => setForm((f) => ({ ...f, preview, rawFile: blob }))} />}
            {fullscreen && <FullscreenPhoto item={fullscreen} onClose={() => setFullscreen(null)} />}
        </div>
    );
};

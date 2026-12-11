import React, { useState } from 'react';
import { Icon } from './icons.jsx';
import { Card, Button, AutocompleteInput, DateNav, Modal } from './ui.jsx';
import { useCollection, useLogs } from './data.js';
import { todayStr, monthStr, addDays } from './dates.js';
import { downloadBlob } from './images.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const KeypadButton = ({ label, onClick, className = '' }) => (
    <button onClick={onClick} className={`h-16 text-xl font-bold rounded-xl active-press shadow-sm border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 ${className}`}>{label}</button>
);

export const TemperatureModule = ({ restaurantId }) => {
    const { data: equipments, addItem: addEquip, deleteItem: removeEquip, updateItem: updateEquip } = useCollection(restaurantId, 'equipments');
    const { logs: temps, updateLog } = useLogs(restaurantId, 'temperatures');
    const [date, setDate] = useState(todayStr());
    const [showAdd, setShowAdd] = useState(false);
    const [newEquip, setNewEquip] = useState('');
    const [picker, setPicker] = useState({ open: false, name: '', period: '' });
    const [input, setInput] = useState('');
    const [saved, setSaved] = useState(false);
    const [exportOpen, setExportOpen] = useState(false);
    const [exportMonth, setExportMonth] = useState(monthStr());

    const getVal = (name, p) => temps[date]?.[name]?.[p] || '';
    const openPad = (name, period) => { setPicker({ open: true, name, period }); setInput(getVal(name, period)); };
    const validate = () => {
        updateLog(date, { [picker.name]: { ...(temps[date]?.[picker.name] || {}), [picker.period]: input } });
        setPicker({ ...picker, open: false }); setInput(''); setSaved(false);
    };
    const saveDay = () => { setSaved(true); setTimeout(() => setSaved(false), 2000); };
    const move = async (i, dir) => {
        const a = equipments[i]; const b = equipments[i + dir];
        if (!a || !b) return;
        await updateEquip(a.id, { order: b.order || 0 }); await updateEquip(b.id, { order: a.order || 0 });
    };
    const removeEq = (eq) => { if (confirm(`Supprimer l'équipement « ${eq.name} » ? (les relevés passés restent enregistrés)`)) removeEquip(eq.id); };

    const generateExcel = () => {
        const [year, month] = exportMonth.split('-'); const days = new Date(Number(year), Number(month), 0).getDate();
        const bad = (v) => v && (parseFloat(v) > 5 || parseFloat(v) < -25) ? 'color:red; font-weight:bold;' : '';
        let t = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="UTF-8"></head><body><h2 style="color:#166534; font-family:Arial;">Relevé de Températures - ${month}/${year}</h2><table border="1" style="border-collapse:collapse; font-family:Arial; width:100%;"><thead><tr style="background-color:#4ade80; color:white;"><th style="padding:10px;">Date</th><th style="padding:10px;">Matin (°C)</th><th style="padding:10px;">Soir (°C)</th></tr></thead><tbody>`;
        equipments.forEach((eq) => {
            t += `<tr><td colspan="3" style="background-color:#dcfce7; color:#166534; font-weight:bold; padding:10px; border-top: 2px solid #166534;">Équipement : ${esc(eq.name.toUpperCase())}</td></tr>`;
            let has = false;
            for (let i = 1; i <= days; i++) {
                const d = String(i).padStart(2, '0'); const ds = `${year}-${month}-${d}`;
                const m = temps[ds]?.[eq.name]?.matin || ''; const s = temps[ds]?.[eq.name]?.soir || '';
                if (m || s) { has = true; t += `<tr><td style="padding:5px; text-align:center;">${d}/${month}/${year}</td><td style="padding:5px; text-align:center; ${bad(m)}">${esc(m)}</td><td style="padding:5px; text-align:center; ${bad(s)}">${esc(s)}</td></tr>`; }
            }
            if (!has) t += '<tr><td colspan="3" style="padding:5px; color:gray; font-style:italic; text-align:center;">Aucune donnée pour ce mois</td></tr>';
            t += '<tr><td colspan="3" style="height:20px; border:none;"></td></tr>';
        });
        t += '</tbody></table></body></html>';
        downloadBlob(new Blob([t], { type: 'application/vnd.ms-excel' }), `Releve_Temperatures_${month}_${year}.xls`);
        setExportOpen(false);
    };

    return (
        <div className="space-y-6 fade-in-element pb-32">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <h2 className="text-2xl font-bold text-green-800 flex items-center gap-2"><Icon name="Thermometer" className="w-8 h-8" /> Températures</h2>
                <div className="flex gap-2 w-full sm:w-auto">
                    <button onClick={() => setExportOpen(true)} className="flex-1 sm:flex-none px-4 py-2 bg-green-100 text-green-700 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-green-200 whitespace-nowrap"><Icon name="Download" className="w-5 h-5" /> Exporter</button>
                    <div className="bg-white p-2 rounded-lg border ml-auto"><DateNav date={date} onChange={setDate} onShift={(n) => setDate(addDays(date, n))} /></div>
                </div>
            </div>
            <div className="grid gap-4">
                {showAdd ? (
                    <Card className="bg-green-50 border-dashed border-2 border-green-300">
                        <div className="flex gap-2">
                            <AutocompleteInput placeholder="Nom de l'équipement..." value={newEquip} onChange={(e) => setNewEquip(e.target.value)} options={equipments.map((e) => e.name)} />
                            <Button onClick={() => { if (newEquip) { addEquip({ name: newEquip }); setNewEquip(''); setShowAdd(false); } }}>OK</Button>
                            <Button variant="ghost" onClick={() => setShowAdd(false)}>X</Button>
                        </div>
                    </Card>
                ) : <button onClick={() => setShowAdd(true)} className="w-full py-4 border-2 border-dashed border-gray-300 rounded-xl text-gray-500 font-bold hover:bg-green-50 flex items-center justify-center gap-2"><Icon name="Plus" className="w-5 h-5" /> Ajouter équipement</button>}
                {equipments.map((eq, idx) => (
                    <Card key={eq.id} data-testid="equip-card" className="flex flex-col md:flex-row items-center gap-4 border-l-4 border-l-green-500 relative">
                        <div className="w-full md:w-1/3 flex justify-between items-center">
                            <div className="flex items-center gap-3">
                                <div className="flex flex-col gap-1">
                                    <button onClick={() => move(idx, -1)} className="p-1 text-gray-300 hover:text-green-600 disabled:opacity-30" disabled={idx === 0}><Icon name="ArrowUp" className="w-5 h-5" /></button>
                                    <button onClick={() => move(idx, 1)} className="p-1 text-gray-300 hover:text-green-600 disabled:opacity-30" disabled={idx === equipments.length - 1}><Icon name="ArrowDown" className="w-5 h-5" /></button>
                                </div>
                                <div className="font-bold text-lg">{eq.name}</div>
                            </div>
                            <button onClick={() => removeEq(eq)} className="text-red-300 hover:text-red-500"><Icon name="Trash2" className="w-4 h-4" /></button>
                        </div>
                        <div className="flex gap-4 flex-1 w-full">
                            {['matin', 'soir'].map((p) => (
                                <div key={p} className="flex-1">
                                    <label className="text-xs uppercase text-gray-400 font-bold">{p}</label>
                                    <button data-testid={`temp-${p}`} onClick={() => openPad(eq.name, p)} className={`w-full p-3 rounded-lg border-2 font-bold flex justify-between items-center ${getVal(eq.name, p) ? 'bg-green-50 border-green-500 text-green-700' : 'bg-gray-50'}`}>
                                        {getVal(eq.name, p) ? getVal(eq.name, p) + '°C' : '--'} <Icon name="ChevronRight" className="w-4 h-4 rotate-90 opacity-50" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </Card>
                ))}
            </div>
            <div className="fixed bottom-24 md:bottom-6 right-6 z-30">
                <button onClick={saveDay} className={`flex items-center gap-3 px-8 py-4 rounded-full font-bold text-lg shadow-xl transition-all ${saved ? 'bg-green-500 text-white' : 'bg-green-600 text-white hover:bg-green-700'}`}>
                    <Icon name={saved ? 'CheckCircle' : 'Save'} className="w-6 h-6" />{saved ? 'Enregistré !' : 'Enregistrer'}
                </button>
            </div>
            {picker.open && (
                <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 fade-in-element" onClick={() => setPicker({ ...picker, open: false })}>
                    <div className="bg-white w-full max-w-sm rounded-2xl shadow-2xl overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
                        <div className="p-4 bg-green-600 text-white flex justify-between items-center"><h3 className="font-bold text-lg">{picker.name} <span className="text-sm font-normal opacity-80">({picker.period})</span></h3><button onClick={() => setPicker({ ...picker, open: false })}><Icon name="X" className="w-6 h-6" /></button></div>
                        <div className="p-4 bg-gray-50 border-b flex items-center justify-between"><div className="text-3xl font-bold text-gray-800 tracking-widest h-10 min-w-[100px]" data-testid="pad-display">{input || <span className="text-gray-300">--</span>} <span className="text-sm text-gray-400">°C</span></div><button onClick={() => setInput((p) => p.slice(0, -1))} className="text-gray-400 hover:text-red-500 p-2"><Icon name="Delete" className="w-6 h-6" /></button></div>
                        <div className="p-4 bg-gray-100 grid grid-cols-3 gap-3">
                            {[7, 8, 9, 4, 5, 6, 1, 2, 3].map((n) => <KeypadButton key={n} label={n} onClick={() => setInput((p) => p + n)} />)}
                            <KeypadButton label="-" onClick={() => !input.includes('-') && setInput((p) => '-' + p)} className="text-blue-600 bg-blue-50 border-blue-100" />
                            <KeypadButton label="0" onClick={() => setInput((p) => p + '0')} />
                            <KeypadButton label="." onClick={() => setInput((p) => p.includes('.') ? p : p + '.')} className="text-blue-600 bg-blue-50 border-blue-100" />
                            <KeypadButton label="C" onClick={() => setInput('')} className="bg-red-50 text-red-600 border-red-100" />
                            <button onClick={validate} className="col-span-2 h-16 bg-green-600 text-white rounded-xl font-bold text-lg shadow-md active:scale-95 flex items-center justify-center gap-2"><Icon name="CheckCircle" className="w-6 h-6" /> Valider</button>
                        </div>
                    </div>
                </div>
            )}
            {exportOpen && (
                <Modal onClose={() => setExportOpen(false)}>
                    <h3 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-2"><Icon name="Download" className="text-green-600" /> Exporter vers Excel</h3>
                    <p className="text-gray-600 mb-4">Choisissez le mois à exporter :</p>
                    <input type="month" value={exportMonth} onChange={(e) => setExportMonth(e.target.value)} className="w-full p-3 border border-gray-300 rounded-lg mb-6 text-lg" />
                    <div className="flex gap-3"><Button onClick={generateExcel} className="flex-1">Télécharger</Button><Button variant="ghost" onClick={() => setExportOpen(false)}>Annuler</Button></div>
                </Modal>
            )}
        </div>
    );
};

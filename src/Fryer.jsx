import React, { useState } from 'react';
import { Icon } from './icons.jsx';
import { Modal } from './ui.jsx';
import { OIL_SHADES, OIL_STATUS, shadeOf, oilKey } from './fryer.js';
import { nowTime, frDate } from './dates.js';

export const ShadeDot = ({ level, size = 'w-5 h-5' }) => {
    const s = shadeOf(level);
    return <span className={`inline-block ${size} rounded-full border-2 border-white shadow ring-1 ring-gray-300 shrink-0`} style={{ background: s ? s.color : '#e5e7eb' }} />;
};

// Dernier contrôle d'huile connu (jusqu'à la date donnée incluse).
export const lastOilCheck = (logs, taskId, upToDate) => {
    const dates = Object.keys(logs).filter((d) => d <= upToDate).sort().reverse();
    for (const d of dates) {
        const list = logs[d]?.[oilKey(taskId)];
        if (Array.isArray(list) && list.length) return { date: d, ...list[list.length - 1] };
    }
    return null;
};

// Fenêtre de contrôle : nuancier de la bandelette + huile changée + friteuse nettoyée.
export const FryerCheckModal = ({ task, date, existing = [], onSave, onClose }) => {
    const [level, setLevel] = useState(null);
    const [oilChanged, setOilChanged] = useState(false);
    const [cleaned, setCleaned] = useState(true);
    const [comment, setComment] = useState('');
    const shade = shadeOf(level);
    const status = shade ? OIL_STATUS[shade.status] : null;

    const save = () => {
        const entry = { level, status: shade?.status || null, oilChanged, cleaned, comment: comment.trim(), time: nowTime(), at: Date.now() };
        onSave(entry);
        onClose();
    };

    return (
        <Modal onClose={onClose} className="max-w-md">
            <div data-testid="fryer-modal">
                <div className="flex justify-between items-start mb-1">
                    <h3 className="text-xl font-bold text-gray-800 flex items-center gap-2"><Icon name="Droplet" className="w-6 h-6 text-amber-500" /> {task.name}</h3>
                    <button onClick={onClose} className="text-gray-400"><Icon name="X" /></button>
                </div>
                <p className="text-sm text-gray-500 mb-4">Contrôle du {frDate(date)}</p>

                <p className="font-bold text-gray-700 mb-1">1. Couleur de la bandelette</p>
                <p className="text-xs text-gray-500 mb-3">Tremper la bandelette, attendre, puis toucher la couleur la plus proche sur le flacon.</p>
                <div className="flex gap-2 justify-between mb-2" role="radiogroup" aria-label="Couleur de la bandelette">
                    {OIL_SHADES.map((s) => (
                        <button key={s.level} type="button" role="radio" aria-checked={level === s.level} aria-label={`Teinte ${s.level}`} data-testid={`shade-${s.level}`}
                            onClick={() => { setLevel(s.level); if (s.status !== 'change') setOilChanged(false); }}
                            className={`flex-1 h-14 rounded-lg transition-all ${level === s.level ? 'ring-4 ring-offset-2 ring-gray-800 scale-105' : 'opacity-90'}`}
                            style={{ background: s.color }} />
                    ))}
                </div>
                <div className="flex justify-between text-[11px] font-bold mb-4 px-1">
                    <span className="text-green-700">Bonne</span><span className="text-orange-600">À surveiller</span><span className="text-red-600">À changer</span>
                </div>

                {status && (
                    <div data-testid="fryer-verdict" className={`p-3 rounded-xl border-2 mb-4 flex items-center gap-3 ${status.bg} ${status.border}`}>
                        {shade.status === 'change' ? <Icon name="AlertTriangle" className={`w-7 h-7 ${status.text}`} /> : <Icon name="CheckCircle" className={`w-7 h-7 ${status.text}`} />}
                        <div>
                            <p className={`font-extrabold ${status.text}`}>{status.label}</p>
                            {shade.status === 'change' && <p className="text-xs text-red-700">L'huile est trop dégradée : la remplacer avant le service.</p>}
                            {shade.status === 'watch' && <p className="text-xs text-orange-700">Prévoir le changement, refaire un test au prochain service.</p>}
                        </div>
                    </div>
                )}

                <p className="font-bold text-gray-700 mb-2">2. Actions faites</p>
                <label className="flex items-center gap-3 p-3 rounded-xl border mb-2 cursor-pointer select-none">
                    <input type="checkbox" data-testid="fryer-oil-changed" className="w-6 h-6 accent-green-600" checked={oilChanged} onChange={(e) => setOilChanged(e.target.checked)} />
                    <span className="font-semibold">Huile changée</span>
                </label>
                <label className="flex items-center gap-3 p-3 rounded-xl border mb-3 cursor-pointer select-none">
                    <input type="checkbox" data-testid="fryer-cleaned" className="w-6 h-6 accent-green-600" checked={cleaned} onChange={(e) => setCleaned(e.target.checked)} />
                    <span className="font-semibold">Friteuse nettoyée</span>
                </label>
                <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows="2" placeholder="Remarque (facultatif)" className="w-full p-3 rounded-xl border border-gray-200 bg-gray-50 mb-4 outline-none focus:ring-2 focus:ring-green-500" />

                {existing.length > 0 && (
                    <div className="mb-4">
                        <p className="text-xs font-bold text-gray-500 uppercase mb-1">Déjà fait aujourd'hui</p>
                        {existing.map((e, i) => <OilEntryLine key={i} entry={e} />)}
                    </div>
                )}

                <button data-testid="fryer-save" disabled={!level && !oilChanged && !cleaned} onClick={save}
                    className="w-full py-4 rounded-xl font-bold text-white bg-green-600 hover:bg-green-700 disabled:opacity-40 active:scale-95">
                    Enregistrer le contrôle
                </button>
            </div>
        </Modal>
    );
};

export const OilEntryLine = ({ entry, date }) => {
    const st = entry.status ? OIL_STATUS[entry.status] : null;
    return (
        <div className="flex items-center gap-2 text-sm py-1">
            {entry.level ? <ShadeDot level={entry.level} /> : <span className="w-5" />}
            <span className="text-gray-500 font-mono">{date ? `${frDate(date, { day: '2-digit', month: '2-digit' })} ` : ''}{entry.time}</span>
            {st && <span className={`font-bold ${st.text}`}>{st.short}</span>}
            {entry.oilChanged && <span className="text-xs bg-amber-100 text-amber-800 px-2 rounded-full font-bold">Huile changée</span>}
            {entry.cleaned && <span className="text-xs bg-green-100 text-green-800 px-2 rounded-full font-bold">Nettoyée</span>}
            {entry.comment && <span className="text-xs text-gray-500 italic truncate">{entry.comment}</span>}
        </div>
    );
};

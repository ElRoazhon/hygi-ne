import React, { useEffect, useRef, useState } from 'react';
import { Icon } from './icons.jsx';
import { localPhotoUrl } from './photoQueue.js';

export const Card = ({ children, className = '', ...rest }) => (
    <div className={`bg-white rounded-xl shadow-sm border border-green-100 p-6 ${className}`} {...rest}>{children}</div>
);

export const Button = ({ children, onClick, variant = 'primary', className = '', type = 'button', disabled = false }) => {
    const style = `px-6 py-3 rounded-lg font-medium transition-all duration-200 flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50 ${variant === 'primary' ? 'bg-green-600 text-white hover:bg-green-700 shadow-md shadow-green-200' : variant === 'secondary' ? 'bg-white text-green-700 border-2 border-green-600 hover:bg-green-50' : variant === 'danger' ? 'bg-red-500 text-white hover:bg-red-600 shadow-md' : 'bg-transparent text-gray-600 hover:bg-gray-100'} ${className}`;
    return <button type={type} onClick={onClick} disabled={disabled} className={style}>{children}</button>;
};

export const Input = ({ label, ...props }) => (
    <div className="mb-4"><label className="block text-sm font-semibold text-gray-700 mb-1">{label}</label><input className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 outline-none" {...props} /></div>
);

export const AutocompleteInput = ({ label, value, onChange, options = [], placeholder, required = false, name }) => {
    const [suggestions, setSuggestions] = useState([]);
    const [show, setShow] = useState(false);
    const wrapperRef = useRef(null);
    useEffect(() => {
        const h = (e) => { if (wrapperRef.current && !wrapperRef.current.contains(e.target)) setShow(false); };
        document.addEventListener('mousedown', h);
        return () => document.removeEventListener('mousedown', h);
    }, []);
    const filter = (val) => [...new Set(options)].filter((o) => o && o.toLowerCase().includes(val.toLowerCase()) && o !== val).slice(0, 5);
    const handleChange = (e) => { const val = e.target.value; onChange(e); if (val.length > 0) { setSuggestions(filter(val)); setShow(true); } else setShow(false); };
    const handleSelect = (val) => { onChange({ target: { value: val } }); setShow(false); };
    const handleFocus = () => { if (value) { const f = filter(value); if (f.length) { setSuggestions(f); setShow(true); } } };
    return (
        <div className="mb-4 relative flex-1" ref={wrapperRef}>
            {label && <label className="block text-sm font-semibold text-gray-700 mb-1">{label}</label>}
            <input name={name} className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 outline-none" value={value} onChange={handleChange} onFocus={handleFocus} placeholder={placeholder} required={required} autoComplete="off" />
            {show && suggestions.length > 0 && (
                <ul className="absolute z-50 w-full bg-white border border-gray-200 rounded-lg shadow-xl mt-1 max-h-48 overflow-y-auto">
                    {suggestions.map((s, i) => (<li key={i} className="p-3 hover:bg-green-50 cursor-pointer border-b last:border-b-0 text-gray-700 font-medium" onClick={() => handleSelect(s)}>{s}</li>))}
                </ul>
            )}
        </div>
    );
};

// Photo d'une fiche : miniature si disponible, sinon photo en ligne, sinon copie
// encore sur le téléphone (en attente d'envoi).
export const usePhotoSrc = (item, preferThumb = true) => {
    const [local, setLocal] = useState(null);
    useEffect(() => {
        let url = null; let alive = true;
        if (!item.photo && item.photoPending && item.photoLocalId) {
            localPhotoUrl(item.photoLocalId).then((u) => { url = u; if (alive) setLocal(u); });
        }
        return () => { alive = false; if (url) URL.revokeObjectURL(url); };
    }, [item.photo, item.photoPending, item.photoLocalId]);
    if (preferThumb && item.thumb) return item.thumb;
    return item.photo || local || item.thumb || null;
};

export const ItemPhoto = ({ item, className, onOpen }) => {
    const src = usePhotoSrc(item, true);
    return (
        <div className="relative shrink-0">
            {src ? <img src={src} loading="lazy" decoding="async" alt={item.name || item.product || 'photo'} className={className} onClick={onOpen} />
                : <div className={`${className} flex items-center justify-center text-gray-300`}><Icon name="Camera" className="w-6 h-6" /></div>}
            {item.photoPending && (
                <span data-testid="pending-badge" className="absolute -top-1 -left-1 bg-orange-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full shadow flex items-center gap-1" title="Photo gardée sur le téléphone, envoi dès que le réseau revient">
                    <Icon name="CloudUpload" className="w-3 h-3" /> en attente
                </span>
            )}
        </div>
    );
};

// Plein écran avec zoom (pincer / boutons). Charge la photo en grande taille.
export const FullscreenPhoto = ({ item, onClose }) => {
    const src = usePhotoSrc(item, false);
    const [zoom, setZoom] = useState(1);
    const [pan, setPan] = useState({ x: 0, y: 0 });
    const touchStartDist = useRef(null); const startZoom = useRef(1); const panStart = useRef(null); const startPan = useRef({ x: 0, y: 0 });
    const onTouchStart = (e) => {
        if (e.touches.length === 2) { touchStartDist.current = Math.hypot(e.touches[0].pageX - e.touches[1].pageX, e.touches[0].pageY - e.touches[1].pageY); startZoom.current = zoom; }
        else if (e.touches.length === 1 && zoom > 1) { panStart.current = { x: e.touches[0].pageX, y: e.touches[0].pageY }; startPan.current = { ...pan }; }
    };
    const onTouchMove = (e) => {
        if (e.touches.length === 2 && touchStartDist.current) { const d = Math.hypot(e.touches[0].pageX - e.touches[1].pageX, e.touches[0].pageY - e.touches[1].pageY); setZoom(Math.min(Math.max(0.5, startZoom.current * (d / touchStartDist.current)), 5)); }
        else if (e.touches.length === 1 && panStart.current && zoom > 1) setPan({ x: startPan.current.x + (e.touches[0].pageX - panStart.current.x), y: startPan.current.y + (e.touches[0].pageY - panStart.current.y) });
    };
    const onTouchEnd = () => { touchStartDist.current = null; panStart.current = null; };
    return (
        <div className="fixed inset-0 z-[100] bg-black flex items-center justify-center overflow-hidden touch-none" onClick={onClose} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
            <div className="absolute bottom-10 z-50 flex gap-4" onClick={(e) => e.stopPropagation()}>
                <button className="p-4 bg-white/20 backdrop-blur rounded-full text-white border border-white/30 active:scale-95" onClick={() => setZoom((z) => Math.max(0.5, z - 0.5))}><Icon name="ZoomOut" /></button>
                <div className="px-4 py-2 bg-black/50 backdrop-blur rounded-full text-white font-mono flex items-center">{Math.round(zoom * 100)}%</div>
                <button className="p-4 bg-white/20 backdrop-blur rounded-full text-white border border-white/30 active:scale-95" onClick={() => setZoom((z) => Math.min(5, z + 0.5))}><Icon name="ZoomIn" /></button>
            </div>
            <button className="absolute top-4 right-4 p-3 bg-black/40 backdrop-blur rounded-full text-white border border-white/20 z-50" onClick={onClose}><Icon name="X" /></button>
            {src ? <img src={src} alt="" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transition: (touchStartDist.current || panStart.current) ? 'none' : 'transform 0.2s ease-out' }} className="max-h-screen max-w-full object-contain" onClick={(e) => e.stopPropagation()} />
                : <p className="text-white">Photo indisponible hors connexion</p>}
        </div>
    );
};

export const DateNav = ({ date, onChange, onShift, className = '' }) => (
    <div className={`flex items-center gap-2 ${className}`}>
        <button aria-label="Jour précédent" onClick={() => onShift(-1)}><Icon name="ChevronLeft" className="w-6 h-6" /></button>
        <div className="flex items-center gap-2 bg-gray-50 px-3 py-2 rounded-lg border border-gray-200">
            <Icon name="Calendar" className="w-5 h-5 text-green-600" />
            <input type="date" data-testid="date-input" value={date} onChange={(e) => e.target.value && onChange(e.target.value)} className="bg-transparent font-bold text-gray-700 outline-none w-32" />
        </div>
        <button aria-label="Jour suivant" onClick={() => onShift(1)}><Icon name="ChevronRight" className="w-6 h-6" /></button>
    </div>
);

export const Modal = ({ children, onClose, className = 'max-w-sm' }) => (
    <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
        <div className={`bg-white p-6 rounded-2xl w-full shadow-2xl max-h-[90vh] overflow-y-auto ${className}`} onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
);

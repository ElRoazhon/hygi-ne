import React, { useEffect, useRef, useState } from 'react';
import { Icon } from './icons.jsx';

// Caméra intégrée, cadrage 3/4, flash si disponible. Renvoie un Blob JPEG via onConfirm.
export const CameraOverlay = ({ onConfirm, onClose }) => {
    const videoRef = useRef(null);
    const canvasRef = useRef(null);
    const streamRef = useRef(null);
    const [hasFlash, setHasFlash] = useState(false);
    const [flashOn, setFlashOn] = useState(false);
    const [temp, setTemp] = useState(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 3000 }, height: { ideal: 4000 }, aspectRatio: { ideal: 0.75 } } });
                if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
                streamRef.current = stream;
                const track = stream.getVideoTracks()[0];
                const caps = track.getCapabilities ? track.getCapabilities() : {};
                setHasFlash(!!caps.torch);
                if (videoRef.current) videoRef.current.srcObject = stream;
            } catch (e) {
                console.error(e);
                alert("Impossible d'accéder à la caméra. Vérifiez les permissions.");
                onClose();
            }
        })();
        return () => { cancelled = true; streamRef.current?.getTracks().forEach((t) => t.stop()); };
    }, []);

    const toggleFlash = async () => {
        const track = streamRef.current?.getVideoTracks()[0];
        if (!track) return;
        try { await track.applyConstraints({ advanced: [{ torch: !flashOn }] }); setFlashOn(!flashOn); } catch (e) { console.error('Erreur flash', e); }
    };

    const capture = () => {
        const v = videoRef.current; const c = canvasRef.current;
        if (!v || !c || !v.videoWidth) return;
        const target = 3 / 4; const sw = v.videoWidth; const sh = v.videoHeight;
        let dw, dh, sx, sy;
        if (sw / sh > target) { dh = sh; dw = sh * target; sx = (sw - dw) / 2; sy = 0; } else { dw = sw; dh = sw / target; sx = 0; sy = (sh - dh) / 2; }
        c.width = dw; c.height = dh;
        c.getContext('2d').drawImage(v, sx, sy, dw, dh, 0, 0, dw, dh);
        c.toBlob((blob) => setTemp({ preview: c.toDataURL('image/jpeg', 0.7), blob }), 'image/jpeg', 0.95);
    };

    return (
        <div className="fixed inset-0 z-[100] bg-black flex flex-col justify-between">
            <div className="bg-black p-4 flex justify-between items-center shrink-0 h-20 z-20">
                <span className="text-white font-bold text-lg tracking-wide">Scanner</span>
                <div className="flex gap-4">
                    {hasFlash && (
                        <button onClick={toggleFlash} className={`p-3 rounded-full border ${flashOn ? 'bg-yellow-400 text-black border-yellow-400' : 'bg-gray-800 text-white border-gray-700'}`}>
                            <Icon name={flashOn ? 'Zap' : 'ZapOff'} className="w-6 h-6" />
                        </button>
                    )}
                    <button onClick={onClose} className="p-3 bg-gray-800 rounded-full text-white border border-gray-700"><Icon name="X" className="w-6 h-6" /></button>
                </div>
            </div>
            <div className="relative w-full max-w-lg mx-auto aspect-[3/4] bg-black overflow-hidden z-10">
                <video ref={videoRef} autoPlay playsInline muted className={`w-full h-full object-cover ${temp ? 'hidden' : ''}`} />
                {temp && <img src={temp.preview} alt="" className="w-full h-full object-cover" />}
                {!temp && (
                    <div className="absolute inset-0 pointer-events-none opacity-50">
                        <div className="absolute top-4 left-4 w-8 h-8 border-t-2 border-l-2 border-white rounded-tl-lg" />
                        <div className="absolute top-4 right-4 w-8 h-8 border-t-2 border-r-2 border-white rounded-tr-lg" />
                        <div className="absolute bottom-4 left-4 w-8 h-8 border-b-2 border-l-2 border-white rounded-bl-lg" />
                        <div className="absolute bottom-4 right-4 w-8 h-8 border-b-2 border-r-2 border-white rounded-br-lg" />
                    </div>
                )}
            </div>
            <div className="bg-black p-6 flex flex-col justify-center items-center shrink-0 min-h-[140px] z-20">
                {!temp ? (
                    <button onClick={capture} aria-label="Prendre la photo" className="w-20 h-20 bg-white rounded-full border-4 border-gray-300 active:scale-90 transition-transform flex items-center justify-center ring-4 ring-gray-600">
                        <div className="w-16 h-16 bg-white rounded-full border-2 border-gray-400" />
                    </button>
                ) : (
                    <div className="flex gap-6 w-full max-w-xs">
                        <button onClick={() => setTemp(null)} className="flex-1 py-4 bg-gray-800 text-white rounded-2xl font-bold flex items-center justify-center gap-2 border border-gray-700 active:scale-95"><Icon name="RotateCcw" className="w-5 h-5" /> Refaire</button>
                        <button onClick={() => { onConfirm(temp.blob, temp.preview); onClose(); }} className="flex-1 py-4 bg-green-600 text-white rounded-2xl font-bold flex items-center justify-center gap-2 border border-green-500 active:scale-95"><Icon name="CheckCircle" className="w-5 h-5" /> Valider</button>
                    </div>
                )}
            </div>
            <canvas ref={canvasRef} className="hidden" />
        </div>
    );
};

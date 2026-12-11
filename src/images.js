// Outils photo : réduction (garde la lisibilité des étiquettes) et miniature pour les listes.
const loadImage = (blob) => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = (e) => { URL.revokeObjectURL(url); reject(e); };
    img.src = url;
});

const drawScaled = (img, maxSide) => {
    let { width, height } = img;
    const scale = Math.min(1, maxSide / Math.max(width, height));
    width = Math.round(width * scale); height = Math.round(height * scale);
    const c = document.createElement('canvas');
    c.width = width; c.height = height;
    c.getContext('2d').drawImage(img, 0, 0, width, height);
    return c;
};

// Photo « preuve » : 2400 px max, qualité 0,88 (numéros de lot lisibles, ~0,5-1 Mo).
export const preparePhoto = async (blob) => {
    try {
        const img = await loadImage(blob);
        const c = drawScaled(img, 2400);
        const out = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.88));
        const thumb = drawScaled(img, 240).toDataURL('image/jpeg', 0.6);
        return { blob: out || blob, thumb };
    } catch (e) {
        console.warn('Réduction photo impossible, envoi tel quel', e);
        return { blob, thumb: null };
    }
};

export const blobToDataUrl = (blob) => new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => resolve(null);
    r.readAsDataURL(blob);
});

export const downloadBlob = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
};

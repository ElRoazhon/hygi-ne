// Dates en heure LOCALE (France). L'ancienne version utilisait l'heure UTC :
// une saisie faite entre minuit et 1 h (2 h l'été) tombait sur la veille.
const pad = (n) => String(n).padStart(2, '0');

export const toDateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayStr = () => toDateStr(new Date());
export const monthStr = () => todayStr().slice(0, 7);

export const parseDateStr = (s) => {
    const [y, m, d] = (s || '').split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
};

export const addDays = (s, n) => {
    const d = parseDateStr(s);
    d.setDate(d.getDate() + n);
    return toDateStr(d);
};

// Nombre de jours entre deux dates 'AAAA-MM-JJ' (b - a), sans souci d'heure d'été.
export const daysBetween = (a, b) => Math.round((Date.UTC(...ymd(b)) - Date.UTC(...ymd(a))) / 86400000);
const ymd = (s) => { const [y, m, d] = s.split('-').map(Number); return [y, m - 1, d]; };

export const frDate = (s, opts) => parseDateStr(s).toLocaleDateString('fr-FR', opts);
export const nowTime = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

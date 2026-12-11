// Nuancier des bandelettes « Cuirassé Oil Quality Test Strips » (vendues chez Metro).
// 7 teintes relevées sur la photo du flacon, de la plus fraîche (haut) à la plus usée (bas).
// Les chiffres imprimés sur la photo ne sont pas lisibles : on se base sur la position de la teinte.
export const OIL_SHADES = [
    { level: 1, color: '#0b9e9b', status: 'ok' },
    { level: 2, color: '#0d9e96', status: 'ok' },
    { level: 3, color: '#3da165', status: 'watch' },
    { level: 4, color: '#4da45d', status: 'watch' },
    { level: 5, color: '#95b541', status: 'change' },
    { level: 6, color: '#9cb740', status: 'change' },
    { level: 7, color: '#db6413', status: 'change' },
];

export const OIL_STATUS = {
    ok: { label: 'Huile bonne', short: 'Bonne', text: 'text-green-700', bg: 'bg-green-50', border: 'border-green-500' },
    watch: { label: 'À surveiller', short: 'À surveiller', text: 'text-orange-600', bg: 'bg-orange-50', border: 'border-orange-400' },
    change: { label: "Changer l'huile", short: 'À changer', text: 'text-red-600', bg: 'bg-red-50', border: 'border-red-500' },
};

export const shadeOf = (level) => OIL_SHADES.find((s) => s.level === level) || null;

// Une tâche du plan de nettoyage est une friteuse si on l'a marquée ainsi, ou si son nom le dit.
export const isFryerTask = (task) => task.kind === 'friteuse' || (task.kind !== 'normal' && /friteuse|friture/i.test(task.name || ''));

// Contrôles huile d'une tâche pour un jour (clé dédiée dans le journal de nettoyage du jour).
export const oilKey = (taskId) => `huile_${taskId}`;

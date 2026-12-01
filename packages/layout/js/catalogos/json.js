/** Busca um JSON relativo a `base` (os itens oficiais do aplicativo); falha com o status HTTP */
export const getJson = (base) => async (p) => { const r = await fetch(base + p); if (!r.ok) throw new Error(`${base}${p}: HTTP ${r.status}`); return r.json(); };

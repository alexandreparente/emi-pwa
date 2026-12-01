/**
 * Modelos de escala gráfica, lidos de itens/escalas/escalas.json. Cada modelo descreve só o desenho da unidade:
 * { id, nome, quadros: [A, B] (preenchimentos que se alternam) | tipo: "degrau", linhaBase, marcas, rotulos }.
 * O desenho completo fica em js/nucleo/render/escala-svg.js (scaleBarSvg).
 */
export const ESCALAS = [];
export let DEFAULT_ESCALA_ID = 'alternada';

const CATALOG_URL = new URL('../../itens/escalas/escalas.json', import.meta.url);

const PREENCHIMENTOS = ['preto', 'branco', 'cinza', 'nenhum'];
const preenchimentoOk = (f) => PREENCHIMENTOS.includes(f) || /^#[0-9a-f]{6}$/i.test(f);
const quadroOk = (q) => (Array.isArray(q) ? q.length >= 1 && q.length <= 3 && q.every(preenchimentoOk) : preenchimentoOk(q));
const ROTULOS = ['todos-cima', 'todos-baixo', 'extremos-cima', 'extremos-baixo'];

/** Valida o escalas.json. Entradas inválidas são ignoradas e descritas em `ignored`. */
export function parseEscalaList(cfg) {
    const list = Array.isArray(cfg && cfg.escalas) ? cfg.escalas : [];
    const escalas = [], ignored = [];
    list.forEach((e, i) => {
        const label = 'Escala gráfica ' + (e && e.id ? e.id : '#' + (i + 1));
        const degrau = e && e.tipo === 'degrau';
        let erro = '';
        if (!e || typeof e.id !== 'string' || !/^[\w-]+$/.test(e.id)) erro = '"id" inválido';
        else if (escalas.some(x => x.id === e.id)) erro = '"id" repetido';
        else if (e.tipo !== undefined && !degrau) erro = '"tipo" desconhecido';
        else if (!degrau && !(Array.isArray(e.quadros) && e.quadros.length === 2 && e.quadros.every(quadroOk))) erro = '"quadros" deve ter 2 preenchimentos (preto, branco, cinza, nenhum ou #rrggbb) ou listas de faixas';
        else if (e.marcas !== undefined && !['nenhuma', 'cima', 'baixo'].includes(e.marcas)) erro = '"marcas" inválido';
        else if (e.rotulos !== undefined && !ROTULOS.includes(e.rotulos)) erro = '"rotulos" inválido';
        if (erro) { ignored.push(label + ' ignorada: ' + erro + '.'); return; }
        escalas.push({ id: e.id, name: String(e.nome || e.id), tipo: e.tipo, quadros: e.quadros, linhaBase: !!e.linhaBase, marcas: e.marcas || 'nenhuma', rotulos: e.rotulos || 'todos-cima' });
    });
    const defaultId = cfg && escalas.some(e => e.id === cfg.padrao) ? cfg.padrao : (escalas[0] ? escalas[0].id : 'alternada');
    return { escalas, defaultId, ignored };
}

export async function loadEscalaCatalog(notify = () => {}) {
    let cfg;
    try {
        const resp = await fetch(CATALOG_URL);
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        cfg = await resp.json();
    } catch (err) { notify('Não foi possível carregar os modelos de escala gráfica (' + err.message + ').'); return; }
    const { escalas, defaultId, ignored } = parseEscalaList(cfg);
    ESCALAS.splice(0, ESCALAS.length, ...escalas);
    DEFAULT_ESCALA_ID = defaultId;
    ignored.forEach(notify);
}

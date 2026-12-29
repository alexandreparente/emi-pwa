/**
 * Ordem das camadas do layout: uma lista só (st.ordem, de cima para baixo) com as camadas dos arquivos e as camadas
 * FIXAS, que a extensão gera em todo layout: Centróide, Vértices e a divisão municipal do IBGE. A lista vale para
 * o mapa (a primeira fica por cima) e para a legenda (a primeira é a primeira linha). Puro, sem DOM.
 *
 * O nome, a cor e o traço de cada camada fixa são editáveis (estilo-fixas.js); a exclusão não.
 *
 * Ids: o de cada camada de arquivo (novoIdArquivo) e, nas fixas, '@centroide', '@vertices' e '@municipios'.
 */

import { simboloSvg } from '#nucleo/vector/estilo-camada.js';
import { estiloFixaDe, tipoFixa } from './estilo-fixas.js';

export const FIXAS = [
    { id: '@centroide', nome: 'Centróide', info: 'Ponto da camada principal, pela função de Configurações > Cálculos (só em polígonos)' },
    { id: '@vertices', nome: 'Vértices', info: 'Vértices numerados das camadas com tabela de vértices' },
    { id: '@municipios', nome: 'Limites municipais', info: 'Malha municipal do IBGE' }
];
const IDS_FIXAS = FIXAS.map(f => f.id);

export const ehFixa = (id) => IDS_FIXAS.includes(id);
export const fixaDe = (id) => FIXAS.find(f => f.id === id) || null;

/**
 * Ajusta a ordem às camadas que existem: tira ids que sumiram, acrescenta as fixas que faltam (Centróide e Vértices
 * no topo, a malha municipal no fim) e as camadas novas (depois da última camada de arquivo, ou antes da malha).
 */
export function reconciliar(ordem, arquivos) {
    const ids = new Set((arquivos || []).map(a => a.id));
    const out = [];
    (Array.isArray(ordem) ? ordem : []).forEach(id => { if ((ids.has(id) || ehFixa(id)) && !out.includes(id)) out.push(id); });
    const topo = ['@centroide', '@vertices'].filter(id => !out.includes(id));
    out.unshift(...topo);
    if (!out.includes('@municipios')) out.push('@municipios');
    (arquivos || []).forEach(a => {
        if (out.includes(a.id)) return;
        let ultimo = -1;
        out.forEach((id, i) => { if (!ehFixa(id)) ultimo = i; });
        out.splice(ultimo >= 0 ? ultimo + 1 : (out.includes('@municipios') ? out.indexOf('@municipios') : out.length), 0, a.id);
    });
    return out;
}

/** As camadas de arquivo na ordem da lista unificada (a ordem relativa entre elas é a de sobreposição) */
export function ordenarArquivos(ordem, arquivos) {
    const pos = new Map(ordem.map((id, i) => [id, i]));
    return [...arquivos].sort((a, b) => (pos.get(a.id) ?? 1e9) - (pos.get(b.id) ?? 1e9));
}

/** Símbolo (SVG) de uma camada fixa, na legenda do layout (mm) ou na tabela do card (px): o mesmo das camadas de arquivo (polígono = retângulo) */
export function simboloFixo(id, { largura = '8mm', altura = '4mm', estilos = null } = {}) {
    return simboloSvg(estiloFixaDe(estilos, id), tipoFixa(id), { largura, altura });
}

/** Polígonos da divisão municipal para desenhar (anéis em UTM), ou null se a camada está oculta, ainda não foi lida ou é de outra zona */
export function municipiosDoMapa(st, doc) {
    const m = st && st.malhaMapa;
    if (!st || st.municipiosVisivel === false || !m || !doc || m.zone !== doc.zone || m.south !== doc.south || !m.aneis.length) return null;
    return m.aneis;
}

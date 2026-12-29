import { medidorDe } from '#nucleo/geo/medicao.js';
import { formatNumberPt } from '#nucleo/geo/coordenadas-formato.js';
import { textoArea, textoCoordenada, textoDistancia } from '#nucleo/geo/textos.js';
import { MEDIDAS_PADRAO } from '../medidas-opcoes.js';

/**
 * Itens da lista Dados que são calculados a partir dos dados vetoriais (card 7):
 *   { auto: 'centroide', rotulo, bloco }            centroide da área do layout
 *   { auto: 'municipio', rotulo, bloco }            município do centroide (malha do IBGE)
 *   { auto: 'area', arqId, rotulo, bloco }          medida da camada do card 1: área dos polígonos, comprimento das linhas ou quantidade de pontos
 * O rótulo da área é o nome da camada (editor da camada, card 1); `rotulo` só vale
 * quando a camada não tem nome. O cálculo é o de Configurações > Cálculos e o texto, o de Configurações > Unidades (st.medidas),
 * os mesmos do EMIMap (#nucleo/geo/medicao.js e textos.js). O valor é recalculado a cada desenho, nunca guardado.
 */

/** Última medida de cada lista de feições (que não muda depois de lida) e o medidor que a fez: não se recalcula a cada desenho */
const cache = new WeakMap();
function medir(feicoes, medidor, calcular) {
    const c = cache.get(feicoes);
    if (c && c.medidor === medidor) return c.valor;
    const valor = calcular();
    cache.set(feicoes, { medidor, valor });
    return valor;
}

/**
 * O que se mede numa camada: a área (m²) se ela tem polígonos (soma das áreas de cada feição, sem dissolver); senão o
 * comprimento (m) das linhas; senão a quantidade de pontos. `medicao`: o método (sem ele, o padrão).
 * @returns {{tipo: 'poligono'|'linha'|'ponto', valor: number}}
 */
export function medidaDaCamada(arquivo, medicao) {
    const fs = arquivo.features || [], medidor = medidorDe(medicao);
    if (fs.some(f => f.kind === 'poly')) return { tipo: 'poligono', valor: medir(fs, medidor, () => medidor.area(fs)) };
    const linhas = fs.filter(f => f.kind === 'line');
    if (linhas.length) return { tipo: 'linha', valor: medir(fs, medidor, () => linhas.reduce((s, f) => s + medidor.comprimento(f.coords), 0)) };
    return { tipo: 'ponto', valor: fs.filter(f => f.kind === 'point').length };
}

/** Texto da medida, nas unidades dadas (sem elas, as do padrão): "488,57 ha", "12,40 km" (ou "850,00 m") e "5 pontos" */
export function textoMedida(m, u = MEDIDAS_PADRAO) {
    if (m.tipo === 'poligono') return textoArea(m.valor, u.area, false, u.casas.area);
    if (m.tipo === 'linha') return textoDistancia(m.valor, u.comprimento, u.casas.comprimento);
    return formatNumberPt(m.valor, 0) + (m.valor === 1 ? ' ponto' : ' pontos');
}

/** Rótulo e valor de um item da lista, ou null se ainda não há como calcular (sem arquivo ou sem dados vetoriais) */
export function resolverDado(d, { st, doc }) {
    const u = st.medidas || MEDIDAS_PADRAO;
    if (d.auto === 'centroide') {
        if (doc && !doc.temCentroide) return null;   // linhas e pontos não têm centroide
        if (!doc) return { rotulo: d.rotulo || 'Centroide', valor: '' };
        return { rotulo: d.rotulo || 'Centroide', valor: textoCoordenada(doc.centroide.lat, doc.centroide.lon, u.coordenadas, u.casas[u.coordenadas]) };
    }
    if (d.auto === 'municipio') return { rotulo: d.rotulo || 'Município', valor: (st.municipio && st.municipio.valor) || '' };
    if (d.auto === 'area') {
        const a = (st.arquivos || []).find(x => x.id === d.arqId);
        if (!a) return null;
        return { rotulo: a.nome || d.rotulo || 'Área', valor: textoMedida(medidaDaCamada(a, u.medicao), u) };
    }
    return { rotulo: d.rotulo, valor: d.valor };
}

import { areaM2 } from '#nucleo/geo/geometria.js';
import { formatDms, formatNumberPt } from '#nucleo/geo/coordenadas-formato.js';

/**
 * Itens da lista Dados que são calculados a partir dos dados vetoriais (card 7):
 *   { auto: 'centroide', rotulo, bloco }            centroide da área do layout
 *   { auto: 'municipio', rotulo, bloco }            município do centroide (malha do IBGE)
 *   { auto: 'area', arqId, rotulo, bloco }          medida da camada do card 1: área (ha) dos polígonos, comprimento das linhas ou quantidade de pontos
 * O rótulo da área é o nome da camada (editor da camada, card 1); `rotulo` só vale
 * quando a camada não tem nome. O valor é recalculado a cada desenho, nunca guardado.
 */

const RAIO_TERRA = 6371008.8;
/** Comprimento (m) de uma linha [[lat, lon], ...] pela fórmula de haversine */
export function comprimentoM(coords) {
    const r = Math.PI / 180;
    let s = 0;
    for (let i = 1; i < coords.length; i++) {
        const [a, b] = [coords[i - 1], coords[i]], dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
        const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2;
        s += 2 * RAIO_TERRA * Math.asin(Math.min(1, Math.sqrt(h)));
    }
    return s;
}

/**
 * O que se mede numa camada: a área (ha) se ela tem polígonos; senão o comprimento (m) das linhas; senão a quantidade de pontos.
 * @returns {{tipo: 'poligono'|'linha'|'ponto', valor: number}}
 */
export function medidaDaCamada(arquivo) {
    const fs = arquivo.features || [];
    if (fs.some(f => f.kind === 'poly')) return { tipo: 'poligono', valor: hectaresDoArquivo(arquivo) };
    const linhas = fs.filter(f => f.kind === 'line');
    if (linhas.length) return { tipo: 'linha', valor: linhas.reduce((s, f) => s + comprimentoM(f.coords), 0) };
    return { tipo: 'ponto', valor: fs.filter(f => f.kind === 'point').length };
}

/** Texto da medida: "488,57 hectares", "12,40 km" (ou "850,00 m") e "5 pontos" */
export function textoMedida(m) {
    if (m.tipo === 'poligono') return formatNumberPt(m.valor, 2) + ' hectares';
    if (m.tipo === 'linha') return m.valor >= 1000 ? formatNumberPt(m.valor / 1000, 2) + ' km' : formatNumberPt(m.valor, 2) + ' m';
    return formatNumberPt(m.valor, 0) + (m.valor === 1 ? ' ponto' : ' pontos');
}

/** Hectares de todos os polígonos de uma camada: soma das áreas de cada feição, sem dissolver (geo/geometria.js) */
export function hectaresDoArquivo(arquivo) {
    return areaM2(arquivo.features || []) / 10000;
}

/** Rótulo e valor de um item da lista, ou null se ainda não há como calcular (sem arquivo ou sem dados vetoriais) */
export function resolverDado(d, { st, doc }) {
    if (d.auto === 'centroide') {
        if (doc && !doc.temCentroide) return null;   // linhas e pontos não têm centroide
        if (!doc) return { rotulo: d.rotulo || 'Centroide', valor: '' };
        const o = { dec: 2, sep: ',', min: '′', seg: '″' };
        return { rotulo: d.rotulo || 'Centroide', valor: formatDms(doc.centroide.lat, 'lat', o) + ', ' + formatDms(doc.centroide.lon, 'lon', o) };
    }
    if (d.auto === 'municipio') return { rotulo: d.rotulo || 'Município', valor: (st.municipio && st.municipio.valor) || '' };
    if (d.auto === 'area') {
        const a = (st.arquivos || []).find(x => x.id === d.arqId);
        if (!a) return null;
        return { rotulo: a.nome || d.rotulo || 'Área', valor: textoMedida(medidaDaCamada(a)) };
    }
    return { rotulo: d.rotulo, valor: d.valor };
}

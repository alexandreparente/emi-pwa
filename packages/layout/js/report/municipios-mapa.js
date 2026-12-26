import { fromUtm, toUtm } from '#nucleo/geo/utm.js';
import { malhaDaExtensao } from './malha-ibge.js';
import { state } from '../nucleo/aplicativo-estado.js';

/**
 * Camada fixa "Divisão municipal (IBGE)": as divisas dos municípios que cabem nos mapas do layout, já em UTM
 * (state.malhaMapa = { chave, zone, south, aneis }), para o desenho do mapa (nucleo/render/map-svg.js) e a legenda.
 * Os vértices muito próximos (menos de 0,15 mm no papel, na maior escala dos mapas) são descartados.
 */
export async function atualizarMunicipiosMapa(agendar) {
    const doc = state.doc;
    if (!doc || state.municipiosVisivel === false) return;
    const quadros = [doc.quadro, ...doc.molduras.map(m => m.quadro)].filter(Boolean);
    const x0 = Math.min(...quadros.map(q => q.x0)), x1 = Math.max(...quadros.map(q => q.x1)), y0 = Math.min(...quadros.map(q => q.y0)), y1 = Math.max(...quadros.map(q => q.y1));
    const mx = (x1 - x0) * .05, my = (y1 - y0) * .05;
    const maiorDen = Math.max(doc.escala, ...doc.molduras.map(m => m.escala || 0));
    const chave = [doc.zone, doc.south, ...[x0, y0, x1, y1].map(Math.round), Math.round(maiorDen)].join(',');
    if (state.malhaMapa && state.malhaMapa.chave === chave) return;
    const pedido = chave;
    state.malhaMapaPedida = pedido;
    try {
        const cantos = [[x0 - mx, y0 - my], [x1 + mx, y0 - my], [x1 + mx, y1 + my], [x0 - mx, y1 + my]].map(([e, n]) => fromUtm(e, n, doc.zone, doc.south));
        const lon0 = Math.min(...cantos.map(c => c.lon)), lon1 = Math.max(...cantos.map(c => c.lon)), lat0 = Math.min(...cantos.map(c => c.lat)), lat1 = Math.max(...cantos.map(c => c.lat));
        const malha = await malhaDaExtensao([lon0, lat0, lon1, lat1]);
        if (state.malhaMapaPedida !== pedido) return;   // outro pedido mais novo
        const tol = 0.15 * maiorDen / 1000;   // metros
        const aneis = [];
        malha.municipios.forEach(m => {
            if (m.bb[2] < lon0 || m.bb[0] > lon1 || m.bb[3] < lat0 || m.bb[1] > lat1) return;
            m.polis.forEach(poli => aneis.push(poli.map(anel => {
                const out = []; let ue = null, un = null;
                anel.forEach(([lon, lat], i) => {
                    const u = toUtm(lat, lon, doc.zone);
                    if (ue !== null && i < anel.length - 1 && Math.hypot(u.e - ue, u.n - un) < tol) return;
                    out.push([u.e, u.n]); ue = u.e; un = u.n;
                });
                return out;
            })));
        });
        state.malhaMapa = { chave, zone: doc.zone, south: doc.south, aneis };
    } catch (e) {
        state.malhaMapa = { chave, zone: doc.zone, south: doc.south, aneis: [], erro: e.message };
    }
    agendar();
}

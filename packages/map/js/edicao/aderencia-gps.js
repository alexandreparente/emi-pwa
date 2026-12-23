import { leituraParaAderir } from '../nucleo/gps/leituras.js';
import { arredondarGeometria } from '../nucleo/edicao/arredondar.js';
import { bus, state } from '../nucleo/aplicativo-estado.js';

/**
 * Aderência do desenho à posição do GPS (Configurações > Desenho, preferencias.desenho.aderenciaGps; desligada por padrão),
 * pelo toCustom da aderência do Terra Draw: o ponto traçado, ou o vértice arrastado, a até `alcance` px da marca da posição
 * cai na coordenada da leitura. Só com o GPS ligado e com a última leitura boa e recente (nucleo/gps/leituras.js): ao
 * desligar o GPS ou perder o sinal, nada atrai. Entre a marca e um vértice ou uma borda a que o desenho também adere, vale
 * o mais próximo do toque.
 * Recebe: { alcance: px, feicoes: () => as feições do desenho, sem as guias }.
 * Devolve: criar(mesmoModo) → toCustom; com mesmoModo, só concorrem as feições do tipo da atual (como ao arrastar vértice).
 */
export function aderenciaGps({ alcance, feicoes }) {
    let leitura = null;
    // a idade conta da chegada: a hora da leitura é a do GPS, e o relógio do aparelho pode estar errado (sem rede, em campo)
    bus.on('gps', (l) => { leitura = { ...l, t: Date.now() }; });
    bus.on('gps-desligado', () => { leitura = null; });

    return (mesmoModo = false) => (ev, ctx) => {
        if (!state.preferencias.desenho.aderenciaGps || !leituraParaAderir(leitura)) return undefined;
        const ate = ([lon, lat]) => { const p = ctx.project(lon, lat); return Math.hypot(p.x - ev.containerX, p.y - ev.containerY); };
        const { coordinates } = arredondarGeometria({ type: 'Point', coordinates: [leitura.lon, leitura.lat] });
        const d = ate(coordinates);
        if (d > alcance) return undefined;
        return state.preferencias.desenho.aderencia && maisPerto(ev, ctx, d, mesmoModo) ? undefined : coordinates;
    };

    /** Há vértice ou borda, das outras feições ou já traçado na atual, a menos de `d` px do toque? */
    function maisPerto(ev, ctx, d, mesmoModo) {
        const px = ([lon, lat]) => { const p = ctx.project(lon, lat); return { x: p.x - ev.containerX, y: p.y - ev.containerY }; };
        const perto = (coords, bordas) => {
            const ps = coords.map(px);
            return ps.some((p, i) => Math.hypot(p.x, p.y) < d || (bordas && i > 0 && ateSegmento(ps[i - 1], p) < d));
        };
        const todas = feicoes(), atual = todas.find(f => f.id === ctx.currentId);
        const linha = (g) => (g.type === 'Point' ? [g.coordinates] : g.type === 'LineString' ? g.coordinates : g.coordinates[0]);
        if (!mesmoModo && atual && atual.geometry.type !== 'Point' && perto(linha(atual.geometry).slice(0, ctx.currentCoordinate), false)) return true;
        return todas.some(f => f !== atual && (!mesmoModo || (atual && f.properties.mode === atual.properties.mode)) && perto(linha(f.geometry), true));
    }
}

/** Distância da origem ao segmento ab */
function ateSegmento(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / l2)) : 0;
    return Math.hypot(a.x + t * dx, a.y + t * dy);
}

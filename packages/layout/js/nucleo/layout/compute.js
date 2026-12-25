import { toUtm, utmZone } from '#nucleo/geo/utm.js';
import { comprimentoM } from '#nucleo/geo/geodesia.js';
import { areaM2 as areaDasFeicoes, pontoSuperficie } from '#nucleo/geo/geometria.js';
import { bboxOf, bboxCenter } from '../geo/polygon.js';
import { mapaPrincipal } from './model.js';
import { chooseScale, frameBox, intervaloGrade } from '../geo/scale.js';
import { fromUtm } from '#nucleo/geo/utm.js';
import { molduras as molduraDe_ } from './blocos-geom.js';
import { medidaDaCamada } from '../util/dados-auto.js';
import { estiloDe, idxEstilo } from '../camadas/estilo.js';
import { tiposDeFeicoes, tipoDe } from '#nucleo/vector/estilo-camada.js';
import { reconciliar } from '../camadas/camadas-ordem.js';

const MIN_VAO_PONTOS = 1000;   // m

export const TODOS_OS_MAPAS = '*';
/** O enquadramento automático `a` é o mesmo que `b` (zona, hemisfério e centro, com folga de 1 m)? */
export const mesmaBase = (a, b) => a.zona === b.zona && a.sul === b.sul && a.centro.every((v, i) => Math.abs(v - b.centro[i]) < 1);

/**
 * Centro (UTM) de um mapa: o escolhido ao mover o mapa (ui/ajuste-mapa.js) ou o automático. O escolhido vale enquanto o
 * automático for o mesmo de quando se moveu o mapa: com outra camada principal, em outro lugar, volta o automático.
 * O centro de TODOS_OS_MAPAS (mapas movidos juntos) vale para os mapas sem centro próprio, também os de outro modelo.
 * @param {Object<string, {centro:number[], base:{zona:number, sul:boolean, centro:number[]}}>} enquadramentos por id do bloco Mapa
 * @param {{zona:number, sul:boolean, centro:number[]}} base enquadramento automático atual
 */
export function centroDoMapa(enquadramentos, id, base) {
    const a = enquadramentos && (enquadramentos[id] || enquadramentos[TODOS_OS_MAPAS]);
    return a && mesmaBase(a.base, base) ? a.centro : base.centro;
}

/** Enquadramentos de um arquivo de definições: só os bem formados */
export function limparEnquadramentos(j) {
    const par = (v) => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite);
    const ok = (a) => a && par(a.centro) && a.base && Number.isInteger(a.base.zona) && par(a.base.centro);
    return Object.fromEntries(Object.entries(j && typeof j === 'object' && !Array.isArray(j) ? j : {}).filter(([, a]) => ok(a))
        .map(([id, a]) => [id, { centro: a.centro, base: { zona: a.base.zona, sul: !!a.base.sul, centro: a.base.centro } }]));
}

/**
 * Cálculo do documento a partir das camadas e do modelo (puro, sem DOM).
 * A camada marcada como principal (por padrão a primeira inserida; a ordem da lista só define a sobreposição) dá a zona UTM, o enquadramento,
 * a escala e o centroide. Ela pode ser de polígonos, de linhas ou de pontos (nessa ordem de preferência): o mapa enquadra todas as feições dela
 * e `doc.medida` traz a área, o comprimento ou a quantidade de pontos.
 * As camadas com `tabelaVertices` são numeradas no mapa e entram na tabela: vértices dos polígonos, ponto inicial de cada linha ou coordenada de cada ponto.
 * @param {object} p
 * @param {{id:string,nome:string,features:object[],tabelaVertices?:boolean,padrao?:string,ponto?:string,cor?:string}[]} p.camadas
 *   camadas na ordem da lista (st.arquivos); as feições são as normalizadas de vector/readers.js
 * @param {object} p.modelo modelo resolvido
 * @param {number[]} p.escalas denominadores permitidos para a escala automática (Configurações > Geral)
 * @param {string[]} [p.ordem] ordem das camadas, de cima para baixo (st.ordem; inclui as camadas fixas, ver camadas/camadas-ordem.js)
 * @param {number} [p.escala] denominador escolhido pelo usuário (0/ausente = automática)
 * @param {object} [p.enquadramentos] centro escolhido de cada mapa (st.enquadramentos; ver centroDoMapa)
 * @returns {object|null} null se não há camada principal com feições
 */
export function computeDocumento({ camadas, modelo, escala, escalas, ordem, enquadramentos }) {
    const lista = Array.isArray(camadas) ? camadas : [];
    const polis = (c) => c.features.filter(f => f.kind === 'poly');
    const camadaPrincipal = lista.find(c => c.principal) || lista[0];
    if (!camadaPrincipal || !camadaPrincipal.features.length) return null;
    const tipoPrincipal = tipoDe(tiposDeFeicoes(camadaPrincipal.features));
    // geometrias da principal (lat/lon): anéis dos polígonos, linhas ou pontos soltos
    const geomsPrincipal = tipoPrincipal === 'poligono' ? polis(camadaPrincipal).map(f => ({ name: f.name, rings: f.rings, ll: f.rings[0] }))
        : tipoPrincipal === 'linha' ? camadaPrincipal.features.filter(f => f.kind === 'line').map(f => ({ name: f.name, rings: [f.coords], ll: f.coords }))
            : camadaPrincipal.features.filter(f => f.kind === 'point').map(f => ({ name: f.name, rings: [[f.c]], ll: [f.c] }));

    // Zona e hemisfério pelo centro geográfico da camada principal
    const todos = geomsPrincipal.flatMap(g => g.ll);
    const lonM = todos.reduce((s, q) => s + q[1], 0) / todos.length;
    const latM = todos.reduce((s, q) => s + q[0], 0) / todos.length;
    const zone = utmZone(lonM);
    const south = latM < 0;
    const utm = (q) => { const u = toUtm(q[0], q[1], zone); return [u.e, u.n]; };

    const principal = geomsPrincipal.map(g => ({ name: g.name, rings: g.rings.map(r => r.map(utm)), ll: g.ll }));

    // Itens numerados da tabela (camadas com tabela de vértices), em sequência: um por polígono (com todos os vértices),
    // um por camada de linhas (o ponto inicial de cada linha) e um por camada de pontos (a coordenada de cada ponto)
    const vert = (pts, comps) => pts.map((q, k) => { const u = toUtm(q[0], q[1], zone); return { ponto: k + 1, lat: q[0], lon: q[1], e: u.e, n: u.n, ...(comps ? { comp: comps[k] } : {}) }; });
    const areasUtm = lista.flatMap(c => {
        if (!c.tabelaVertices) return [];
        let idx = 0;   // a numeração das áreas recomeça em cada camada (cada tabela tem a sua)
        const t = tipoDe(tiposDeFeicoes(c.features));
        if (t === 'poligono') return polis(c).map(f => ({ idx: ++idx, name: f.name, camada: c.id, tipo: t, rings: f.rings.map(r => r.map(utm)), vertices: vert(f.rings[0]) }));
        const linhasF = t === 'linha' ? c.features.filter(f => f.kind === 'line' && f.coords.length) : [];
        const pts = t === 'linha' ? linhasF.map(f => f.coords[0]) : c.features.filter(f => f.kind === 'point').map(f => f.c);
        return pts.length ? [{ idx: ++idx, name: c.nome, camada: c.id, tipo: t, rings: [], vertices: vert(pts, t === 'linha' ? linhasF.map(f => comprimentoM(f.coords)) : null) }] : [];
    });

    // uma tabela por camada (na ordem da lista), com as linhas de todos os itens numerados dela
    const linhasDe = (a) => a.vertices.map(v => ({ area: a.idx, ponto: v.ponto, lat: v.lat, lon: v.lon, n: v.n, e: v.e, zona: zone, comp: v.comp }));
    const tabelas = lista.filter(c => areasUtm.some(a => a.camada === c.id)).map(c => ({
        id: c.id, nome: c.nome, tipo: tipoDe(tiposDeFeicoes(c.features)), linhas: areasUtm.filter(a => a.camada === c.id).flatMap(linhasDe)
    }));

    const areaM2 = tipoPrincipal === 'poligono' ? areaDasFeicoes(camadaPrincipal.features) : 0;   // soma das áreas das feições (sem dissolver)
    const medida = medidaDaCamada(camadaPrincipal);
    const pu = principal.flatMap(a => a.rings[0]);
    // o "centróide" do layout é o ponto na superfície (sempre dentro da área); sem polígonos, a média dos pontos
    const ps = tipoPrincipal === 'poligono' ? pontoSuperficie(camadaPrincipal.features) : null;
    const cen = (ps && (({ e, n }) => [e, n])(toUtm(ps[0], ps[1], zone))) || [pu.reduce((s, p) => s + p[0], 0) / pu.length, pu.reduce((s, p) => s + p[1], 0) / pu.length];
    const cg = fromUtm(cen[0], cen[1], zone, south);

    // Escala e quadro (igual em todas as molduras: séries comparáveis)
    const box = bboxOf(pu);
    // pontos muito próximos (ou um só): enquadra pelo menos MIN_VAO_PONTOS m, senão a escala fica absurdamente grande
    if (tipoPrincipal === 'ponto') {
        const [cx, cy] = bboxCenter(box);
        if (box.x1 - box.x0 < MIN_VAO_PONTOS && box.y1 - box.y0 < MIN_VAO_PONTOS) Object.assign(box, { x0: cx - MIN_VAO_PONTOS / 2, x1: cx + MIN_VAO_PONTOS / 2, y0: cy - MIN_VAO_PONTOS / 2, y1: cy + MIN_VAO_PONTOS / 2 });
    }
    // Escala global: vale para todos os mapas sem escala própria; a automática serve ao menor deles
    const mapas = molduraDe_(modelo);
    const globais = mapas.filter(m => !m.escalaFixa), comEscala = globais.length ? globais : mapas;
    const mapW = comEscala.length ? Math.min(...comEscala.map(m => m.mapW)) : 100, mapH = comEscala.length ? Math.min(...comEscala.map(m => m.mapH)) : 100;
    let den, overflow = false;
    if (escala > 0) den = escala;
    else ({ den, overflow } = chooseScale(box, mapW, mapH, escalas, modelo.margemEnquadramento));
    // centro de cada mapa: o automático (meio da caixa da camada principal) ou o escolhido ao mover o mapa; a escala não muda
    const base = { zona: zone, sul: south, centro: bboxCenter(box) };
    const centro = (id) => centroDoMapa(enquadramentos, id, base);
    const principalDoModelo = mapaPrincipal(modelo);
    const quadro = frameBox(centro(principalDoModelo && principalDoModelo.id), mapW, mapH, den);
    const gradeDe_ = (d) => intervaloGrade(d, modelo.grade && modelo.grade.intervalos);
    const molduras = mapas.map(m => { const d = m.escalaFixa || den, q = frameBox(centro(m.id), m.mapW, m.mapH, d); return { ...m, escala: d, quadro: q, grade: gradeDe_(d) }; });

    // Todas as camadas, em UTM e com o estilo resolvido (o mapa e a legenda desenham a partir daqui)
    const camadasDoc = lista.map((c, i) => {
        const tipos = tiposDeFeicoes(c.features);
        return {
            id: c.id, nome: c.nome, legenda: c.legenda !== false, principal: c === camadaPrincipal, tipos, tipo: tipoDe(tipos), estilo: estiloDe(c, c === camadaPrincipal ? 0 : idxEstilo(lista, c)),
            poligonos: polis(c).map(f => f.rings.map(r => r.map(utm))),
            linhas: c.features.filter(f => f.kind === 'line').map(f => f.coords.map(utm)),
            pontos: c.features.filter(f => f.kind === 'point').map(f => utm(f.c))
        };
    });

    return {
        zone, south, areaM2, hectares: areaM2 / 10000, medida, tipoPrincipal, temCentroide: tipoPrincipal === 'poligono',
        centroide: { lat: cg.lat, lon: cg.lon, e: cen[0], n: cen[1] },
        principal, areas: areasUtm, tabelas, camadas: camadasDoc, ordem: reconciliar(ordem, lista), bbox: box,
        escala: den, escalaAuto: !(escala > 0), overflow,
        quadro, base, grade: gradeDe_(den),
        molduras, mapW, mapH,
        linhas: tabelas.flatMap(t => t.linhas)
    };
}

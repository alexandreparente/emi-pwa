import { ALBERS_DEF, analisarPoligonos } from '#nucleo/geo/geometria.js';
import { DEF_GEO, defEpsg } from '#nucleo/raster/crs.js';
import { distanciaM, elipsoide, fechar } from '#nucleo/geo/geodesia.js';

/**
 * Método de medição da área e do comprimento (Configurações > Cálculos), cada um com a sua escolha:
 *   { metodo: 'elipsoidal' | 'plano', sistema: 'sirgas2000' | 'wgs84', projecao: 'albers' | 'utm' | 'outra', def: 'EPSG:… ou +proj=…' (só em 'outra') }
 *  - plano: as coordenadas vão para a projeção (proj4) e a medida é a da geometria plana do JSTS (getArea, getLength);
 *    Albers de área igual do Brasil (IBGE, a do EMILayout), UTM SIRGAS 2000 no fuso do centro da feição (no rótulo de um
 *    segmento, do centro do segmento) ou outra projeção em metros;
 *  - elipsoidal (geodésico): no elipsoide do sistema geodésico escolhido (SIRGAS 2000: GRS80; WGS 84), pela GeographicLib
 *    (geodésicas de Karney: Inverse e PolygonArea), sem projeção; o resultado sai em metros (e m²).
 *  - plano (planimétrico): o Albers só na área (é de área igual e distorce as distâncias, ~1% no território); no
 *    comprimento, UTM ou outra.
 * Padrão (o cálculo de antes): área plana em Albers; comprimento e perímetro elipsoidais, no SIRGAS 2000 (GRS80).
 * Buffer (nucleo/edicao/buffer.js): sempre plano, numa projeção em metros: { projecao: 'aeqd' | 'utm' | 'outra', def }; a
 *   azimutal equidistante centrada na feição (padrão), a UTM SIRGAS 2000 do fuso da feição ou outra projeção em metros.
 * Nomes na tela: os oficiais (EPSG), como SIRGAS 2000 / Brasil Albers (EPSG:10857), a mesma definição de ALBERS_DEF.
 * Centroide do polígono: { funcao: 'superficie' | 'centroide' }: o ponto na superfície (padrão, sempre dentro do polígono)
 *   ou o centroide (centro de massa, que pode cair fora), os dois do JSTS em Albers (geo/geometria.js); vale para o botão
 *   Centroide, as Propriedades e os rótulos.
 * Bibliotecas lidas de globalThis: proj4, jsts, geodesic. Funções puras.
 *
 *   MEDICAO_PADRAO, METODOS, SISTEMAS, PROJECOES, PROJECOES_DE (as de cada medida), PROJECOES_BUFFER, FUNCOES_CENTROIDE
 *   sanearMedicao(raw) → { area, comprimento, buffer, centroide }  definicaoProjecao(texto) → def proj4 (lança Error com o motivo)
 *   defBuffer(escolha, [lat, lon] do centro da feição) → def proj4 da projeção do buffer
 *   medidorDe(medicao) → { area(feicoes), comprimento(coords), perimetro(rings), distancia(a, b), ponto(feicoes), descricao: { area, comprimento } }
 * Coordenadas [lat, lon]; feições no formato dos leitores ({ kind: 'poly', rings }).
 */
export const METODOS = { elipsoidal: 'Geodésico / elipsoidal', plano: 'Planimétrico' };
export const SISTEMAS = { sirgas2000: 'SIRGAS 2000 (Geográfico), EPSG:4674', wgs84: 'WGS 84 (Geográfico), EPSG:4326' };
const ELIPSOIDE_DO_SISTEMA = { sirgas2000: 'grs80', wgs84: 'wgs84' };
export const PROJECOES = { albers: 'SIRGAS 2000 / Brasil Albers (EPSG:10857)', utm: 'SIRGAS 2000 / UTM (fuso da feição)', outra: 'Outra (código EPSG ou definição proj4)' };
/** Projeções de cada medida: o Albers só na área */
export const PROJECOES_DE = {
    area: PROJECOES,
    comprimento: { utm: PROJECOES.utm, outra: PROJECOES.outra },
};
export const PROJECOES_BUFFER = { aeqd: 'SIRGAS 2000 / Azimutal Equidistante (centro na feição)', utm: 'SIRGAS 2000 / UTM (fuso da feição)', outra: 'Outra (código EPSG ou definição proj4)' };
export const FUNCOES_CENTROIDE = { superficie: 'Ponto na superfície', centroide: 'Centroide' };
export const MEDICAO_PADRAO = Object.freeze({
    area: Object.freeze({ metodo: 'plano', sistema: 'sirgas2000', projecao: 'albers', def: '' }),
    comprimento: Object.freeze({ metodo: 'elipsoidal', sistema: 'sirgas2000', projecao: 'utm', def: '' }),
    buffer: Object.freeze({ projecao: 'aeqd', def: '' }),
    centroide: Object.freeze({ funcao: 'superficie' }),
});

function libs() {
    const { jsts, proj4 } = globalThis;
    if (!jsts || !proj4) throw new Error('Bibliotecas jsts/proj4 não carregadas');
    return { jsts, proj4 };
}

/**
 * Definição proj4 de uma projeção digitada: "EPSG:31984" (ou só "31984", entre os códigos que o aplicativo conhece) ou
 * "+proj=…". Recusa o que o proj4 não lê, o sistema geográfico (graus) e unidades que não sejam metros.
 */
export function definicaoProjecao(texto) {
    const t = String(texto || '').trim();
    if (!t) throw new Error('Informe o código EPSG ou a definição proj4.');
    let def;
    const codigo = /^(?:epsg:)?(\d{4,6})$/i.exec(t);
    if (codigo) {
        def = defEpsg(codigo[1]);
        if (!def) throw new Error(`EPSG:${codigo[1]} não está entre os códigos que o aplicativo conhece (UTM WGS 84 e SIRGAS 2000, Web Mercator, SIRGAS 2000 / Brasil Albers). Informe a definição proj4 (+proj=…), que o epsg.io mostra.`);
    } else if (/^\+proj=/.test(t)) def = t;
    else throw new Error('Use um código EPSG (ex. EPSG:31984) ou uma definição proj4 (+proj=…).');
    let proj;
    try { proj = libs().proj4.Proj(def); libs().proj4('EPSG:4326', def).forward([-50, -10]); }
    catch (e) { throw new Error('O proj4 não reconheceu a definição.'); }
    if (def === DEF_GEO || proj.projName === 'longlat') throw new Error('É um sistema geográfico (graus): escolha um sistema projetado, em metros.');
    if (proj.units && proj.units !== 'm') throw new Error(`A unidade da projeção é "${proj.units}": use uma em metros.`);
    return def;
}

/** Uma escolha (área ou comprimento) saneada: valores conhecidos; "outra" com definição inválida volta ao padrão; uma
 *  projeção que a medida não oferece (o Albers no comprimento) devolve a escolha inteira ao padrão */
function sanearEscolha(raw, qual) {
    const r = raw && typeof raw === 'object' ? raw : {}, padrao = MEDICAO_PADRAO[qual];
    if (r.projecao && !PROJECOES_DE[qual][r.projecao]) return { ...padrao };
    const e = {
        metodo: METODOS[r.metodo] ? r.metodo : padrao.metodo,
        sistema: SISTEMAS[r.sistema] ? r.sistema : padrao.sistema,
        projecao: PROJECOES_DE[qual][r.projecao] ? r.projecao : padrao.projecao,
        def: typeof r.def === 'string' ? r.def.trim().slice(0, 500) : '',
    };
    if (e.projecao === 'outra') { try { definicaoProjecao(e.def); } catch { e.projecao = padrao.projecao; } }
    return e;
}

/** A escolha do buffer saneada: projeção conhecida; "outra" com definição inválida volta ao padrão */
function sanearBuffer(raw) {
    const r = raw && typeof raw === 'object' ? raw : {}, padrao = MEDICAO_PADRAO.buffer;
    const e = { projecao: PROJECOES_BUFFER[r.projecao] ? r.projecao : padrao.projecao, def: typeof r.def === 'string' ? r.def.trim().slice(0, 500) : '' };
    if (e.projecao === 'outra') { try { definicaoProjecao(e.def); } catch { e.projecao = padrao.projecao; } }
    return e;
}

export function sanearMedicao(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const funcao = r.centroide && FUNCOES_CENTROIDE[r.centroide.funcao] ? r.centroide.funcao : MEDICAO_PADRAO.centroide.funcao;
    return { area: sanearEscolha(r.area, 'area'), comprimento: sanearEscolha(r.comprimento, 'comprimento'), buffer: sanearBuffer(r.buffer), centroide: { funcao } };
}

/** Projeção do buffer para uma feição de centro [lat, lon]: azimutal equidistante centrada nele (GRS80, o elipsoide do
 *  SIRGAS 2000), UTM SIRGAS 2000 do fuso dele ou a definição dada (lança Error com o motivo, se inválida) */
export function defBuffer(escolha, [lat, lon]) {
    const e = escolha || MEDICAO_PADRAO.buffer;
    if (e.projecao === 'utm') return defUtmSirgas([lat, lon]);
    if (e.projecao === 'outra') return definicaoProjecao(e.def);
    return `+proj=aeqd +lat_0=${lat} +lon_0=${lon} +x_0=0 +y_0=0 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs`;
}

/** UTM SIRGAS 2000 (elipsoide GRS80) do fuso de um ponto [lat, lon] */
function defUtmSirgas([lat, lon]) {
    const fuso = Math.min(60, Math.max(1, Math.floor((((lon + 180) % 360) + 360) % 360 / 6) + 1));
    return `+proj=utm +zone=${fuso}${lat < 0 ? ' +south' : ''} +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs`;
}

/** Centro da caixa de uma lista de pontos [lat, lon] */
function centro(pontos) {
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    pontos.forEach(([lat, lon]) => { a = Math.min(a, lat); b = Math.max(b, lat); c = Math.min(c, lon); d = Math.max(d, lon); });
    return [(a + b) / 2, (c + d) / 2];
}

/** Texto curto do método, para a tela (propriedades e tabela) */
function descrever(e) {
    if (e.metodo === 'elipsoidal') return 'pelo cálculo geodésico, ' + (SISTEMAS[e.sistema] || SISTEMAS.sirgas2000);
    if (e.projecao === 'albers') return 'pelo cálculo planimétrico, ' + PROJECOES.albers;
    if (e.projecao === 'utm') return 'pelo cálculo planimétrico, ' + PROJECOES.utm;
    const codigo = /^(?:epsg:)?(\d{4,6})$/i.exec(e.def);
    return 'pelo cálculo planimétrico, ' + (codigo ? 'EPSG:' + codigo[1] : 'projeção própria');
}

function criarMedidor(medicao) {
    const { area: ea, comprimento: ec } = medicao;
    const conversores = new Map();
    const conversor = (def) => { if (!conversores.has(def)) conversores.set(def, libs().proj4('EPSG:4326', def)); return conversores.get(def); };
    const outra = { area: ea.projecao === 'outra' ? definicaoProjecao(ea.def) : null, comprimento: ec.projecao === 'outra' ? definicaoProjecao(ec.def) : null };
    /** Definição da projeção de uma escolha para um conjunto de pontos */
    const defDe = (e, qual, pontos) => (e.projecao === 'utm' ? defUtmSirgas(centro(pontos)) : e.projecao === 'outra' ? outra[qual] : ALBERS_DEF);
    const projetar = (def, pontos) => { const c = conversor(def); return pontos.map(([lat, lon]) => c.forward([lon, lat])); };
    const fabrica = () => new (libs().jsts.geom.GeometryFactory)();
    const C = ([x, y]) => new (libs().jsts.geom.Coordinate)(x, y);

    /** Comprimento plano (m) de uma linha [lat, lon][], pelo JSTS */
    const comprimentoPlano = (coords) => (coords.length < 2 ? 0 : fabrica().createLineString(projetar(defDe(ec, 'comprimento', coords), coords).map(C)).getLength());
    const comprimento = ec.metodo === 'elipsoidal'
        ? (coords) => { const el = ELIPSOIDE_DO_SISTEMA[ec.sistema]; let s = 0; for (let i = 1; i < coords.length; i++) s += distanciaM(coords[i - 1], coords[i], el); return s; }
        : comprimentoPlano;

    /** Área (m²) de um polígono (anéis [lat, lon][]): externo menos os furos */
    function areaPoligono(rings) {
        const aneis = rings.filter(r => r.length >= 3);
        if (!aneis.length) return 0;
        if (ea.metodo === 'elipsoidal') {
            const area = (anel) => {
                const p = elipsoide(ELIPSOIDE_DO_SISTEMA[ea.sistema]).Polygon(false);
                const a = fechar(anel);
                a.slice(0, -1).forEach(([lat, lon]) => p.AddPoint(lat, lon));
                return Math.abs(p.Compute(false, true).area);
            };
            return Math.max(0, area(aneis[0]) - aneis.slice(1).reduce((s, r) => s + area(r), 0));
        }
        const def = defDe(ea, 'area', aneis[0]), f = fabrica();
        const anel = (r) => { const p = projetar(def, fechar(r)); return f.createLinearRing(p.map(C)); };
        try { return f.createPolygon(anel(aneis[0]), aneis.slice(1).map(anel)).getArea(); } catch { return 0; }
    }
    const padraoArea = ea.metodo === 'plano' && ea.projecao === 'albers';

    return {
        medicao,
        /** Área (m²) dos polígonos de uma lista de feições (soma, sem dissolver) */
        area: (feicoes) => (padraoArea ? analisarPoligonos(feicoes).areaM2
            : feicoes.filter(f => f.kind === 'poly').reduce((s, f) => s + areaPoligono(f.rings || []), 0)),
        comprimento,
        /** Perímetro (m): soma dos anéis (externo e furos), cada um fechado */
        perimetro: (rings) => rings.reduce((s, r) => s + (r.length < 2 ? 0 : comprimento(fechar(r))), 0),
        distancia: (a, b) => comprimento([a, b]),
        /** Ponto [lat, lon] dos polígonos de uma lista de feições: o da função de centroide escolhida, ou null */
        ponto: (feicoes) => analisarPoligonos(feicoes)[(medicao.centroide || MEDICAO_PADRAO.centroide).funcao === 'centroide' ? 'centroide' : 'pontoSuperficie'],
        descricao: { area: descrever(ea), comprimento: descrever(ec) },
    };
}

const medidores = new WeakMap();
let padrao = null;

/** Medidor de uma escolha de medição (o mesmo objeto devolve o mesmo medidor); sem escolha, o padrão */
export function medidorDe(medicao) {
    if (!medicao) return padrao || (padrao = criarMedidor(MEDICAO_PADRAO));
    if (!medidores.has(medicao)) medidores.set(medicao, criarMedidor(medicao));
    return medidores.get(medicao);
}

#!/usr/bin/env node
/* Base única de cálculo (docs/adr/0014): o EMIMap e o EMILayout dão a mesma área, o mesmo comprimento, o mesmo ponto (superfície ou
 * centroide) e o mesmo texto para a mesma feição, com as mesmas opções de Configurações > Cálculos e Unidades. Cada app mede pelo
 * seu próprio caminho (map: nucleo/geo/feicoes.js; layout: util/dados-auto.js, layout/compute.js e a tabela da folha), lido de
 * packages/. E nenhum app mede por fora da base: só packages/nucleo/geo/medicao.js usa as funções de medida de geometria.js e geodesia.js.
 * Imprime só falhas e o resumo; sai com 1 se houver falha. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PACOTES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../packages');
// o import map do app (#pacote/ → pasta do pacote), direto em packages/
register('data:text/javascript,' + encodeURIComponent(`export const resolve = (e, c, prox) => prox(e.startsWith('#') ? ${JSON.stringify(pathToFileURL(PACOTES).href + '/')} + e.slice(1) : e, c);`));
globalThis.window = globalThis;
for (const b of ['proj4/proj4.js', 'jsts/jsts.min.js', 'geographiclib/geographiclib-geodesic.min.js']) vm.runInThisContext(fs.readFileSync(path.join(PACOTES, 'nucleo/vendor', b), 'utf8'));
const modulo = (rel) => import(pathToFileURL(path.join(PACOTES, rel)).href);

const { medidorDe, sanearMedicao } = await modulo('nucleo/geo/medicao.js');
const { textoArea, textoCoordenada, textoDistancia } = await modulo('nucleo/geo/textos.js');
const { sanearUnidades } = await modulo('nucleo/geo/unidades.js');
const { daGeometria, medir } = await modulo('map/js/nucleo/geo/feicoes.js');
const { sanearPreferencias } = await modulo('map/js/persistencia/preferencias.js');
const { sanearMedidas } = await modulo('layout/js/nucleo/medidas-opcoes.js');
const { medidaDaCamada, resolverDado } = await modulo('layout/js/nucleo/util/dados-auto.js');
const { computeDocumento } = await modulo('layout/js/nucleo/layout/compute.js');
const { buildPages } = await modulo('layout/js/nucleo/render/page-dom.js');
const { toUtm } = await modulo('nucleo/geo/utm.js');

const quadrado = (lon, lat, d) => [[lon, lat], [lon + d, lat], [lon + d, lat + d], [lon, lat + d], [lon, lat]];
const FEICOES = {
    'polígono simples': { type: 'Polygon', coordinates: [quadrado(-47.9, -15.8, 0.01)] },
    'polígono com furo': { type: 'Polygon', coordinates: [quadrado(-51, -30, 0.02), quadrado(-50.995, -29.995, 0.005).reverse()] },
    'polígono em C': { type: 'Polygon', coordinates: [[[-54, -10], [-53.9, -10], [-53.9, -9.98], [-53.98, -9.98], [-53.98, -9.92], [-53.9, -9.92], [-53.9, -9.9], [-54, -9.9], [-54, -10]]] },
    'multipolígono': { type: 'MultiPolygon', coordinates: [[quadrado(-36.5, -7, 0.01)], [quadrado(-36.4, -7.05, 0.02)]] },
    'polígono na divisa de fusos': { type: 'Polygon', coordinates: [quadrado(-48.005, -5, 0.01)] },
    'linha curta (menos de 1 km)': { type: 'LineString', coordinates: [[-36, -7], [-36, -7.008]] },
    'linha de 5 km': { type: 'LineString', coordinates: [[-36, -7], [-36, -7.045]] },
    'linha longa': { type: 'LineString', coordinates: [[-34.9, -7.1], [-47.9, -15.8], [-51.23, -30.03]] },
    'multilinha': { type: 'MultiLineString', coordinates: [[[-60, 2], [-60.1, 2.1]], [[-60.2, 2], [-60.3, 2.2], [-60.3, 2.3]]] },
};
const METODOS = {
    'padrão': {},
    'geodésico, SIRGAS 2000': { metodo: 'elipsoidal', sistema: 'sirgas2000' },
    'geodésico, WGS 84': { metodo: 'elipsoidal', sistema: 'wgs84' },
    'geodésico, EPSG:4618 (SAD69)': { metodo: 'elipsoidal', sistema: 'outro', defSistema: 'EPSG:4618' },
    'UTM do fuso': { metodo: 'plano', projecao: 'utm' },
    'EPSG:29193 (SAD69 / UTM 23S)': { metodo: 'plano', projecao: 'outra', def: 'EPSG:29193' },
};
const UNIDADES = [{}, { coordenadas: 'decimal', casas: { decimal: 4 } }, { coordenadas: 'gms', area: 'm2', comprimento: 'm', casas: { gms: 3, area: 0, comprimento: 1 } }, { comprimento: 'km', casas: { area: 5, comprimento: 4 } }];
const TABELA = { alturaLinha: 5, colunas: [{ id: 'area', rotulo: 'Área', w: 10 }, { id: 'ponto', rotulo: 'Ponto', w: 10 }, { id: 'lat', rotulo: 'Lat', w: 30, fmt: 'lat-dms' }, { id: 'lon', rotulo: 'Long', w: 30, fmt: 'lon-dms' }, { id: 'n', rotulo: 'N', w: 20, fmt: 'utm' }, { id: 'e', rotulo: 'E', w: 20, fmt: 'utm' }] };
const MODELO = { pagina: { tamanho: 'A4', orientacao: 'retrato' }, textos: {}, blocos: [{ id: 'tabela-1', tipo: 'tabela', x: 10, y: 10, w: 190, h: 270, props: {} }], tabela: TABELA };
const texto = (html) => html.replace(/<[^>]*>/g, '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

function comparar(geometria, escolha, unidades) {
    const medicao = { area: escolha, comprimento: escolha, centroide: { funcao: unidades.area ? 'centroide' : 'superficie' } };
    // cada app saneia as preferências pelo seu caminho; o formato inicial das coordenadas é a única diferença de propósito
    const pref = sanearPreferencias({ coordenadas: 'gms', ...unidades, medicao }), medidas = sanearMedidas({ ...unidades, medicao });
    assert.deepEqual({ ...sanearUnidades(pref), medicao: pref.medicao }, medidas, 'opções');
    // EMIMap: Propriedades, tabela e rótulos
    const m = medir(geometria, medidorDe(pref.medicao));
    // EMILayout: lista Dados, documento e tabela
    const features = daGeometria(geometria), camada = { id: 'a', nome: 'A', principal: true, tabelaVertices: true, features };
    const doc = computeDocumento({ camadas: [camada], modelo: MODELO, escalas: [1e3, 1e5, 1e8], medicao: medidas.medicao });
    const st = { arquivos: [camada], medidas, dados: [] }, valor = (auto) => resolverDado({ auto, arqId: 'a' }, { st, doc }).valor;
    const medida = medidaDaCamada(camada, medidas.medicao);
    assert.equal(doc.medida.valor, medida.valor, 'documento e lista Dados');
    const linhas = [...buildPages({ modelo: MODELO, doc, st, tema: '' }).paginas.join('').matchAll(/<tr>(<td>.*?)<\/tr>/g)].map(l => l[1].split('</td>').slice(0, -1).map(texto));
    if (m.tipo === 'poligono') {
        assert.equal(medida.valor, m.areaM2, 'área');
        assert.equal(valor('area'), textoArea(m.areaM2, pref.area, false, pref.casas.area), 'texto da área');
        ['lat', 'lon'].forEach((k, i) => assert.ok(Math.abs(doc.centroide[k] - m.ponto[i]) < 1e-9, `centroide (${k}): ${doc.centroide[k]} × ${m.ponto[i]}`));
        assert.equal(valor('centroide'), textoCoordenada(...m.ponto, pref.coordenadas, pref.casas[pref.coordenadas]), 'texto do centroide');
    } else {
        assert.equal(medida.valor, m.comprimentoM, 'comprimento');
        assert.equal(valor('area'), textoDistancia(m.comprimentoM, pref.comprimento, pref.casas.comprimento), 'texto do comprimento');
    }
    // tabela: as geográficas seguem as unidades; as UTM, sempre em metros inteiros no fuso da carta
    const [lat, lon] = (features[0].rings ? features[0].rings[0] : features[0].coords)[0], c = linhas[0], ini = m.tipo === 'poligono' ? 2 : 1, u = toUtm(lat, lon, doc.zone);
    assert.equal(c[ini] + ', ' + c[ini + 1], textoCoordenada(lat, lon, pref.coordenadas, pref.casas[pref.coordenadas]), 'coordenadas da tabela');
    assert.deepEqual([c[ini + 2], c[ini + 3]].map(v => Number(v.replace(/\./g, ''))), [u.n, u.e].map(Math.round), 'colunas UTM');
}

let falhas = 0, feitas = 0;
for (const [nome, g] of Object.entries(FEICOES)) for (const [metodo, e] of Object.entries(METODOS)) for (const u of UNIDADES) {
    feitas++;
    try { comparar(g, e, u); } catch (erro) { falhas++; console.log(`✗ ${nome}, ${metodo}, ${JSON.stringify(u)}\n    ${erro.message}`); }
}

// nenhum app mede por fora da base (o EMIMap usa getArea e getLength do JSTS só para comparar pedaços na edição)
const PROIBIDO = /\b(areaM2|comprimentoM|perimetroM|analisarPoligonos|pontoSuperficie)\b[^;]*\bfrom\s*'#nucleo\/geo\/(geometria|geodesia)\.js'/, MEDE = /\.(getArea|getLength|Inverse)\s*\(/;
const listar = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name === 'vendor' ? [] : e.isDirectory() ? listar(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []);
for (const app of ['layout', 'photo', 'map']) for (const f of listar(path.join(PACOTES, app, 'js'))) {
    const t = fs.readFileSync(f, 'utf8');
    if (PROIBIDO.test(t) || (app !== 'map' && MEDE.test(t))) { falhas++; console.log(`✗ ${path.relative(PACOTES, f)} mede por conta própria: use medidorDe (#nucleo/geo/medicao.js)`); }
}
console.log(`cálculo: ${falhas ? falhas + ' falha(s)' : `EMIMap e EMILayout iguais em ${feitas} comparações`}`);
process.exit(falhas ? 1 : 0);

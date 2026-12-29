/* Medidas (Node): distância geodésica (GeographicLib; caso clássico Flinders Peak–Buninyong, GRS80), perímetro e comprimento
 * geodésicos e a área de Albers do painel da seleção (a mesma do EMILayout, nucleo/geo/geometria.js); métodos de
 * Configurações > Cálculos (nucleo/geo/medicao.js): o padrão igual ao de antes, área elipsoidal, plana em UTM e em outra
 * projeção, comprimento plano, definição recusada e preferência saneada. */
const { afirmar, modulo } = require('../lib');

module.exports = {
    nome: 'Medidas: distância geodésica, perímetro e comprimento, área e ponto na superfície em Albers; métodos de medição (padrão, elipsoidal, UTM, EPSG)',
    async run() {
        const { distanciaM, perimetroM, comprimentoM } = await modulo('base/nucleo/geo/geodesia.js');
        const { medir } = await modulo('js/nucleo/geo/feicoes.js');
        const { deAlbers, paraAlbers, areaM2 } = await modulo('base/nucleo/geo/geometria.js');
        const gms = (g, m, s) => -(g + m / 60 + s / 3600);
        // ICSM (o caso de Vincenty, 1975): Flinders Peak → Buninyong, 54 972,271 m no GRS80
        const d = distanciaM([gms(37, 57, 3.72030), 144 + 25 / 60 + 29.52440 / 3600], [gms(37, 39, 10.15610), 143 + 55 / 60 + 35.38390 / 3600]);
        afirmar.perto(d, 54972.271, 0.001, 'distância Flinders Peak–Buninyong');
        afirmar.igual(distanciaM([-10, -50], [-10, -50]), 0, 'mesmo ponto');
        afirmar.perto(distanciaM([0, 0], [0, 1]), 111319.491, 0.01, '1° de longitude no equador');

        // quadrado de 100 m × 100 m em Albers, perto de Brasília: área 10 000 m², perímetro ≈ 400 m (Albers não é conforme)
        const [x0, y0] = paraAlbers([-15.8, -47.9]);
        const anel = [[x0, y0], [x0 + 100, y0], [x0 + 100, y0 + 100], [x0, y0 + 100]].map(deAlbers);
        const geom = { type: 'Polygon', coordinates: [[...anel, anel[0]].map(([lat, lon]) => [lon, lat])] };
        const m = medir(geom);
        afirmar.igual(m.tipo, 'poligono', 'tipo');
        afirmar.perto(m.areaM2, 10000, 0.01, 'área em Albers');
        afirmar.perto(m.areaM2, areaM2([{ kind: 'poly', rings: [anel] }]), 1e-6, 'a mesma área do EMILayout');
        afirmar.perto(m.perimetroM, 400, 1, 'perímetro geodésico');
        afirmar.perto(m.perimetroM, perimetroM([anel]), 1e-9, 'perímetro = soma dos lados');
        const [plat, plon] = m.ponto;
        afirmar.ok(plat > anel[0][0] && plat < anel[2][0] && plon > anel[0][1] && plon < anel[2][1], 'ponto na superfície dentro do quadrado');

        // furo: a área desconta, o perímetro soma o anel do furo
        const furo = [[x0 + 25, y0 + 25], [x0 + 75, y0 + 25], [x0 + 75, y0 + 75], [x0 + 25, y0 + 75]].map(deAlbers);
        const comFuro = medir({ type: 'Polygon', coordinates: [geom.coordinates[0], [...furo, furo[0]].map(([lat, lon]) => [lon, lat])] });
        afirmar.perto(comFuro.areaM2, 7500, 0.01, 'área com furo');
        afirmar.perto(comFuro.perimetroM, 600, 1.5, 'perímetro com furo');

        // linha e ponto
        const linha = medir({ type: 'LineString', coordinates: [[0, 0], [1, 0], [1, 1]] });
        afirmar.perto(linha.comprimentoM, comprimentoM([[0, 0], [0, 1], [1, 1]]), 1e-9, 'comprimento da linha');
        afirmar.igual(medir({ type: 'Point', coordinates: [-47.9, -15.8] }).ponto, [-15.8, -47.9], 'ponto: [lat, lon]');

        // métodos de medição
        const { MEDICAO_PADRAO, medidorDe, definicaoProjecao, sanearMedicao } = await modulo('base/nucleo/geo/medicao.js');
        const padrao = medidorDe(sanearMedicao({}));
        afirmar.igual(sanearMedicao({}), { area: { ...MEDICAO_PADRAO.area }, comprimento: { ...MEDICAO_PADRAO.comprimento }, buffer: { projecao: 'aeqd', def: '' }, centroide: { funcao: 'superficie' } }, 'padrão: área plana em Albers, comprimento elipsoidal, buffer na azimutal equidistante, ponto na superfície');
        afirmar.igual(sanearMedicao({ centroide: { funcao: 'x' } }).centroide, { funcao: 'superficie' }, 'função de centroide desconhecida volta ao padrão');
        // polígono em U (100 m × 100 m, vão de 60 m × 80 m): o centroide cai no vão, o ponto na superfície fica dentro
        const u = [[x0, y0], [x0 + 100, y0], [x0 + 100, y0 + 100], [x0 + 80, y0 + 100], [x0 + 80, y0 + 20], [x0 + 20, y0 + 20], [x0 + 20, y0 + 100], [x0, y0 + 100]].map(deAlbers);
        const geomU = { type: 'Polygon', coordinates: [[...u, u[0]].map(([lat, lon]) => [lon, lat])] };
        const noVao = ([lat, lon]) => { const [x, y] = paraAlbers([lat, lon]); return x > x0 + 20 && x < x0 + 80 && y > y0 + 20 && y < y0 + 100; };
        const pSup = medir(geomU, padrao).ponto, pCen = medir(geomU, medidorDe(sanearMedicao({ centroide: { funcao: 'centroide' } }))).ponto;
        afirmar.ok(!noVao(pSup), 'ponto na superfície: dentro do polígono em U');
        afirmar.ok(noVao(pCen), 'centroide: o centro de massa, no vão do U');
        const [cx, cy] = paraAlbers(pCen);
        afirmar.perto(cx, x0 + 50, 0.01, 'centroide no eixo de simetria do U');
        afirmar.perto(cy, y0 + (100 * 20 * 10 + 2 * 20 * 80 * 60) / (100 * 20 + 2 * 20 * 80), 0.01, 'centroide: média das áreas (barra e duas hastes)');
        afirmar.igual(sanearMedicao({ buffer: { projecao: 'outra', def: 'xyz' } }).buffer, { projecao: 'aeqd', def: 'xyz' }, 'buffer com definição inválida volta ao padrão');
        const mp = medir(geom, padrao);
        afirmar.ok(mp.areaM2 === m.areaM2 && mp.perimetroM === m.perimetroM, 'o padrão dá as mesmas medidas de antes');
        afirmar.igual(padrao.descricao, { area: 'pelo cálculo planimétrico, SIRGAS 2000 / Brasil Albers (EPSG:10857)', comprimento: 'pelo cálculo geodésico, SIRGAS 2000 (Geográfico), EPSG:4674' }, 'descrição do padrão, com os nomes oficiais');
        // o Albers não é oferecido no comprimento: a escolha guardada volta ao padrão (geodésico); o sistema geodésico WGS 84
        // muda o comprimento em menos de 1 mm por km
        afirmar.igual(sanearMedicao({ comprimento: { metodo: 'plano', projecao: 'albers' } }).comprimento, { ...MEDICAO_PADRAO.comprimento }, 'Albers no comprimento volta ao padrão');
        afirmar.igual(sanearMedicao({ area: { metodo: 'elipsoidal', sistema: 'wgs84' } }).area.sistema, 'wgs84', 'sistema geodésico WGS 84 guardado');
        const wgs = medidorDe({ area: MEDICAO_PADRAO.area, comprimento: { ...MEDICAO_PADRAO.comprimento, sistema: 'wgs84' } });
        const linhaKm = [[-15.8, -47.9], [-15.8, -47.8]];
        const dW = wgs.comprimento(linhaKm), dS = padrao.comprimento(linhaKm);
        afirmar.ok(dW !== dS && Math.abs(dW - dS) / (dS / 1000) < 0.001, `WGS 84 × SIRGAS 2000: ${(dW - dS) * 1000} mm em ${(dS / 1000).toFixed(1)} km`);
        afirmar.igual(wgs.descricao.comprimento, 'pelo cálculo geodésico, WGS 84 (Geográfico), EPSG:4326', 'descrição do WGS 84');
        const com = (area, comprimento = MEDICAO_PADRAO.comprimento) => medidorDe({ area, comprimento });
        const elip = medir(geom, com({ metodo: 'elipsoidal', projecao: 'albers', def: '' }));
        afirmar.perto(elip.areaM2, 10000, 0.01, 'área elipsoidal = a de Albers (que é de área igual)');
        const utm = medir(geom, com({ metodo: 'plano', projecao: 'utm', def: '' }));
        // fuso 23S (meridiano central -45°), a ~3° dele: fator de escala ≈ 0,9996 · (1 + 3²·(π/180)²·cos²(φ)/2) ≈ 1,0008 → área ≈ ×1,0016
        afirmar.ok(utm.areaM2 > 10010 && utm.areaM2 < 10025, 'área plana em UTM (deformação do fuso): ' + utm.areaM2);
        const epsg = medir(geom, com({ metodo: 'plano', projecao: 'outra', def: 'EPSG:31983' }));
        afirmar.perto(epsg.areaM2, utm.areaM2, 0.001, 'EPSG:31983 (SIRGAS 2000 / UTM 23S) = UTM no fuso da feição');
        const proj = medir(geom, com({ metodo: 'plano', projecao: 'outra', def: '+proj=utm +zone=23 +south +ellps=GRS80 +units=m +no_defs' }));
        afirmar.perto(proj.areaM2, utm.areaM2, 0.001, 'definição proj4 digitada');
        const planoC = medidorDe({ area: MEDICAO_PADRAO.area, comprimento: { metodo: 'plano', projecao: 'albers', def: '' } });
        afirmar.perto(medir(geom, planoC).perimetroM, 400, 1e-6, 'perímetro plano em Albers: exatamente os 400 m do quadrado');
        afirmar.igual(medidorDe({ area: { metodo: 'plano', projecao: 'outra', def: '31983' }, comprimento: MEDICAO_PADRAO.comprimento }).descricao.area, 'pelo cálculo planimétrico, EPSG:31983', 'descrição com EPSG');
        const motivo = (t) => { try { definicaoProjecao(t); return ''; } catch (e) { return e.message; } };
        afirmar.ok(/geográfico/.test(motivo('EPSG:4674')) && /não está entre/.test(motivo('EPSG:9999')) && /código EPSG/.test(motivo('qualquer'))
            && /proj4 não reconheceu/.test(motivo('+proj=naoexiste')) && /metros/.test(motivo('+proj=utm +zone=23 +south +units=ft')), 'definições recusadas, com o motivo');
        // geodésico em outro sistema: SAD69 (EPSG:4618), com a troca de datum; valores do PROJ (pyproj: helmert de 3 parâmetros e Geod no aust_SA)
        const outro = { metodo: 'elipsoidal', sistema: 'outro', defSistema: 'EPSG:4618' };
        const q69 = { type: 'Polygon', coordinates: [[[-47.9, -15.8], [-47.89, -15.8], [-47.89, -15.79], [-47.9, -15.79], [-47.9, -15.8]]] };
        const sad69 = medir(q69, medidorDe(sanearMedicao({ area: outro, comprimento: outro })));
        afirmar.perto(sad69.areaM2, 1185601.337918344, 0.01, 'área geodésica no SAD69');
        afirmar.perto(sad69.perimetroM, 4355.979785473218, 1e-5, 'perímetro geodésico no SAD69');
        const s4674 = medir(q69, medidorDe(sanearMedicao({ area: { ...outro, defSistema: 'EPSG:4674' } }))), sirgas = medir(q69, medidorDe(sanearMedicao({ area: { metodo: 'elipsoidal' } })));
        afirmar.perto(s4674.areaM2, sirgas.areaM2, 0.01, 'Outro com EPSG:4674 = SIRGAS 2000');
        afirmar.igual(sanearMedicao({ area: { ...outro, defSistema: 'EPSG:31983' } }).area.sistema, 'sirgas2000', 'sistema projetado não vale no geodésico: volta ao padrão');
        afirmar.igual(sanearMedicao({ area: { metodo: 'plano', projecao: 'outra', def: 'EPSG:4674' }, comprimento: { metodo: 'x' } }).area.projecao, 'albers', 'preferência com definição inválida volta ao padrão');
    }
};

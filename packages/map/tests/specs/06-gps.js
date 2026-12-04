/* GPS (Node): leituras descartadas acima de 15 m, média ponderada do vértice coletado, pontos da trilha, textos do rodapé e preferências (rótulos). */
const { afirmar, modulo } = require('../lib');

module.exports = {
    nome: 'GPS: descarte acima de 15 m, média ponderada do vértice, trilha a cada 3 m, coordenada em graus e UTM e preferências',
    async run() {
        const { PRECISAO_MAX, leituraBoa, mediaLeituras, entraNaTrilha } = await modulo('js/nucleo/gps/coleta.js');
        const { textoCoordenada, textoUtm, textoArea, coordenadaParaCopiar } = await modulo('js/nucleo/geo/textos.js');
        afirmar.igual(PRECISAO_MAX, 15, 'limite de precisão');
        afirmar.ok(leituraBoa({ lat: 1, lon: 1, precisao: 15 }) && !leituraBoa({ lat: 1, lon: 1, precisao: 15.1 }), 'até 15 m');

        const m = mediaLeituras([{ lat: -7, lon: -35, precisao: 2 }, { lat: -7.0001, lon: -35, precisao: 4 }, { lat: -8, lon: -36, precisao: 40 }]);
        afirmar.igual(m.n, 2, 'a leitura de 40 m fica de fora');
        afirmar.perto(m.lat, -7 - 0.0001 * (1 / 16) / (1 / 4 + 1 / 16), 1e-12, 'média ponderada pelo inverso do quadrado da precisão');
        afirmar.perto(m.precisao, 3, 1e-9, 'precisão média');
        afirmar.ok(m.dispersaoM > 0 && m.dispersaoM < 11, 'dispersão em metros');
        afirmar.igual(mediaLeituras([{ lat: 1, lon: 1, precisao: 30 }]), null, 'nenhuma leitura boa');

        const a = { lat: -7, lon: -35, precisao: 3 };
        afirmar.ok(entraNaTrilha(null, a), 'primeiro ponto entra');
        afirmar.ok(!entraNaTrilha(a, { lat: -7.00001, lon: -35, precisao: 3 }), 'parado (1 m) não entra');
        afirmar.ok(entraNaTrilha(a, { lat: -7.0001, lon: -35, precisao: 3 }), '11 m entra');
        afirmar.ok(!entraNaTrilha(a, { lat: -7.001, lon: -35, precisao: 20 }), 'leitura ruim não entra');

        afirmar.igual(textoCoordenada(-7.1234567, -34.5, 'decimal'), '-7,123457°, -34,500000°', 'graus decimais');
        afirmar.ok(/^7°07'24,44"S, 34°30'00,00"W$/.test(textoCoordenada(-7.123456, -34.5, 'gms')), 'graus, minutos e segundos: ' + textoCoordenada(-7.123456, -34.5, 'gms'));
        afirmar.ok(/^UTM 25S \d{3}\.\d{3} E 9\.\d{3}\.\d{3} N$/.test(textoUtm(-7.1, -34.9)), 'UTM: ' + textoUtm(-7.1, -34.9));
        afirmar.igual(textoArea(12345.678, 'ha'), '1,2346 ha (12.345,68 m²)', 'área em ha');
        afirmar.igual(textoArea(12345.678, 'm2'), '12.345,68 m² (1,2346 ha)', 'área em m²');
        afirmar.igual(coordenadaParaCopiar(-7.1, -34.9), '-7.100000, -34.900000', 'coordenada para copiar');
        const { textoDistancia } = await modulo('js/nucleo/geo/textos.js');
        afirmar.igual([textoDistancia(1234.5), textoDistancia(12345.6), textoDistancia(12345.6, 'm'), textoDistancia(1234.5, 'km')],
            ['1.234,50 m', '12,346 km', '12.345,60 m', '1,235 km'], 'unidade de comprimento (automática, m e km)');

        // preferências: padrão dos rótulos (polígono: área; linha: segmentos; ponto: nº) e valores estranhos voltam ao padrão
        const { sanearPreferencias } = await modulo('js/persistencia/preferencias.js');
        const padrao = sanearPreferencias({});
        afirmar.igual(padrao.rotulos, { poligono: { area: true, perimetro: false, segmento: false, vertice: false },
            linha: { total: false, segmento: true, vertice: false }, ponto: { numero: true, coordenadas: false } }, 'rótulos padrão');
        const lida = sanearPreferencias({ area: 'acre', rotulos: { poligono: { area: false, vertice: true, x: true }, linha: 'sim', ponto: { numero: 1 } } });
        afirmar.igual([lida.area, lida.rotulos.poligono, lida.rotulos.linha.segmento, lida.rotulos.ponto.numero],
            ['ha', { area: false, perimetro: false, segmento: false, vertice: true }, true, true], 'rótulos lidos e saneados');
    }
};

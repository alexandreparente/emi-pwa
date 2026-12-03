const path = require('path');
const { pathToFileURL } = require('url');
const { afirmar, RAIZ } = require('../lib');

/* Intervalo da grade de coordenadas (nucleo/geo/scale.js): uma regra só para todas as escalas, o menor intervalo redondo
 * (1, 2, 2,5 ou 5 × 10^k m) com linhas a pelo menos GRADE_MIN_MM no papel (antes, 1:7500 saía com 100 m, 13 mm). */
module.exports = {
    nome: 'Grade: intervalo redondo com espaço mínimo no papel, em qualquer escala',
    async run() {
        const { GRADE_MIN_MM, gradeAuto, intervaloGrade } = await import(pathToFileURL(path.join(RAIZ, 'js/nucleo/geo/scale.js')).href);
        const com40 = { 1000: 50, 2000: 100, 2500: 100, 3000: 200, 5000: 200, 7500: 500, 10000: 500, 15000: 1000, 20000: 1000, 25000: 1000, 50000: 2000, 100000: 5000, 250000: 10000 };
        for (const [den, v] of Object.entries(com40)) afirmar.igual(gradeAuto(Number(den), 40), v, `1:${den} com 40 mm`);
        afirmar.igual(gradeAuto(7500, 30), 250, '1:7500 com mínimo de 30 mm');
        // o espaço no papel nunca fica abaixo do mínimo configurado, e o intervalo é sempre redondo
        for (const den of [500, 1000, 1500, 3000, 4000, 7500, 12500, 15000, 20000, 30000, 75000, 150000, 500000, 1000000]) {
            const v = intervaloGrade(den), mm = v * 1000 / den;
            afirmar.ok(mm >= GRADE_MIN_MM - 1e-9, `1:${den}: ${v} m dá ${mm} mm no papel`);
            const m = v / Math.pow(10, Math.floor(Math.log10(v)));
            afirmar.ok([1, 2, 2.5, 5].some(x => Math.abs(x - m) < 1e-9), `1:${den}: ${v} m é redondo`);
        }
        // o intervalo definido no modelo tem prioridade
        afirmar.igual(intervaloGrade(7500, { 7500: 250 }), 250, 'intervalo do modelo');
    }
};

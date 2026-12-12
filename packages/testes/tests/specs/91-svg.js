/* Regras de SVG (nucleo/util/svg.js, compartilhado): o que um SVG de logotipo ou de seta de norte pode ter. */
const path = require('path');
const { pathToFileURL } = require('url');
const { afirmar, RAIZ } = require('../lib');

module.exports = {
    nome: 'SVG: formato exigido e conteúdo ativo recusado (logotipos e setas de norte)',
    async run() {
        const { svgProblem, svgTemConteudoAtivo, SVG_MAX_BYTES } = await import(pathToFileURL(path.join(RAIZ, 'base/nucleo/util/svg.js')).href);
        const ok = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>';
        afirmar.igual(svgProblem(ok), '', 'SVG válido');
        const casos = [
            ['texto', 'não é um SVG'],
            ['<svg viewBox="0 0 1 1"></svg>', 'xmlns'],
            ['<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'viewBox'],
            [ok.replace('<rect', '<script>alert(1)</script><rect'), 'scripts'],
            [ok.replace('<rect', '<foreignObject><div/></foreignObject><rect'), 'scripts'],
            [ok.replace('<rect', '<rect onload="x()"'), 'scripts'],
            [ok.replace('<rect', '<a href="javascript:x()"><rect'), 'scripts'],
            [ok + ' '.repeat(SVG_MAX_BYTES), 'maior que']
        ];
        for (const [svg, motivo] of casos) afirmar.ok(svgProblem(svg).includes(motivo), `esperado "${motivo}", obtido "${svgProblem(svg)}"`);
        afirmar.ok(svgTemConteudoAtivo('<svg><script/></svg>') && !svgTemConteudoAtivo(ok), 'svgTemConteudoAtivo');
        afirmar.igual(svgProblem(ok, 10), 'o SVG é maior que 0.009765625 KB.', 'limite parametrizado');
    }
};

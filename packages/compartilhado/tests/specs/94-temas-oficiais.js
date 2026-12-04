const fs = require('fs'), path = require('path');
const { abrir, afirmar, RAIZ } = require('../lib');

/* Temas oficiais (catalogos/criar-temas-oficiais.js): cada tema do temas.json vira uma opção do combobox,
 * o CSS dele existe e define todas as variáveis obrigatórias do modelo do app; o padrão vem selecionado. */
module.exports = {
    nome: 'Temas oficiais: opções, CSS e variáveis obrigatórias de cada tema oficial',
    async run(ctx) {
        if (!fs.existsSync(path.join(RAIZ, 'itens/temas/temas.json'))) return;   // aplicativo sem temas (EMIMap)
        const dir = path.join(RAIZ, 'itens/temas');
        const cfg = JSON.parse(fs.readFileSync(path.join(dir, 'temas.json'), 'utf8'));
        const { page, erros } = await abrir(ctx, fs.existsSync(path.join(__dirname, '../fixtures/area.kml')) ? { kml: 'area.kml' } : {});
        const r = await page.evaluate(async () => {
            const { officialThemes, temaPadraoOficial } = await import('/js/catalogos/temas.js');
            const { MODELO } = await import('/js/nucleo/tema/campos-tema.js');
            const sel = document.querySelector('#tema, #report-theme');
            return { oficiais: officialThemes().map(t => t.id), padrao: temaPadraoOficial(), opcoes: [...sel.options].map(o => o.value), obrig: MODELO.obrigatorias };
        });
        afirmar.igual(r.oficiais, cfg.temas.map(t => t.id), 'temas oficiais = temas.json');
        afirmar.ok(r.opcoes.includes(r.padrao) && r.padrao === cfg.padrao, 'tema padrão existe: ' + r.padrao);
        const faltas = [];
        for (const t of cfg.temas) {
            const css = fs.readFileSync(path.join(dir, t.arquivo), 'utf8');
            r.obrig.forEach(v => { if (!css.includes(v)) faltas.push(`${t.id}: ${v}`); });
        }
        afirmar.ok(!faltas.length, 'variáveis obrigatórias ausentes: ' + faltas.join(', '));
        afirmar.semErros(erros);
        await page.close();
    }
};

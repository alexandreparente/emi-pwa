/* Modelo de tema (nucleo/tema/campos-tema.js, de cada app): a lista de variáveis do editor é a mesma que o validador, o
 * modelo de tema (_tema.css) e o CSS do papel usam. Vale para os dois apps (teste compartilhado). */
const fs = require('fs'), path = require('path');
const { pathToFileURL } = require('url');
const { afirmar, RAIZ } = require('../lib');

const listar = (dir) => fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => d.isDirectory() ? listar(path.join(dir, d.name)) : [path.join(dir, d.name)]) : [];

module.exports = {
    nome: 'Temas: campos do editor, validador, modelo de tema e CSS do papel dizem o mesmo',
    async run() {
        if (!fs.existsSync(path.join(RAIZ, 'js/nucleo/tema/campos-tema.js'))) return;   // aplicativo sem temas (EMIMap)
        const { MODELO } = await import(pathToFileURL(path.join(RAIZ, 'js/nucleo/tema/campos-tema.js')).href);
        const { validateThemeCss } = await import(pathToFileURL(path.join(RAIZ, 'base/nucleo/tema/theme-css.js')).href);
        const problemas = [];

        // 1. cada campo tem nome --rp-*, rótulo e tipo conhecido
        const TIPOS = ['fonte', 'cor', 'coralfa', 'borda', 'medida', 'padding', 'tamanho', 'numero', 'texto', 'sel'];
        for (const x of MODELO.TODAS) {
            if (!/^--rp-[\w-]+$/.test(x.v)) problemas.push(`${x.v}: nome inválido`);
            if (!x.rot) problemas.push(`${x.v}: sem rótulo`);
            if (!TIPOS.includes(x.tipo)) problemas.push(`${x.v}: tipo desconhecido (${x.tipo})`);
            if (x.tipo === 'sel' && !(x.opcoes && x.opcoes.length)) problemas.push(`${x.v}: sel sem opções`);
        }

        // 2. toda variável do editor é usada pelo CSS do papel ou pelo código (senão o campo não tem efeito)
        const fontes = [...listar(path.join(RAIZ, 'css')), ...listar(path.join(RAIZ, 'js'))].filter(f => /\.(css|js)$/.test(f) && !f.endsWith(path.join('nucleo', 'tema', 'campos-tema.js')));
        const texto = fontes.map(f => fs.readFileSync(f, 'utf8')).join('\n');
        for (const x of MODELO.TODAS) if (!texto.includes(x.v)) problemas.push(`${x.v}: nenhum CSS ou código usa esta variável`);

        // 3. o modelo de tema (_tema.css) passa no validador e define as obrigatórias
        const modelo = fs.readFileSync(path.join(RAIZ, 'itens/temas/_tema.css'), 'utf8');
        const t = validateThemeCss(modelo, MODELO.obrigatorias);
        if (!t.ok) problemas.push('_tema.css: ' + t.problems.join(' | '));

        // 4. os temas do catálogo passam no validador
        const indice = JSON.parse(fs.readFileSync(path.join(RAIZ, 'itens/temas/temas.json'), 'utf8'));
        for (const tm of indice.temas) {
            const r = validateThemeCss(fs.readFileSync(path.join(RAIZ, 'itens/temas', tm.arquivo), 'utf8'), MODELO.obrigatorias);
            if (!r.ok) problemas.push(`${tm.arquivo}: ${r.problems.join(' | ')}`);
        }

        // 5. o CSS gerado a partir dos valores iniciais é aceito pelo validador
        const gerado = MODELO.gerarTemaCss('teste-modelo', MODELO.valoresIniciais());
        const g = validateThemeCss(gerado, MODELO.obrigatorias);
        if (!g.ok) problemas.push('CSS gerado: ' + g.problems.join(' | '));

        afirmar.ok(!problemas.length, problemas.length + ' problemas:\n  ' + problemas.slice(0, 30).join('\n  '));
    }
};

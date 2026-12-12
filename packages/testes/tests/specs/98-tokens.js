/* Verificação estática dos CSS da interface (regras em css/tokens.css):
 *  - cores só por token --ui-* (sem hex nem rgb/rgba literais);
 *  - sem tokens do DS direto (gray, blue, spacing-scale, font-size-scale...): passam por --ui-*;
 *  - sem px onde há token (padding/margin/gap, font-size, border-radius);
 *  - o papel (css/report.css, variáveis --rp-*) e a interface (--ui-*) não se misturam;
 *  - seletores `.br-*` (componentes do DS) só em componentes/, nos editores (editores/ do app e de modulos/) e em ds-ajustes.css.
 * Os CSS compartilhados estão em base/interface/css/, base/interface/componentes/ e base/modulos/editores/ (docs/adr/0013).
 * Qualquer violação falha o teste. */
const fs = require('fs'), path = require('path');
const { afirmar } = require('../lib');

const RAIZ = path.resolve(__dirname, '../..');
const lerCss = (rel) => fs.readFileSync(path.join(RAIZ, rel), 'utf8').replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
function listar(dir) { const d = path.join(RAIZ, dir); return fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? listar(path.join(dir, e.name)) : e.name.endsWith('.css') ? [path.join(dir, e.name)] : []) : []; }

const INTERFACE = [...listar('css'), ...listar('base/interface/css'), ...listar('js/editores'), ...listar('base/modulos/editores'), ...listar('base/interface/componentes')].filter(f => !/css[\\/](tokens|tokens-app|report)\.css$/.test(f));
const ESP = ['2', '4', '6', '8', '10', '12', '16', '24', '32'], FONTE = ['10', '12', '13', '14', '16', '18'], RAIO = ['4', '8'];
const DS = /var\(--(gray|pure|blue|red|yellow|green|orange|magenta|spacing-scale|font-size-scale|font-weight|surface-rounder|surface-rounded|surface-shadow)[a-z0-9-]*/;

module.exports = {
    nome: 'Tokens: CSS da interface só usa --ui-*; papel e interface separados; .br-* isolado',
    async run() {
        const falhas = [];
        for (const f of INTERFACE) {
            const linhas = lerCss(f).split('\n');
            linhas.forEach((l, i) => {
                const onde = `${f}:${i + 1}`;
                const rp = l.includes('--rp-');   // sobrescreve o tema do papel dentro de uma prévia: não conta
                if (!rp && /#[0-9a-fA-F]{3,8}\b(?![\w-])/.test(l.replace(/url\([^)]*\)/g, '').replace(/[.#][\w-]+\s*[,{]/g, ''))) falhas.push(`${onde} cor hex`);
                if (/rgba?\(\s*\d/.test(l)) falhas.push(`${onde} rgb literal`);
                if (DS.test(l.replace(/^\s*--[\w-]+\s*:/, ''))) falhas.push(`${onde} token do DS direto (use --ui-*)`);
                for (const m of l.matchAll(/(?<![\w-])(padding|margin|gap|row-gap|column-gap|font-size|border[\w-]*radius)[\w-]*\s*:([^;}]*)/g)) {
                    const prop = m[1], lista = prop === 'font-size' ? FONTE : prop.endsWith('radius') ? RAIO : ESP;
                    for (const v of m[2].matchAll(/(?<![\w.-])(\d+)px/g)) if (lista.includes(v[1])) falhas.push(`${onde} ${prop}: ${v[1]}px tem token`);
                }
                if (/\.br-[\w-]/.test(l) && !/^(base[\\/]interface[\\/])?componentes[\\/]/.test(f) && !/^(js|base[\\/]modulos)[\\/]editores[\\/]/.test(f) && !/ds-ajustes(-app)?\.css$/.test(f) && /\{|,\s*$/.test(l)) falhas.push(`${onde} seletor .br-* fora de componentes/, editores/ e ds-ajustes.css`);
            });
        }
        const papel = fs.existsSync(path.join(RAIZ, 'css/report.css')) ? lerCss('css/report.css') : '';   // o EMIMap não tem papel
        if (/var\(--ui-/.test(papel)) falhas.push('css/report.css usa token da interface (--ui-*)');
        papel.split('\n').forEach((l, i) => { if (/\.br-[\w-]/.test(l) && /\{|,\s*$/.test(l)) falhas.push(`css/report.css:${i + 1} seletor .br-* no papel (a interface fica em app.css e ds-ajustes-app.css)`); });
        for (const f of INTERFACE) if (/var\(--rp-/.test(lerCss(f))) falhas.push(`${f} usa variável do papel (--rp-*)`);
        afirmar.ok(!falhas.length, `${falhas.length} violações:\n  ` + falhas.slice(0, 40).join('\n  '));
    }
};

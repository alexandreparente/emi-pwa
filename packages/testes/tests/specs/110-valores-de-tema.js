/* V7. Valores de tema em tokens (docs/plano/F2.md, seção 5; docs/plano/verificacoes.md): nos CSS da interface do app
 * montado, propriedades de tema não usam valor literal: cor (hex, rgb, hsl), px em font-size, espaçamento (padding,
 * margin, gap, letter-spacing) e raio, e opacity numérica. Usam var(--ui-*) (ou variável do DS dentro de tokens).
 * Ficam de fora: tokens.css e tokens-app.css (onde os valores moram), o papel impresso (report.css, --rp-*), definição
 * de variável local (--x: ...) e o que está dentro de var(), url() e calc() com token. Sempre permitidos: 0, 1px de
 * filete e 50%.
 * EXCECOES: literais conhecidos, cada um com o item do plano que decide o destino dele (F2b: C5, C7, C10, C17) ou o
 * motivo de ficar. Catraca: a lista só diminui; uma exceção que não aparece mais (num arquivo que existe neste app)
 * vira aviso, para sair da lista. */
const fs = require('fs'), path = require('path');
const { afirmar } = require('../lib');

const RAIZ = path.resolve(__dirname, '../..');
const PASTAS = ['css', 'js/editores', 'interface/css', 'interface/componentes', 'modulos/editores'];
const FORA = /(^|\/)(tokens|tokens-app|report)\.css$/;
/** [arquivo no app montado, propriedade, valor literal, item do plano ou motivo, app (só nos arquivos do app)] */
const APP = path.basename(RAIZ);
const EXCECOES = [
    ['interface/css/base.css', 'padding', '5px', 'C7'],
    ['interface/css/base.css', 'border-radius', '9999px', 'C10'],
    ['interface/componentes/govbr-ds-mod/combobox/combobox.css', 'padding', '29px', 'C7'],
    ['interface/componentes/govbr-ds-mod/combobox/combobox.css', 'margin', '2px', 'C7'],
    ['interface/componentes/govbr-ds-mod/numero/numero.css', 'padding', '40px', 'C7'],
    ['interface/componentes/govbr-ds-mod/select/select.css', 'padding', '64px', 'largura da prévia da rampa de cores, não é espaçamento'],
    ['interface/css/base.css', 'padding', '14px', 'C7'],
    ['interface/css/base.css', 'padding', '20px', 'C7'],
    ['interface/css/base.css', 'margin', '3px', 'C7'],
    ['css/app.css', 'padding', '20px', 'C7', 'emilayout'],
    ['css/camadas.css', 'margin', '3px', 'C7', 'emilayout'],
    ['modulos/editores/temas/editor-temas.css', 'padding', '5px', 'C7'],
    ['css/camadas.css', 'padding', '40px', 'C7', 'emilayout'],
    ['css/camadas.css', 'font-size', '64px', 'C5', 'emilayout'],
    ['css/camadas.css', 'border-radius', '2px', 'C10', 'emilayout'],
    ['css/imagens.css', 'gap', '14px', 'C7', 'emilayout'],
    ['js/editores/modelos/editor-modelos.css', 'padding', '3px', 'C7', 'emilayout'],
    ['js/editores/modelos/editor-modelos.css', 'font-size', '20px', 'C5', 'emilayout'],
    ['css/app.css', 'padding', '40px', 'C7', 'emiphoto'],
    ['css/app.css', 'font-size', '64px', 'C5', 'emiphoto'],
    ['css/app.css', 'font-size', '26px', 'C5', 'emimap'],
    ['css/app.css', 'border-radius', '2px', 'C10', 'emimap'],
    ['interface/css/ds-ajustes.css', 'opacity', '0.55', 'C17'],
    ['interface/css/ds-ajustes.css', 'opacity', '.6', 'C17'],
    ['interface/css/ds-ajustes.css', 'opacity', '.45', 'C17'],
    ['interface/css/sidebar.css', 'opacity', '0.55', 'C17'],
    ['css/ds-ajustes-app.css', 'opacity', '.55', 'C17', 'emilayout'],
    ['interface/css/settings.css', 'opacity', '.5', 'C17'],
    ['interface/componentes/govbr-ds-mod/carrossel/carrossel.css', 'opacity', '.35', 'C17'],
    ['interface/componentes/govbr-ds-mod/cor/cor.css', 'opacity', '.5', 'C17'],
    ['interface/componentes/govbr-ds-mod/lista-itens/lista-itens.css', 'opacity', '0.4', 'C17'],
    ['interface/componentes/govbr-ds-mod/upload/upload.css', 'opacity', '.5', 'C17'],
    ['css/app.css', 'opacity', '0.35', 'C17', 'emimap'],
    ['css/app.css', 'opacity', '0.5', 'C17', 'emimap'],
];

function listar(dir) {
    const d = path.join(RAIZ, dir);
    if (!fs.existsSync(d)) return [];
    return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name === 'vendor' ? []
        : e.isDirectory() ? listar(dir + '/' + e.name) : e.name.endsWith('.css') ? [dir + '/' + e.name] : []);
}
const PROP = /(?<![\w-])(font-size|letter-spacing|padding(?:-[a-z]+)?|margin(?:-[a-z]+)?|gap|row-gap|column-gap|border(?:-[a-z]+)*-radius|opacity|color|background(?:-color)?|border(?:-[a-z]+)?(?:-color)?|box-shadow|outline(?:-color)?|fill|stroke)\s*:([^;}]*)/g;

/** Literais proibidos de uma declaração: [valor] */
function literais(prop, valor) {
    const v = valor.replace(/var\((?:[^()]|\([^()]*\))*\)/g, ' ').replace(/url\([^)]*\)/g, ' ');
    const achados = [...v.matchAll(/#[0-9a-fA-F]{3,8}\b|\b(?:rgb|hsl)a?\([^)]*\)/g)].map(m => m[0]);
    if (/^(font-size|letter-spacing|padding|margin|gap|row-gap|column-gap)|radius$/.test(prop))
        achados.push(...[...v.matchAll(/(?<![\w.-])-?(\d*\.?\d+)px\b/g)].filter(m => !['0', '1'].includes(m[1])).map(m => m[0].replace(/^-/, '')));
    if (prop === 'opacity' && /^\s*\.?\d/.test(v) && !/^\s*[01]\s*$/.test(v)) achados.push(v.trim());
    return achados;
}

module.exports = {
    nome: 'Valores de tema em tokens: cor, fonte, espaçamento, raio e opacidade sem literal fora de tokens',
    async run() {
        const falhas = [], vistas = new Set();
        const arquivos = PASTAS.flatMap(listar).filter(f => !FORA.test(f));
        for (const f of arquivos) {
            const t = fs.readFileSync(path.join(RAIZ, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
            t.split('\n').forEach((l, i) => {
                if (/^\s*--[\w-]+\s*:/.test(l)) return;
                for (const [, prop, valor] of l.matchAll(PROP)) for (const lit of literais(prop, valor)) {
                    const prefixo = prop.replace(/-(top|right|bottom|left|inline|block)(-(start|end))?$/, '');
                    const e = EXCECOES.find(([a, p, x, , app]) => a === f && (!app || app === APP) && (p === prop || p === prefixo) && x === lit);
                    if (e) vistas.add(e); else falhas.push(`${f}:${i + 1} ${prop}: ${lit} (use um token --ui-*)`);
                }
            });
        }
        afirmar.ok(!falhas.length, `${falhas.length} valor(es) literal(is) de tema:\n  ` + falhas.join('\n  '));
        const avisos = EXCECOES.filter(e => !vistas.has(e) && (!e[4] || e[4] === APP) && fs.existsSync(path.join(RAIZ, e[0])))
            .map(e => `exceção que não existe mais (tire de EXCECOES): ${e.join(' ')}`);
        return { avisos };
    }
};

/* Infraestrutura dos testes: servidor estático, abertura do app e asserções mínimas. */
const fs = require('fs');
const path = require('path');
const servidor = require('./servidor.cjs');

const RAIZ = path.resolve(__dirname, '..');

/** Serve a pasta do aplicativo numa porta livre de 127.0.0.1 (servidor único do projeto: tests/servidor.cjs). */
const servir = () => servidor.servir({ raiz: RAIZ, indice: 'app.html' });

const espera = (ms) => new Promise(r => setTimeout(r, ms));

/** Erros de página e de console (ignora falhas de rede externas, que não existem no ambiente de teste). */
function coletarErros(page) {
    const erros = [];
    page.on('pageerror', e => erros.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/ERR_TUNNEL|ERR_NAME|ERR_INTERNET|Failed to load resource/.test(m.text())) erros.push(m.text()); });
    return erros;
}

/** Abre o app e devolve a página e a lista de erros. */
async function abrir(ctx, { largura = 1600, altura = 1000 } = {}) {
    const page = await ctx.browser.newPage({ viewport: { width: largura, height: altura }, reducedMotion: 'reduce' })   // sem as animações dos grupos da caixa de ferramentas;
    const erros = coletarErros(page);
    await page.goto(ctx.url + '/app.html');
    await page.waitForFunction(() => document.querySelectorAll('.br-select').length > 0, null, { timeout: 15000 });
    return { page, erros };
}

/** Define o valor de um <select> (inclusive o br-select) como o app espera: value + "change". */
async function escolher(page, id, valor) {
    await page.evaluate(([i, v]) => { const s = document.getElementById(i); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, [id, valor]);
}

class Falha extends Error {}
const afirmar = {
    ok(cond, msg) { if (!cond) throw new Falha(msg); },
    igual(real, esperado, msg) { if (JSON.stringify(real) !== JSON.stringify(esperado)) throw new Falha(`${msg}: esperado ${JSON.stringify(esperado)}, obtido ${JSON.stringify(real)}`); },
    perto(real, esperado, tol, msg) { if (!(Math.abs(real - esperado) <= tol)) throw new Falha(`${msg}: esperado ≈${esperado} (±${tol}), obtido ${real}`); },
    semErros(erros) { if (erros.length) throw new Falha('erros no console/página: ' + erros.slice(0, 3).join(' | ')); }
};

module.exports = { RAIZ, servir, espera, abrir, escolher, afirmar, Falha };

/** Módulo ES do app (na árvore montada) carregado no Node, com as bibliotecas globais (jsts, proj4, geodesic) que o núcleo usa */
async function modulo(rel) {
    const vm = require('vm'), { pathToFileURL } = require('url');
    if (!globalThis.jsts) vm.runInThisContext(fs.readFileSync(path.join(RAIZ, 'base/nucleo/vendor/jsts/jsts.min.js'), 'utf8'));
    if (!globalThis.proj4) vm.runInThisContext(fs.readFileSync(path.join(RAIZ, 'base/nucleo/vendor/proj4/proj4.js'), 'utf8'));
    if (!globalThis.geodesic) { globalThis.window = globalThis.window || globalThis; vm.runInThisContext(fs.readFileSync(path.join(RAIZ, 'base/nucleo/vendor/geographiclib/geographiclib-geodesic.min.js'), 'utf8')); }
    return import(pathToFileURL(path.join(RAIZ, rel)).href);
}
module.exports.modulo = modulo;

/** Bibliotecas do GeoPackage no Node, as mesmas que o app carrega (plataforma/catalogos/geopackage.js) */
async function libsGeopackage() {
    const { pathToFileURL } = require('url'), VENDOR = path.join(RAIZ, 'base/nucleo/vendor');
    const { WKB, GeoJSON } = await import(pathToFileURL(path.join(VENDOR, 'ol-wkb/ol-wkb.min.js')).href);
    const m = { exports: {} };   // script clássico: em Node, exporta por module.exports (o app montado é "type": "module")
    require('vm').runInThisContext('(function (module, exports, require, __filename, __dirname) {' + fs.readFileSync(path.join(VENDOR, 'sqljs/sql-asm-memory-growth.js'), 'utf8') + '\n})')(m, m.exports, require, path.join(VENDOR, 'sqljs/x.js'), path.join(VENDOR, 'sqljs'));
    return { SQL: await m.exports(), WKB, GeoJSON };
}
module.exports.libsGeopackage = libsGeopackage;

/** Liga Selecionar (o botão liga e desliga: só toca se estiver desligado; ao entrar na edição, o app já pode tê-lo ligado) */
async function ligarSelecionar(page) {
    if (!(await page.$('#ferr-selecionar.ativa'))) await page.click('#ferr-selecionar');
}
module.exports.ligarSelecionar = ligarSelecionar;

/** Escolhe uma aba da barra lateral (Camadas, Tabela ou Identificar: 'camadas' | 'tabela' | 'identificar', ui/partes.js) */
async function aba(page, nome) {
    await page.click(`.painel-aba[data-parte="${nome}"]`);
}
module.exports.aba = aba;

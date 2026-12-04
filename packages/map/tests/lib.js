/* Infraestrutura dos testes: servidor estático, abertura do app e asserções mínimas. */
const http = require('http');
const fs = require('fs');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.kml': 'application/xml', '.topojson': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.txt': 'text/plain', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.pdf': 'application/pdf', '.tif': 'image/tiff' };

/** Serve a pasta do aplicativo em uma porta livre. */
function servir() {
    const srv = http.createServer((req, res) => {
        const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'app.html';
        const arq = path.join(RAIZ, rel);
        if (!arq.startsWith(RAIZ) || !fs.existsSync(arq) || fs.statSync(arq).isDirectory()) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(arq)] || 'application/octet-stream' });
        fs.createReadStream(arq).pipe(res);
    });
    return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${srv.address().port}`, fechar: () => srv.close() })));
}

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
    const page = await ctx.browser.newPage({ viewport: { width: largura, height: altura } });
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
    if (!globalThis.jsts) vm.runInThisContext(fs.readFileSync(path.join(RAIZ, 'vendor/jsts/jsts.min.js'), 'utf8'));
    if (!globalThis.proj4) vm.runInThisContext(fs.readFileSync(path.join(RAIZ, 'vendor/proj4/proj4.js'), 'utf8'));
    if (!globalThis.geodesic) { globalThis.window = globalThis.window || globalThis; vm.runInThisContext(fs.readFileSync(path.join(RAIZ, 'vendor/geographiclib/geographiclib-geodesic.min.js'), 'utf8')); }
    return import(pathToFileURL(path.join(RAIZ, rel)).href);
}
module.exports.modulo = modulo;

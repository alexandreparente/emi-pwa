/* Servidor HTTP estático único do projeto: usado pelos testes (tests/lib.js, porta livre) e pelo `npm run servir`
 * (scripts/servir.mjs, porta fixa). Extensão .cjs: CommonJS também quando lido de packages/ (o package.json da raiz é "type": "module"). Escuta só em 127.0.0.1, responde com Cache-Control: no-store (o navegador sempre
 * pede a versão atual de cada arquivo) e se identifica pelo cabeçalho X-Servidor, para scripts/servir.mjs reconhecer
 * uma instância já em execução na porta.
 * Recebe a pasta a servir, a porta (0 = livre) e o arquivo da raiz; devolve { url, porta, fechar }.
 * Sem dependências: só node:http, node:fs e node:path. */
const http = require('http');
const fs = require('fs');
const path = require('path');

const ASSINATURA = 'emi-pwa';
const MIME = {
    '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
    '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.webp': 'image/webp', '.ico': 'image/x-icon', '.kml': 'application/xml', '.xml': 'application/xml', '.topojson': 'application/json',
    '.geojson': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.txt': 'text/plain',
    '.wasm': 'application/wasm', '.pdf': 'application/pdf', '.tif': 'image/tiff', '.zip': 'application/zip'
};

/** Caminho do arquivo pedido dentro de `raiz`, ou null se sair dela ou não existir; pasta devolve o `indice` dela */
function resolver(raiz, url, indice) {
    let rel;
    try { rel = decodeURIComponent(url.split('?')[0].split('#')[0]); } catch { return null; }
    let arq = path.resolve(raiz, '.' + path.posix.normalize('/' + rel));
    const dentro = path.relative(raiz, arq);
    if (dentro.startsWith('..') || path.isAbsolute(dentro)) return null;
    if (fs.existsSync(arq) && fs.statSync(arq).isDirectory()) arq = path.join(arq, indice);
    return fs.existsSync(arq) && fs.statSync(arq).isFile() ? arq : null;
}

/**
 * Serve `raiz` em 127.0.0.1.
 * @param {object} o
 * @param {string} o.raiz pasta servida
 * @param {number} [o.porta=0] 0 escolhe uma porta livre
 * @param {string} [o.indice='index.html'] arquivo servido quando o pedido é uma pasta
 * @returns {Promise<{url:string, porta:number, fechar:() => void}>} rejeita com o erro do listen (ex.: EADDRINUSE)
 */
function servir({ raiz, porta = 0, indice = 'index.html' }) {
    const base = path.resolve(raiz);
    const srv = http.createServer((req, res) => {
        const arq = req.method === 'GET' || req.method === 'HEAD' ? resolver(base, req.url, indice) : null;
        const cab = { 'Cache-Control': 'no-store', 'X-Servidor': ASSINATURA, 'X-Content-Type-Options': 'nosniff' };
        if (!arq) { res.writeHead(404, cab); return res.end(); }
        res.writeHead(200, { ...cab, 'Content-Type': MIME[path.extname(arq).toLowerCase()] || 'application/octet-stream' });
        if (req.method === 'HEAD') return res.end();
        fs.createReadStream(arq).pipe(res);
    });
    return new Promise((ok, falha) => {
        srv.once('error', falha);
        srv.listen(porta, '127.0.0.1', () => {
            const p = srv.address().port;
            ok({ url: `http://127.0.0.1:${p}`, porta: p, fechar: () => srv.close() });
        });
    });
}

module.exports = { servir, ASSINATURA };

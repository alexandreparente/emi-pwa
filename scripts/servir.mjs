#!/usr/bin/env node
/* Serve dist/ em http://localhost:8000 para usar e testar os apps montados (npm run servir monta antes).
 * Usa o mesmo servidor dos testes (packages/compartilhado/tests/servidor.cjs): só 127.0.0.1, Cache-Control: no-store.
 * Se a porta já estiver com este servidor (cabeçalho X-Servidor), só imprime os endereços e sai; se estiver com
 * outro programa, avisa e sai com erro. Não suba outro servidor (python -m http.server etc.).
 *   node scripts/servir.mjs            porta 8000
 *   node scripts/servir.mjs 8080       outra porta
 * Imprime só os endereços localhost dos apps montados em dist/. */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(RAIZ, 'dist');
const { servir, ASSINATURA } = createRequire(import.meta.url)(path.join(RAIZ, 'packages/compartilhado/tests/servidor.cjs'));
const porta = Number(process.argv[2] || 8000);

if (!Number.isInteger(porta) || porta < 1 || porta > 65535) { console.error(`porta inválida: ${process.argv[2]}`); process.exit(1); }
if (!fs.existsSync(DIST)) { console.error('dist/ não existe: rode antes node scripts/montar.mjs (ou npm run servir)'); process.exit(1); }

const enderecos = () => {
    const apps = fs.readdirSync(DIST).filter(n => fs.existsSync(path.join(DIST, n, 'app.html')));
    return apps.map(a => `http://localhost:${porta}/${a}/app.html`).join('\n');
};

/** A porta ocupada responde com a assinatura deste servidor? */
const ehNosso = () => new Promise(ok => {
    const req = http.request({ host: '127.0.0.1', port: porta, method: 'HEAD', path: '/', timeout: 2000 }, r => { r.resume(); ok(r.headers['x-servidor'] === ASSINATURA); });
    req.on('error', () => ok(false));
    req.on('timeout', () => { req.destroy(); ok(false); });
    req.end();
});

try {
    await servir({ raiz: DIST, porta });
    console.log(enderecos());
} catch (e) {
    if (e.code !== 'EADDRINUSE') throw e;
    if (await ehNosso()) { console.log(enderecos()); process.exit(0); }
    console.error(`a porta ${porta} está ocupada por outro programa`);
    process.exit(1);
}

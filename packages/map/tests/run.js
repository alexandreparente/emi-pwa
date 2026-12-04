#!/usr/bin/env node
/* Executa todos os specs de tests/specs/ (ou os filtrados por argumento) em Chromium.
 *   node run.js            -> todos
 *   node run.js titulo     -> só specs cujo nome de arquivo contém "titulo"
 * Requer o pacote `playwright` (npm install em tests/, ou NODE_PATH global). */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { servir } = require('./lib');

(async () => {
    const filtro = process.argv[2];
    const dir = path.join(__dirname, 'specs');
    const specs = fs.readdirSync(dir).filter(f => f.endsWith('.js') && (!filtro || f.includes(filtro))).sort();
    const srv = await servir();
    const browser = await chromium.launch();
    let falhas = 0, avisos = 0;
    for (const f of specs) {
        const spec = require(path.join(dir, f));
        const t0 = Date.now();
        try {
            const info = await spec.run({ browser, url: srv.url });
            const av = (info && info.avisos) || [];
            avisos += av.length;
            console.log(`✓ ${spec.nome} (${Date.now() - t0} ms)${av.length ? ` — ${av.length} aviso(s)` : ''}`);
            av.forEach(a => console.log(`    ⚠ ${a}`));
        } catch (e) {
            falhas++;
            console.log(`✗ ${spec.nome}\n    ${e.message}`);
        }
    }
    await browser.close(); srv.fechar();
    console.log(`\n${specs.length - falhas}/${specs.length} specs ok${avisos ? `, ${avisos} aviso(s)` : ''}`);
    process.exit(falhas ? 1 : 0);
})();

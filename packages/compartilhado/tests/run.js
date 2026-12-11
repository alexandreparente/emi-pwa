#!/usr/bin/env node
/* Executor dos specs de tests/specs/ do app montado (comum aos três apps).
 *   node run.js                 -> todos
 *   node run.js titulo          -> só specs cujo nome de arquivo contém "titulo"
 *   node run.js --estatico      -> só os estáticos: rodam em Node, sem servidor nem navegador
 *   node run.js --navegador     -> só os que abrem o app no Chromium
 *   node run.js --detalhe       -> uma linha por spec, com o tempo (sem a opção: só falhas, avisos e o resumo)
 * Um spec é estático quando a função run não recebe parâmetro (`async run()`); os de navegador recebem o
 * contexto (`async run(ctx)`, com ctx.browser e ctx.url). O Playwright só é carregado se algum spec de navegador
 * for rodar (npm install na raiz do repositório, ou NODE_PATH). Navegador: o Google Chrome instalado no sistema
 * (channel 'chrome'); EMI_NAVEGADOR escolhe outro canal do Playwright (ex.: chromium, se baixado com npx playwright install). */
const fs = require('fs');
const path = require('path');
const { servir } = require('./lib');

(async () => {
    const args = process.argv.slice(2);
    const opcao = (o) => args.includes(o);
    const filtro = args.find(a => !a.startsWith('--'));
    const dir = path.join(__dirname, 'specs');
    const specs = fs.readdirSync(dir).filter(f => f.endsWith('.js') && (!filtro || f.includes(filtro))).sort()
        .map(f => ({ f, spec: require(path.join(dir, f)) }))
        .filter(({ spec }) => {
            const estatico = spec.run.length === 0;
            return opcao('--estatico') ? estatico : opcao('--navegador') ? !estatico : true;
        });
    const comNavegador = specs.some(({ spec }) => spec.run.length > 0);
    let srv = null, browser = null;
    if (comNavegador) {
        const { chromium } = require('playwright');
        srv = await servir();
        const canal = process.env.EMI_NAVEGADOR || 'chrome';
        browser = await chromium.launch(canal === 'chromium' ? {} : { channel: canal });
    }
    let falhas = 0, avisos = 0;
    const t00 = Date.now();
    for (const { spec } of specs) {
        const t0 = Date.now();
        try {
            const info = await spec.run({ browser, url: srv && srv.url });
            const av = (info && info.avisos) || [];
            avisos += av.length;
            if (opcao('--detalhe') || av.length) console.log(`✓ ${spec.nome} (${Date.now() - t0} ms)${av.length ? ` — ${av.length} aviso(s)` : ''}`);
            av.forEach(a => console.log(`    ⚠ ${a}`));
        } catch (e) {
            falhas++;
            console.log(`✗ ${spec.nome}\n    ${e.message}`);
        }
    }
    if (browser) await browser.close();
    if (srv) srv.fechar();
    const app = path.basename(path.resolve(__dirname, '..'));
    console.log(`${app}: ${specs.length - falhas}/${specs.length} specs ok${avisos ? `, ${avisos} aviso(s)` : ''} (${((Date.now() - t00) / 1000).toFixed(1)} s)`);
    process.exit(falhas ? 1 : 0);
})();

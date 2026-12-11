#!/usr/bin/env node
/* Medida M (npm run medir:carregamento): carregamento inicial de cada app montado em viewport de celular (390×844),
 * com a rede limitada pelo Chrome DevTools Protocol, em dois perfis:
 *   (a) RTT 150 ms, 10 Mbit/s       (b) rede degradada: RTT 400 ms, 400 kbit/s
 * Primeira visita: sem cache e com o service worker bloqueado; endereços fora de 127.0.0.1 (mapa base, fontes
 * externas) são recusados, para a medida não depender da internet.
 * Imprime uma tabela por perfil com a mediana de N cargas (padrão 3): FCP, tempo até o botão hamburger visível
 * (.painel-alternar com caixa não nula), requisições iniciadas antes do FCP e profundidade da cadeia de requisições
 * até o botão (pela cadeia de iniciadores do CDP: HTML → script → import...; heurística).
 * Não é teste: não falha. Monta os apps antes (scripts/montar.mjs), a menos que --dist aponte outra pasta já montada
 * (ex.: o dist/ de um worktree de outro commit, para medir o antes).
 *   node scripts/medir-carregamento.mjs [apps...] [--cargas=N] [--perfil=a|b] [--dist=pasta]
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const { servir } = require(path.join(RAIZ, 'packages/compartilhado/tests/servidor.cjs'));

const args = process.argv.slice(2);
const valor = (nome, padrao) => (args.find(a => a.startsWith(`--${nome}=`)) || '').split('=')[1] || padrao;
const CARGAS = Number(valor('cargas', 3));
const PERFIS = { a: { nome: '(a) RTT 150 ms, 10 Mbit/s', latency: 150, kbps: 10000 }, b: { nome: '(b) RTT 400 ms, 400 kbit/s', latency: 400, kbps: 400 } };
const perfis = valor('perfil', '') ? [valor('perfil')] : ['a', 'b'];
const todos = fs.readdirSync(path.join(RAIZ, 'packages')).filter(n => fs.existsSync(path.join(RAIZ, 'packages', n, 'manifest.webmanifest')));
const apps = args.filter(a => !a.startsWith('--'));
const escolhidos = apps.length ? apps : todos;

const DIST = valor('dist', '') ? path.resolve(valor('dist')) : path.join(RAIZ, 'dist');
if (!valor('dist', '')) {
    const montagem = spawnSync(process.execPath, [path.join(RAIZ, 'scripts/montar.mjs'), ...escolhidos], { cwd: RAIZ, encoding: 'utf8' });
    if (montagem.status !== 0) { process.stderr.write(montagem.stderr); process.exit(1); }
}

/** Marca, no tempo da página, o FCP e o primeiro quadro com o botão hamburger visível */
function sondar() {
    window.__medida = { fcp: null, botao: null };
    new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') window.__medida.fcp = e.startTime; })
        .observe({ type: 'paint', buffered: true });
    const quadro = () => {
        const b = document.querySelector('.painel-alternar');
        const r = b && b.getBoundingClientRect();
        if (r && r.width > 0 && r.height > 0 && getComputedStyle(b).visibility !== 'hidden') { window.__medida.botao = performance.now(); return; }
        requestAnimationFrame(quadro);
    };
    requestAnimationFrame(quadro);
}

async function medir(browser, url, perfil) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, serviceWorkers: 'block', isMobile: true, hasTouch: true });
    await ctx.route(u => !u.href.startsWith(url.split('/').slice(0, 3).join('/')), r => r.abort());
    const page = await ctx.newPage();
    await page.addInitScript(sondar);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    const bps = perfil.kbps * 1000 / 8;
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: perfil.latency, downloadThroughput: bps, uploadThroughput: bps });
    const pedidos = new Map();   // requestId -> { url, pai, inicio }
    const porUrl = new Map();
    let t0 = null;
    cdp.on('Network.requestWillBeSent', e => {
        if (t0 === null) t0 = e.timestamp;
        const ini = e.initiator || {};
        const pai = ini.url || (ini.stack && ini.stack.callFrames && ini.stack.callFrames[0] && ini.stack.callFrames[0].url) || null;
        const p = { url: e.request.url, pai, inicio: (e.timestamp - t0) * 1000 };
        pedidos.set(e.requestId, p);
        if (!porUrl.has(p.url)) porUrl.set(p.url, p);
    });
    await page.goto(url, { waitUntil: 'commit' });
    await page.waitForFunction(() => window.__medida && window.__medida.fcp !== null && window.__medida.botao !== null, null, { timeout: 120000, polling: 100 });
    const m = await page.evaluate(() => window.__medida);
    const profundidade = (p, vistos = new Set()) => {
        if (!p || !p.pai || vistos.has(p.url)) return 1;
        vistos.add(p.url);
        return 1 + profundidade(porUrl.get(p.pai), vistos);
    };
    const antesBotao = [...pedidos.values()].filter(p => p.inicio <= m.botao);
    const res = {
        fcp: m.fcp, botao: m.botao,
        reqFcp: [...pedidos.values()].filter(p => p.inicio <= m.fcp).length,
        cadeia: Math.max(...antesBotao.map(p => profundidade(p)))
    };
    await ctx.close();
    return res;
}

const mediana = (v) => { const s = [...v].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const srv = await servir({ raiz: DIST });
const browser = await chromium.launch(process.env.EMI_NAVEGADOR === 'chromium' ? {} : { channel: process.env.EMI_NAVEGADOR || 'chrome' });
try {
    for (const chave of perfis) {
        const perfil = PERFIS[chave];
        console.log(`\nPerfil ${perfil.nome}; mediana de ${CARGAS} carga(s)`);
        console.log('| App | FCP (ms) | Botão visível (ms) | Requisições até o FCP | Cadeia até o botão |');
        console.log('| --- | ---: | ---: | ---: | ---: |');
        for (const app of escolhidos) {
            const r = [];
            for (let i = 0; i < CARGAS; i++) r.push(await medir(browser, `${srv.url}/emi${app}/app.html`, perfil));
            const md = (k) => Math.round(mediana(r.map(x => x[k])));
            console.log(`| ${({ layout: 'EMILayout', photo: 'EMIPhoto', map: 'EMIMap' })[app] || app} | ${md('fcp')} | ${md('botao')} | ${md('reqFcp')} | ${md('cadeia')} |`);
        }
    }
} finally {
    await browser.close();
    srv.fechar();
}

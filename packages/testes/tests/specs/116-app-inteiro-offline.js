const fs = require('fs'), os = require('os'), path = require('path');
const { createHash } = require('crypto');
const { pathToFileURL } = require('url');
const { afirmar, RAIZ } = require('../lib');
const { servir } = require('../servidor.cjs');

/* A instalação do service worker baixa o aplicativo inteiro (plataforma/sw.js, ADR-0010), nos 3 aplicativos:
 *   - a lista (arquivos-do-app.js, gerada na montagem) tem todos os arquivos que o app pode pedir, com o hash certo;
 *   - uma única visita com internet basta: com o servidor desligado, tudo está na cópia e o app abre;
 *   - versão nova com um arquivo que não confere: a instalação é recusada, e a cópia fica como estava;
 *   - versão nova certa: só o que mudou é baixado, a cópia não muda no meio da abertura e a abertura seguinte, mesmo sem
 *     rede, já é a nova.
 * Usa uma cópia do app montado numa pasta temporária, para publicar as versões novas. */
const CSS = 'base/interface/css/base.css';
const hash = (arq) => 'sha256-' + createHash('sha256').update(fs.readFileSync(arq)).digest('base64');
const listar = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name), rel = path.relative(base, p).split(path.sep).join('/');
    return e.isDirectory() ? (['tests', 'docs'].includes(rel) ? [] : listar(p, base)) : [rel];
});

module.exports = {
    nome: 'Service worker: uma visita guarda o aplicativo inteiro; versão nova inteira ou nenhuma',
    async run(ctx) {
        const { ARQUIVOS } = await import(pathToFileURL(path.join(RAIZ, 'arquivos-do-app.js')).href);
        const fora = listar(RAIZ).filter(f => !(f in ARQUIVOS) && !/\.(md|txt)$|(^|\/)(LICENSE[^/]*|AUTHORS)$/.test(f)).sort();
        afirmar.igual(fora.filter(f => !/^vendor\/pdfjs\/wasm\/\w+\.wasm$/.test(f)), ['arquivos-do-app.js', 'package.json', 'sw.js'], 'arquivos do app fora da lista');
        afirmar.igual(Object.keys(ARQUIVOS).filter(f => ARQUIVOS[f] !== hash(path.join(RAIZ, f))), [], 'hash da lista diferente do arquivo');

        const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'emi-116-'));
        fs.cpSync(RAIZ, pasta, { recursive: true, filter: (o) => path.relative(RAIZ, o) !== 'tests' });
        const publicar = (texto, hashCerto) => {   // troca a folha de estilo e a lista
            fs.appendFileSync(path.join(pasta, CSS), texto);
            const lista = { ...ARQUIVOS, [CSS]: hashCerto ? hash(path.join(pasta, CSS)) : 'sha256-' + 'A'.repeat(43) + '=' };
            fs.writeFileSync(path.join(pasta, 'arquivos-do-app.js'), 'export const ARQUIVOS = ' + JSON.stringify(lista) + ';');
        };
        let srv = await servir({ raiz: pasta });
        const { url, porta } = srv, contexto = await ctx.browser.newContext({ viewport: { width: 1440, height: 900 } });
        try {
            const page = await contexto.newPage(), erros = [];
            page.on('pageerror', e => erros.push(e.message));
            const pronto = () => page.waitForFunction(() => document.querySelectorAll('.br-select').length > 0, null, { timeout: 20000 });
            const marca = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--marca-116').trim());
            const naCopia = () => page.evaluate(async (a) => (await (await caches.match(a)).text()).split('--marca-116').length - 1, CSS);
            /** Procura a versão nova e espera a instalação terminar: 'activated' ou 'redundant' (recusada) */
            const atualizar = () => page.evaluate(async () => {
                const reg = await navigator.serviceWorker.ready, achada = new Promise(r => reg.addEventListener('updatefound', () => r(reg.installing), { once: true }));
                reg.update().catch(() => {});
                const sw = await achada;
                return new Promise(r => { const ver = () => { if (/activated|redundant/.test(sw.state)) r(sw.state); }; sw.addEventListener('statechange', ver); ver(); });
            });

            await page.goto(url + '/app.html'); await pronto();
            await page.evaluate(() => navigator.serviceWorker.ready);
            srv.fechar();
            await page.reload(); await pronto();
            afirmar.igual(await page.evaluate(async (l) => { const r = []; for (const a of l) if (!(await fetch(a).then(x => x.ok, () => false))) r.push(a); return r; }, Object.keys(ARQUIVOS)), [], 'sem rede depois de uma visita: arquivos que faltam');

            srv = await servir({ raiz: pasta, porta });
            await page.reload(); await pronto();
            await page.waitForLoadState('networkidle');   // os pedidos da abertura não entram na conta dos downloads
            publicar('\n:root { --marca-116: ruim; }', false);
            afirmar.igual(await atualizar(), 'redundant', 'arquivo que não confere: instalação recusada');
            afirmar.igual(await naCopia(), 0, 'instalação recusada: a cópia fica como estava');

            publicar('\n:root { --marca-116: nova; }', true);
            const pedidos = [];
            contexto.on('request', r => { if (r.serviceWorker()) pedidos.push(r.url().slice(url.length + 1)); });
            afirmar.igual(await atualizar(), 'activated', 'versão nova instalada');
            const baixados = pedidos.filter(p => p in ARQUIVOS && !/somar-json\.js$/.test(p));   // somar-json.js: import do próprio sw.js
            afirmar.igual(baixados, [CSS], 'só o que mudou é baixado');
            afirmar.igual(await naCopia(), 0, 'a cópia não muda no meio da abertura');
            srv.fechar();
            await page.reload(); await pronto();
            afirmar.igual(await marca(), 'nova', 'a abertura seguinte, sem rede, já é a versão nova');
            afirmar.semErros(erros);
        } finally { await contexto.close(); srv.fechar(); fs.rmSync(pasta, { recursive: true, force: true }); }
    }
};

#!/usr/bin/env node
/* Grava os vídeos do guia a partir de roteiros/.
 *   npm run videos -- --lista            catálogo: página, duração e versão gravada de cada vídeo
 *   npm run videos -- emimap-dividir     grava um ou mais
 *   npm run videos -- emimap             grava os de um aplicativo
 *   npm run videos -- --todos            grava todos
 * Um vídeo só substitui o anterior se o resultado conferir e se tiver até 20 s (ou o `limite` do roteiro). Padrão e revisão: PADRAO.md. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { abrir, duracao, versaoGravada, RAIZ } = require('./gravador.cjs');

const LIMITE = 20;
const SAIDA = path.join(RAIZ, 'site/guia/videos');
const PASTA = path.join(__dirname, 'roteiros');
const APPS = { map: 'EMIMap', layout: 'EMILayout', photo: 'EMIPhoto' };
const nomes = fs.readdirSync(PASTA).filter(f => f.endsWith('.cjs')).map(f => f.slice(0, -4)).sort();
const versao = app => `${APPS[app]} ${JSON.parse(fs.readFileSync(path.join(RAIZ, 'packages', app, 'manifest.webmanifest'))).version}`;
const roteiro = n => require(path.join(PASTA, n + '.cjs'));

function lista() {
    for (const n of nomes) {
        const r = roteiro(n), arq = path.join(SAIDA, n + '.mp4'), tem = fs.existsSync(arq);
        console.log([n, r.titulo, r.pagina, tem ? duracao(arq).toFixed(1) + ' s' : 'sem vídeo', tem ? versaoGravada(arq) || '?' : '-'].join(' | '));
    }
}

async function grava(n) {
    const r = roteiro(n), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'guia-')), arq = path.join(tmp, n + '.mp4');
    const G = await abrir({ app: r.app, tela: r.app === 'map' ? 'pequena' : 'grande', gps: r.gps, instalado: r.instalado });
    try {
        await r.preparar(G);
        await G.iniciar(r.titulo, r.mostra);
        await r.gravar(G);
        const seg = await G.terminar(arq, versao(r.app));
        const falha = await r.conferir(G);
        if (falha) throw new Error('resultado diferente do esperado: ' + JSON.stringify(falha));
        if (G.erros.length) throw new Error('erro no aplicativo: ' + G.erros[0]);
        const limite = r.limite || LIMITE;
        if (seg > limite) throw new Error(`${seg.toFixed(1)} s, acima do limite de ${limite} s`);
        for (const e of ['.mp4', '.webp']) fs.copyFileSync(path.join(tmp, n + e), path.join(SAIDA, n + e));
        console.log(`ok     ${n}  ${seg.toFixed(1)} s`);
        return true;
    } catch (e) {
        console.log(`FALHA  ${n}  ${e.message.split('\n').slice(0, 3).join(' | ')}`);
        await G.page.screenshot({ path: path.join(tmp, 'falha.png') }).catch(() => {});
        console.log(`       tela no momento da falha: ${path.join(tmp, 'falha.png')}`);
        return false;
    } finally { await G.fechar(); }
}

(async () => {
    const args = process.argv.slice(2);
    if (!args.length || args.includes('--lista')) return lista();
    const quais = args.includes('--todos') ? nomes : nomes.filter(n => args.some(a => n === a || n.startsWith(a + '-')));
    if (!quais.length) { console.log('Nenhum roteiro com esse nome. Veja npm run videos -- --lista'); process.exitCode = 1; return; }
    for (const app of new Set(quais.map(n => roteiro(n).app))) execFileSync('node', [path.join(RAIZ, 'scripts/montar.mjs'), app], { cwd: RAIZ, stdio: 'ignore' });
    let falhas = 0;
    for (const n of quais) if (!await grava(n)) falhas++;
    if (falhas) process.exitCode = 1;
})();

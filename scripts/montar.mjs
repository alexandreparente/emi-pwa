#!/usr/bin/env node
/* Monta cada aplicativo em dist/emi<app> (emilayout, emiphoto, emimap): copia os pacotes compartilhados e, por cima,
 * packages/<app>. Sem bundler nem transformação: cada pacote compartilhado vai para uma pasta com o nome dele em base/
 * (packages/nucleo/util/bus.js -> dist/emi<app>/base/nucleo/util/bus.js), que o import map do app.html chama de #nucleo/
 * (docs/adr/0009); as exceções ficam na raiz do app (destinoNoApp, em scripts/lib/imports.mjs). Um mesmo caminho em
 * dois pacotes (compartilhados ou o app) é erro: nada é sobrescrito.
 * Das bibliotecas compartilhadas (nucleo/vendor), cada app recebe só as que usa (scripts/lib/bibliotecas.mjs).
 * Única peça gerada: arquivos-do-app.js, a lista do que o service worker (sw.js) baixa na instalação (ADR-0010).
 * Pacotes compartilhados: os de COMPARTILHADOS (docs/ARQUITETURA.md). Um app é toda pasta de packages/ com manifest.webmanifest.
 *
 *   node scripts/montar.mjs            monta layout e photo em dist/emi<app> (com os testes, para desenvolver)
 *   node scripts/montar.mjs layout     monta só o layout
 *   node scripts/montar.mjs --site     monta também dist/site, o que vai ao GitHub Pages: site/ (página inicial) e cada
 *                                      app em dist/site/emi<app>, sem testes, documentação nem README
 *   node scripts/montar.mjs --dev      monta só dist/site/dev/emi<app>: a versão de desenvolvimento, publicada ao lado da atual, com
 *                                      identificação própria no manifesto e dados à parte no navegador (nucleo/util/edicao.js)
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bibliotecasUsadas } from './lib/bibliotecas.mjs';
import { importsLocais, resolver, destinoNoApp, LISTA_DE_ARQUIVOS } from './lib/imports.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PACOTES = path.join(RAIZ, 'packages');
const DIST = path.join(RAIZ, 'dist');
const SITE = path.join(DIST, 'site');
/** Pacotes comuns aos apps, por finalidade (docs/plano/F1.md); `testes` é o executor e os specs comuns. Os que ainda
 *  não existem são ignorados */
const COMPARTILHADOS = ['nucleo', 'plataforma', 'interface', 'modulos', 'testes']
    .filter(n => fs.existsSync(path.join(PACOTES, n)));
/** Nome do app montado: o do pacote com o prefixo emi (layout -> emilayout), na pasta em dist/ e no endereço do site */
const nomeApp = (app) => 'emi' + app;
const IGNORAR = /(^|[\\/])(\.DS_Store|node_modules|CLAUDE\.md)([\\/]|$)|^vendor[\\/]ibge([\\/]|$)/;   // CLAUDE.md: instruções do Claude Code por pasta (F4), nunca no app montado; vendor/ibge: a fonte de itens/malha-ibge (dividir-malha.mjs)
/** Fora do site publicado: só servem para desenvolver */
const SO_DESENVOLVIMENTO = /^(tests|docs)([\\/]|$)|^(README\.md|package\.json)$/;

/** O que fica fora da lista de arquivos do app (LISTA_DE_ARQUIVOS), importada pelo sw.js: o que o app nunca pede (textos, licenças), o
 *  próprio service worker e o WebAssembly da PDF.js, que sem internet usa os decodificadores em JavaScript */
const FORA_DA_LISTA = /\.(md|txt|wasm)$|(^|[\\/])(LICENSE[^\\/]*|AUTHORS)$|^sw\.js$/;

const args = process.argv.slice(2);
const dev = args.includes('--dev'), site = dev || args.includes('--site');
const VERSAO_DEV = '0.7-dev';
const apps = args.filter(a => !a.startsWith('--'));
const todos = fs.readdirSync(PACOTES).filter(n => fs.existsSync(path.join(PACOTES, n, 'manifest.webmanifest')));
for (const a of apps) if (!todos.includes(a)) { console.error(`app desconhecido: ${a} (opções: ${todos.join(', ')})`); process.exit(1); }

function listar(dir, base = dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
        const p = path.join(dir, e.name);
        return IGNORAR.test(path.relative(base, p)) ? [] : e.isDirectory() ? listar(p, base) : [path.relative(base, p)];
    });
}

/** Arquivos de todos os pacotes compartilhados: destino no app -> origem; o mesmo caminho em dois pacotes é erro */
function arquivosComuns() {
    const comum = new Map(), dono = new Map(), erros = [];
    for (const pacote of COMPARTILHADOS) for (const [g, origem] of arquivosDe(pacote)) {
        const f = destinoNoApp(pacote, g.split(path.sep).join('/')).split('/').join(path.sep);
        if (comum.has(f)) erros.push(`${f} está em ${dono.get(f)}/ e em ${pacote}/`);
        comum.set(f, origem); dono.set(f, pacote);
    }
    if (erros.length) throw new Error('Caminho repetido entre pacotes compartilhados:\n  ' + erros.join('\n  '));
    return comum;
}

/** O compartilhado só importa do compartilhado: o que ele pede a um app chega pelas portas (nucleo/util/portas.js) */
function conferirIsolamento(comum) {
    const caminhos = new Set([...comum.keys()].map(f => f.split(path.sep).join('/')));
    const erros = [];
    for (const arq of caminhos) {
        if (!arq.endsWith('.js') || /(^|\/)(vendor|tests)\//.test(arq)) continue;
        for (const esp of importsLocais(fs.readFileSync(comum.get(arq.split('/').join(path.sep)), 'utf8'))) {
            const alvo = resolver(arq, esp);
            if (alvo !== LISTA_DE_ARQUIVOS && !caminhos.has(alvo)) erros.push(`${arq} importa ${alvo}, que não existe nos pacotes compartilhados (use uma porta)`);
        }
    }
    if (erros.length) throw new Error('O compartilhado depende de arquivos de app:\n  ' + erros.join('\n  '));
}

/** Arquivos de um pacote: destino no app -> origem */
function arquivosDe(pacote) {
    const raiz = path.join(PACOTES, pacote);
    return new Map(listar(raiz).map(f => [f, path.join(raiz, f)]));
}

/** Copia os arquivos (destino relativo -> origem) para `saida`, que é apagada antes */
function copiar(arquivos, saida) {
    fs.rmSync(saida, { recursive: true, force: true });
    for (const [f, origem] of arquivos) {
        const destino = path.join(saida, f);
        fs.mkdirSync(path.dirname(destino), { recursive: true });
        fs.copyFileSync(origem, destino);
    }
}

/** Grava em `saida` a lista dos arquivos do app: caminho -> hash (formato da Subresource Integrity), em ordem */
function gravarLista(arquivos, saida) {
    const lista = [...arquivos].filter(([f]) => !SO_DESENVOLVIMENTO.test(f) && !FORA_DA_LISTA.test(f))
        .map(([f, origem]) => [f.split(path.sep).join('/'), 'sha256-' + createHash('sha256').update(fs.readFileSync(origem)).digest('base64')])
        .sort(([a], [b]) => (a < b ? -1 : 1));
    fs.writeFileSync(path.join(saida, LISTA_DE_ARQUIVOS), '// Gerado por scripts/montar.mjs: o que o service worker baixa na instalação (ADR-0010)\nexport const ARQUIVOS = '
        + JSON.stringify(Object.fromEntries(lista), null, 1) + ';\n');
}

/** Os arquivos do app (destino -> origem) sem as pastas de base/nucleo/vendor/ que ele não usa, nem os módulos compartilhados que as
 *  importam (que ele também não alcança: o leitor vetorial, no EMIPhoto); biblioteca que falta é erro */
function semBibliotecasNaoUsadas(app, tudo) {
    const posix = new Map([...tudo].map(([f, origem]) => [f.split(path.sep).join('/'), origem])), ler = (f) => fs.readFileSync(posix.get(f), 'utf8');
    const { usadas, erros } = bibliotecasUsadas(new Set(posix.keys()), ler);
    if (erros.length) throw new Error(`${app}: bibliotecas compartilhadas:\n  ${erros.join('\n  ')}`);
    const naoUsada = (f) => { const pasta = /^base\/nucleo\/vendor\/([^/]+)\//.exec(f); return !!pasta && !usadas.has(pasta[1]); };
    const importaNaoUsada = (f) => /^base\/.*\.js$/.test(f) && !f.includes('/vendor/') && importsLocais(ler(f)).some(e => naoUsada(resolver(f, e)));
    return new Map([...tudo].filter(([f]) => { const p = f.split(path.sep).join('/'); return !naoUsada(p) && !importaNaoUsada(p); }));
}

/** Manifesto da versão de desenvolvimento: sem id próprio, o navegador a instalaria por cima da publicada */
function manifestoDev(app) {
    const m = JSON.parse(fs.readFileSync(path.join(PACOTES, app, 'manifest.webmanifest'), 'utf8'));
    const arquivo = path.join(DIST, nomeApp(app) + '-dev.webmanifest');
    fs.writeFileSync(arquivo, JSON.stringify({ ...m, id: 'dev/' + m.id, name: m.name + ' (dev)', short_name: m.short_name + ' dev', version: VERSAO_DEV }, null, 2) + '\n');
    return arquivo;
}

/** Monta o app em dist/emi<app>; com --site, também em dist/site/emi<app>, sem os arquivos de desenvolvimento */
function montar(app, comum) {
    const proprio = arquivosDe(app);
    const colisoes = [...proprio.keys()].filter(f => comum.has(f));
    if (colisoes.length) throw new Error(`${app}: arquivos que também existem nos pacotes compartilhados (apague um dos dois):\n  ${colisoes.join('\n  ')}`);
    const tudo = semBibliotecasNaoUsadas(app, new Map([...comum, ...proprio]));
    const saida = path.join(DIST, nomeApp(app));
    copiar(tudo, saida);
    gravarLista(tudo, saida);
    console.log(`${app}: ${tudo.size - proprio.size} arquivos compartilhados + ${proprio.size} próprios -> ${path.relative(RAIZ, saida)}`);
    if (site) {
        const publicado = new Map([...tudo].filter(([f]) => !SO_DESENVOLVIMENTO.test(f)));
        const pasta = path.join(SITE, dev ? 'dev' : '', nomeApp(app));
        if (dev) publicado.set('manifest.webmanifest', manifestoDev(app));
        copiar(publicado, pasta);
        gravarLista(publicado, pasta);
    }
}

const comum = arquivosComuns();
conferirIsolamento(comum);
if (site) {
    fs.rmSync(SITE, { recursive: true, force: true });
    if (!dev) copiar(arquivosDe('../site'), SITE);
}
for (const app of apps.length ? apps : todos) montar(app, comum);
if (site) console.log(`site: ${path.relative(RAIZ, SITE)} (página inicial + ${(apps.length ? apps : todos).map(nomeApp).join(', ')})`);

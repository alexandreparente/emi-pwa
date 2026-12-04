#!/usr/bin/env node
/* Monta cada aplicativo em dist/emi<app> (emilayout, emiphoto, emimap): copia packages/compartilhado e, por cima, packages/<app>.
 * Sem bundler nem transformação: a parte compartilhada é copiada para a mesma posição em que o código a importa.
 * Um arquivo existir nos dois lugares é erro: o compartilhado não pode ser sobrescrito por um app.
 * Um app é toda pasta de packages/ (menos compartilhado) com manifest.webmanifest.
 *
 *   node scripts/montar.mjs            monta layout e photo em dist/emi<app> (com os testes, para desenvolver)
 *   node scripts/montar.mjs layout     monta só o layout
 *   node scripts/montar.mjs --site     monta também dist/site, o que vai ao GitHub Pages: site/ (página inicial) e cada
 *                                      app em dist/site/emi<app>, sem testes, documentação nem README
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PACOTES = path.join(RAIZ, 'packages');
const DIST = path.join(RAIZ, 'dist');
const SITE = path.join(DIST, 'site');
const COMPARTILHADO = 'compartilhado';
/** Nome do app montado: o do pacote com o prefixo emi (layout -> emilayout), na pasta em dist/ e no endereço do site */
const nomeApp = (app) => 'emi' + app;
const IGNORAR = /(^|[\\/])(\.DS_Store|node_modules)([\\/]|$)/;
/** Fora do site publicado: só servem para desenvolver */
const SO_DESENVOLVIMENTO = /^(tests|docs)([\\/]|$)|^README\.md$/;

const args = process.argv.slice(2);
const site = args.includes('--site');
const apps = args.filter(a => !a.startsWith('--'));
const todos = fs.readdirSync(PACOTES).filter(n => n !== COMPARTILHADO && fs.existsSync(path.join(PACOTES, n, 'manifest.webmanifest')));
for (const a of apps) if (!todos.includes(a)) { console.error(`app desconhecido: ${a} (opções: ${todos.join(', ')})`); process.exit(1); }

function listar(dir, base = dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
        const p = path.join(dir, e.name);
        return IGNORAR.test(p) ? [] : e.isDirectory() ? listar(p, base) : [path.relative(base, p)];
    });
}

/** O compartilhado só pode importar do próprio compartilhado: o que ele pede a um app chega pelas portas (js/nucleo/util/portas.js) */
function conferirIsolamento() {
    const comum = new Set(listar(path.join(PACOTES, COMPARTILHADO)).map(f => f.split(path.sep).join('/')));
    const erros = [];
    for (const arq of comum) {
        if (!arq.endsWith('.js') || /^(vendor|tests)\//.test(arq)) continue;
        const texto = fs.readFileSync(path.join(PACOTES, COMPARTILHADO, arq), 'utf8');
        for (const m of texto.matchAll(/(?:import|export)[^'"`;]*?from\s*['"](\.[^'"]+)['"]|import\(\s*['"](\.[^'"]+)['"]\s*\)/g)) {
            const alvo = path.posix.normalize(path.posix.join(path.posix.dirname(arq), m[1] || m[2]));
            if (!comum.has(alvo)) erros.push(`${arq} importa ${alvo}, que não existe em ${COMPARTILHADO}/ (use uma porta)`);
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

/** Monta o app em dist/emi<app>; com --site, também em dist/site/emi<app>, sem os arquivos de desenvolvimento */
function montar(app) {
    const comum = arquivosDe(COMPARTILHADO), proprio = arquivosDe(app);
    const colisoes = [...proprio.keys()].filter(f => comum.has(f));
    if (colisoes.length) throw new Error(`${app}: arquivos que também existem em ${COMPARTILHADO}/ (apague um dos dois):\n  ${colisoes.join('\n  ')}`);
    const tudo = new Map([...comum, ...proprio]);
    const saida = path.join(DIST, nomeApp(app));
    copiar(tudo, saida);
    console.log(`${app}: ${comum.size} arquivos compartilhados + ${proprio.size} próprios -> ${path.relative(RAIZ, saida)}`);
    if (site) {
        const publicado = new Map([...tudo].filter(([f]) => !SO_DESENVOLVIMENTO.test(f)));
        copiar(publicado, path.join(SITE, nomeApp(app)));
    }
}

conferirIsolamento();
if (site) {
    fs.rmSync(SITE, { recursive: true, force: true });
    copiar(arquivosDe('../site'), SITE);
}
for (const app of apps.length ? apps : todos) montar(app);
if (site) console.log(`site: ${path.relative(RAIZ, SITE)} (página inicial + ${(apps.length ? apps : todos).map(nomeApp).join(', ')})`);

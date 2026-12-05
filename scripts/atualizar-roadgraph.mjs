#!/usr/bin/env node
/**
 * Atualiza packages/map/vendor/roadgraph-router a partir do código-fonte do roadgraph-router-v2 (TypeScript).
 *
 *   git clone https://github.com/danieljvsa/roadgraph-router /tmp/roadgraph-router
 *   node scripts/atualizar-roadgraph.mjs /tmp/roadgraph-router
 *
 * Compila só a entrada do navegador (src/index.ts e o que ela importa) para módulos ES2022, um .js por arquivo .ts, sem
 * bundler, e acrescenta ".js" aos imports relativos (o navegador não resolve "./codec" como o TypeScript). O compilador
 * de .osm.pbf (scripts/roadgraph-compile.mjs) é só para Node e não entra. Requer o TypeScript (tsc) no PATH.
 * Depois, confira a versão e o commit em vendor/roadgraph-router/LEIAME.md.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const origem = path.resolve(process.argv[2] || '');
if (!fs.existsSync(path.join(origem, 'src', 'index.ts'))) {
    console.error('Informe a pasta do roadgraph-router (com src/index.ts).');
    process.exit(1);
}
const destino = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'packages', 'map', 'vendor', 'roadgraph-router');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'roadgraph-'));
const saida = path.join(temp, 'saida');
const config = path.join(temp, 'tsconfig.json');
fs.writeFileSync(config, JSON.stringify({
    compilerOptions: {
        target: 'ES2022', module: 'ESNext', moduleResolution: 'bundler', lib: ['ES2022', 'DOM', 'DOM.Iterable'],
        isolatedModules: true, skipLibCheck: true, declaration: false, removeComments: false, outDir: saida, rootDir: path.join(origem, 'src'),
    },
    files: [path.join(origem, 'src', 'index.ts')],
}, null, 2));
execFileSync('tsc', ['-p', config], { stdio: 'inherit' });

const comExtensao = (texto) => texto.replace(/((?:from|import)\s*\(?\s*)(["'])(\.\.?\/[^"']+?)\2/g,
    (m, antes, aspas, caminho) => caminho.endsWith('.js') ? m : `${antes}${aspas}${caminho}.js${aspas}`);

fs.mkdirSync(destino, { recursive: true });
for (const f of fs.readdirSync(destino)) if (f.endsWith('.js')) fs.rmSync(path.join(destino, f));
const arquivos = fs.readdirSync(saida).filter(f => f.endsWith('.js'));
for (const f of arquivos) fs.writeFileSync(path.join(destino, f), comExtensao(fs.readFileSync(path.join(saida, f), 'utf8')));
fs.copyFileSync(path.join(origem, 'LICENSE'), path.join(destino, 'LICENSE'));
fs.rmSync(temp, { recursive: true, force: true });

const pacote = JSON.parse(fs.readFileSync(path.join(origem, 'package.json'), 'utf8'));
let commit = '';
try { commit = execFileSync('git', ['-C', origem, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { /* sem git */ }
console.log(`roadgraph-router ${pacote.version}${commit ? ' (' + commit + ')' : ''}: ${arquivos.length} módulos em ${path.relative(process.cwd(), destino)}`);

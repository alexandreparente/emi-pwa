#!/usr/bin/env node
/* Roda os specs dos apps montados: monta cada app (scripts/montar.mjs) e chama o executor dele
 * (dist/emi<app>/tests/run.js), um app depois do outro.
 *   node scripts/testar.mjs                 estáticos dos 3 apps, depois os de navegador dos 3 (npm test)
 *   node scripts/testar.mjs --estatico      só os estáticos, em Node, sem navegador (npm run test:estatico; usado pelo hook)
 *   node scripts/testar.mjs --navegador     só os de navegador
 *   node scripts/testar.mjs map layout      só esses apps
 * Os specs estáticos leem a árvore montada de cada app (CSS, imports, itens): por isso rodam uma vez por app. Antes deles,
 * os specs estáticos do repositório (testes/estaticos/*.mjs, ex.: dependências entre pacotes), que leem packages/.
 * Imprime só falhas, avisos e uma linha de resumo por app; sai com 1 se algum spec falhar. */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const modos = args.includes('--estatico') ? ['--estatico'] : args.includes('--navegador') ? ['--navegador'] : ['--estatico', '--navegador'];
const repassar = args.filter(a => a === '--detalhe');
const todos = fs.readdirSync(path.join(RAIZ, 'packages')).filter(n => fs.existsSync(path.join(RAIZ, 'packages', n, 'manifest.webmanifest')));
const apps = args.filter(a => !a.startsWith('--'));
for (const a of apps) if (!todos.includes(a)) { console.error(`app desconhecido: ${a} (opções: ${todos.join(', ')})`); process.exit(1); }
const escolhidos = apps.length ? apps : todos;

const rodar = (cmd, cmdArgs, cwd, silencioso) => spawnSync(cmd, cmdArgs, { cwd, stdio: silencioso ? ['ignore', 'pipe', 'inherit'] : 'inherit', encoding: 'utf8' });

const montagem = rodar(process.execPath, [path.join(RAIZ, 'scripts/montar.mjs'), ...escolhidos], RAIZ, true);
if (montagem.status !== 0) process.exit(montagem.status || 1);

let falhou = false;
if (modos.includes('--estatico')) {
    const dir = path.join(RAIZ, 'testes', 'estaticos');
    for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter(n => n.endsWith('.mjs')).sort() : []) {
        if (rodar(process.execPath, [path.join(dir, f)], RAIZ, false).status !== 0) falhou = true;
    }
}
for (const modo of modos) {
    for (const app of escolhidos) {
        const r = rodar(process.execPath, ['run.js', modo, ...repassar], path.join(RAIZ, 'dist', 'emi' + app, 'tests'), false);
        if (r.status !== 0) falhou = true;
    }
}
process.exit(falhou ? 1 : 0);

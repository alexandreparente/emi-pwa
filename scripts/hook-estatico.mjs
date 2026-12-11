#!/usr/bin/env node
/* Hook PostToolUse do Claude Code (.claude/settings.json): depois de cada Edit ou Write num arquivo de packages/,
 * roda os specs estáticos (scripts/testar.mjs --estatico, ~1 s). Recebe na entrada padrão o JSON do hook
 * (tool_input.file_path). Calado quando passa; quando falha, devolve a saída no stderr com código 2, que o
 * Claude Code mostra ao modelo. Arquivo fora de packages/: não faz nada. */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let entrada = '';
for await (const parte of process.stdin) entrada += parte;
let arquivo = '';
try { arquivo = JSON.parse(entrada).tool_input?.file_path || ''; } catch { process.exit(0); }
const rel = path.relative(path.join(RAIZ, 'packages'), path.resolve(RAIZ, arquivo));
if (!arquivo || rel.startsWith('..') || path.isAbsolute(rel)) process.exit(0);

const r = spawnSync(process.execPath, [path.join(RAIZ, 'scripts/testar.mjs'), '--estatico'], { cwd: RAIZ, encoding: 'utf8' });
if (r.status !== 0) {
    process.stderr.write(`Specs estáticos falharam depois de editar ${path.relative(RAIZ, path.resolve(RAIZ, arquivo))}:\n${r.stdout}${r.stderr}`);
    process.exit(2);
}

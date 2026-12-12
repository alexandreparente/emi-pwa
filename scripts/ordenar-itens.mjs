#!/usr/bin/env node
/**
 * Põe as chaves dos arquivos JSON de configuração na ordem padrão e regrava os que mudaram:
 * modelos de layout (itens/modelos/*.json), índice de modelos (modelos.json) e índices de temas (temas.json).
 * A ordem está em packages/nucleo/util/ordem-chaves.js e packages/layout/js/nucleo/layout/modelo-chaves-ordem.js.
 *
 * Uso: node scripts/ordenar-itens.mjs   (ou npm run ordenar)
 * Os specs (`ordem-chaves` e `ordem-modelos`) falham se algum arquivo estiver fora da ordem.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
execFileSync('node', [path.join(RAIZ, 'scripts/montar.mjs')], { stdio: 'ignore' });   // o código de ordem do layout importa o compartilhado pelo caminho de dist/
const dist = (...p) => pathToFileURL(path.join(RAIZ, 'dist/emilayout', ...p)).href;
const { ordenarIndice } = await import(dist('base/nucleo/util/ordem-chaves.js'));
const { ordenarModelo } = await import(dist('js/nucleo/layout/modelo-chaves-ordem.js'));

const alterados = [];
function regravar(arq, ordenar) {
    const txt = fs.readFileSync(arq, 'utf8');
    const novo = JSON.stringify(ordenar(JSON.parse(txt)), null, 2) + '\n';
    if (novo !== txt) { fs.writeFileSync(arq, novo); alterados.push(path.relative(RAIZ, arq)); }
}
for (const app of fs.readdirSync(path.join(RAIZ, 'packages'))) {
    const temas = path.join(RAIZ, 'packages', app, 'itens/temas/temas.json');
    if (fs.existsSync(temas)) regravar(temas, j => ordenarIndice(j, 'temas'));
    const dirModelos = path.join(RAIZ, 'packages', app, 'itens/modelos');
    if (!fs.existsSync(dirModelos)) continue;
    for (const f of fs.readdirSync(dirModelos).filter(x => x.endsWith('.json'))) {
        regravar(path.join(dirModelos, f), f === 'modelos.json' ? j => ordenarIndice(j, 'modelos') : ordenarModelo);
    }
}
console.log(alterados.length ? 'Reordenados:\n  ' + alterados.join('\n  ') : 'Nada a reordenar.');

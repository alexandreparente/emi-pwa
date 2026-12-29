#!/usr/bin/env node
/* Bibliotecas compartilhadas que cada app recebe (scripts/lib/bibliotecas.mjs), num app de faz de conta: a usada pelo <script>, a
 * usada por um carregador alcançado só por import dinâmico ou worker, a que ninguém usa (fica de fora) e a que falta (erro).
 * Imprime só falhas e o resumo; sai com 1 se houver falha. */
import assert from 'node:assert/strict';
import { bibliotecasUsadas } from '../../scripts/lib/bibliotecas.mjs';

const V = 'base/nucleo/vendor/';
const LIBS = { [V + 'proj4/proj4.js']: '', [V + 'jsts/jsts.min.js']: '', [V + 'sqljs/sql.js']: '', [V + 'geotiff/geotiff.js']: '' };
const analisar = (app) => {
    const tudo = { 'sw.js': '', ...LIBS, ...app }, r = bibliotecasUsadas(new Set(Object.keys(tudo)), (f) => tudo[f]);
    return { usadas: [...r.usadas].sort(), erros: r.erros };
};
const html = (...srcs) => srcs.map(s => `<script src="${s}"></script>`).join('\n');

const casos = {
    'script, import dinâmico e worker; comentário não conta': () => assert.deepEqual(analisar({
        'app.html': html(V + 'proj4/proj4.js', 'js/main.js') + `<!-- <script src="${V}geotiff/geotiff.js"></script> -->`,
        'js/main.js': "// geotiff/geotiff.js e GeoTIFF\nimport('./abrir.js'); new Worker(new URL('./w.js', import.meta.url));",
        'js/abrir.js': "import { x } from '#nucleo/gpkg.js';", 'base/nucleo/gpkg.js': "const a = VENDOR + 'sqljs/sql.js'; proj4(a);",
        'js/w.js': "importar('jsts/jsts.min.js');",
    }), { usadas: ['jsts', 'proj4', 'sqljs'], erros: [] }),
    'app sem bibliotecas; módulo não alcançado e palavra num texto não contam': () => assert.deepEqual(analisar({
        'app.html': html('js/main.js') + 'abre GeoTIFF.', 'js/main.js': "const rotulo = 'GeoTIFF';", 'base/nucleo/utm.js': 'globalThis.proj4()',
    }), { usadas: [], erros: [] }),
    'biblioteca usada indiretamente e não carregada: erro': () => {
        const r = analisar({ 'app.html': html('js/main.js'), 'js/main.js': "import '#nucleo/utm.js';", 'base/nucleo/utm.js': 'globalThis.proj4()' });
        assert.equal(r.erros.length, 1); assert.match(r.erros[0], /base\/nucleo\/utm\.js usa proj4/);
    },
    'script que não existe: erro': () => assert.match(analisar({ 'app.html': html(V + 'proj4/outro.js') }).erros[0], /outro\.js, que não existe/),
    'biblioteca nova sem o objeto global declarado: erro': () => assert.match(analisar({ 'app.html': '', [V + 'nova/nova.js']: '' }).erros[0], /^nova: diga/),
};
let falhas = 0;
for (const [nome, caso] of Object.entries(casos)) try { caso(); } catch (e) { falhas++; console.log(`✗ ${nome}\n    ${e.message}`); }
console.log(`bibliotecas: ${falhas ? falhas + ' falha(s)' : 'uso por app ok'}`);
process.exit(falhas ? 1 : 0);

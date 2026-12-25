/* Quais bibliotecas compartilhadas (packages/nucleo/vendor/<pasta>) um app usa: scripts/montar.mjs só copia essas para o app, e
 * a lista do service worker sai menor (ADR-0010). O uso é lido do código que o app alcança, sem lista à mão: os scripts do
 * app.html e o sw.js, os módulos que eles importam e os workers (new URL('./x.js', import.meta.url)).
 * Uma biblioteca é usada quando esse código, sem os comentários, cita um arquivo dela (<pasta>/<arquivo>), como nos <script>
 * do app.html e nos carregadores sob demanda. É erro o código alcançado usar o objeto global de uma biblioteca que
 * ninguém carrega (ex.: um módulo do nucleo que calcula com o proj4, sem o <script> dele no app.html). */
import { importsLocais, resolver, semComentarios } from './imports.mjs';

const VENDOR = 'base/nucleo/vendor/';
/** Objeto global que cada biblioteca define; null: módulo ES, sem objeto global */
const GLOBAL = { proj4: 'proj4', jsts: 'jsts', geotiff: 'GeoTIFF', geographiclib: 'geodesic', 'pdf-lib': 'PDFLib', sqljs: 'initSqlJs', 'ol-wkb': null, 'ol-kml': null, 'ol-ladrilhos': null };

/** Caminhos (POSIX) dos arquivos de código que o app alcança, sem as bibliotecas */
function alcancados(arquivos, ler) {
    const html = ler('app.html').replace(/<!--[\s\S]*?-->/g, '');
    const fila = ['sw.js', ...[...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(m => m[1])], vistos = new Map([['app.html', html]]);
    for (let f = fila.shift(); f; f = fila.shift()) {
        if (vistos.has(f) || !arquivos.has(f) || /(^|\/)vendor\//.test(f)) continue;
        const texto = semComentarios(ler(f));
        vistos.set(f, texto);
        const workers = [...texto.matchAll(/new URL\(\s*'(\.[^']+\.js)'\s*,\s*import\.meta\.url/g)].map(m => m[1]);
        fila.push(...[...importsLocais(texto), ...workers].map(e => resolver(f, e)));
    }
    return vistos;
}

/**
 * @param {Set<string>} arquivos caminhos (POSIX) do app montado, com todas as bibliotecas
 * @param {(f:string) => string} ler texto de um deles
 * @returns {{usadas:Set<string>, erros:string[]}} pastas de base/nucleo/vendor/ que o app usa
 */
export function bibliotecasUsadas(arquivos, ler) {
    const codigo = alcancados(arquivos, ler), usadas = new Set(), erros = [];
    const daPasta = Map.groupBy([...arquivos].filter(f => f.startsWith(VENDOR)).map(f => f.slice(VENDOR.length)), f => f.split('/')[0]);
    for (const [pasta, itens] of daPasta) {
        const scripts = itens.filter(f => /\.m?js$/.test(f));
        if ([...codigo.values()].some(t => scripts.some(s => t.includes(s)))) { usadas.add(pasta); continue; }
        if (!(pasta in GLOBAL)) { erros.push(`${pasta}: diga em scripts/lib/bibliotecas.mjs o objeto global que a biblioteca define`); continue; }
        if (!GLOBAL[pasta]) continue;
        // uso no código (X.y, X(…) ou const { X } = globalThis), não a palavra num texto da tela
        const re = new RegExp(`\\b${GLOBAL[pasta]}\\b(\\s*[.(]|[^}\\n]*\\}\\s*=\\s*globalThis)`);
        const usam = [...codigo].filter(([f, t]) => f !== 'app.html' && re.test(t)).map(([f]) => f);
        if (usam.length) erros.push(`${usam.join(', ')} usa ${GLOBAL[pasta]}, mas nada no app carrega ${VENDOR}${pasta}`);
    }
    const citados = [...codigo.get('app.html').matchAll(/(?:src|href)="(base\/nucleo\/vendor\/[^"]+)"/g)].map(m => m[1]);
    erros.push(...citados.filter(f => !arquivos.has(f)).map(f => `app.html pede ${f}, que não existe`));
    return { usadas, erros };
}

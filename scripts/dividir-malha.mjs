#!/usr/bin/env node
/* Divide a malha municipal do IBGE (packages/layout/vendor/ibge/municipios_br.topojson, a fonte, que não vai ao app) nos arquivos que
 * o EMILayout lê, em packages/layout/itens/malha-ibge/: estados.topojson e um municipios-<UF>.topojson por UF. Só reparte: os arcos
 * (coordenadas), as propriedades e a ordem dos municípios são os da fonte. Rode de novo quando a fonte mudar.
 *
 *   node scripts/dividir-malha.mjs     (testes/estaticos/malha.mjs confere o resultado)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LAYOUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'packages', 'layout');
export const FONTE = path.join(LAYOUT, 'vendor', 'ibge', 'municipios_br.topojson');
export const DESTINO = path.join(LAYOUT, 'itens', 'malha-ibge');

/** Topologia só com as geometrias dadas e os arcos que elas usam (renumerados; ~i = arco i invertido) */
function recortar(topo, nome, geometrias) {
    const novo = new Map(), arcs = [];
    const indice = (i) => {
        const k = i < 0 ? ~i : i;
        if (!novo.has(k)) { novo.set(k, arcs.length); arcs.push(topo.arcs[k]); }
        return i < 0 ? ~novo.get(k) : novo.get(k);
    };
    const trocar = (a) => Array.isArray(a) ? a.map(trocar) : indice(a);
    const geometries = geometrias.map(g => ({ ...g, arcs: trocar(g.arcs) }));
    return { type: 'Topology', metadata: topo.metadata, transform: topo.transform, objects: { [nome]: { type: 'GeometryCollection', geometries } }, arcs };
}

/** @returns {Map<string, object>} nome do arquivo -> topologia */
export function dividir(topo) {
    const { ufs, municipios } = topo.objects, partes = new Map([['estados.topojson', recortar(topo, 'ufs', ufs.geometries)]]);
    for (const { properties: { SIGLA_UF: uf } } of ufs.geometries)
        partes.set(`municipios-${uf}.topojson`, recortar(topo, 'municipios', municipios.geometries.filter(g => g.properties.SIGLA_UF === uf)));
    return partes;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    fs.mkdirSync(DESTINO, { recursive: true });
    const partes = dividir(JSON.parse(fs.readFileSync(FONTE, 'utf8')));
    for (const [nome, topo] of partes) fs.writeFileSync(path.join(DESTINO, nome), JSON.stringify(topo));
    console.log(`${partes.size} arquivos -> ${path.relative(process.cwd(), DESTINO)}`);
}

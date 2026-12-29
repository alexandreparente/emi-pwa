#!/usr/bin/env node
/* Malha do IBGE dividida por estado (itens/malha-ibge/): os arquivos são os que scripts/dividir-malha.mjs gera da fonte
 * (vendor/ibge), e juntos têm os mesmos municípios e UFs, na mesma ordem e com as mesmas coordenadas.
 * Imprime só falhas e o resumo; sai com 1 se houver falha. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { dividir, FONTE, DESTINO } from '../../scripts/dividir-malha.mjs';

const ler = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const fonte = ler(FONTE), gravados = fs.readdirSync(DESTINO).filter(f => f.endsWith('.topojson')).sort();
const partes = new Map(gravados.map(f => [f, ler(path.join(DESTINO, f))]));
/** Geometrias com o conteúdo dos arcos no lugar do número (o sinal, arco invertido, fica) */
const abrir = (topo, nome) => topo.objects[nome].geometries.map(g => {
    const trocar = (a) => Array.isArray(a) ? a.map(trocar) : [a < 0, topo.arcs[a < 0 ? ~a : a]];
    return { ...g, arcs: trocar(g.arcs) };
});

const casos = {
    'os arquivos gravados são os que o script gera': () => {
        const gerados = dividir(fonte);
        assert.deepEqual(gravados, [...gerados.keys()].sort());
        for (const [f, topo] of gerados) assert.ok(fs.readFileSync(path.join(DESTINO, f), 'utf8') === JSON.stringify(topo), `${f} desatualizado: rode node scripts/dividir-malha.mjs`);
    },
    'juntos, são a fonte': () => {
        const estados = partes.get('estados.topojson'), ufs = estados.objects.ufs.geometries.map(g => g.properties.SIGLA_UF);
        assert.equal(ufs.length, 27);
        assert.ok(JSON.stringify(abrir(estados, 'ufs')) === JSON.stringify(abrir(fonte, 'ufs')), 'UFs diferentes');
        const juntos = ufs.flatMap(uf => abrir(partes.get(`municipios-${uf}.topojson`), 'municipios'));
        assert.equal(juntos.length, 5570);
        assert.ok(JSON.stringify(juntos) === JSON.stringify(abrir(fonte, 'municipios')), 'municípios diferentes');
        for (const [f, t] of partes) assert.deepEqual(t.transform, fonte.transform, f);
    }
};
let falhas = 0;
for (const [nome, caso] of Object.entries(casos)) try { caso(); } catch (e) { falhas++; console.log(`✗ ${nome}\n    ${e.message}`); }
console.log(`malha: ${falhas ? falhas + ' falha(s)' : 'dividida por estado, igual à fonte'}`);
process.exit(falhas ? 1 : 0);

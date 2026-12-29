#!/usr/bin/env node
/* V4. Dependências entre pacotes (docs/plano/F1.md), lidas de packages/ (não do dist/), com o analisador único
 * scripts/lib/imports.mjs:
 *   nucleo      não importa de outro pacote
 *   plataforma  importa de nucleo
 *   interface   importa de nucleo
 *   modulos     importa de nucleo, plataforma e interface
 *   (nenhum pacote compartilhado importa de app: scripts/montar.mjs já recusa)
 * E, em cada app montado (pacotes compartilhados + app), todo import local de JS (relativo ou #pacote/) resolve para um
 * arquivo que existe.
 * Desvios conhecidos ficam em DESVIOS ([pacote de origem, prefixo do arquivo, pacote de destino]); um desvio que
 * deixou de existir vira aviso, para sair da lista (catraca: a lista só diminui).
 * Imprime só falhas, avisos e o resumo; sai com 1 se houver falha. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { importsLocais, resolver, destinoNoApp, LISTA_DE_ARQUIVOS } from '../../scripts/lib/imports.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PACOTES = path.join(RAIZ, 'packages');
const PODE = { nucleo: [], plataforma: ['nucleo'], interface: ['nucleo'], modulos: ['nucleo', 'plataforma', 'interface'] };
const DESVIOS = [
    ['plataforma', 'base/plataforma/catalogos/', 'interface'],   // temas e mapas base: a carga preenche o <select> e avisa por toast (docs/ARQUITETURA.md, seção 12)
];

const listar = (dir, base = dir) => fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? listar(p, base) : [path.relative(base, p).split(path.sep).join('/')];
}) : [];
const ehCodigo = (f) => f.endsWith('.js') && !/(^|\/)(vendor|tests)\//.test(f);

const dono = new Map(), origemDe = new Map();   // caminho no app montado -> pacote compartilhado e arquivo em packages/
for (const p of Object.keys(PODE)) for (const f of listar(path.join(PACOTES, p))) {
    const d = destinoNoApp(p, f); dono.set(d, p); origemDe.set(d, path.join(PACOTES, p, f));
}
const apps = fs.readdirSync(PACOTES).filter(n => fs.existsSync(path.join(PACOTES, n, 'manifest.webmanifest')));

const falhas = [], vistos = new Set();
for (const [arq, pacote] of dono) {
    if (!ehCodigo(arq)) continue;
    for (const esp of importsLocais(fs.readFileSync(origemDe.get(arq), 'utf8'))) {
        const alvo = resolver(arq, esp), destino = dono.get(alvo);
        if (!destino || destino === pacote || PODE[pacote].includes(destino)) continue;
        const d = DESVIOS.find(([o, pre, para]) => o === pacote && arq.startsWith(pre) && para === destino);
        if (d) vistos.add(d); else falhas.push(`${pacote}/${arq} → ${destino}/${alvo}: ${pacote} não pode importar de ${destino}`);
    }
}
for (const app of apps) {
    const proprios = listar(path.join(PACOTES, app));
    const existe = new Set([LISTA_DE_ARQUIVOS, ...dono.keys(), ...proprios]);   // a lista é gerada na montagem: o spec 116 a confere
    const codigo = [...[...dono.keys()].filter(ehCodigo).map(f => [f, origemDe.get(f)]),
        ...proprios.filter(ehCodigo).map(f => [f, path.join(PACOTES, app, f)])];
    for (const [arq, origem] of codigo)
        for (const esp of importsLocais(fs.readFileSync(origem, 'utf8')))
            if (!existe.has(resolver(arq, esp))) falhas.push(`emi${app}: ${arq} importa ${esp}, que não existe no app montado`);
}
const avisos = DESVIOS.filter(d => !vistos.has(d)).map(d => `desvio que não existe mais (tire de DESVIOS): ${d.join(' → ')}`);
falhas.forEach(f => console.log(`✗ ${f}`));
avisos.forEach(a => console.log(`⚠ ${a}`));
console.log(`pacotes: ${falhas.length ? falhas.length + ' falha(s)' : 'dependências entre pacotes e imports ok'}${avisos.length ? `, ${avisos.length} aviso(s)` : ''}`);
process.exit(falhas.length ? 1 : 0);

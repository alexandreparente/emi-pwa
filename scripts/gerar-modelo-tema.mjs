#!/usr/bin/env node
/* Gera itens/temas/_tema.css de um app a partir dos campos do editor de temas (nucleo/tema/campos-tema.js).
 * Assim a lista de variáveis do modelo de tema nunca fica diferente da que o editor e o validador usam.
 *
 *   node scripts/montar.mjs photo && node scripts/gerar-modelo-tema.mjs photo
 *
 * Lê de dist/emi<app> e grava em packages/<app>/itens/temas/_tema.css. */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = process.argv[2];
if (!app) { console.error('uso: node scripts/gerar-modelo-tema.mjs <app>'); process.exit(1); }
const { MODELO } = await import(pathToFileURL(path.join(RAIZ, 'dist', 'emi' + app, 'js/nucleo/tema/campos-tema.js')).href);
const nome = { layout: 'EMILayout', photo: 'EMIPhoto' }[app] || app;
const unidade = (x) => ({ tamanho: 'pt', medida: x.un || 'mm' }[x.tipo] || '');
const valor = (x) => (x.padrao == null ? '' : x.tipo === 'tamanho' || x.tipo === 'medida' ? x.padrao + unidade(x) : String(x.padrao));

let css = `/* ==========================================================================
   MODELO DE TEMA DO ${nome.toUpperCase()}   (arquivo gerado por scripts/gerar-modelo-tema.mjs; não edite à mão)

   COMO USAR
   1. Salve uma cópia deste arquivo com outro nome (por exemplo, meu-orgao.css).
   2. Troque "meu-tema" pelo identificador do seu tema em TODOS os seletores (use localizar e
      substituir). O identificador só pode ter letras, números, "-" e "_". Ele não pode ser
      "custom" nem o de um tema que já vem com o aplicativo.
   3. Ajuste as cores na parte "obrigatórias" e, se quiser, ative as "opcionais".
   4. Em Configurações > Temas, carregue o arquivo e clique em Adicionar. O CSS é testado; se
      houver erro, a mensagem diz o que corrigir.

   COMO ATIVAR UMA VARIÁVEL OPCIONAL
   As linhas entre marcas de comentário não têm efeito. Para ativar uma, apague as marcas de
   abertura e de fechamento do comentário em volta da linha e mude o valor.

   REGRAS DO TESTE
   - Todo seletor começa com .rpage[data-theme="meu-tema"] (o mesmo identificador em todo o arquivo).
   - A regra .rpage[data-theme="meu-tema"] define as variáveis obrigatórias.
   - Não são aceitos @import, @media e outras regras com arroba, url(), imagens, barra invertida,
     o sinal de menor, regras dentro de regras, nem arquivos maiores que 100 KB.
   - Um tema só muda as páginas do relatório, nunca a interface do aplicativo.
   - Medidas: mm e pt, para a impressão (por exemplo, 1.6mm, 11pt); cores em #rrggbb, rgb() ou rgba().
   ========================================================================== */

.rpage[data-theme="meu-tema"] {
`;
for (const g of MODELO.GRUPOS) {
    css += `\n    /* ---- ${g.nome} ---- */\n`;
    for (const x of g.vars) {
        const linha = `${x.v}: ${valor(x)};`;
        css += x.obrig ? `    ${linha.padEnd(58)} /* ${x.rot} */\n` : `    /* ${linha.padEnd(54)} ${x.rot} */\n`;
    }
}
css += `}\n`;
const destino = path.join(RAIZ, 'packages', app, 'itens/temas/_tema.css');
fs.writeFileSync(destino, css);
console.log(`${path.relative(RAIZ, destino)}: ${MODELO.TODAS.length} variáveis (${MODELO.obrigatorias.length} obrigatórias)`);

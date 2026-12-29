import { paginarTabelas } from '../layout/blocos-geom.js';
import { marcasHtml } from '../geopdf/geopdf-marcas.js';
import { ROTULOS_COLUNAS, TITULO_TABELAS, colunasDaTabela, tituloDaCamada } from '../util/tabela-titulos.js';
import { esc } from '../util/texto.js';
import { n3 } from '#nucleo/util/numeros.js';
import { formatNumberPt } from '#nucleo/geo/coordenadas-formato.js';
import { textoGrau } from '#nucleo/geo/textos.js';
import { MEDIDAS_PADRAO } from '../medidas-opcoes.js';
import { pageDims, rotuloBloco } from '../layout/model.js';
import { ehPaginaPropria } from '../blocos/tipos.js';
import { tituloBloco } from '../blocos/titulo.js';
import { renderBloco } from '../blocos/blocos-registro.js';
import '../blocos/render-mapa.js';
import '../blocos/render-texto.js';
import '../blocos/render-dados.js';
import { tabelaGeometria } from '../layout/blocos-geom.js';

/**
 * Monta as páginas (HTML) a partir do modelo (blocos), do documento calculado e do estado do formulário.
 * Cada bloco é uma caixa fixa (x, y, w, h em mm); a ordem da lista de blocos é a ordem de sobreposição.
 * Bloco sem dados aparece como quadro cinza claro (não sai na impressão); o que não cabe na caixa é cortado e
 * marcado depois pelo aplicativo (`.bk.estouro`), que avisa o usuário.
 */
const box = (b, cls, inner, attr = '') => `<div class="bk ${cls}${b.props && b.props.fundo ? ' bk-fundo' : ''}" data-bloco="${esc(b.id)}" data-tipo="${esc(b.tipo)}"${attr} style="left:${n3(b.x)}mm;top:${n3(b.y)}mm;width:${n3(b.w)}mm;height:${n3(b.h)}mm">${inner}</div>`;

function desenha(b, ctx) {
    const r = renderBloco(b, ctx);
    if (typeof r === 'string') return box(b, 'bk-' + b.tipo, `<div class="bk-in">${r}</div>`);
    const msg = r && r.ph ? `<small>${esc(r.ph)}</small>` : '';
    return box(b, 'ph bk-' + b.tipo, `<div class="ph-in"><b>${esc(rotuloBloco(b))}</b>${msg}</div>`);
}

function paginaTabela(ctx, b, cols, g, i) {
    // coordenadas geográficas e comprimento: Configurações > Unidades; UTM: sempre em metros, no fuso da carta
    const t = ctx.modelo.tabela, u = (ctx.st && ctx.st.medidas) || MEDIDAS_PADRAO, grau = (v, eixo) => textoGrau(v, eixo, u.coordenadas, u.casas[u.coordenadas]);
    const fmt = (c, r) => {
        const v = r[c.id];
        if (c.fmt === 'lat-dms') return grau(r.lat, 'lat');
        if (c.fmt === 'lon-dms') return grau(r.lon, 'lon');
        if (c.fmt === 'utm') return formatNumberPt(Math.round(v));
        if (c.fmt === 'comprimento') return formatNumberPt(u.comprimento === 'km' ? v / 1000 : v, u.casas.comprimento);
        return v;
    };
    let h = `<div class="bk ttl l" data-bloco="${esc(b.id)}" data-tipo="tabela" style="left:${n3(b.x)}mm;top:${n3(b.y)}mm;width:${n3(b.w)}mm;height:${g.tituloH}mm"><section class="bl bl-tt">${tituloBloco(b, ctx.st, (b.props && b.props.titulo) || TITULO_TABELAS)}</section></div>`;
    cols.forEach(({ tabela, linhas: linhasCol, cont }, ci) => {
        const rot = ROTULOS_COLUNAS[tabela.tipo] || {}, colunas = colunasDaTabela(tabela.tipo, t.colunas, u.comprimento), somaW = colunas.reduce((s, c) => s + c.w, 0);
        // título da coluna: tipo e nome da camada
        const padrao = tituloDaCamada(tabela.tipo, tabela.nome), chave = b.id + ':' + tabela.id;
        const base = ((ctx.st.titulosBloco || {})[chave]) || padrao, cap = base + (cont ? ' (continuação)' : '');
        const capHtml = `<span class="ed-clique" data-ed="bloco-titulo" data-bloco="${esc(chave)}" data-padrao="${esc(padrao)}" title="Editar título">${esc(base)}</span>${cont ? ' (continuação)' : ''}`;
        const x = g.x + ci * (g.colW + g.gap);
        const th = colunas.map(c => `<th style="width:${n3(c.w / somaW * 100)}%">${esc(rot[c.id] || c.rotulo)}</th>`).join('');
        const tr = linhasCol.map(r => `<tr>${colunas.map(c => `<td>${esc(fmt(c, r))}</td>`).join('')}</tr>`).join('');
        h += `<div class="bk tb" style="left:${n3(x)}mm;top:${n3(g.y)}mm;width:${n3(g.colW)}mm;--lh:${t.alturaLinha}mm"><div class="tb-cap" title="${esc(cap)}">${capHtml}</div><table><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table></div>`;
    });
    return h;
}

/**
 * @returns {{pagina:{w:number,h:number}, paginas:string[], ids:string[]}} HTML de cada página (.rpage) e,
 *   para cada uma, o id da página do modelo que a gerou ('principal', uma página inserida ou o bloco da tabela)
 */
/** Blocos do cabeçalho, repetidos nas demais páginas quando o usuário escolhe "Em todas as páginas" */
const CABECALHO = ['titulo', 'timbre', 'logotipo'];

export function buildPages(ctx) {
    const { modelo, doc } = ctx;
    const d = pageDims(modelo.pagina), blocos = modelo.blocos || [];
    const rodapes = blocos.filter(b => b.tipo === 'rodape');
    const desenhar = (lista, c) => lista.map(x => desenha(x, c)).join('');
    // páginas: a principal, as inseridas pelo modelo (cada bloco tem a sua página) e, por fim, as da tabela
    // cabeçalho (título, timbre e logotipos): na página em que o modelo o coloca e, se o usuário quiser, nas demais páginas do layout (menos a das tabelas)
    const cabecalho = (pid, c) => (ctx.st && ctx.st.cabecalho === 'todas' ? desenhar(blocos.filter(b => CABECALHO.includes(b.tipo) && (b.pagina || 'principal') !== pid), c) : '');
    const corpos = [{ id: 'principal', html: (c) => desenhar(blocos.filter(b => !ehPaginaPropria(b) && !b.pagina), c) + cabecalho('principal', c) }];
    (modelo.paginas || []).forEach(pg => corpos.push({ id: pg.id, html: (c) => desenhar(blocos.filter(b => b.pagina === pg.id), c) + cabecalho(pg.id, c) + desenhar(rodapes, c) }));
    blocos.forEach((b) => {
        if (b.tipo !== 'tabela' || !modelo.tabela) return;
        const g = tabelaGeometria(modelo, b);
        if (doc && !doc.linhas.length) return;   // nenhuma camada pediu a tabela de vértices
        if (!doc) { corpos.push({ id: b.id, html: (c) => desenha(b, c) + desenhar(rodapes, c) }); return; }
        paginarTabelas(doc.tabelas, g.porColuna, g.colunas).forEach((cols, i) => corpos.push({ id: b.id, html: (c) => paginaTabela(c, b, cols, g, i) + desenhar(rodapes, c) }));
    });
    const total = corpos.length;
    const paginas = corpos.map((c, i) => `<div class="rpage" data-theme="${esc(ctx.tema || 'minimalista-pb')}" style="--pw:${d.w}mm;--ph:${d.h}mm">${c.html({ ...ctx, pagina: d, n: i + 1, total })}${marcasHtml(d.w, d.h)}</div>`);
    return { pagina: d, paginas, ids: corpos.map(c => c.id) };
}

import { sourceCredit } from '../catalogos/provedores.js';
import { ligarAjuste } from '../mapas/ajuste.js';
import { fileKey } from '../nucleo/fotos/order.js';
import { reportLines } from './description.js';
import { descEdits, setupEditableCaption, setupEditableTitle } from './editable.js';
import { reportCache } from './photo-cache.js';
import { respDateText } from './responsibles.js';
import { state } from '../nucleo/aplicativo-estado.js';

/**
 * Construção do DOM das páginas A4 a partir do modelo (nucleo/relatorio/model.js).
 */

/** <div> com classes CSS (ver css/report.css) e texto opcional */
const el = (className, text) => {
    const e = document.createElement('div');
    if (className) e.className = className;
    if (text != null) e.textContent = text;
    return e;
};

/** Classe do alinhamento de texto (left, center, right, justify) */
const alignClass = (align) => 'ta-' + align;

/** Número da página no rodapé */
function pageNumber(p, total) {
    return el('rp-num', 'Página ' + (p + 1) + ' de ' + total);
}

/** Caixa de um logotipo: tamanho pela proporção */
function buildLogoBox(logo, env) {
    const { opts } = env;
    const maxDim = Math.min(opts.W, opts.H) * opts.logo.scale;
    const asp = logo.width / logo.height;
    const lw = asp >= 1 ? maxDim : maxDim * asp;
    const box = document.createElement('div');
    box.className = 'rp-logo';
    const pad = lw * 0.08;
    // logotipo central: fica logo acima do timbre, então a margem de baixo é bem menor
    box.style.padding = logo.pos === 'center' ? pad + 'mm ' + pad + 'mm ' + (pad * 0.2) + 'mm' : pad + 'mm';
    const im = document.createElement('img');
    im.src = logo.src;
    im.style.width = lw + 'mm';
    box.appendChild(im);
    return box;
}

/** Texto do timbre (uma linha por linha; as duas primeiras em negrito) */
function buildTimbre(env) {
    const { opts } = env;
    const tb = el('rp-timbre ' + alignClass(opts.timbre.align));
    opts.timbre.lines.forEach((l, i) => tb.appendChild(el('rp-timbre-' + (i < 2 ? i + 1 : 'n'), l)));
    return tb;
}

/**
 * Cabeçalho: logotipos e timbre.
 */
function buildHeader(env, p) {
    const { opts } = env;
    const showT = opts.timbre.lines.length > 0 && (opts.timbre.scope === 'all' || p === 0);
    if (!state.logos.length && !showT) return null;
    const boxes = (pos) => state.logos.filter(l => l.pos === pos).map(l => buildLogoBox(l, env));
    const left = boxes('left'), center = boxes('center'), right = boxes('right');
    const group = (items, mod) => {
        const g = el('rp-head-group ' + mod);
        g.append(...items);
        return g;
    };
    const head = el('rp-head');
    let mid = null;
    if (showT || center.length) {
        mid = el('rp-head-mid');
        if (center.length) mid.appendChild(group(center, 'is-center'));
        if (showT) mid.appendChild(buildTimbre(env));
    }
    if (left.length) head.appendChild(group(left, 'is-fixed'));
    if (mid) head.appendChild(mid);
    else if (left.length && right.length) head.appendChild(el('rp-head-spacer'));
    if (right.length) head.appendChild(group(right, 'is-fixed' + (!mid && !left.length ? ' is-end' : '')));
    return head;
}

/** Título do documento */
function buildDocTitle(env, p) {
    const { opts } = env;
    if (!opts.title.lines.length || !(opts.title.scope === 'all' || p === 0)) return null;
    const dt = el('rp-doctitle ' + alignClass(opts.title.align));
    opts.title.lines.forEach((l, i) => dt.appendChild(el(i === 0 ? 'rp-doctitle-1' : 'rp-doctitle-n', l)));
    return dt;
}

/** Dados do processo */
function buildProcessBlock(env, p) {
    const { opts } = env;
    if (!opts.process.lines.length || !(opts.process.scope === 'all' || p === 0)) return null;
    const box = el('rp-process ' + alignClass(opts.process.align));
    opts.process.lines.forEach(l => box.appendChild(el('', l)));
    return box;
}

/** Faixa de título de seção/mapa (editável) */
function buildSectionBar(env, key, original) {
    const bar = document.createElement('div');
    bar.className = 'rp-section';
    setupEditableTitle(bar, key, original);
    return bar;
}

function buildRespPage(pg, page, p, total) {
    const dtxt = pg.first ? respDateText() : '';
    if (dtxt) page.appendChild(el('rp-resp-date', dtxt));
    const wrap = el('rp-resp-list');
    pg.items.forEach(r => {
        const block = el('');
        block.appendChild(el('rp-resp-name', r.name));
        if (r.role) block.appendChild(el('rp-resp-role', r.role));
        wrap.appendChild(block);
    });
    page.appendChild(wrap);
    page.appendChild(pageNumber(p, total));
}

function buildMapPage(pg, page, p, total, env) {
    (pg.headings || []).forEach(h => page.appendChild(buildSectionBar(env, h.key, h.text)));
    if (pg.barTitle) page.appendChild(buildSectionBar(env, pg.titleKey, pg.barTitle));
    const info = pg.info || { url: null, msg: '', count: 0 };
    const box = el('rp-mapbox' + (info.url ? '' : ' is-empty'));
    if (info.url) {
        const mi = document.createElement('img');
        mi.src = info.url;
        box.appendChild(mi);
        ligarAjuste(box, info.mapa);
    } else { box.textContent = info.msg; }
    page.appendChild(box);
    
    const camadas = info.mapa && info.mapa.conteudo.camadas;   // as desenhadas neste mapa
    const dataSets = ['Registros fotográficos'].concat(camadas ? [camadas.name] : [], [sourceCredit()]);
    const lines = [];
    if (!pg.overview) lines.push('Mapa de Localização — ' + info.count + (info.count === 1 ? ' ponto' : ' pontos') + ' com coordenadas GPS.');
    lines.push('Conjuntos de dados: ' + dataSets.join(', ') + '.');
    const cap = el('rp-mapcap');
    setupEditableCaption(cap, pg.overview ? 'ov' : 'sec:' + pg.title, lines);
    page.appendChild(cap);
    page.appendChild(pageNumber(p, total));
}

function buildPhotoCell(it, env) {
    const { opts } = env;
    if (!it) return el('rp-cell is-empty');
    const cell = el('rp-cell');
    const f = it.f;
    const k = fileKey(f);
    const e = reportCache.get(k);
    const ph = document.createElement('div');
    ph.className = 'rp-photo';
    const img = document.createElement('img');
    img.decoding = 'async';   // decodifica fora da tela: fotos grandes não travam a página
    img.src = (e.c && (opts.compress || env.mapOn)) ? e.c.url : e.url;
    img.alt = f.name;
    if (opts.fit !== 'adjust') img.style.objectFit = opts.fit;
    ph.appendChild(img);
    if (env.mapOverlay && e.mp && env.mapSettings) {
        // Foto cortada para preencher o quadro: o mapa fica dentro da área visível, não da imagem inteira
        const mo = document.createElement('img');
        mo.className = 'rp-mapov is-' + env.mapSettings.pos;
        mo.style.setProperty('--rp-mapov-size', env.mapSettings.size);
        mo.src = e.mp.url;
        mo.alt = '';
        ph.classList.add('has-map-overlay');
        ph.appendChild(mo);
    }
    cell.appendChild(ph);
    
    const d = el('rp-desc ' + alignClass(opts.textAlign));
    d.contentEditable = 'true';
    d.spellcheck = false;
    d.style.fontSize = env.fontPt + 'pt';

    if (descEdits.has(k)) {
        d.innerHTML = descEdits.get(k);
    } else {
        reportLines(e.exif, it.num, f.name).forEach(l => {
            const row = el(l.b ? 'is-bold' : '', l.t);
            row.style.fontSize = l.s + 'em';
            d.appendChild(row);
        });
    }
    d.addEventListener('input', () => descEdits.set(k, d.innerHTML));
    d.addEventListener('paste', (ev) => {
        ev.preventDefault();
        document.execCommand('insertText', false, ev.clipboardData.getData('text/plain'));
    });
    cell.appendChild(d);
    return cell;
}

function buildPhotoPage(pg, page, p, total, env) {
    const { opts } = env;
    (pg.headings || []).forEach(h => page.appendChild(buildSectionBar(env, h.key, h.text)));
    if (pg.titleLabel || pg.title) page.appendChild(buildSectionBar(env, pg.titleKey || pg.title, pg.titleLabel || pg.title));
    const grid = document.createElement('div');
    grid.className = 'rp-grid';
    grid.style.gap = opts.gap + 'mm';
    grid.style.border = 'none';
    grid.style.gridTemplateColumns = 'repeat(' + opts.cols + ', minmax(0, 1fr))';
    grid.style.gridTemplateRows = 'repeat(' + opts.rows + ', minmax(0, 1fr))';
    if (opts.fit === 'adjust') {
        grid.classList.add('fit-adjust');
        grid.style.gridTemplateRows = 'repeat(' + opts.rows + ', minmax(0, auto))';
    }
    for (let i = 0; i < opts.perPage; i++) grid.appendChild(buildPhotoCell(pg.items[i], env));
    page.appendChild(grid);
    page.appendChild(pageNumber(p, total));
}

/**
 * Constrói uma página A4. O estilo vem de env.style (lido uma vez em report/options.js).
 */
export function buildPage(pg, p, total, env) {
    const page = document.createElement('div');
    page.className = 'rpage';

    const style = env.style;
    page.dataset.theme = style.theme;
    // Cores, fonte e tamanhos de fonte (--rp-doc-scale, --rp-section-scale) vêm do CSS do tema

    const head = buildHeader(env, p);
    if (head) page.appendChild(head);
    const title = buildDocTitle(env, p);
    if (title) page.appendChild(title);
    const process = buildProcessBlock(env, p);
    if (process) page.appendChild(process);
    if (pg.kind === 'resp') buildRespPage(pg, page, p, total);
    else if (pg.kind === 'map') buildMapPage(pg, page, p, total, env);
    else buildPhotoPage(pg, page, p, total, env);
    return page;
}
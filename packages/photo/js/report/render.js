import { rpInfo, rpPageStyle, rpPages, rpPrint, rpView } from '../ui/elementos.js';
import { mapEnabled, mapSettings } from '../mapas/controls.js';
import { mapColorsOf } from '../mapas/draw.js';
import { camadasDaSecao } from '../mapas/kml.js';
import { colorsSig, mapPageInfo, overviewFramesInfo, quadroDaSecao } from '../mapas/pages.js';
import { sourceSig } from '../catalogos/provedores.js';
import { fileKey, fotosVisiveis } from '../nucleo/fotos/order.js';
import { buildPages, groupFiles, numberPhotos, rootFolderName, rotulosDasFotos } from '../nucleo/relatorio/model.js';
import { readReportOptions } from './options.js';
import { buildPage } from './pages-dom.js';
import { ensureEntries, processPhotos, pruneCache, reportCache } from './photo-cache.js';
import { zoom } from '../ui/zoom-previa.js';
import { bus, state } from '../nucleo/aplicativo-estado.js';
import { emptyStateHTML } from '../ui/placeholder.js';

/**
 * Desenho do relatório: lê as opções, prepara fotos e mapas, monta o modelo de páginas e o DOM.
 */

/** Agenda o redesenho (agrupa pedidos próximos); ignorado enquanto as definições são aplicadas */
export function scheduleReport() {
    if (state.settingsLoading) return;
    clearTimeout(state.reportTimer);
    state.reportTimer = setTimeout(renderReport, 60);
}

export async function renderReport() {
    const seq = ++state.reportSeq;
    const stale = () => seq !== state.reportSeq;
    const files = fotosVisiveis(state.batchFiles, state.ocultas);
    pruneCache(state.batchFiles);
    rpView.classList.toggle('is-empty', files.length === 0);
    if (files.length === 0) {
        rpPages.style.zoom = 1;
        rpPages.innerHTML = emptyStateHTML();
        rpInfo.textContent = '';
        rpPrint.disabled = true;
        state.rotulosFotos = new Map();
        bus.emit('fotos-rotuladas');
        return;
    }
    if (!(await ensureEntries(files, stale))) return;

    const opts = readReportOptions();
    const mapColors = mapColorsOf(opts.style);
    const { W, H, cols, rows, perPage } = opts;
    state.reportDims = { w: W, h: H };
    rpPageStyle.textContent = '@page{size:A4 ' + (opts.landscape ? 'landscape' : 'portrait') + ';margin:0}';
    rpPages.style.setProperty('--pw', W + 'mm');
    rpPages.style.setProperty('--ph', (H - 0.6) + 'mm');

    // Seções e numeração
    const groups = groupFiles(files, opts.sections);
    const nums = numberPhotos(groups, opts.restart);
    state.rotulosFotos = rotulosDasFotos(groups, opts.numbering ? nums : null);
    bus.emit('fotos-rotuladas');   // a lista do card 1 mostra a seção e o número de cada foto; a de camadas, as seções
    const camadasDe = (titulo) => camadasDaSecao(opts.sections ? titulo : null);

    // Compressão e mapa sobreposto às fotos
    const mapOn = mapEnabled();
    const mapOverlay = mapOn && opts.fit === 'cover';
    let mapSig = '';
    if (mapOn) {
        const ms = mapSettings();
        // Com a foto cortada (preencher o quadro) o mapa é uma imagem à parte: posição e tamanho não mudam a foto
        mapSig = [mapOverlay ? 'ov' : ms.pos + '|' + ms.size, colorsSig(mapColors), sourceSig(),
            document.getElementById('map-zoom-photo').value, document.getElementById('show-heading').checked].join('|');
    }
    let origBytes = 0, compBytes = 0;
    if (opts.compress || mapOn) {
        const cap = opts.compress ? Math.round(Math.max((W - 20) / cols, (H - 45) / rows) * opts.compress.dpi / 25.4) : Infinity;
        const r = await processPhotos(files, {
            level: opts.compress, mapOn, mapOverlay, mapSig, mapColors, camadasDe: (f) => camadasDe(state.rotulosFotos.get(fileKey(f)).secao), cap, tagBase: opts.compressKey, isStale: stale,
            onProgress: (n, t) => { rpInfo.textContent = 'Comprimindo imagens… ' + n + '/' + t; }
        });
        if (!r.ok) return;
        origBytes = r.origBytes;
        compBytes = r.compBytes;
    }

    // Mapas das páginas
    const exifOf = (f) => reportCache.get(fileKey(f)).exif;
    const mapW = 1200, mapH = Math.round(1200 * (H - 62) / (W - 20));
    const numsOf = (fs) => (opts.numbering ? fs.map(f => nums.get(fileKey(f))) : null);

    let overviewInfo = null;
    if (opts.overview) {
        rpInfo.textContent = 'Carregando mapa geral…';
        const frames = [];
        (opts.sections ? groups : [{ title: '', files }]).forEach(g => {
            const quadro = quadroDaSecao(g.title, g.files.map(exifOf), mapW, mapH, camadasDe(g.title));
            if (quadro) frames.push(quadro);
        });
        overviewInfo = await overviewFramesInfo(frames, files.map(exifOf), mapW, mapH, mapColors);
        if (stale()) return;
    }
    if (opts.sectionMaps) {
        for (const g of groups) {
            if (!g.title && opts.sections) continue;
            rpInfo.textContent = 'Carregando mapa' + (g.title ? ' da seção ' + g.title : '') + '…';
            g.mapInfo = await mapPageInfo(g.title, g.files.map(exifOf), mapW, mapH, numsOf(g.files), mapColors, camadasDe(g.title));
            if (stale()) return;
        }
    }

    const pages = buildPages({
        groups, perPage, restart: opts.restart, overviewInfo, includeOverview: opts.overview,
        responsibles: state.respList, landscape: opts.landscape,
        sections: opts.sections, sectionNumbers: opts.sectionNumbers, titles: opts.titles, rootTitle: rootFolderName(files)
    });

    // DOM
    const fontPt = (perPage === 1 ? 10.5 : (cols * rows <= 2 ? 9 : 7.5)) * opts.style.tableFontScale;
    const env = { opts, style: opts.style, fontPt, mapOn, mapOverlay, mapSettings: mapOn ? mapSettings() : null };
    const frag = document.createDocumentFragment();
    pages.forEach((pg, p) => frag.appendChild(buildPage(pg, p, pages.length, env)));
    rpPages.innerHTML = '';
    rpPages.appendChild(frag);

    const total = pages.length;
    rpInfo.textContent = files.length + (files.length === 1 ? ' foto' : ' fotos')
        + (opts.sections && groups.length > 1 ? ' (' + groups.length + ' seções)' : '')
        + ' em ' + total + (total === 1 ? ' página' : ' páginas') + ' A4.';
    if (opts.compress) {
        const mb = (b) => (b / 1048576).toFixed(1).replace('.', ',') + ' MB';
        rpInfo.textContent += ' Imagens: ' + mb(origBytes) + ' → ' + mb(compBytes) + '.';
    }
    rpPrint.disabled = false;
    zoom.fit();
    bus.emit('report-rendered', pages);
}

import { fileKey } from '../fotos/order.js';

/**
 * Modelo do relatório: transforma a lista de fotos e as opções em uma lista de páginas.
 * Funções puras, sem DOM, para facilitar o teste.
 */

const sectionCollator = new Intl.Collator('pt', { numeric: true });

/**
 * Agrupa as fotos em seções pela subpasta (a pasta raiz escolhida não conta como seção).
 * Sem seções, há um único grupo sem título. As seções seguem a ordem alfabética natural; dentro de
 * cada uma vale a ordem relativa das fotos na fila.
 * @returns {{title: string, files: File[]}[]}
 */
export function groupFiles(files, sections) {
    const groups = [];
    const byKey = new Map();
    files.forEach(f => {
        const rel = f.webkitRelativePath || '';
        let key = '', title = '';
        if (sections && rel) {
            const parts = rel.split('/');
            key = parts.slice(0, -1).join('/');
            title = parts.slice(1, -1).join(' / ') || parts[0];
        }
        if (!byKey.has(key)) { const g = { title, files: [] }; byKey.set(key, g); groups.push(g); }
        byKey.get(key).files.push(f);
    });
    if (sections) groups.sort((a, b) => sectionCollator.compare(a.title, b.title));
    return groups;
}

/**
 * Nome da pasta principal (a pasta escolhida para carregar as fotos), ou '' quando as fotos
 * não vieram de uma pasta.
 * @param {File[]} files
 * @returns {string}
 */
export function rootFolderName(files) {
    for (const f of files) {
        const parts = (f.webkitRelativePath || '').split('/');
        if (parts.length > 1 && parts[0]) return parts[0];
    }
    return '';
}

/** Número de cada foto no relatório: contínuo ou reiniciado a cada seção. @returns {Map<string, number>} */
export function numberPhotos(groups, restart) {
    const nums = new Map();
    let offset = 0;
    groups.forEach(g => {
        const base = restart ? 0 : offset;
        g.files.forEach((f, i) => nums.set(fileKey(f), base + i + 1));
        offset += g.files.length;
    });
    return nums;
}

/**
 * Seção e número de cada foto no relatório, para a lista de fotos do card 1.
 * @param {{title:string, files:File[]}[]} groups  Grupos de groupFiles
 * @param {Map<string, number>|null} nums  Números de numberPhotos (null: fotos sem numeração)
 * @returns {Map<string, {secao: string, num: number|null}>}  por fileKey
 */
export function rotulosDasFotos(groups, nums) {
    const out = new Map();
    groups.forEach(g => g.files.forEach(f => out.set(fileKey(f), { secao: g.title, num: nums ? nums.get(fileKey(f)) : null })));
    return out;
}

/**
 * Monta a lista de páginas.
 * @param {object} p
 * @param {{title:string, files:File[], mapInfo?:object}[]} p.groups  Grupos (mapInfo = mapa da seção, se houver)
 * @param {number} p.perPage          Fotos por página
 * @param {boolean} p.restart         Reiniciar a numeração a cada seção
 * @param {object|null} p.overviewInfo  Mapa geral (ou null para não incluir)
 * @param {boolean} p.includeOverview
 * @param {boolean} [p.sections]      Dividir em seções
 * @param {boolean} [p.titles]        Exibir as faixas de título (mapas e nome da pasta nas fotos)
 * @param {boolean} [p.sectionNumbers] Numerar as seções ("1. ", "2. ", "2.1 " … antes do título de cada seção; independe de `restart`)
 * @param {string} [p.rootTitle]      Nome da pasta principal (título das fotos quando há mapa e não há seções)
 * @param {{name:string, role:string}[]} p.responsibles
 * @param {boolean} p.landscape
 * @returns {object[]} páginas: { kind: 'photos'|'map'|'resp', ... }
 */
export function buildPages({ groups, perPage, restart, overviewInfo, includeOverview, responsibles, landscape, sections = false, sectionNumbers = false, titles = true, rootTitle = '' }) {
    const pages = [];
    let offset = 0;
    // Sem seções, as fotos recebem o nome da pasta principal como título
    const photoFallback = titles && !sections ? rootTitle : '';
    // Numeração das seções ("Numerar seções"): vale com os títulos ligados e não depende de "Reiniciar numeração das imagens".
    // Hierarquia: 1. Mapa Geral / 2. Seção / 2.1. Mapa de Localização / 2.2. Registros Fotográficos / 2.3. Subseção (pasta dentro
    // da pasta) / 2.3.1. … A seção é a pasta principal (sem agrupar) ou cada subpasta (agrupando); sem nome de pasta, o mapa e os
    // registros ficam no nível de cima.
    const numbering = titles && sectionNumbers;
    const counts = new Map([['', includeOverview && numbering ? 1 : 0]]);   // contador de filhos de cada nível; '' = nível principal
    const assigned = new Map();                                                // pasta -> número ("2", "2.1")
    const next = (parent) => { const n = (counts.get(parent) || 0) + 1; counts.set(parent, n); return n; };
    const numberOf = (parent, n) => (parent ? assigned.get(parent) + '.' : '') + n;
    const numberGroup = (g) => {
        const path = sections ? (g.title ? g.title.split(' / ') : []) : (rootTitle ? [rootTitle] : []);
        const headings = [];
        let parent = '';
        path.forEach((part, i) => {
            const key = path.slice(0, i + 1).join('/');
            if (!assigned.has(key)) {
                const num = numberOf(parent, next(parent));
                assigned.set(key, num);
                headings.push({ key: 'head:' + key, text: num + '. ' + part });
            }
            parent = key;
        });
        const mapLabel = g.mapInfo ? numberOf(parent, next(parent)) + '. Mapa de Localização' : '';
        return { headings, mapLabel, photoLabel: numberOf(parent, next(parent)) + '. Registros Fotográficos', photoKey: 'reg:' + parent };
    };
    groups.forEach(g => {
        const nums = numbering ? numberGroup(g) : null;
        const first = pages.length;
        if (g.mapInfo) {
            pages.push({
                kind: 'map',
                title: g.title,                                   // seção (legenda editável do mapa)
                titleKey: 'map:' + g.title,                       // chave própria: o título do mapa não é o da seção
                barTitle: !titles ? '' : (nums ? nums.mapLabel : 'Mapa de Localização'),
                // agrupando, sem numerar: o nome da seção vem em uma faixa acima do "Mapa de Localização", como na numerada
                headings: !nums && titles && sections && g.title ? [{ key: g.title, text: g.title }] : undefined,
                info: g.mapInfo
            });
        }
        const base = restart ? 0 : offset;
        for (let c = 0; c * perPage < g.files.length; c++) {
            pages.push({
                kind: 'photos',
                title: titles ? (g.title || photoFallback) : '',
                titleLabel: nums ? nums.photoLabel : (titles ? (g.title || photoFallback) : ''),   // texto da faixa
                titleKey: nums ? nums.photoKey : undefined,
                items: g.files.slice(c * perPage, (c + 1) * perPage).map((f, i) => ({ f, num: base + c * perPage + i + 1 }))
            });
        }
        // faixas das seções novas (ex.: "2. Reserva Legal"), no alto da primeira página da seção
        if (nums && pages.length > first) pages[first].headings = nums.headings;
        offset += g.files.length;
    });
    if (includeOverview) pages.unshift({ kind: 'map', overview: true, title: '', titleKey: '__overview', barTitle: titles ? (numbering ? '1. ' : '') + 'Mapa Geral' : '', info: overviewInfo });
    // Última página: responsáveis (data à direita; nome e cargo centralizados)
    const perResp = landscape ? 5 : 8;
    for (let r = 0; r * perResp < responsibles.length; r++) {
        pages.push({ kind: 'resp', first: r === 0, items: responsibles.slice(r * perResp, (r + 1) * perResp) });
    }
    return pages;
}

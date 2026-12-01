/**
 * Identificação e ordenação das fotos (funções puras, sem DOM).
 */
const collator = new Intl.Collator('pt', { numeric: true, sensitivity: 'base' });

/**
 * Identificador de um arquivo para detecção de duplicados e para o arquivo de definições.
 * Usa o caminho relativo quando a foto vem de uma pasta, para que arquivos de mesmo nome em
 * subpastas diferentes (ex.: DJI_0001.JPG de voos distintos) sejam mantidos.
 */
export function fileKey(f) {
    return (f.webkitRelativePath || f.name) + '|' + f.size + '|' + f.lastModified;
}

/** Compara dois arquivos pela pasta (segmento a segmento) e depois pelo nome, em ordem alfabética natural. */
export function compareFiles(a, b) {
    const pa = (a.webkitRelativePath || a.name).split('/');
    const pb = (b.webkitRelativePath || b.name).split('/');
    const da = pa.slice(0, -1);
    const db = pb.slice(0, -1);
    for (let i = 0; i < Math.min(da.length, db.length); i++) {
        const c = collator.compare(da[i], db[i]);
        if (c) return c;
    }
    if (da.length !== db.length) return da.length - db.length;
    return collator.compare(pa[pa.length - 1], pb[pb.length - 1]);
}

/**
 * Move o item `from` para a posição de inserção `to` (índice antes da remoção).
 * Retorna uma nova lista; a original não é alterada.
 */
export function reorder(list, from, to) {
    const n = list.length;
    const t = Math.max(0, Math.min(n, to));
    if (from === t || from + 1 === t) return list.slice();
    const out = list.slice();
    const [item] = out.splice(from, 1);
    out.splice(t > from ? t - 1 : t, 0, item);
    return out;
}

/** Ordena `files` pela ordem salva (`keys`); as fotos ausentes da lista vão ao final, em ordem natural. */
export function applySavedOrder(files, keys) {
    const idx = new Map(keys.map((k, i) => [k, i]));
    const pos = (f) => (idx.has(fileKey(f)) ? idx.get(fileKey(f)) : 1e9);
    return files.slice().sort((a, b) => (pos(a) - pos(b)) || compareFiles(a, b));
}

/** Fotos que entram no relatório: as da lista menos as ocultas (`ocultas`: Set de fileKey), na ordem da lista */
export const fotosVisiveis = (files, ocultas) => files.filter(f => !ocultas.has(fileKey(f)));

/** Chaves das fotos da lista que não estão em `keys` (as que um arquivo de definições não cita) */
export const fotosForaDe = (files, keys) => {
    const citadas = new Set(keys);
    return files.map(fileKey).filter(k => !citadas.has(k));
};

/**
 * Texto da linha da foto na lista do card 1, em duas linhas: posição na lista, seção e número no relatório
 * ("1. Área 1 · Foto 01") e o caminho com o nome real ("/Relatório/Área 1/DJI_0115_W.JPG").
 * @param {File} file
 * @param {{n: number, rotulo?: {secao: string, num: number|null}, oculta?: boolean}} o  `rotulo`: do último desenho do relatório
 * @returns {{titulo: string, detalhe: string}}
 */
export function textoDaLinha(file, { n, rotulo, oculta }) {
    const detalhe = file.webkitRelativePath ? '/' + file.webkitRelativePath : file.name;
    if (oculta) return { titulo: n + '. Fora do relatório', detalhe };
    const partes = rotulo ? [rotulo.secao, rotulo.num != null ? 'Foto ' + String(rotulo.num).padStart(2, '0') : ''].filter(Boolean) : [];
    return { titulo: n + '. ' + (partes.length ? partes.join(' · ') : file.name), detalhe };
}

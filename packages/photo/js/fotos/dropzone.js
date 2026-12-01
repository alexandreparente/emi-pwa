/**
 * Lê arquivos e pastas soltos na janela, percorrendo as subpastas e guardando o caminho relativo.
 * @param {DataTransfer} dt
 * @returns {Promise<File[]>}
 */
export async function collectDropped(dt) {
    const items = dt.items ? Array.from(dt.items) : [];
    if (!items.length || !items[0].webkitGetAsEntry) return Array.from(dt.files);
    const recursive = document.getElementById('recursive-check').checked;
    const entries = items.map(i => i.webkitGetAsEntry()).filter(Boolean);
    const out = [];
    const walk = async (entry, path) => {
        if (entry.isFile) {
            const f = await new Promise(res => entry.file(res, () => res(null)));
            if (f) {
                if (path) { try { Object.defineProperty(f, 'webkitRelativePath', { value: path + f.name }); } catch (e) { /* propriedade somente leitura em alguns navegadores */ } }
                out.push(f);
            }
        } else if (entry.isDirectory) {
            const reader = entry.createReader();
            for (;;) {
                const batch = await new Promise(res => reader.readEntries(res, () => res([])));
                if (!batch.length) break;
                for (const c of batch) {
                    if (c.isDirectory && !recursive) continue;
                    await walk(c, path + entry.name + '/');
                }
            }
        }
    };
    for (const en of entries) await walk(en, '');
    return out;
}

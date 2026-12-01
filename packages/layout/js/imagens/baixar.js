import { assinarHref } from './assinar.js';

/**
 * Download dos recursos de um item STAC (a imagem bruta, sem recorte nem reprojeção). Endereços do Azure são assinados (assinar.js).
 *   Com o diálogo de pasta (showDirectoryPicker, no Chrome e no Edge): grava cada arquivo aos poucos na pasta escolhida,
 *     sem passar inteiro pela memória. O diálogo recusa a pasta pessoal, a Área de trabalho e Downloads ("contém arquivos
 *     do sistema"): o diálogo abre em Downloads, onde se escolhe ou cria uma subpasta.
 *   Sem ele (Firefox, Safari): cada arquivo é lido inteiro e oferecido como download do navegador.
 *
 *   await baixarRecursos({ item, recursos, fonte, onStatus })  → { gravados: string[] } ; null se o usuário cancelou
 *
 * Precisa ser chamada direto do clique (o navegador só abre os diálogos durante um gesto do usuário).
 */

/** Nome do arquivo: <item>_<recurso>.<extensão do endereço>, sem caracteres que o sistema recusa */
export function nomeArquivo(item, r) {
    const ext = (new URL(r.href).pathname.match(/\.([a-z0-9]{1,5})$/i) || [, /tiff/i.test(r.tipo) ? 'tif' : 'bin'])[1];
    return `${item.id}_${r.chave}.${ext}`.replace(/[\\/:*?"<>|\s]+/g, '_');
}

const mb = (n) => (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB';

/** Sem diálogo de pasta: lê cada arquivo inteiro e o entrega como download do navegador */
async function pelaMemoria({ item, recursos, fonte, onStatus }) {
    const gravados = [];
    for (const [i, r] of recursos.entries()) {
        const nome = nomeArquivo(item, r);
        onStatus(`Baixando ${i + 1}/${recursos.length} ${nome}…`);
        const resp = await fetch(await assinarHref(fonte, r.href, item.colecao));
        if (!resp.ok) throw new Error(`${r.chave}: o servidor respondeu HTTP ${resp.status}`);
        const url = URL.createObjectURL(await resp.blob()), a = document.createElement('a');
        a.href = url; a.download = nome; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        gravados.push(nome);
    }
    onStatus(`${gravados.length} arquivo(s) baixado(s).`);
    return { gravados };
}

export async function baixarRecursos({ item, recursos, fonte, onStatus = () => {} }) {
    if (!globalThis.showDirectoryPicker) return pelaMemoria({ item, recursos, fonte, onStatus });
    let pasta;
    try { pasta = await globalThis.showDirectoryPicker({ id: 'emilayout-stac', mode: 'readwrite', startIn: 'downloads' }); }
    catch (e) { if (e && e.name === 'AbortError') return null; throw e; }
    const gravados = [];
    for (const [i, r] of recursos.entries()) {
        const nome = nomeArquivo(item, r), rotulo = `${i + 1}/${recursos.length} ${nome}`;
        onStatus(`Baixando ${rotulo}…`);
        const resp = await fetch(await assinarHref(fonte, r.href, item.colecao));
        if (!resp.ok || !resp.body) throw new Error(`${r.chave}: o servidor respondeu HTTP ${resp.status}`);
        const total = Number(resp.headers.get('content-length')) || 0;
        let lidos = 0, ultimo = 0;
        const contar = new TransformStream({ transform(pedaco, ctl) {
            lidos += pedaco.byteLength;
            if (lidos - ultimo > 2097152) { ultimo = lidos; onStatus(`Baixando ${rotulo}: ${mb(lidos)}${total ? ' de ' + mb(total) : ''}…`); }
            ctl.enqueue(pedaco);
        } });
        const arq = await pasta.getFileHandle(nome, { create: true });
        await resp.body.pipeThrough(contar).pipeTo(await arq.createWritable());
        gravados.push(nome);
    }
    onStatus(`${gravados.length} arquivo(s) gravado(s) na pasta "${pasta.name}".`);
    return { gravados };
}

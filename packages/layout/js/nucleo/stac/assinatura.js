/**
 * Assinatura dos endereços das imagens STAC (token SAS do Azure Blob Storage, o esquema do Microsoft Planetary Computer).
 * A fonte informa o serviço de token em `assinatura`, com {colecao} no lugar da coleção, por exemplo
 * https://planetarycomputer.microsoft.com/api/sas/v1/token/{colecao}. O serviço responde { token, "msft:expiry" } e o token
 * vai depois de "?" no endereço. Só os endereços do Azure Blob Storage são assinados; os demais saem como vieram.
 *
 *   const assinar = criarAssinador(fonte.assinatura, fetchFn);
 *   const href = await assinar(item.ativo.href, item.colecao);
 *
 * Recebe o modelo do serviço de token, `fetchFn` (injetável para teste) e `agora` (relógio, em ms).
 * Devolve uma função async (href, colecao) → href assinado. O token de cada coleção fica guardado até 5 minutos antes de vencer.
 */

const MARGEM_MS = 5 * 60 * 1000;
/** Token sem validade informada: usado por 30 minutos */
const VALIDADE_PADRAO_MS = 30 * 60 * 1000;

/** O endereço é de um contêiner do Azure Blob Storage (o único que aceita token SAS)? */
export const ehAzureBlob = (href) => { try { return /\.blob\.core\.windows\.net$/i.test(new URL(href).hostname); } catch { return false; } };

/** Endereço com o token SAS (acrescentado à consulta que o endereço já tiver) */
export const comToken = (href, token) => href + (href.includes('?') ? '&' : '?') + String(token).replace(/^\?/, '');

/** Endereço do serviço de token para a coleção */
export const urlDoToken = (modelo, colecao) => String(modelo).replace('{colecao}', encodeURIComponent(colecao || ''));

export function criarAssinador(modelo, fetchFn = fetch, agora = () => Date.now()) {
    const guardados = new Map();   // coleção → Promise<{ token, expira }>
    async function pedir(colecao) {
        const r = await fetchFn(urlDoToken(modelo, colecao), { headers: { Accept: 'application/json' } });
        if (!r.ok) throw new Error('o serviço de token respondeu HTTP ' + r.status);
        const j = await r.json();
        if (!j || !j.token) throw new Error('o serviço de token não devolveu um token');
        const expira = Date.parse(j['msft:expiry']);
        return { token: j.token, expira: Number.isFinite(expira) ? expira : agora() + VALIDADE_PADRAO_MS };
    }
    return async function assinar(href, colecao) {
        if (!modelo || !ehAzureBlob(href)) return href;
        let p = guardados.get(colecao);
        const valido = p && await p.then(t => t.expira - MARGEM_MS > agora(), () => false);
        if (!valido) { p = pedir(colecao); guardados.set(colecao, p); }
        try { return comToken(href, (await p).token); } catch (e) { guardados.delete(colecao); throw e; }
    };
}

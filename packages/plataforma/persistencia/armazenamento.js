import { SUFIXO_DEV } from '#nucleo/util/edicao.js';

/**
 * Armazenamento do usuário no navegador (IndexedDB): um banco "emi", com um valor por chave. Os dois aplicativos ficam no
 * mesmo site e usam chaves com o nome do aplicativo (emilayout.*, emiphoto.*).
 *
 *   const s = armazenamento();          // null sem IndexedDB (testes no Node): os dados valem só na sessão
 *   const got = await s.get(chave);     // { [chave]: valor } (valor undefined se nunca gravado)
 *   await s.set({ [chave]: valor });
 *   await s.remove(chave);
 *
 * Na primeira abertura pede ao navegador armazenamento persistente (`navigator.storage.persist`), para os itens do
 * usuário não serem apagados quando o disco ficar cheio. O arquivo de definições continua sendo a cópia de segurança.
 */
const BANCO = 'emi' + SUFIXO_DEV, LOJA = 'valores';
let banco = null;

function abrir() {
    if (!banco) {
        globalThis.navigator?.storage?.persist?.().catch(() => {});
        banco = new Promise((ok, erro) => {
            const r = globalThis.indexedDB.open(BANCO, 1);
            r.onupgradeneeded = () => r.result.createObjectStore(LOJA);
            r.onsuccess = () => ok(r.result);
            r.onerror = () => erro(r.error);
        });
    }
    return banco;
}

/** Roda `fn(loja)` numa transação e espera ela terminar; devolve o resultado do pedido que `fn` devolver */
async function transacao(modo, fn) {
    const db = await abrir();
    return new Promise((ok, erro) => {
        const t = db.transaction(LOJA, modo), pedido = fn(t.objectStore(LOJA));
        t.oncomplete = () => ok(pedido && pedido.result);
        t.onerror = t.onabort = () => erro(t.error || new Error('falha no armazenamento do navegador'));
    });
}

export function armazenamento() {
    if (!globalThis.indexedDB) return null;
    return {
        async get(chave) { return { [chave]: await transacao('readonly', l => l.get(chave)) }; },
        async set(valores) { await transacao('readwrite', l => { Object.entries(valores).forEach(([k, v]) => l.put(v, k)); }); },
        async remove(chave) { await transacao('readwrite', l => l.delete(chave)); }
    };
}

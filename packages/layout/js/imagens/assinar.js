import { criarAssinador } from '../nucleo/stac/assinatura.js';

/**
 * Assinatura dos endereços STAC da seção Imagens (miniaturas da busca e leitura da imagem). Um assinador por serviço de token,
 * guardado enquanto o aplicativo estiver aberto, para que os tokens de cada coleção sejam pedidos uma vez só.
 * Recebe a fonte (com ou sem `assinatura`), o endereço e a coleção; devolve o endereço pronto para ler (o mesmo, se não precisa).
 */
const assinadores = new Map();

export function assinarHref(fonte, href, colecao) {
    if (!fonte || !fonte.assinatura || !href) return Promise.resolve(href);
    if (!assinadores.has(fonte.assinatura)) assinadores.set(fonte.assinatura, criarAssinador(fonte.assinatura));
    return assinadores.get(fonte.assinatura)(href, colecao);
}

import { customProvider, parseTileTemplate } from '#nucleo/util/mapa-xyz.js';

/**
 * Mapas base do EMIMap (regras, sem tela): os do aplicativo (itens/provedores/provedores.json e complementos, já validados
 * por nucleo/util/mapa-xyz.js) e os cadastrados pelo usuário em Configurações > Mapa base, guardados nas preferências:
 * servidor XYZ { id, nome, url, credito } (url: modelo XYZ https com {z}, {x}, {y} e, opcional, {s}) ou arquivo PMTiles
 * { id, nome, tipo: 'pmtiles', arquivo (nome do arquivo), credito } (o arquivo fica guardado à parte, persistencia/arquivos.js).
 *   cadastrado(nome, url, credito, existentes) → item novo { id, nome, url, credito } (lança Error com o motivo, para a tela)
 *   cadastradoPmtiles(nome, arquivo, credito, existentes) → item novo { id, nome, tipo: 'pmtiles', arquivo, credito }
 *   sanearMapasBase(raw) → só os itens válidos, sem repetir id
 *   listaMapasBase(oficiais, doUsuario) → [{ id, name, template, creditText, host, usuario, pmtiles? }] (os do app, depois os
 *     do usuário; no PMTiles, template vazio, pmtiles: nome do arquivo)
 *   mapaBaseEmUso(lista, id, padrao) → o item escolhido, ou o padrão, ou o primeiro (null com a lista vazia)
 * Funções puras.
 */
const ID = /^u-[a-z0-9]{1,24}$/;
const LIMITE = 30;

/** Item do usuário a partir do que foi digitado: nome (até 60), endereço XYZ válido e crédito (até 120) */
export function cadastrado(nome, url, credito, existentes = [], id = 'u-' + Date.now().toString(36)) {
    const n = String(nome || '').trim().slice(0, 60);
    if (!n) throw new Error('Dê um nome ao mapa base.');
    const t = parseTileTemplate(url);
    if (!t.ok) throw new Error(t.error);
    if (existentes.some(x => x.nome.toLowerCase() === n.toLowerCase())) throw new Error(`Já existe um mapa base com o nome "${n}".`);
    if (existentes.length >= LIMITE) throw new Error(`Cadastre até ${LIMITE} mapas base.`);
    return { id, nome: n, url: t.template, credito: String(credito || '').trim().slice(0, 120) };
}

/** Item do usuário de um arquivo PMTiles: nome (até 60), nome do arquivo .pmtiles e crédito (até 120) */
export function cadastradoPmtiles(nome, arquivo, credito, existentes = [], id = 'u-' + Date.now().toString(36)) {
    const n = String(nome || '').trim().slice(0, 60);
    if (!n) throw new Error('Dê um nome ao mapa base.');
    const a = String(arquivo || '').trim().slice(0, 200);
    if (!/\.pmtiles$/i.test(a)) throw new Error('Escolha um arquivo PMTiles (.pmtiles).');
    if (existentes.some(x => x.nome.toLowerCase() === n.toLowerCase())) throw new Error(`Já existe um mapa base com o nome "${n}".`);
    if (existentes.length >= LIMITE) throw new Error(`Cadastre até ${LIMITE} mapas base.`);
    return { id, nome: n, tipo: 'pmtiles', arquivo: a, credito: String(credito || '').trim().slice(0, 120) };
}

export function sanearMapasBase(raw) {
    const vistos = new Set(), saida = [];
    (Array.isArray(raw) ? raw : []).forEach(x => {
        if (!x || typeof x !== 'object' || !ID.test(x.id) || vistos.has(x.id)) return;
        try {
            saida.push(x.tipo === 'pmtiles' ? cadastradoPmtiles(x.nome, x.arquivo, x.credito, saida, x.id) : cadastrado(x.nome, x.url, x.credito, saida, x.id));
            vistos.add(x.id);
        } catch { /* inválido: fica de fora */ }
    });
    return saida;
}

export function listaMapasBase(oficiais, doUsuario) {
    const doApp = oficiais.map(p => ({ id: p.id, name: p.name, template: p.template, creditText: p.creditText, host: p.host, usuario: false }));
    const meus = doUsuario.map(x => {
        if (x.tipo === 'pmtiles') return { id: x.id, name: x.nome, template: '', creditText: x.credito, host: x.arquivo, usuario: true, pmtiles: x.arquivo };
        const t = parseTileTemplate(x.url), p = customProvider(t, x.credito);
        return { id: x.id, name: x.nome, template: t.template, creditText: x.credito || p.attr, host: t.host, usuario: true };
    });
    return [...doApp, ...meus];
}

export function mapaBaseEmUso(lista, id, padrao) {
    return lista.find(p => p.id === id) || lista.find(p => p.id === padrao) || lista[0] || null;
}

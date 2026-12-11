import { mapasEmOrdem } from './model.js';
import { formatDataNumerica } from '#nucleo/geo/coordenadas-formato.js';
import { bandasUsadas } from '../stac/client.js';
import { permiteDiferenca, nomeDiferenca, validarReceita, bandasDaReceita } from '../stac/composicoes.js';

/**
 * Imagens do layout (state.imagens): uma lista de até MAX_IMAGENS imagens, na ordem escolhida no card Imagens.
 * A imagem k vai para o mapa de ordem k do modelo (props.ordem); as que passam do número de mapas ficam guardadas,
 * fora do layout, até o usuário subi-las ou trocar para um modelo com mais mapas. Funções puras.
 *
 * Diferença de duas datas (dNBR, dNDVI): duas imagens VIZINHAS da mesma composição que permite diferença podem ser
 * ligadas (`ligada` na primeira do par guarda a chave da segunda: cena e composição, `chaveImagem`). Ligadas, contam como UMA imagem: ocupam um mapa (a vaga da primeira),
 * e o mapa mostra antes − depois, com antes e depois pela data das cenas. Cada imagem entra em um par só (com A–B
 * ligadas, B não liga com C). Mesma data ou cenas que não se sobrepõem: o par não se forma e `aviso` diz por quê.
 * A marca `ligada` de um par que deixou de existir (imagem movida ou removida: a vizinha de baixo não é mais a guardada) é
 * ignorada e `limparLigacoes` a apaga; assim, tirar B do par A–B nunca liga A sozinha com a nova vizinha.
 */
export const MAX_IMAGENS = 10;

/** A imagem tem de onde vir (item STAC com ativo, mapa base XYZ ou arquivo)? */
export const imagemValida = (im) => !!(im && (im.tipo === 'arquivo' ? im.arquivo : im.tipo === 'xyz' ? im.provider : im.item));

/** Receita de composição da imagem, se ela é uma composição STAC */
const receitaDe = (im) => (im && im.tipo === 'stac' && im.item && im.item.composicao) || null;
const dia = (im) => String(im.item.datetime || '').slice(0, 10);
const sobrepoe = (a, b) => !a || !b || a.length < 4 || b.length < 4 || (a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3]);

/** Chave da imagem STAC para a ligação: cena e recurso/composição (sobrevive ao arquivo de definições) */
export const chaveImagem = (im) => (im && im.item ? im.item.id + '|' + ((im.item.ativo || {}).chave || '') : '');

/** As duas imagens podem formar a diferença? Devolve '' (podem), o aviso (não podem) ou null (nem são candidatas) */
export function avisoDoPar(a, b) {
    const ra = receitaDe(a), rb = receitaDe(b);
    if (!permiteDiferenca(ra) || !rb || ra.id !== rb.id) return null;
    if (dia(a) && dia(a) === dia(b)) return 'as duas cenas são da mesma data';
    if (!sobrepoe(a.item.bbox, b.item.bbox)) return 'as cenas não se sobrepõem';
    return '';
}

/**
 * Estado de cada imagem da lista quanto à diferença:
 *   { estado: 'nenhum' }                        a imagem não forma diferença (não é composição com diferença)
 *   { estado: 'inativo', aviso? }               forma, mas não tem vizinha livre da mesma composição (aviso: por que o par não serve)
 *   { estado: 'pode', com }                     vizinha livre `com` (índice): o clique liga as duas
 *   { estado: 'ligada', com }                   ligada à imagem `com`
 * Os pares ligados são resolvidos primeiro, de cima para baixo; depois cada imagem livre procura a vizinha de baixo e, sem ela, a de cima.
 */
export function estadosDiferenca(imagens = []) {
    const n = imagens.length, out = imagens.map(im => ({ estado: permiteDiferenca(receitaDe(im)) ? 'inativo' : 'nenhum' }));
    for (let i = 0; i + 1 < n; i++) {
        if (out[i].estado !== 'inativo' || out[i + 1].estado !== 'inativo' || !imagens[i].ligada || imagens[i].ligada !== chaveImagem(imagens[i + 1])) continue;
        if (avisoDoPar(imagens[i], imagens[i + 1]) === '') { out[i] = { estado: 'ligada', com: i + 1 }; out[i + 1] = { estado: 'ligada', com: i }; }
    }
    for (let i = 0; i < n; i++) {
        if (out[i].estado !== 'inativo') continue;
        for (const j of [i + 1, i - 1]) {
            if (j < 0 || j >= n || out[j].estado === 'ligada' || out[j].estado === 'nenhum') continue;
            const aviso = avisoDoPar(imagens[i], imagens[j]);
            if (aviso === '') { out[i] = { estado: 'pode', com: j }; break; }
            if (aviso) out[i].aviso = aviso;
        }
    }
    return out;
}

/** Nova lista sem as marcas `ligada` que não formam mais um par (imagem movida, removida ou trocada) */
export function limparLigacoes(imagens = []) {
    const est = estadosDiferenca(imagens);
    return imagens.map((im, i) => im && im.ligada && !(est[i].estado === 'ligada' && est[i].com === i + 1) ? (({ ligada, ...resto }) => resto)(im) : im);
}

/** Nova lista com o par da imagem `i` ligado (estado 'pode') ou desligado (estado 'ligada'); a marca fica na de cima */
export function alternarLigacao(imagens, i) {
    const e = estadosDiferenca(imagens)[i];
    if (!e || (e.estado !== 'pode' && e.estado !== 'ligada')) return imagens;
    const k = Math.min(i, e.com), nova = imagens.slice();
    nova[k] = e.estado === 'pode' ? { ...nova[k], ligada: chaveImagem(nova[k + 1]) } : (({ ligada, ...resto }) => resto)(nova[k]);
    return nova;
}

/**
 * Vagas do layout: cada imagem ocupa uma, e o par ligado ocupa uma só (a da imagem de cima).
 * @returns {{ im:object, i:number, par:object|null }[]} na ordem das vagas; `par` é a outra imagem do par ligado
 */
export function vagasDoLayout(imagens = []) {
    const est = estadosDiferenca(imagens), out = [];
    imagens.forEach((im, i) => {
        if (est[i].estado === 'ligada' && est[i].com < i) return;
        out.push({ im, i, par: est[i].estado === 'ligada' ? imagens[est[i].com] : null });
    });
    return out;
}

/** Vaga (posição no layout) da imagem `i` da lista; a de baixo de um par ligado fica na vaga da de cima */
export function vagaDaImagem(imagens, i) {
    const vagas = vagasDoLayout(imagens), est = estadosDiferenca(imagens)[i];
    const alvo = est && est.estado === 'ligada' && est.com < i ? est.com : i;
    return vagas.findIndex(v => v.i === alvo);
}

/** Antes e depois de um par, pela data das cenas */
export function antesDepois(a, b) {
    return String(a.item.datetime) <= String(b.item.datetime) ? [a, b] : [b, a];
}

/**
 * Item que representa o par na legenda do mapa e no bloco de cenas: período (início = antes, fim = depois),
 * as duas cenas e o nome da diferença (dNBR) no lugar do recurso
 */
export function itemDoPar(a, b) {
    const [antes, depois] = antesDepois(a, b);
    return { ...antes.item, par: true, inicio: antes.item.datetime, fim: depois.item.datetime, cena: antes.item.cena + ' → ' + depois.item.cena,
        ativo: { ...antes.item.ativo, chave: nomeDiferenca(antes.item.composicao) } };
}

/**
 * Nova lista com as composições trocadas pela versão atual da receita (mesmo id), como ficou em Configurações >
 * Composições: rampa, faixa, nome, fórmula. A imagem guarda a receita do momento em que entrou; sem isto, editar a
 * composição (ou restaurar a do aplicativo) não chegava ao mapa. Os recursos de cada banda (`fontes`) ficam: se a
 * receita nova usa outras bandas, a imagem fica como está (o item guardado não tem mais a lista de recursos; é preciso
 * buscá-la de novo). Renomear a composição muda `ativo.chave`, e a marca `ligada` do par acompanha.
 * Devolve a mesma lista (===) quando nada muda.
 * @param {object[]} imagens state.imagens
 * @param {object[]} receitas receitas efetivas (as do aplicativo, as versões do usuário no lugar delas e as próprias)
 */
export function reaplicarReceitas(imagens = [], receitas = []) {
    const limpa = (r) => { const v = validarReceita(r); return v.ok ? v.receita : null; };
    const trocas = new Map();     // chaveImagem antiga → nova (composição renomeada)
    let mudou = false;
    const novas = imagens.map(im => {
        const c = receitaDe(im), r = c && limpa(receitas.find(x => x.id === c.id) || {});
        if (!r) return im;
        const { fontes = {}, ...atual } = c;
        if (JSON.stringify(limpa(atual)) === JSON.stringify(r)) return im;
        const nomes = bandasDaReceita(r);
        if (nomes.length !== Object.keys(fontes).length || nomes.some(n => !fontes[n])) return im;
        const nova = { ...im, item: { ...im.item, ativo: { ...im.item.ativo, chave: r.nome }, composicao: { ...r, fontes } } };
        if (chaveImagem(nova) !== chaveImagem(im)) trocas.set(chaveImagem(im), chaveImagem(nova));
        mudou = true;
        return nova;
    });
    if (!mudou) return imagens;
    return novas.map(im => im && im.ligada && trocas.has(im.ligada) ? { ...im, ligada: trocas.get(im.ligada) } : im);
}

/**
 * Texto da linha da imagem na lista do card, em duas linhas: `titulo` identifica a imagem (posição, mapa e produto) e
 * `detalhe` diz data, origem e o que distingue a imagem (bandas da composição, cena do recurso, a diferença do par).
 *   1. Mapa 2 · Falsa cor (NIR, vermelho, verde)      01/07/2024 · STAC · bandas B8, B4 e B3
 *   1. Mapa 1 · visual                                01/07/2024 · STAC · S2B_23LLF_20240701_0_L2A
 *   1. Mapa 1 · NBR (área queimada)                   01/07/2024 · STAC · dNBR até 05/08/2024
 * @param {object} im imagem da lista
 * @param {{ n:number, mapa:string|null, par?:object|null }} o posição (1, 2...), rótulo do mapa (null: fora do layout) e a outra imagem do par ligado
 * @returns {{ titulo:string, detalhe:string }}
 */
export function textoDaLinha(im, { n, mapa, par = null }) {
    const onde = `${n}. ${mapa || 'Fora do layout'}`;
    if (im.tipo === 'xyz') return { titulo: `${onde} · ${im.provider.name}`, detalhe: 'Mapa base XYZ' };
    if (im.tipo === 'arquivo') return { titulo: `${onde} · ${im.nome}`, detalhe: 'Arquivo local' };
    const c = im.item.composicao, data = formatDataNumerica(im.item.datetime);
    let extra = im.item.cena || im.item.id;
    if (c && par) {
        const [antes, depois] = antesDepois(im, par);
        extra = antes === im ? `${nomeDiferenca(c)} até ${formatDataNumerica(depois.item.datetime)}` : `${nomeDiferenca(c)} desde ${formatDataNumerica(antes.item.datetime)}`;
    } else if (c) {
        const b = bandasUsadas(c);
        if (b) extra = `${Object.keys(c.fontes || {}).length > 1 ? 'bandas' : 'banda'} ${b}`;
    }
    return { titulo: `${onde} · ${c ? c.nome : (im.item.ativo || {}).chave || im.item.id}`, detalhe: [data, 'STAC', extra].filter(Boolean).join(' · ') };
}

/** Nome curto da imagem: o arquivo, o mapa base ou a cena STAC */
export const nomeDaImagem = (im) => (im.tipo === 'arquivo' ? im.nome : im.tipo === 'xyz' ? im.provider.name : (im.item.cena || im.item.id));

/**
 * Aviso das imagens do layout que não cobrem a área do seu mapa (leitura com foraDaArea, nucleo/layout/leitura-imagem.js),
 * mostrado no card Imagens, abaixo da lista. `rotulo(mapa)` dá o nome do mapa. Devolve '' se não há nenhuma.
 * Ex.: A imagem “orto.tif” não cobre a área do mapa “Mapa 1”. Use uma imagem da região ou remova-a da lista.
 */
export function avisoForaDaArea(modelo, imagens, rotulo) {
    const fora = imagensDoLayout(modelo, imagens).filter(([, v]) => v.im.foraDaArea).map(([mapa, v]) => ({ im: nomeDaImagem(v.im), mapa: rotulo(mapa) }));
    if (!fora.length) return '';
    if (fora.length === 1) return `A imagem “${fora[0].im}” não cobre a área do mapa “${fora[0].mapa}”. Use uma imagem da região ou remova-a da lista.`;
    const nomes = fora.map(f => `“${f.im}” (${f.mapa})`);
    return `As imagens ${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]} não cobrem a área dos seus mapas. Use imagens da região ou remova-as da lista.`;
}

/** Mapa (bloco) da vaga `v` do layout, ou null se ela está fora do layout */
export const mapaDaImagem = (modelo, v) => (modelo && v >= 0 ? mapasEmOrdem(modelo)[v] || null : null);

/** Vaga do layout ({ im, i, par }) do bloco de mapa `id`, ou undefined */
export function vagaDoMapa(modelo, imagens, id) {
    const k = modelo ? mapasEmOrdem(modelo).findIndex(b => b.id === id) : -1;
    return k >= 0 && Array.isArray(imagens) ? vagasDoLayout(imagens)[k] : undefined;
}

/** Imagem do bloco de mapa `id` (a de cima, se a vaga é um par ligado), ou undefined */
export const imagemDoMapa = (modelo, imagens, id) => { const v = vagaDoMapa(modelo, imagens, id); return v && v.im; };

/** Pares [bloco de mapa, vaga] do layout, na ordem dos mapas (só os mapas que têm imagem) */
export const imagensDoLayout = (modelo, imagens) => (modelo ? mapasEmOrdem(modelo) : []).map((b, k) => [b, vagasDoLayout(imagens || [])[k]]).filter(([, v]) => v && imagemValida(v.im));

/**
 * Blocos da lista: cada imagem sozinha é um bloco e o par ligado é um bloco só (as duas, na ordem em que estão).
 * @returns {{ i:number, n:number }[]} início e tamanho (1 ou 2) de cada bloco, em ordem
 */
export function blocosDaLista(imagens = []) {
    const est = estadosDiferenca(imagens), out = [];
    for (let i = 0; i < imagens.length; i += out[out.length - 1].n) out.push({ i, n: est[i].estado === 'ligada' && est[i].com === i + 1 ? 2 : 1 });
    return out;
}

/**
 * Nova lista com o bloco da imagem `i` (ela sozinha ou o par ligado a que pertence) trocado de lugar com o bloco vizinho
 * (d = -1 sobe, +1 desce). O par anda junto e não se desfaz, e passa por cima de outro par inteiro. Fora dos limites, a mesma lista.
 */
export function moverBloco(lista, i, d) {
    const blocos = blocosDaLista(lista), k = blocos.findIndex(b => i >= b.i && i < b.i + b.n), j = k + d;
    if (k < 0 || j < 0 || j >= blocos.length) return lista;
    const [a, b] = d < 0 ? [blocos[j], blocos[k]] : [blocos[k], blocos[j]];
    return [...lista.slice(0, a.i), ...lista.slice(b.i, b.i + b.n), ...lista.slice(a.i, a.i + a.n), ...lista.slice(b.i + b.n)];
}

/** Nova lista com o item `i` trocado de lugar com o vizinho (d = -1 sobe, +1 desce); fora dos limites, a mesma lista */
export function moverImagem(lista, i, d) {
    const j = i + d;
    if (i < 0 || j < 0 || i >= lista.length || j >= lista.length) return lista;
    const nova = lista.slice();
    [nova[i], nova[j]] = [nova[j], nova[i]];
    return nova;
}

import { criarMensagem } from '#interface/componentes/govbr-ds-mod/mensagem/mensagem.js';
import { searchItems, listarColecoes, legendaValores, itemComRecurso } from '../nucleo/stac/client.js';
import { assinarHref } from './assinar.js';
import { fromUtm } from '#nucleo/geo/utm.js';
import { defDaImagem } from '#nucleo/raster/crs.js';
import { rotuloBloco, mapaPrincipal } from '../nucleo/layout/model.js';
import { MAX_IMAGENS, reaplicarReceitas, textoDaLinha, mapaDaImagem, moverBloco, blocosDaLista, vagaDaImagem, vagasDoLayout, estadosDiferenca, avisoForaDaArea, alternarLigacao, limparLigacoes, antesDepois } from '../nucleo/layout/imagens.js';
import { nomeDiferenca } from '../nucleo/stac/composicoes.js';
import { stacToFonte, stacSobreOficial, userCatalog, composicaoParaReceita } from '../persistencia/itens-usuario.js';
import { itemComComposicao } from '../nucleo/stac/composicoes.js';
import { entradasEfetivas, listaEfetiva } from '#nucleo/util/substituicoes.js';
import { todosProvedores, XYZ_PADRAO } from '../catalogos/provedores.js';
import { arranjar, padroesDe } from '../persistencia/padroes.js';
import { parseTileTemplate } from '#nucleo/util/mapa-xyz.js';
import { initCombobox, setComboboxOptions } from '#interface/componentes/govbr-ds-mod/combobox/combobox.js';
import { refreshSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { iconeHtml } from '#interface/componentes/govbr-ds-mod/icone/icone.js';
import { esc } from '../nucleo/util/texto.js';
import { abrirResultados } from '../editores/imagens/imagens-encontradas-janela.js';
import { baixarRecursos } from './baixar.js';
import { byId as $ } from '#interface/componentes/dom.js';
import { state, bus } from '../nucleo/aplicativo-estado.js';

/**
 * Card "4. Imagens": escolhe o provedor (STAC, XYZ ou arquivo GeoTIFF/ortofotografia) e as opções de busca, e mantém a
 * lista de imagens do layout (state.imagens, até MAX_IMAGENS). A imagem k vai para o mapa de ordem k do modelo; as setas
 * trocam as imagens de lugar e, com isso, de mapa. A busca STAC abre a janela com o carrossel de miniaturas, onde o
 * usuário marca os recursos de cada item (imagem RGB, bandas) e as composições das bandas e os adiciona, ou os baixa brutos para uma pasta.
 * @param {object} o { agendar }
 * @returns {{ atualizarMapas, atualizarBases, atualizarLista, atualizarComposicoes, montarFontes, carregarColecoes, aplicarColecaoPadrao }}
 */
export function initImagens({ agendar, aviso }) {
    const cacheColecoes = {};
    const fonteAtual = () => state.stac.fontes.find(f => f.id === $('stac-fonte').value);
    /** Mapa que recebe a próxima imagem adicionada (null: a lista já passa do número de mapas) */
    const proximoMapa = () => mapaDaImagem(state.modelo, vagasDoLayout(state.imagens).length);
    const cheia = () => state.imagens.length >= MAX_IMAGENS;
    const encontradas = (n) => n === 1 ? '1 coleção encontrada' : `${n} coleções encontradas`;
    /** Receitas de composição: as do aplicativo (itens/stac/composicoes.json) e as de Configurações > Composições */
    /** Composições da janela de imagens: as do aplicativo (ou a versão do usuário que as substitui) e as próprias do usuário */
    const receitasComposicao = () => listaEfetiva(state.composicoesOficiais || [], userCatalog().composicoes, { converter: composicaoParaReceita });
    /** As mesmas, na ordem de Configurações e sem as ocultas lá (para escolher; reaplicar usa todas) */
    const receitasVisiveis = () => arranjar('composicoes', entradasEfetivas(state.composicoesOficiais || [], userCatalog().composicoes, { converter: composicaoParaReceita }), e => e.chave).map(e => e.item);
    const destino = (mapa) => (mapa ? `ao mapa “${rotuloBloco(mapa)}”` : 'à lista (fora do layout: o modelo não tem mais mapas)');

    /** O modelo mudou: os rótulos da lista (que mapa recebe cada imagem) mudam com ele */
    function atualizarMapas() { atualizarLista(); }
    bus.on('imagens-lidas', atualizarLista);   // a leitura terminou (imagens/carregar.js): o aviso de imagem fora da área do mapa

    /* ---- provedor ---- */
    function mostrarProvedor() {
        const v = $('img-provedor').value;
        $('img-stac').hidden = v !== 'stac'; $('img-xyz').hidden = v !== 'xyz'; $('img-arquivo').hidden = v !== 'arquivo';
    }
    function atualizarBases() {
        const ps = arranjar('providers', todosProvedores(), p => p.id), sel = $('img-xyz-base'), atual = sel.value, pad = padroesDe('providers', XYZ_PADRAO ? [XYZ_PADRAO] : []).find(id => ps.some(p => p.id === id));
        sel.innerHTML = ps.length ? ps.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('') : '<option value="">Nenhum mapa base (Configurações › XYZ)</option>';
        sel.value = ps.some(p => p.id === atual) ? atual : (pad || (ps[0] ? ps[0].id : ''));
        refreshSelect(sel); $('img-xyz-add').disabled = !ps.length;
    }

    /* ---- lista de imagens do layout ---- */
    const descricao = (im) => im.tipo === 'arquivo' ? `Arquivo: ${im.nome}` : im.tipo === 'xyz' ? `XYZ: ${im.provider.name}` : `STAC: ${legendaValores(im.item, im.fonte).data || im.item.id}${im.item.ativo ? ' · ' + im.item.ativo.chave : ''}`;
    const botao = (acao, icone, rotulo, desligado, extra = '') => `<button class="br-button circle small camada-btn${extra}" data-acao="${acao}" type="button" ${rotulo ? ` aria-label="${esc(rotulo)}" title="${esc(rotulo)}"` : ''}${desligado ? ' disabled' : ''}>${iconeHtml(icone)}</button>`;
    function atualizarLista() {
        const lista = $('img-lista'), total = state.imagens.length;
        $('img-count-label').textContent = `Imagens (${total} de ${MAX_IMAGENS})`;
        $('img-limpar').disabled = !total;
        lista.innerHTML = total ? '' : '<div class="queue-empty-msg">Nenhuma imagem adicionada.</div>';
        const fora = avisoForaDaArea(state.modelo, state.imagens, rotuloBloco);   // imagem que não cobre a área do seu mapa
        $('avisos-imagens').replaceChildren(...(fora ? [criarMensagem(fora, 'aviso', 'aviso')] : []));
        const est = estadosDiferenca(state.imagens), blocos = blocosDaLista(state.imagens);
        state.imagens.forEach((im, i) => {
            // par ligado: as duas linhas em destaque; a de cima move o par, a de baixo fica sem comandos até desligar
            const bloco = blocos.findIndex(b => i >= b.i && i < b.i + b.n), presa = blocos[bloco].i !== i;
            const mapa = mapaDaImagem(state.modelo, vagaDaImagem(state.imagens, i)), e = est[i];
            const quem = descricao(im) + (e.estado === 'ligada' ? ` · ${rotuloPar(im, state.imagens[e.com])}` : '');
            const it = document.createElement('div'); it.className = 'br-item queue-item' + (mapa ? '' : ' is-fora') + (e.estado === 'ligada' ? ' is-ligada' + (presa ? ' is-par-baixo' : ' is-par-cima') : '');
            // duas linhas: o que é a imagem (posição, mapa, produto) e, menor, data, origem e detalhe; a dica tem tudo
            const txt = textoDaLinha(im, { n: i + 1, mapa: mapa ? rotuloBloco(mapa) : null, par: e.estado === 'ligada' ? state.imagens[e.com] : null });
            const nm = document.createElement('span'); nm.className = 'queue-item-name queue-item-linhas';
            const t1 = document.createElement('span'); t1.className = 'queue-item-titulo'; t1.textContent = txt.titulo;
            const t2 = document.createElement('span'); t2.className = 'queue-item-detalhe'; t2.textContent = txt.detalhe;
            nm.append(t1, t2);
            nm.title = (mapa ? '' : 'O modelo não tem mapa para esta posição: suba a imagem para usá-la.\n') + `${txt.titulo}\n${quem}\n` + (im.tipo === 'arquivo' ? im.nome : im.tipo === 'xyz' ? im.provider.url : im.item.cena);
            const ac = document.createElement('span'); ac.className = 'camada-acoes';
            const oque = blocos[bloco].n > 1 ? `o par ${i + 1}–${i + 2}` : `a imagem ${i + 1}`;
            ac.innerHTML = presa
                // linha de baixo do par: comandos inativos, sem dica (o par é comandado pela linha de cima)
                ? botaoCorrente(im, e, i, true) + botao('subir', 'chevron-up', '', true) + botao('descer', 'chevron-down', '', true) + botao('remover', 'trash-can', '', true, ' is-excluir')
                : botaoCorrente(im, e, i) + botao('subir', 'chevron-up', `Subir ${oque} (${quem})`, bloco === 0) + botao('descer', 'chevron-down', `Descer ${oque} (${quem})`, bloco === blocos.length - 1)
                    + botao('remover', 'trash-can', `Remover a imagem ${i + 1} (${quem})`, false, ' is-excluir');
            ac.addEventListener('click', (ev) => {
                const b = ev.target.closest('button'); if (!b) return;
                if (b.dataset.acao === 'ligar') ligar(i); else if (b.dataset.acao === 'remover') remover(i); else mover(i, b.dataset.acao === 'subir' ? -1 : 1);
            });
            it.append(nm, ac); lista.appendChild(it);
        });
    }
    /** "dNBR 07/07/2026 → 13/09/2026": nome da diferença e as datas, antes e depois pela data das cenas */
    function rotuloPar(a, b) {
        const [antes, depois] = antesDepois(a, b), data = (x) => legendaValores(x.item, x.fonte).data || x.item.id;
        return `${nomeDiferenca(a.item.composicao)} ${data(antes)} → ${data(depois)}`;
    }
    /**
     * Corrente da diferença de duas datas (só em composições que a permitem): link-slash cinza e inativo (sem vizinha da mesma
     * composição), link-slash azul (pode ligar com a vizinha) e link azul (ligada: as duas viram uma imagem, antes − depois)
     */
    function botaoCorrente(im, e, i, desligado = false) {
        if (e.estado === 'nenhum') return '';
        const dif = nomeDiferenca(im.item.composicao);
        const rotulo = desligado ? ''
            : e.estado === 'ligada' ? `Desfazer (${dif}) entre imagem ${Math.min(i, e.com) + 1} e ${Math.max(i, e.com) + 1}`
            : e.estado === 'pode' ? `Diferença (${dif}) entre imagem ${Math.min(i, e.com) + 1} e ${Math.max(i, e.com) + 1}`
            : `${dif}: ${e.aviso ? 'não dá para ligar, ' + e.aviso : 'coloque outra imagem desta composição, de outra data, logo acima ou abaixo'}`;
        const ativo = e.estado !== 'inativo';
        return `<button class="br-button circle small camada-btn corrente is-${e.estado}" data-acao="ligar" type="button"${rotulo ? ` aria-label="${esc(rotulo)}" title="${esc(rotulo)}"` : ''}${ativo ? ` aria-pressed="${e.estado === 'ligada'}"` : ''}${!ativo || desligado ? ' disabled' : ''}>${iconeHtml(e.estado === 'ligada' ? 'link' : 'link-slash')}</button>`;
    }
    function ligar(i) { state.imagens = alternarLigacao(state.imagens, i); atualizarLista(); agendar(); }
    function mover(i, d) { state.imagens = limparLigacoes(moverBloco(state.imagens, i, d)); atualizarLista(); agendar(); }
    function remover(i) { const im = state.imagens[i]; if (im && im.url) URL.revokeObjectURL(im.url); state.imagens = limparLigacoes(state.imagens.filter((_, k) => k !== i)); atualizarLista(); agendar(); }
    /** Acrescenta a imagem ao fim da lista; devolve a mensagem para o usuário (ou null se a lista está cheia) */
    function acrescentar(im) {
        if (cheia()) return null;
        const mapa = proximoMapa();
        state.imagens = [...state.imagens, im]; atualizarLista(); agendar();
        return mapa;
    }
    /** Configurações mudou: as composições da lista passam a usar a versão atual da receita (rampa, faixa, nome) */
    function atualizarComposicoes() {
        const novas = reaplicarReceitas(state.imagens, receitasComposicao());
        if (novas !== state.imagens) { state.imagens = novas; atualizarLista(); agendar(); }
    }
    const avisoCheia = `A lista já tem ${MAX_IMAGENS} imagens: remova uma para adicionar outra.`;

    /* ---- STAC ---- */
    function montarFontes() {
        const atual = $('stac-fonte').value || state.stac.fonteId;
        // a versão do usuário de uma fonte do aplicativo fica no lugar dela, com o mesmo id (nucleo/util/substituicoes.js)
        state.stac.fontes = listaEfetiva(state.fonteStacOficiais, userCatalog().stacs, { converter: (u, o) => o ? stacSobreOficial(u, o) : stacToFonte(u) });
        const sel = $('stac-fonte');
        // no seletor, a ordem de Configurações e sem as ocultas; state.stac.fontes guarda todas (definições salvas ainda abrem)
        const visiveis = arranjar('stacs', state.stac.fontes, f => f.id);
        sel.innerHTML = visiveis.map(f => `<option value="${esc(f.id)}">${esc(f.nome)}</option>`).join('');
        sel.value = visiveis.some(f => f.id === atual) ? atual : (visiveis[0] ? visiveis[0].id : '');
        refreshSelect(sel);
    }
    /** Coleções padrão da fonte (campo "colecoes" do catálogo ou do cadastro) vão para o campo Coleção */
    function aplicarColecaoPadrao(trocar) {
        const f = fonteAtual();
        if (!f || !f.colecoes || !f.colecoes.length || (!trocar && $('stac-colecao').value.trim())) return;
        $('stac-colecao').value = f.colecoes.join(', '); state.stac.colecoes = f.colecoes.slice();
    }
    async function carregarColecoes() {
        const f = fonteAtual(); if (!f) return;
        const info = $('stac-colecao-info');
        const mostrar = (lista, msg) => { setComboboxOptions($('stac-colecao'), lista.map(c => ({ label: c.titulo ? c.id + ' — ' + c.titulo : c.id, value: c.id }))); info.textContent = msg; };
        const sug = (f.colecoesSugeridas || f.colecoes || []).map(id => ({ id, titulo: '' }));
        if (cacheColecoes[f.id]) return mostrar(cacheColecoes[f.id], encontradas(cacheColecoes[f.id].length));
        mostrar(sug, 'Carregando coleções…');
        try {
            const l = await listarColecoes(f);
            if (!l.length) throw new Error('nenhuma');
            cacheColecoes[f.id] = l;
            if (fonteAtual() && fonteAtual().id === f.id) mostrar(l, encontradas(l.length));
        } catch (e) { mostrar(sug, 'Lista do servidor indisponível; mostrando coleções sugeridas. Pode digitar o ID.'); }
    }
    /** Quadro do mapa como polígono [lon, lat] (para o visor da janela) */
    function enquadramentoGeo(mapa) {
        const fr = state.doc && state.doc.molduras.find(m => m.id === mapa.id); if (!fr) return null;
        const geo = (e, n) => { const g = fromUtm(e, n, state.doc.zone, state.doc.south); return [g.lon, g.lat]; };
        const ret = (q) => [geo(q.x0, q.y1), geo(q.x1, q.y1), geo(q.x1, q.y0), geo(q.x0, q.y0)];
        return { quadro: ret(fr.quadro) };
    }
    async function buscar() {
        const fonte = fonteAtual(), info = $('stac-info');
        if (!state.doc) { info.textContent = 'Carregue os dados vetoriais antes de buscar imagens.'; return; }
        if (cheia()) { info.textContent = avisoCheia; return; }
        const b = state.doc.bbox, sw = fromUtm(b.x0, b.y0, state.doc.zone, state.doc.south), ne = fromUtm(b.x1, b.y1, state.doc.zone, state.doc.south);
        const de = $('stac-de').value, ate = $('stac-ate').value, max = Math.max(1, Math.min(200, Number($('stac-max').value) || 20));
        $('stac-buscar').disabled = true; info.textContent = 'Buscando…';
        try {
            const colecoes = $('stac-colecao').value.split(',').map(s => s.trim()).filter(Boolean);
            let itens = await searchItems(fonte, {
                bbox: [Math.min(sw.lon, ne.lon), Math.min(sw.lat, ne.lat), Math.max(sw.lon, ne.lon), Math.max(sw.lat, ne.lat)], colecoes, limite: Math.min(max, 100),
                datetime: de || ate ? `${de ? de + 'T00:00:00Z' : '..'}/${ate ? ate + 'T23:59:59Z' : '..'}` : undefined,
                nuvensMax: $('stac-nuvens').value === '' ? undefined : Number($('stac-nuvens').value)
            });
            itens = itens.slice(0, max);
            info.textContent = `${itens.length} imagem(ns) encontrada(s).`;
            // miniaturas no Azure (Planetary Computer) precisam de token para aparecer; a imagem guardada fica sem ele (o token vence)
            const vistos = await Promise.all(itens.map(async it => ({ ...it, miniatura: await assinarHref(fonte, it.miniatura, it.colecao).catch(() => null) })));
            const original = (item) => itens.find(it => it.id === item.id) || item;
            // sem resultado a janela abre do mesmo jeito e diz que nada foi encontrado
            abrirResultados({
                itens: vistos, fonte,
                /** O visor desenha o enquadramento do mapa principal do modelo e diz para onde vai a próxima imagem */
                destino: () => {
                    const p = mapaPrincipal(state.modelo), m = proximoMapa();
                    return p ? { nome: rotuloBloco(p), enquadramento: enquadramentoGeo(p), proximo: m ? rotuloBloco(m) : null } : null;
                },
                jaAdicionado: (item, chave) => state.imagens.some(im => im.tipo === 'stac' && im.fonteId === fonte.id && im.item.id === item.id && (!chave || im.item.ativo.chave === chave)),
                cheia,
                receitas: receitasVisiveis(),
                equivalencias: state.bandasEquivalentes,
                /** Download para uma pasta escolhida (baixar.js), com os endereços do Azure assinados */
                aoBaixar: (item, recursos, onStatus) => baixarRecursos({ item, recursos, fonte, onStatus }),
                /** Cada composição e cada recurso vira uma imagem da lista, na ordem da janela, até a lista encher */
                aoAdicionar: (item, recursos, composicoes = []) => {
                    const novos = [
                        ...composicoes.map(c => ({ nome: c.receita.nome, item: itemComComposicao(original(item), c) })),
                        ...recursos.map(r => ({ nome: r.chave, item: itemComRecurso(original(item), r) })),
                    ];
                    const feitos = [];
                    for (const n of novos) {
                        if (cheia()) break;
                        feitos.push(`${n.nome} ${destino(acrescentar({ tipo: 'stac', item: n.item, fonteId: fonte.id, fonte }))}`);
                    }
                    const faltou = novos.length - feitos.length;
                    const msg = (feitos.length ? 'Adicionado: ' + feitos.join('; ') + '.' : '') + (faltou ? ` ${avisoCheia} (${faltou} não entrou(aram)).` : '');
                    info.textContent = msg.trim(); return msg.trim();
                }
            });
        } catch (e) { info.textContent = 'Falha na busca: ' + e.message; }
        $('stac-buscar').disabled = false;
    }

    /* ---- XYZ ---- */
    async function adicionarXyz() {
        const p = todosProvedores().find(x => x.id === $('img-xyz-base').value), info = $('stac-info');
        if (!p) { info.textContent = 'Escolha o mapa base.'; return; }
        if (cheia()) { info.textContent = avisoCheia; return; }
        const parsed = parseTileTemplate(p.url);
        if (!parsed.ok) { info.textContent = parsed.error; return; }
        info.textContent = `Mapa base “${p.name}” adicionado ${destino(acrescentar({ tipo: 'xyz', provider: p }))}.`;
    }

    /* ---- arquivo local (imagem / ortofotografia GeoTIFF) ---- */
    async function adicionarArquivo(file) {
        const info = $('stac-info');
        if (cheia()) { info.textContent = avisoCheia; return; }
        if (!/\.(tiff?|gtif)$/i.test(file.name)) { info.textContent = 'Use um arquivo GeoTIFF (.tif ou .tiff). JPG e PNG não têm georreferenciamento.'; return; }
        info.textContent = 'Verificando o arquivo…';
        try {
            if (!globalThis.GeoTIFF) throw new Error('biblioteca geotiff não carregada');
            const base = await (await globalThis.GeoTIFF.fromBlob(file)).getImage(0);
            if (!Object.keys(base.getGeoKeys() || {}).length) throw new Error('o arquivo não tem georreferenciamento (GeoTIFF)');
            defDaImagem({}, base.getGeoKeys());
            base.getOrigin(); base.getResolution();
        } catch (e) { info.textContent = 'Não foi possível usar o arquivo: ' + (e.message || e); return; }
        if (cheia()) { info.textContent = avisoCheia; return; }   // a lista pode ter enchido durante a verificação
        info.textContent = `Imagem “${file.name}” adicionada ${destino(acrescentar({ tipo: 'arquivo', arquivo: file, nome: file.name }))}.`;
    }

    initCombobox($('stac-colecao'));
    $('img-arquivo-input').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) adicionarArquivo(f); });
    $('img-provedor').addEventListener('change', mostrarProvedor);
    $('stac-fonte').addEventListener('change', () => {
        aplicarColecaoPadrao(true);
        carregarColecoes();
    });
    $('stac-colecao').addEventListener('input', () => { state.stac.colecoes = $('stac-colecao').value.split(',').map(s => s.trim()).filter(Boolean); });
    $('stac-buscar').addEventListener('click', buscar);
    $('img-xyz-add').addEventListener('click', adicionarXyz);
    $('img-limpar').addEventListener('click', () => { state.imagens.forEach(im => { if (im.url) URL.revokeObjectURL(im.url); }); state.imagens = []; atualizarLista(); agendar(); });
    mostrarProvedor(); atualizarBases();
    return { atualizarMapas, atualizarBases, atualizarLista, atualizarComposicoes, montarFontes, carregarColecoes, aplicarColecaoPadrao };
}

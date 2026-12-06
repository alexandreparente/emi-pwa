import { esc } from '../../nucleo/util/texto.js';
import { legendaValores, ehGeoTiff, tipoRecurso, recursosVisiveis } from '../../nucleo/stac/client.js';
import { receitasDisponiveis, resumoReceita, permiteDiferenca, nomeDiferenca } from '../../nucleo/stac/composicoes.js';
import { iconeHtml } from '../../../componentes/govbr-ds-mod/icone/icone.js';
import { formatDataExtenso, formatDataNumerica } from '../../nucleo/geo/format.js';
import { fecharPeloFundo } from '../../../componentes/dom.js';
import { montarCarrossel } from '../../../componentes/govbr-ds-mod/carrossel/carrossel.js';
import { acordeaoHtml, ligarAcordeao } from '../../../componentes/govbr-ds-mod/acordeao/acordeao.js';
import { TELA_PEQUENA } from '../../../componentes/painel-alternar.js';

/**
 * Editor independente (editores/): só importa de nucleo/ e componentes/; o que é do aplicativo (lista do card, mapa de
 * destino, receitas, download) chega por parâmetro, de imagens/card.js.
 * Janela de resultado da busca STAC, com áreas de tamanho fixo que estão sempre lá (vazias até haver o que mostrar):
 * a caixa da miniatura (cinza), o painel de dados e recursos (em branco), a linha da legenda do enquadramento e o carrossel.
 * Sem resultado, o carrossel mostra uma só miniatura com "nenhuma imagem encontrada".
 * O visor mostra a imagem selecionada, os dados do item e a lista dos seus recursos
 * (arquivos do item: imagem RGB, bandas, metadados), em duas colunas com caixas de marcar; abaixo, um carrossel de
 * miniaturas (carrossel do GovBR-DS, 5 por página; em tela pequena, abaixo de 992 px, 2 por página, sem a miniatura
 * grande: só as áreas recolhíveis ficam acima do carrossel). A miniatura grande e cada miniatura do carrossel (tela
 * pequena) têm o ícone de expandir: a imagem passa a ocupar o corpo da janela, entre os divisores do
 * cabeçalho e do rodapé (em tela pequena, só a área das áreas recolhíveis), e o ícone de fechar volta ao normal. No carrossel a data sai como dd/mm/aaaa. Nada vem marcado: o usuário escolhe o que entra na lista
 * (marcar o RGB por padrão fazia uma composição entrar junto com ele, sem o usuário perceber).
 * O painel tem cinco áreas recolhíveis (acordeao.js, visual do Accordion do DS), nesta ordem: Imagens (aberta),
 * Composições (fechada; as de Configurações > Composições que o item permite, por ter todas as bandas), Índices
 * (fechada), Recursos (fechada; PNG, XML e demais arquivos, só para download) e Detalhes (fechada; data, nuvens e cena
 * do item). Só uma fica aberta por vez (abrir uma fecha a outra). Aberta ou fechada, a área continua assim ao trocar de item. A composição
 * que forma diferença de duas datas (dNBR, dNDVI) mostra o ícone de corrente, só indicativo: a ligação é feita na lista do card.
 *   Adicionar: cada recurso GeoTIFF marcado entra na lista do card como uma imagem (bandas avulsas saem em tons de cinza),
 *   e cada composição marcada, como uma imagem calculada das bandas.
 *   Download: os recursos marcados (de qualquer tipo) são entregues a `aoBaixar`, que os grava brutos (no EMILayout, imagens/baixar.js).
 * A janela continua aberta para o usuário adicionar outros recursos e itens da mesma pesquisa; o que já está na lista do
 * card traz o aviso "na lista", mas pode entrar de novo (uma cópia da cena de antes do fogo para cada par de diferença, por
 * exemplo). Depois de Adicionar, as marcas do item são limpas: outro clique não repete a imagem sem querer.
 * @param {object} o
 * @param {object[]} o.itens resultados da busca (normalizeItem, com `recursos`)
 * @param {object} o.fonte catálogo STAC
 * @param {() => ({nome:string, enquadramento?:{quadro:number[][]}, proximo:string|null}|null)} o.destino mapa principal do
 *   modelo (o quadro, em [lon, lat], é desenhado sobre a miniatura) e o nome do mapa que recebe a próxima imagem
 *   (`proximo`, null se ela fica fora do layout); null se o modelo não tem mapa
 * @param {(item:object, chave?:string) => boolean} o.jaAdicionado o recurso (ou, sem chave, algum recurso do item) já está na lista do card?
 * @param {() => boolean} o.cheia a lista do card chegou ao limite?
 * @param {object[]} [o.receitas] receitas de composição (nucleo/stac/composicoes.js), as do aplicativo e as do usuário
 * @param {Object<string,string[]>} [o.equivalencias] nomes de banda equivalentes (ex.: nir → nir08)
 * @param {(item:object, recursos:object[], composicoes:object[]) => string} o.aoAdicionar acrescenta os recursos e as
 *   composições ({ receita, fontes }) à lista e devolve a mensagem para o usuário
 * @param {(item:object, recursos:object[], onStatus:(texto:string)=>void) => Promise<boolean>} o.aoBaixar grava os recursos;
 *   é chamada direto no clique (o diálogo Salvar do navegador só abre durante o gesto do usuário) e resolve false se o
 *   usuário cancelar
 */
export const POR_PAGINA = 5;
/** Miniaturas por página em tela pequena (abaixo de 992 px) */
export const POR_PAGINA_PEQUENA = 2;

/** Miniaturas por página agora: 5, ou 2 em tela pequena (o CSS faz a mesma troca) */
export const porPagina = () => (matchMedia(TELA_PEQUENA).matches ? POR_PAGINA_PEQUENA : POR_PAGINA);

/** Página do carrossel que mostra a miniatura `i` */
export const paginaDe = (i, por = POR_PAGINA) => Math.floor(i / por);

let dlg = null;
/** Desfaz o que a abertura atual ligou fora da janela (mudança de tamanho de tela, redimensionamento) */
let limpar = null;
/** Esc com a imagem expandida fecha só a expandida: devolve true se tratou */
let aoCancelar = null;
function garantir() {
    if (dlg) return dlg;
    dlg = document.createElement('dialog');
    dlg.className = 'help-dialog imagens-dialog'; dlg.setAttribute('aria-labelledby', 'im-title');
    dlg.innerHTML = `<div class="br-modal auto"><div class="br-modal-header"><h2 class="modal-title" id="im-title">Imagens encontradas</h2>
<button aria-label="Fechar" class="br-button close circle" id="im-close" type="button"><span aria-hidden="true" class="icone icone-xmark"></span></button></div>
<div class="br-modal-body im-body"><div class="im-topo" id="im-topo"><div class="im-visor"><div class="im-img" id="im-img"></div><div class="im-lado" id="im-lado"></div></div>
<p class="im-leg" id="im-leg"></p>
<div class="im-ex" id="im-ex" hidden><button class="im-exp" id="im-ex-fechar" type="button" aria-label="Fechar a imagem expandida" title="Fechar a imagem expandida">${iconeHtml('close')}</button><div class="im-ex-img" id="im-ex-img"></div><p class="im-leg" id="im-ex-leg"></p></div></div>
<div class="im-carrossel" id="im-carrossel"></div>
<p class="im-pag" id="im-pag"></p></div>
<div class="br-modal-footer im-foot"><p class="im-status" id="im-status" role="status"></p><button class="br-button secondary small" id="im-cancelar" type="button">Fechar</button><button class="br-button secondary small" id="im-baixar" type="button" disabled title="Grava os recursos marcados, sem recorte, numa pasta escolhida por você">Download</button><button class="br-button primary small" id="im-add" type="button" disabled>Adicionar</button></div></div>`;
    document.body.appendChild(dlg);
    dlg.querySelector('#im-close').addEventListener('click', () => dlg.close());
    dlg.querySelector('#im-cancelar').addEventListener('click', () => dlg.close());
    dlg.addEventListener('cancel', (e) => { if (aoCancelar && aoCancelar()) e.preventDefault(); });
    fecharPeloFundo(dlg);
    return dlg;
}

/** Polígono [lon,lat][] → pontos do SVG (0–100) sobre a miniatura, que cobre o bbox do item */
export function pontosNoBbox(poly, bbox) {
    const [x0, y0, x1, y1] = bbox, w = x1 - x0 || 1, h = y1 - y0 || 1;
    return poly.map(([lon, lat]) => `${(((lon - x0) / w) * 100).toFixed(2)},${(((y1 - lat) / h) * 100).toFixed(2)}`).join(' ');
}

export function abrirResultados({ itens, fonte, destino, jaAdicionado, cheia, aoAdicionar, aoBaixar, receitas = [], equivalencias = {} }) {
    const d = garantir(), $ = (id) => d.querySelector('#' + id);
    let sel = -1, baixando = false, carrossel = null, expandida = false, por = porPagina();
    /** Áreas do painel: só as imagens GeoTIFF abertas, uma área por vez (o estado vale para todos os itens desta busca) */
    const abertas = { 'im-sec-imagens': true, 'im-sec-composicoes': false, 'im-sec-indices': false, 'im-sec-outros': false, 'im-sec-detalhes': false };
    /** Título de cada área, para atualizar a contagem de marcados sem redesenhar */
    const titulos = {
        'im-imagens': (it) => recursosHtml(it, true).titulo, 'im-composicoes': (it) => composicoesHtml(it, 'rgb').titulo,
        'im-indices': (it) => composicoesHtml(it, 'indice').titulo, 'im-outros': (it) => recursosHtml(it, false).titulo,
    };
    /** Recursos e composições marcados de cada item (id → Set de chaves); começa vazio */
    const marcados = new Map();
    const marcadosDe = (it) => { if (!marcados.has(it.id)) marcados.set(it.id, new Set()); return marcados.get(it.id); };
    /** Recursos mostrados: os escolhidos em Configurações > STAC (Selecionar recursos) ou todos */
    const visiveis = (it) => recursosVisiveis(it, fonte);
    const escolhidos = (it) => visiveis(it).filter(r => marcadosDe(it).has(r.chave));
    /** Recursos marcados que podem entrar na lista do card: os GeoTIFF (o que já está na lista entra de novo, como cópia) */
    const paraAdicionar = (it) => escolhidos(it).filter(ehGeoTiff);
    /** Composições que o item permite (calculadas uma vez por item); a marca usa a chave "comp:<id>" */
    const disp = new Map();
    const composicoesDe = (it) => { if (!disp.has(it.id)) disp.set(it.id, receitasDisponiveis(it, receitas, equivalencias)); return disp.get(it.id); };
    const compChave = (c) => 'comp:' + c.receita.id;
    const compsParaAdicionar = (it) => composicoesDe(it).filter(c => marcadosDe(it).has(compChave(c)));
    /** Uma área de receitas: `tipo` 'rgb' dá as composições coloridas, 'indice' os índices (NDVI, NBR…) */
    function composicoesHtml(it, tipo) {
        const indice = tipo === 'indice', id = indice ? 'im-indices' : 'im-composicoes';
        const lista = composicoesDe(it).filter(c => c.receita.tipo === tipo), m = marcadosDe(it), n = lista.filter(c => m.has(compChave(c))).length;
        const titulo = `${indice ? 'Índices' : 'Composições'} (${lista.length})${n ? ` · ${n} marcado${indice ? '' : 'a'}${n > 1 ? 's' : ''}` : ''}`;
        if (!lista.length) return { titulo, conteudo: `<p class="im-rec-nota">O item não tem as bandas de nenhum${indice ? ' índice' : 'a composição'} (Configurações &gt; Composições).</p>` };
        return { titulo, conteudo: `<p class="im-rec-nota">${indice ? 'Índices calculados internamente' : 'composições calculadas internamente'}</p>
<div class="im-recursos im-composicoes" id="${id}">${lista.map((c, k) => {
            const r = c.receita, ja = jaAdicionado(it, r.nome);
            const titulo = [r.nome, resumoReceita(r), permiteDiferenca(r) ? `forma ${nomeDiferenca(r)}: ligue na lista duas imagens desta composição, de datas diferentes` : '', ja ? 'já está na lista (marque para adicionar outra cópia)' : ''].filter(Boolean).join(' · ');
            return `<div class="im-rec${ja ? ' is-add' : ''}" title="${esc(titulo)}"><div class="br-checkbox small"><input id="${id}-${k}" type="checkbox" data-k="${esc(compChave(c))}"${m.has(compChave(c)) ? ' checked' : ''}><label for="${id}-${k}">${esc(r.nome)}${permiteDiferenca(r) ? ` ${iconeHtml('link')}` : ''}</label></div><small>${r.tipo === 'rgb' ? 'RGB' : 'índice'}${ja ? ' · na lista' : ''}</small></div>`;
        }).join('')}</div>` };
    }
    const rotulo = (it) => formatDataExtenso(it.datetime) || '—';
    /** Data do carrossel: dd/mm/aaaa */
    const rotuloCurto = (it) => formatDataNumerica(it.datetime) || '—';
    /**
     * Uma área de recursos: `geotiff` true dá as imagens (vão para a lista ou para o download), false os demais arquivos
     * (PNG, XML, JSON…: só download). Sem nenhum recurso visível, a área de imagens explica por quê.
     */
    function recursosHtml(it, geotiff) {
        const vis = visiveis(it), lista = vis.filter(r => ehGeoTiff(r) === geotiff), m = marcadosDe(it);
        const n = lista.filter(r => m.has(r.chave)).length, marc = n ? ` · ${n} marcado${n > 1 ? 's' : ''}` : '';
        const titulo = geotiff ? `Imagens (${lista.length})${marc}` : `Recursos (${lista.length})${marc}`;
        if (!vis.length && geotiff) return { titulo, conteudo: `<p class="im-erro">${it.recursos.length ? `O item não tem os recursos selecionados (${esc((fonte.recursos || []).join(', '))}). Recursos do item: ${esc(it.recursos.map(r => r.chave).join(', '))}.` : 'O item não tem recursos para baixar ou adicionar.'}</p>` };
        if (!lista.length) return { titulo, conteudo: `<p class="im-rec-nota">${geotiff ? 'Nenhum GeoTIFF entre os recursos do item.' : 'Nenhum outro arquivo.'}</p>` };
        const id = geotiff ? 'im-imagens' : 'im-outros';
        return { titulo, conteudo: `<p class="im-rec-nota">${geotiff ? 'imagens disponíveis no provedor' : 'Recursos disponíveis apenas para download'}</p>
<div class="im-recursos" id="${id}">${lista.map((r, k) => {
            const ja = jaAdicionado(it, r.chave), tipo = tipoRecurso(r), titulo = [r.chave, r.titulo, !geotiff ? 'só para download' : '', ja ? 'já está na lista (marque para adicionar outra cópia)' : ''].filter(Boolean).join(' · ');
            return `<div class="im-rec${ja ? ' is-add' : ''}" title="${esc(titulo)}"><div class="br-checkbox small"><input id="${id}-${k}" type="checkbox" data-k="${esc(r.chave)}"${m.has(r.chave) ? ' checked' : ''}><label for="${id}-${k}">${esc(r.chave)}</label></div><small>${esc(tipo)}${ja ? ' · na lista' : ''}</small></div>`;
        }).join('')}</div>` };
    }
    /** Botão de expandir (canto superior esquerdo da imagem); `i` é o item que ele expande */
    const botaoExpandir = (i, cls = '') => `<button type="button" class="im-exp${cls}" data-exp="${i}" aria-label="Expandir a imagem" title="Expandir a imagem">${iconeHtml('expand-alt')}</button>`;
    /** Miniatura do item com o quadro do enquadramento por cima (se houver) e a legenda dele */
    function imagemEnquadrada(it) {
        const alvo = destino(), enquadramento = alvo && alvo.enquadramento;
        const enq = it.miniatura && enquadramento && it.bbox && it.bbox.length >= 4
            ? `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polygon class="im-enq-quadro" points="${pontosNoBbox(enquadramento.quadro, it.bbox)}"/></svg>` : '';
        const imagem = it.miniatura ? `<span class="im-enq"><img src="${esc(it.miniatura)}" alt="Imagem de ${esc(rotulo(it))}">${enq}</span>` : '<span>Sem miniatura</span>';
        const proxima = !alvo ? '' : alvo.proximo === alvo.nome ? ', que recebe a próxima imagem'
            : alvo.proximo ? ` · a próxima imagem vai para o mapa “${esc(alvo.proximo)}”` : ' · a próxima imagem fica fora do layout (todos os mapas já têm imagem)';
        return { imagem, legenda: enq ? `<span><i></i>Enquadramento do mapa principal “${esc(alvo.nome)}”${proxima}</span>` : '' };
    }
    /** A imagem expandida ocupa toda a área, sem passar dela e sem deformar: o tamanho sai da proporção da miniatura */
    function ajustarExpandida() {
        const caixa = $('im-ex-img'), enq = caixa.querySelector('.im-enq'), img = enq && enq.querySelector('img');
        if (!img || !img.naturalWidth || !caixa.clientWidth || !caixa.clientHeight) return;
        const k = Math.min(caixa.clientWidth / img.naturalWidth, caixa.clientHeight / img.naturalHeight);
        enq.style.width = `${Math.floor(img.naturalWidth * k)}px`; enq.style.height = `${Math.floor(img.naturalHeight * k)}px`;
    }
    /** Mostra (ou esconde) a imagem expandida do item selecionado; sem item selecionado nada se expande */
    function expandir(v) {
        const it = itens[sel], jaEstava = expandida;
        expandida = !!(v && it);
        $('im-ex').hidden = !expandida;
        $('im-topo').classList.toggle('is-expandida', expandida);
        if (!expandida) { $('im-ex-img').replaceChildren(); $('im-ex-leg').replaceChildren(); return; }
        const { imagem, legenda } = imagemEnquadrada(it);
        $('im-ex-img').innerHTML = imagem; $('im-ex-leg').innerHTML = legenda;
        const img = $('im-ex-img').querySelector('img');
        if (img) { if (img.complete) ajustarExpandida(); else img.addEventListener('load', ajustarExpandida, { once: true }); }
        if (!jaEstava) $('im-ex-fechar').focus();
    }
    function visor() {
        const it = itens[sel];
        if (!it) { $('im-img').replaceChildren(); $('im-lado').replaceChildren(); $('im-leg').replaceChildren(); return; }
        const lv = legendaValores(it, fonte), { imagem, legenda } = imagemEnquadrada(it);
        $('im-img').innerHTML = imagem + (it.miniatura ? botaoExpandir(sel) : '');
        $('im-leg').innerHTML = legenda;
        const detalhes = `<dl class="im-meta"><dt>Data</dt><dd>${esc(lv.data || rotulo(it))}</dd>${it.nuvens != null ? `<dt>Nuvens</dt><dd>${Math.round(it.nuvens)}%</dd>` : ''}<dt>Cena</dt><dd><code>${esc(it.cena)}</code></dd></dl>`;
        $('im-lado').innerHTML = `<p class="im-instrucao">Marque uma imagem, composição ou índice para adicionar ao mapa.</p>
<div class="im-listas">${acordeaoHtml([
            { id: 'im-sec-imagens', ...recursosHtml(it, true), aberta: abertas['im-sec-imagens'] },
            { id: 'im-sec-composicoes', ...composicoesHtml(it, 'rgb'), aberta: abertas['im-sec-composicoes'] },
            { id: 'im-sec-indices', ...composicoesHtml(it, 'indice'), aberta: abertas['im-sec-indices'] },
            { id: 'im-sec-outros', ...recursosHtml(it, false), aberta: abertas['im-sec-outros'] },
            { id: 'im-sec-detalhes', titulo: 'Detalhes', conteudo: detalhes, aberta: abertas['im-sec-detalhes'] },
        ])}</div>`;
        // uma área aberta por vez: ao abrir uma, as outras avisam que fecharam e o estado guardado acompanha
        ligarAcordeao($('im-lado'), (id, aberta) => { abertas[id] = aberta; }, { exclusivo: true });
        $('im-lado').querySelectorAll('.im-recursos input').forEach(c => c.addEventListener('change', () => {
            const m = marcadosDe(it); if (c.checked) m.add(c.dataset.k); else m.delete(c.dataset.k); botoes();
            const grade = c.closest('.im-recursos').id;
            $(grade).closest('.content').previousElementSibling.querySelector('.title').textContent = titulos[grade](it);
        }));
    }
    /** Miniatura: o botão que seleciona e, só em tela pequena (o CSS mostra), o de expandir sobre a imagem */
    const miniatura = (it, i) => `<div class="im-th" data-i="${i}"><button type="button" class="im-th-btn" data-i="${i}" title="${esc(rotuloCurto(it))}">${it.miniatura ? `<img src="${esc(it.miniatura)}" alt="" loading="lazy">` : '<span class="im-sem">sem miniatura</span>'}<small>${esc(rotuloCurto(it))}${it.nuvens != null ? ` · ${Math.round(it.nuvens)}%` : ''}</small></button>${it.miniatura ? botaoExpandir(i, ' im-th-exp') : ''}</div>`;
    /** Texto "1–5 de 15" da página ativa */
    const paginacao = (pg) => { const a = pg * por; $('im-pag').textContent = `${a + 1}–${Math.min(a + por, itens.length)} de ${itens.length}`; };
    /** Carrossel do DS: uma página por 5 miniaturas (2 em tela pequena; é remontado quando a tela muda de tamanho) */
    function montarMiniaturas() {
        if (!itens.length) {
            montarCarrossel($('im-carrossel'), { rotulo: 'Miniaturas das imagens encontradas', paginas: ['<div class="im-thumbs"><div class="im-th im-th-vazio"><span class="im-sem">nenhuma imagem<br>encontrada</span></div></div>'] });
            $('im-pag').textContent = '0 imagens'; return;
        }
        const paginas = [];
        for (let a = 0; a < itens.length; a += por) paginas.push(`<div class="im-thumbs">${itens.slice(a, a + por).map((it, k) => miniatura(it, a + k)).join('')}</div>`);
        const inicial = sel < 0 ? 0 : paginaDe(sel, por);
        carrossel = montarCarrossel($('im-carrossel'), { rotulo: 'Miniaturas das imagens encontradas', paginas, inicial, aoMudar: paginacao });
        $('im-carrossel').querySelectorAll('.im-th-btn').forEach(b => b.addEventListener('click', () => { sel = Number(b.dataset.i); atualizar(); }));
        $('im-carrossel').querySelectorAll('.im-th-exp').forEach(b => b.addEventListener('click', () => { sel = Number(b.dataset.exp); atualizar(); expandir(true); }));
        paginacao(inicial);
    }
    /** Marca a selecionada e as já adicionadas, sem remontar o carrossel (a página ativa fica onde está) */
    function marcarMiniaturas() {
        $('im-carrossel').querySelectorAll('.im-th[data-i]').forEach(b => {
            const it = itens[Number(b.dataset.i)], ja = jaAdicionado(it);
            b.classList.toggle('sel', Number(b.dataset.i) === sel); b.classList.toggle('add', ja);
            b.querySelector('.im-th-btn').title = rotuloCurto(it) + (ja ? ' (já adicionada)' : '');
        });
    }
    function botoes() {
        const it = itens[sel], cheio = cheia();
        const nAdd = it ? paraAdicionar(it).length + compsParaAdicionar(it).length : 0;
        $('im-add').disabled = !nAdd || cheio;
        $('im-add').textContent = nAdd > 1 ? `Adicionar (${nAdd})` : 'Adicionar';
        $('im-add').title = cheio ? 'A lista de imagens está cheia: remova uma no card para adicionar outra'
            : it && !nAdd && escolhidos(it).length ? 'Os recursos marcados não são GeoTIFF (só download)' : '';
        const n = it ? escolhidos(it).length : 0;
        $('im-baixar').disabled = baixando || !n;
        $('im-baixar').textContent = baixando ? 'Baixando…' : n > 1 ? `Download (${n})` : 'Download';
    }
    function atualizar() { visor(); marcarMiniaturas(); botoes(); if (expandida) expandir(true); }
    $('im-title').textContent = `Imagens encontradas (${itens.length})`;
    $('im-add').onclick = () => {
        const it = itens[sel]; if (!it) return;
        const recursos = paraAdicionar(it), comps = compsParaAdicionar(it);
        $('im-status').textContent = aoAdicionar(it, recursos, comps);
        // as marcas do que entrou são limpas (os recursos só para download continuam marcados)
        const m = marcadosDe(it);
        [...recursos.map(r => r.chave), ...comps.map(compChave)].forEach(k => m.delete(k));
        atualizar();
    };
    $('im-baixar').onclick = () => {
        const it = itens[sel]; if (!it || baixando) return;
        const status = (t) => { $('im-status').textContent = t; };
        baixando = true; botoes();
        // chamada direto do clique: o diálogo Salvar só abre durante o gesto do usuário
        aoBaixar(it, escolhidos(it), status)
            .then(r => { if (!r) status('Download cancelado.'); })
            .catch(e => status('Falha no download: ' + (e.message || e)))
            .finally(() => { baixando = false; botoes(); });
    };
    // expandir (botão da miniatura grande) e fechar a expandida; Esc fecha só a expandida
    $('im-img').onclick = (e) => { if (e.target.closest('[data-exp]')) expandir(true); };
    $('im-ex-fechar').onclick = () => expandir(false);
    aoCancelar = () => { if (!expandida) return false; expandir(false); return true; };
    // a janela refaz o carrossel (5 ou 2 por página) e ajusta a imagem expandida quando a tela muda de tamanho
    if (limpar) limpar();
    const tela = matchMedia(TELA_PEQUENA);
    const aoTrocarTela = () => { por = porPagina(); montarMiniaturas(); marcarMiniaturas(); };
    const observador = new ResizeObserver(() => { if (expandida) ajustarExpandida(); });
    tela.addEventListener('change', aoTrocarTela); observador.observe($('im-ex-img'));
    limpar = () => { tela.removeEventListener('change', aoTrocarTela); observador.disconnect(); limpar = null; aoCancelar = null; };
    d.addEventListener('close', () => { if (limpar) limpar(); }, { once: true });
    $('im-status').textContent = '';
    expandir(false);
    montarMiniaturas();
    atualizar();
    d.showModal();
}

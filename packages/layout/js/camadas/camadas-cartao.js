import { tiposDeFeicoes, tipoDe, estiloDe, idxEstilo, simboloSvg, preenche, transpValida, larguraValida, tamanhoValido, TAMANHO_PONTO, LARGURA_PONTO } from '../nucleo/camadas/estilo.js';
import { aplicarModelo, compativel, MAX_NOME } from '../nucleo/camadas/modelo-camada.js';
import { ehFixa, fixaDe, reconciliar, simboloFixo } from '../nucleo/camadas/camadas-ordem.js';
import { COR_PRINCIPAL } from '../nucleo/camadas/estilo.js';
import { opcoesPadrao } from './padrao-geometria-seletor.js';
import { camadaFixa, limparEstilos, tipoFixa, nomeFixa } from '../nucleo/camadas/estilo-fixas.js';
import { definirFeedback } from '#interface/componentes/govbr-ds-mod/mensagem/mensagem.js';
import { refreshSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { iconeHtml } from '#interface/componentes/govbr-ds-mod/icone/icone.js';
import { esc } from '../nucleo/util/texto.js';
import { byId as $, fecharPeloFundo } from '#interface/componentes/dom.js';
import { state } from '../nucleo/aplicativo-estado.js';

/**
 * Card "1. Dados Vetoriais": a tabela das camadas (a principal é a primeira inserida) e a janela de edição de uma camada.
 *
 * Além das camadas dos arquivos, a tabela mostra as camadas FIXAS que a extensão gera em todo layout (Centróide, Vértices e a
 * divisão municipal do IBGE): têm cadeado (não podem ser excluídas), o lápis edita só o estilo e o nome na legenda, e se movem como as demais, para controlar a
 * ordem da legenda e a sobreposição no mapa. Só a divisão municipal pode ser ocultada (botão de olho).
 *
 * Cada linha da tabela tem a estrela (só na principal), o lápis (abre a janela de edição) e a lixeira (exclui).
 * Na janela, o usuário escolhe um modelo de camada (Configurações > Legenda) ou personaliza: nome, padrão do traço
 * (polígonos e linhas) ou do ponto, cor; e liga ou desliga "Calcular área" e "Gerar tabela de vértices"
 * (área, comprimento ou quantidade de pontos, conforme a camada). A principal já nasce com as duas opções ligadas.
 *
 * @param {object} o
 * (o estado é o `state` de nucleo/aplicativo-estado.js; state.arquivos = camadas)
 * @param {() => object[]} o.modelos modelos de camada (os do aplicativo e os do usuário)
 * @param {(c: object) => boolean} o.temArea a camada tem o item de área na lista do card 7?
 * @param {(c: object, ligado: boolean) => void} o.definirArea liga/desliga o item de área do card 7
 * @param {() => void} o.aoMudar depois de salvar a edição
 * @param {(i: number) => void} o.aoRemover exclui a camada da posição i
 * @param {(id: string, d: number) => void} o.aoMover troca a camada `id` (de arquivo ou fixa) de lugar com a vizinha (d = -1 sobe, +1 desce)
 * @param {(visivel: boolean) => void} o.aoMunicipios mostra ou oculta a divisão municipal do IBGE
 * @param {(c: object) => void} o.aoPrincipal torna a camada c a principal (estrela)
 * @param {() => void} o.aoLimpar exclui todas
 */
export function initCamadas({ modelos, temArea, definirArea, aoMudar, aoRemover, aoMover, aoMunicipios, aoPrincipal, aoLimpar }) {
    const dlg = $('camada-dialog');
    let selecionada = '';   // id da linha escolhida na tabela
    let alvo = null;        // camada em edição
    let rasc = null;        // rascunho: só vai para a camada ao clicar em Salvar

    /** Os textos das duas opções mudam com o tipo da camada: área / comprimento / quantidade de pontos; vértices / ponto inicial / coordenadas */
    const rotulosOpcoes = (tipo) => ({
        poligono: { tag: 'área', medida: 'Calcular a área (entra na lista da seção Dados)', tabela: 'Gerar a tabela de vértices' },
        linha: { tag: 'comprimento', medida: 'Calcular o comprimento (entra na lista da seção Dados)', tabela: 'Gerar a tabela com o ponto inicial de cada linha' },
        ponto: { tag: 'quantidade', medida: 'Contar os pontos (entra na lista da seção Dados)', tabela: 'Gerar a tabela com a coordenada de cada ponto' }
    })[tipo];
    const rotuloTipos = (t) => [t.poly && 'Polígono', t.line && 'Linha', t.point && 'Ponto'].filter(Boolean).join(' + ');

    /* ---------------- tabela ---------------- */
    function linha(c, i, total) {
        const tipos = tiposDeFeicoes(c.features), n = c.features.length;
        const simbolo = simboloSvg(estiloDe(c, idxEstilo(state.arquivos, c)), tipoDe(tipos), { largura: '22px', altura: '11px' });
        const principal = !!c.principal;
        const estrela = principal
            ? '<span class="camada-estrela is-ativa" role="img" aria-label="Camada principal" title="Camada principal: define o enquadramento, a escala e o centroide do layout">' + iconeHtml('star') + '</span>'
            : `<button class="camada-estrela" data-acao="principal" type="button" aria-label="Tornar ${esc(c.nome)} a camada principal" title="Tornar esta a camada principal">` + iconeHtml('star') + '</button>';
        const R = rotulosOpcoes(tipoDe(tipos));
        const tags = [temArea(c) && R.tag, c.tabelaVertices && 'tabela'].filter(Boolean);
        return `<tr class="camada-linha${principal ? ' is-principal' : ''}${c.id === selecionada ? ' is-selected' : ''}" data-id="${esc(c.id)}">
<td class="col-camada"><div class="camada-cel">${simbolo}<div class="camada-txt"><span class="camada-nome" title="${esc(c.nome)}">${esc(c.nome)}</span><small title="${esc(c.file)}">${esc(c.file)} · ${esc(rotuloTipos(tipos))} · ${n} ${n === 1 ? 'feição' : 'feições'}${tags.length ? ' · ' + esc(tags.join(' e ')) : ''}</small></div></div></td>
<td class="col-acoes"><div class="camada-acoes">${estrela}<button class="br-button circle small camada-btn" data-acao="subir" type="button" aria-label="Subir a camada ${esc(c.nome)}" title="Subir (desenhar por cima)"${i === 0 ? ' disabled' : ''}>${iconeHtml('chevron-up')}</button><button class="br-button circle small camada-btn" data-acao="descer" type="button" aria-label="Descer a camada ${esc(c.nome)}" title="Descer (desenhar por baixo)"${i === total - 1 ? ' disabled' : ''}>${iconeHtml('chevron-down')}</button><button class="br-button circle small camada-btn" data-acao="editar" type="button" aria-label="Editar a camada ${esc(c.nome)}" title="Editar camada">${iconeHtml('edit')}</button><button class="br-button circle small camada-btn is-excluir" data-acao="excluir" type="button" aria-label="Excluir a camada ${esc(c.nome)}" title="Excluir camada">${iconeHtml('trash-can')}</button></div></td>
</tr>`;
    }

    /** Linha de uma camada fixa: símbolo, nome, cadeado (sem editar nem excluir) e a ordem; a divisão municipal tem também o olho (mostrar/ocultar) */
    function linhaFixa(id, i, total) {
        const f = { ...fixaDe(id), nome: nomeFixa(state.estiloFixas, id) }, doc = state.doc;
        const nota = id === '@centroide' && doc && !doc.temCentroide ? 'não se aplica: a camada principal não é um polígono'
            : id === '@vertices' && doc && !doc.areas.length ? 'nenhuma camada gera a tabela de vértices'
            : id === '@municipios' && state.malhaMapa && state.malhaMapa.erro ? 'malha indisponível (' + state.malhaMapa.erro + ')' : f.info;
        const oculta = state.municipiosVisivel === false;
        const mostrar = id !== '@municipios' ? '' : `<button class="br-button circle small camada-btn" id="camada-vis-municipios" data-acao="visibilidade" type="button" aria-pressed="${oculta ? 'false' : 'true'}" aria-label="${oculta ? 'Mostrar' : 'Ocultar'} a divisão municipal no mapa e na legenda" title="${oculta ? 'Mostrar no mapa e na legenda' : 'Ocultar do mapa e da legenda'}">${iconeHtml(oculta ? 'eye-slash' : 'eye')}</button>`;
        return `<tr class="camada-linha is-fixa${id === selecionada ? ' is-selected' : ''}" data-id="${esc(id)}">
<td class="col-camada"><div class="camada-cel">${simboloFixo(id, { largura: '22px', altura: '11px', estilos: state.estiloFixas })}<div class="camada-txt"><span class="camada-nome" title="${esc(f.nome)}">${esc(f.nome)}</span><small title="${esc(nota)}">Camada fixa · ${esc(nota)}</small></div></div></td>
<td class="col-acoes"><div class="camada-acoes">${mostrar}<button class="br-button circle small camada-btn" data-acao="subir" type="button" aria-label="Subir ${esc(f.nome)}" title="Subir (desenhar por cima; primeira na legenda)"${i === 0 ? ' disabled' : ''}>${iconeHtml('chevron-up')}</button><button class="br-button circle small camada-btn" data-acao="descer" type="button" aria-label="Descer ${esc(f.nome)}" title="Descer (desenhar por baixo)"${i === total - 1 ? ' disabled' : ''}>${iconeHtml('chevron-down')}</button><button class="br-button circle small camada-btn" data-acao="editar" type="button" aria-label="Editar o estilo de ${esc(f.nome)}" title="Editar estilo e nome na legenda">${iconeHtml('edit')}</button><span class="camada-cadeado" role="img" aria-label="Camada fixa" title="Camada fixa: o aplicativo a gera em todo layout; não pode ser excluída">${iconeHtml('lock')}</span></div></td>
</tr>`;
    }

    function renderLista() {
        const arq = state.arquivos;
        $('camadas-menu-btn').disabled = !arq.length;
        const ordem = state.ordem = reconciliar(state.ordem, arq);
        if (!ordem.includes(selecionada)) selecionada = '';
        const porId = new Map(arq.map(c => [c.id, c]));
        $('lista-arquivos').innerHTML = arq.length
            ? ordem.map((id, i) => (ehFixa(id) ? linhaFixa(id, i, ordem.length) : linha(porId.get(id), i, ordem.length))).join('')
            : '<tr class="camada-vazia"><td colspan="2">Nenhuma camada carregada.</td></tr>';
    }

    $('lista-arquivos').addEventListener('click', (ev) => {
        const tr = ev.target.closest('tr[data-id]'); if (!tr) return;
        const id = tr.dataset.id, btn = ev.target.closest('[data-acao]');
        if (btn && btn.dataset.acao === 'visibilidade') { aoMunicipios(state.municipiosVisivel === false); renderLista(); return; }
        if (btn && btn.dataset.acao === 'excluir') { const i = state.arquivos.findIndex(c => c.id === id); if (i >= 0) aoRemover(i); return; }
        if (btn && btn.dataset.acao === 'principal') { const c = state.arquivos.find(x => x.id === id); selecionada = id; if (c) aoPrincipal(c); return; }
        if (btn && (btn.dataset.acao === 'subir' || btn.dataset.acao === 'descer')) {
            if (btn.disabled) return;
            selecionada = id; aoMover(id, btn.dataset.acao === 'subir' ? -1 : 1); return;
        }
        selecionada = id; renderLista();
        if (btn && btn.dataset.acao === 'editar') abrir(id);
    });
    $('lista-arquivos').addEventListener('dblclick', (ev) => { const tr = ev.target.closest('tr[data-id]'); if (tr && !ev.target.closest('button')) abrir(tr.dataset.id); });
    /* o menu "mais opções" (3 pontinhos) é de ui/menu-tabela.js; aqui só o item "Limpar camadas" */
    $('arquivos-limpar').addEventListener('click', aoLimpar);

    /* ---------------- janela de edição ---------------- */
    $('camada-cor').addEventListener('input', () => {
        if (!rasc) return;
        campoMudou('cor', $('camada-cor').value);
        if (!rasc.preenchimento) $('camada-fill').value = rasc.cor;   // sem cor própria, o preenchimento acompanha o traço
    });
    $('camada-largura').addEventListener('input', () => campoMudou('largura', larguraValida($('camada-largura').value) ?? ''));
    $('camada-tamanho').addEventListener('input', () => campoMudou('tamanho', tamanhoValido($('camada-tamanho').value) ?? ''));
    $('camada-fill').addEventListener('input', () => campoMudou('preenchimento', $('camada-fill').value));
    $('camada-transp').addEventListener('input', () => campoMudou('transparencia', transpValida($('camada-transp').value)));

    /** Camada fixa em edição: a janela é a mesma, com o tipo dela (Limites municipais = polígono; Centróide e Vértices = ponto) */
    const tiposAlvo = () => (alvo.fixa ? { poly: tipoFixa(alvo.id) === 'poligono', line: false, point: tipoFixa(alvo.id) === 'ponto' } : tiposDeFeicoes(alvo.features));
    const tipoTraco = () => (tiposAlvo().poly ? 'poligono' : 'linha');

    function previa() {
        const t = tiposAlvo(), i = alvo.fixa ? 1 : idxEstilo(state.arquivos, alvo);
        $('camada-previa').innerHTML = simboloSvg(estiloDe({ padrao: rasc.padrao, ponto: rasc.ponto, cor: rasc.cor, preenchimento: rasc.preenchimento, transparencia: rasc.transparencia, largura: rasc.largura }, i), tipoDe(t), { largura: '48px', altura: '24px' })
            + '<span>' + esc(rasc.nome || 'Sem nome') + '</span>';
    }

    /** O usuário mexeu num campo: a camada deixa de seguir o modelo */
    function campoMudou(k, v) {
        if (!rasc) return;
        rasc[k] = v;
        if (rasc.modeloId) { rasc.modeloId = ''; $('camada-modelo').value = ''; refreshSelect($('camada-modelo')); }
        previa();
    }

    function preencher() {
        const t = tiposAlvo();
        $('camada-nome').value = rasc.nome;
        $('camada-padrao-bloco').hidden = !(t.poly || t.line);
        $('camada-ponto-bloco').hidden = !t.point;
        if (t.poly || t.line) opcoesPadrao($('camada-padrao'), tipoTraco(), rasc.padrao);
        if (t.point) opcoesPadrao($('camada-ponto'), 'ponto', rasc.ponto);
        rasc.padrao = $('camada-padrao').value || rasc.padrao; rasc.ponto = $('camada-ponto').value || rasc.ponto;
        $('camada-cor').value = rasc.cor || COR_PRINCIPAL;
        $('camada-fill').value = rasc.preenchimento || rasc.cor || COR_PRINCIPAL;
        $('camada-transp').value = transpValida(rasc.transparencia);
        $('camada-largura').value = t.point && !t.poly ? (larguraValida(rasc.largura) ?? LARGURA_PONTO) : estiloDe({ largura: rasc.largura }, alvo.fixa ? 1 : idxEstilo(state.arquivos, alvo)).largura;
        $('camada-tamanho').value = tamanhoValido(rasc.tamanho) ?? TAMANHO_PONTO;
        $('camada-tamanho-campo').hidden = !(t.point && !t.poly);
        $('camada-largura-campo').hidden = false;
        mostrarPreenchimento();
        const R = rotulosOpcoes(tipoDe(t));
        $('camada-area-rotulo').textContent = R.medida; $('camada-vertices-rotulo').textContent = R.tabela;
        $('camada-legenda').checked = rasc.legenda !== false;
        $('camada-area').checked = !!rasc.area; $('camada-vertices').checked = !!rasc.tabelaVertices;
        // camada fixa: a medida e a tabela não existem (a extensão já gera o que é dela)
        $('camada-area').disabled = $('camada-vertices').disabled = !!alvo.fixa;
        previa();
    }

    /** Cor do preenchimento: polígono preenchido ou ponto (o ponto não tem transparência) */
    function mostrarPreenchimento() {
        const t = tiposAlvo(), ponto = t.point && !t.poly;
        $('camada-fill-bloco').hidden = !((t.poly && preenche(rasc.padrao)) || ponto);
        $('camada-transp-campo').hidden = ponto;
    }

    function montarModelos() {
        const t = tiposAlvo(), sel = $('camada-modelo');
        const lista = modelos().filter(m => compativel(m, t));
        sel.innerHTML = '<option value="">Personalizado</option>' + lista.map(m => `<option value="${esc(m.id)}">${esc(m.nome)}${m.usuario ? ' *' : ''}</option>`).join('');
        sel.value = lista.some(m => m.id === rasc.modeloId) ? rasc.modeloId : '';
        if (sel.value !== rasc.modeloId) rasc.modeloId = '';
        refreshSelect(sel);
    }

    function abrir(id) {
        if (ehFixa(id)) {
            // camada fixa: a mesma janela, com o tipo dela (polígono ou ponto) e a medida e a tabela inativas
            const f = camadaFixa(state.estiloFixas, id); alvo = f; selecionada = id; renderLista();
            rasc = { nome: f.nome, padrao: f.padrao, ponto: f.ponto, cor: f.cor, preenchimento: f.preenchimento, transparencia: f.transparencia, largura: f.largura, tamanho: f.tamanho, legenda: f.legenda, modeloId: f.modeloId, tabelaVertices: false, area: false };
            $('camada-titulo').textContent = 'Editar camada';
            $('camada-resumo').textContent = `Camada fixa · ${fixaDe(id).info}`;
            $('camada-principal-nota').hidden = true; $('camada-erro').hidden = true;
            montarModelos(); preencher();
            if (!dlg.open) dlg.showModal();
            $('camada-nome').focus();
            return;
        }
        const c = state.arquivos.find(x => x.id === id); if (!c) return;
        alvo = c; selecionada = id; renderLista();
        rasc = { nome: c.nome, padrao: c.padrao, ponto: c.ponto, cor: c.cor, preenchimento: c.preenchimento || '', transparencia: transpValida(c.transparencia), largura: c.largura || '', tamanho: c.tamanho || '', legenda: c.legenda !== false, modeloId: c.modeloId || '', tabelaVertices: !!c.tabelaVertices, area: temArea(c) };
        const t = tiposAlvo();
        $('camada-titulo').textContent = 'Editar camada';
        $('camada-resumo').textContent = `${c.file} · ${rotuloTipos(t)} · ${c.features.length} ${c.features.length === 1 ? 'feição' : 'feições'}`;
        $('camada-principal-nota').hidden = !c.principal;
        $('camada-erro').hidden = true;
        montarModelos(); preencher();
        if (!dlg.open) dlg.showModal();
        $('camada-nome').focus();
    }

    $('camada-modelo').addEventListener('change', () => {
        const m = modelos().find(x => x.id === $('camada-modelo').value);
        if (!m) { rasc.modeloId = ''; previa(); return; }
        aplicarModelo(rasc, m);
        preencher();
    });
    $('camada-nome').addEventListener('input', () => campoMudou('nome', $('camada-nome').value));
    $('camada-padrao').addEventListener('change', () => { if (!rasc) return; campoMudou('padrao', $('camada-padrao').value); mostrarPreenchimento(); });
    $('camada-ponto').addEventListener('change', () => campoMudou('ponto', $('camada-ponto').value));
    $('camada-legenda').addEventListener('change', () => { if (rasc) rasc.legenda = $('camada-legenda').checked; });
    $('camada-area').addEventListener('change', () => { if (rasc) rasc.area = $('camada-area').checked; });
    $('camada-vertices').addEventListener('change', () => { if (rasc) rasc.tabelaVertices = $('camada-vertices').checked; });

    function salvar() {
        const nome = rasc.nome.replace(/\s+/g, ' ').trim().slice(0, MAX_NOME);
        if (!nome) { definirFeedback($('camada-erro'), 'Informe o nome da camada: ele aparece na legenda do layout.'); $('camada-nome').focus(); return; }
        if (alvo.fixa) {
            state.estiloFixas = limparEstilos({ ...state.estiloFixas, [alvo.id]: { ...rasc, nome } });
            dlg.close(); alvo = null; rasc = null;
            aoMudar(); renderLista();
            return;
        }
        Object.assign(alvo, {
            tamanho: tamanhoValido(rasc.tamanho) ?? '', nome, padrao: rasc.padrao, ponto: rasc.ponto, cor: rasc.cor, preenchimento: rasc.preenchimento || '', transparencia: transpValida(rasc.transparencia), largura: rasc.largura || '', legenda: rasc.legenda !== false, modeloId: rasc.modeloId,
            tabelaVertices: !!rasc.tabelaVertices
        });
        definirArea(alvo, !!rasc.area);
        dlg.close(); alvo = null; rasc = null;
        aoMudar();
    }
    const confirmar = salvar;
    $('camada-salvar').addEventListener('click', confirmar);
    $('camada-cancelar').addEventListener('click', () => dlg.close());
    $('camada-close').addEventListener('click', () => dlg.close());
    fecharPeloFundo(dlg);
    dlg.addEventListener('close', () => { alvo = null; rasc = null; });
    dlg.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input[type="text"]') && !e.target.closest('.br-combobox')) { e.preventDefault(); confirmar(); } });

    return {
        renderLista, abrir
    };
}

import { estiloDe, idxEstilo, larguraValida, tamanhoValido, COR_PRINCIPAL, TAMANHO_PONTO, LARGURA_PONTO } from '../nucleo/camadas/estilo.js';
import { tiposDeFeicoes, tipoDe, simboloSvg } from '#nucleo/vector/estilo-camada.js';
import { aplicarModelo, compativel, MAX_NOME } from '../nucleo/camadas/modelo-camada.js';
import { ehFixa, fixaDe, reconciliar, simboloFixo } from '../nucleo/camadas/camadas-ordem.js';
import { camadaFixa, limparEstilos, tipoFixa, nomeFixa } from '../nucleo/camadas/estilo-fixas.js';
import { refreshSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { linhaCamada, mostrarCamadas } from '#interface/componentes/govbr-ds-mod/lista-camadas/lista-camadas.js';
import { criarPropriedadesCamada } from '#modulos/editores/propriedades-camada/propriedades-camada.js';
import { esc } from '../nucleo/util/texto.js';
import { byId as $, criar } from '#interface/componentes/dom.js';
import { state } from '../nucleo/aplicativo-estado.js';

/**
 * Card "1. Dados Vetoriais": a lista das camadas (a principal é a primeira inserida) e a janela Propriedades da camada. A linha
 * da lista e a janela são as comuns aos três apps (lista-camadas.js e propriedades-camada.js); aqui fica o que só o EMILayout tem.
 *
 * Além das camadas dos arquivos, a lista mostra as camadas FIXAS que a extensão gera em todo layout (Centróide, Vértices e a
 * divisão municipal do IBGE): têm cadeado (não podem ser excluídas), as propriedades mudam só o estilo e o nome na legenda, e se movem como as demais, para controlar a
 * ordem da legenda e a sobreposição no mapa. Só a divisão municipal pode ser ocultada (botão de olho).
 *
 * Cada linha tem a estrela (a principal), as setas de ordem, a ferramenta (abre as propriedades) e a lixeira (exclui).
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
    const TAM = { largura: '22px', altura: '11px' };
    let selecionada = '';   // id da linha escolhida na lista
    let alvo = null;        // camada em edição
    let extra = null;       // o que só o EMILayout tem: { modeloId, legenda, area, tabelaVertices }; vai para a camada ao clicar em Salvar

    /** Os textos das duas opções mudam com o tipo da camada: área / comprimento / quantidade de pontos; vértices / ponto inicial / coordenadas */
    const rotulosOpcoes = (tipo) => ({
        poligono: { tag: 'área', medida: 'Calcular a área (entra na lista da seção Dados)', tabela: 'Gerar a tabela de vértices' },
        linha: { tag: 'comprimento', medida: 'Calcular o comprimento (entra na lista da seção Dados)', tabela: 'Gerar a tabela com o ponto inicial de cada linha' },
        ponto: { tag: 'quantidade', medida: 'Contar os pontos (entra na lista da seção Dados)', tabela: 'Gerar a tabela com a coordenada de cada ponto' }
    })[tipo];
    const rotuloTipos = (t) => [t.poly && 'Polígono', t.line && 'Linha', t.point && 'Ponto'].filter(Boolean).join(' + ');

    const feicoes = (n) => `${n} ${n === 1 ? 'feição' : 'feições'}`;

    /* ---------------- lista ---------------- */
    const escolher = (id) => { selecionada = id; renderLista(); };
    const setas = (id, nome, i, total) => [['subir', 'Subir', 'chevron-up', -1, i === 0], ['descer', 'Descer', 'chevron-down', 1, i === total - 1]]
        .map(([acao, titulo, icone, d, inativo]) => ({ acao, icone, titulo, aria: `${titulo} a camada ${nome}`, inativo, fn: () => { selecionada = id; aoMover(id, d); } }));
    const propriedades = (id, nome) => ({ acao: 'editar', icone: 'tools', titulo: 'Propriedades da camada', aria: `Propriedades da camada ${nome}`, fn: () => abrir(id) });
    const comum = (id) => ({ id, selecionada: id === selecionada, aoSelecionar: () => escolher(id), aoAbrir: () => abrir(id) });

    function linha(c, i, total) {
        const tipos = tiposDeFeicoes(c.features), R = rotulosOpcoes(tipoDe(tipos));
        const tags = [temArea(c) && R.tag, c.tabelaVertices && 'tabela'].filter(Boolean).join(' e ');
        return linhaCamada({
            ...comum(c.id), nome: c.nome, dica: c.file, classe: c.principal ? 'is-principal' : '',
            simbolo: simboloSvg(estiloDe(c, idxEstilo(state.arquivos, c)), tipoDe(tipos), TAM),
            detalhe: [c.file, rotuloTipos(tipos), feicoes(c.features.length), tags].filter(Boolean).join(' · '),
            botoes: [
                c.principal ? { marca: true, icone: 'star', titulo: 'Camada principal', classe: 'camada-estrela is-ativa' }
                    : { acao: 'principal', icone: 'star', titulo: 'Tornar principal', aria: `Tornar ${c.nome} a camada principal`, classe: 'camada-estrela', fn: () => { selecionada = c.id; aoPrincipal(c); } },
                ...setas(c.id, c.nome, i, total), propriedades(c.id, c.nome),
                { acao: 'excluir', icone: 'trash-can', titulo: 'Excluir camada', aria: `Excluir a camada ${c.nome}`, fn: () => aoRemover(state.arquivos.indexOf(c)) }]
        }).item;
    }

    /** Linha de uma camada fixa: tem o cadeado no lugar da lixeira; a divisão municipal tem também o olho (mostrar/ocultar) */
    function linhaFixa(id, i, total) {
        const nome = nomeFixa(state.estiloFixas, id), doc = state.doc, visivel = state.municipiosVisivel !== false;
        const nota = id === '@centroide' && doc && !doc.temCentroide ? 'não se aplica: a camada principal não é um polígono'
            : id === '@vertices' && doc && !doc.areas.length ? 'nenhuma camada gera a tabela de vértices'
            : id === '@municipios' && state.malhaMapa && state.malhaMapa.erro ? 'malha indisponível (' + state.malhaMapa.erro + ')' : fixaDe(id).info;
        return linhaCamada({
            ...comum(id), nome, dica: nota, detalhe: `Camada fixa · ${nota}`, classe: 'is-fixa', oculta: id === '@municipios' && !visivel,
            simbolo: simboloFixo(id, { ...TAM, estilos: state.estiloFixas }),
            botoes: [
                id === '@municipios' && { acao: 'visibilidade', id: 'camada-vis-municipios', icone: visivel ? 'eye' : 'eye-slash', ligado: visivel, titulo: visivel ? 'Ocultar do mapa e da legenda' : 'Mostrar no mapa e na legenda',
                    aria: `${visivel ? 'Ocultar' : 'Mostrar'} a divisão municipal no mapa e na legenda`, fn: () => { aoMunicipios(!visivel); renderLista(); } },
                ...setas(id, nome, i, total), propriedades(id, nome),
                { marca: true, icone: 'lock', titulo: 'Camada fixa', classe: 'camada-cadeado' }]
        }).item;
    }

    function renderLista() {
        const arq = state.arquivos, porId = new Map(arq.map(c => [c.id, c]));
        $('camadas-menu-btn').disabled = !arq.length;
        const ordem = state.ordem = reconciliar(state.ordem, arq);
        if (!ordem.includes(selecionada)) selecionada = '';
        mostrarCamadas($('lista-arquivos'), arq.length ? ordem.map((id, i) => (ehFixa(id) ? linhaFixa(id, i, ordem.length) : linha(porId.get(id), i, ordem.length))) : [],
            criar('div', 'queue-empty-msg', 'Nenhuma camada carregada.'));
    }

    /* o menu "mais opções" (3 pontinhos) é de ui/menu-tabela.js; aqui só o item "Limpar camadas" */
    $('arquivos-limpar').addEventListener('click', aoLimpar);

    /* ---------------- janela Propriedades da camada ---------------- */
    /** Tipos da camada em edição; a fixa tem o tipo dela (Limites municipais = polígono; Centróide e Vértices = ponto) */
    const tiposAlvo = () => (alvo.fixa ? { poly: tipoFixa(alvo.id) === 'poligono', line: false, point: tipoFixa(alvo.id) === 'ponto' } : tiposDeFeicoes(alvo.features));
    const idxAlvo = () => (alvo.fixa ? 1 : idxEstilo(state.arquivos, alvo));

    const janela = criarPropriedadesCamada({
        medidas: { unidade: 'mm', largura: [.05, 5, .05], tamanho: [.2, 3, .05] },
        resolver: (e) => estiloDe(e, idxAlvo()),
        rotuloNome: 'Nome (aparece na legenda)', semNome: 'Informe o nome da camada: ele aparece na legenda do layout.', maxNome: MAX_NOME,
        antes: $('camada-antes'), depois: $('camada-depois'),
        // o usuário mexeu num campo: a camada deixa de seguir o modelo
        aoEditar: () => { if (extra.modeloId) { extra.modeloId = ''; $('camada-modelo').value = ''; refreshSelect($('camada-modelo')); } },
        aoFechar: () => { alvo = extra = null; }
    });

    function montarModelos() {
        const t = tiposAlvo(), sel = $('camada-modelo');
        const lista = modelos().filter(m => compativel(m, t));
        sel.innerHTML = '<option value="">Personalizado</option>' + lista.map(m => `<option value="${esc(m.id)}">${esc(m.nome)}${m.usuario ? ' *' : ''}</option>`).join('');
        sel.value = lista.some(m => m.id === extra.modeloId) ? extra.modeloId : '';
        if (sel.value !== extra.modeloId) extra.modeloId = '';
        refreshSelect(sel);
    }

    function preencherExtras() {
        const R = rotulosOpcoes(tipoDe(tiposAlvo()));
        $('camada-area-rotulo').textContent = R.medida; $('camada-vertices-rotulo').textContent = R.tabela;
        $('camada-legenda').checked = extra.legenda !== false;
        $('camada-area').checked = extra.area; $('camada-vertices').checked = extra.tabelaVertices;
        // camada fixa: a medida e a tabela não existem (o app já gera o que é dela)
        $('camada-area').disabled = $('camada-vertices').disabled = !!alvo.fixa;
    }

    function abrir(id) {
        const c = ehFixa(id) ? camadaFixa(state.estiloFixas, id) : state.arquivos.find(x => x.id === id);
        if (!c) return;
        alvo = c; escolher(id);
        extra = { modeloId: c.modeloId || '', legenda: c.legenda !== false, area: !c.fixa && !!temArea(c), tabelaVertices: !c.fixa && !!c.tabelaVertices };
        const t = tiposAlvo(), tipo = tipoDe(t);
        $('camada-principal-nota').hidden = !c.principal;
        montarModelos(); preencherExtras();
        janela.abrir({
            nome: c.nome, tipo, estilo: c,
            padroes: { cor: COR_PRINCIPAL, largura: tipo === 'ponto' ? LARGURA_PONTO : estiloDe({}, idxAlvo()).largura, tamanho: TAMANHO_PONTO },
            resumo: c.fixa ? `Camada fixa · ${fixaDe(id).info}` : `${c.file} · ${rotuloTipos(t)} · ${feicoes(c.features.length)}`,
            salvar
        });
    }

    $('camada-modelo').addEventListener('change', () => {
        const m = modelos().find(x => x.id === $('camada-modelo').value);
        if (!m) { extra.modeloId = ''; return; }
        const v = { ...janela.valores(), ...extra };
        aplicarModelo(v, m);
        ['modeloId', 'legenda', 'area', 'tabelaVertices'].forEach(k => { extra[k] = v[k]; delete v[k]; });
        preencherExtras();
        janela.preencher(v);
    });
    $('camada-legenda').addEventListener('change', () => { extra.legenda = $('camada-legenda').checked; });
    $('camada-area').addEventListener('change', () => { extra.area = $('camada-area').checked; });
    $('camada-vertices').addEventListener('change', () => { extra.tabelaVertices = $('camada-vertices').checked; });

    function salvar(v) {
        const { area, ...resto } = extra;
        if (alvo.fixa) {
            state.estiloFixas = limparEstilos({ ...state.estiloFixas, [alvo.id]: { ...v, ...resto } });
            aoMudar(); renderLista();
            return;
        }
        Object.assign(alvo, v, { tamanho: tamanhoValido(v.tamanho) ?? '', largura: larguraValida(v.largura) ?? '' }, resto);
        definirArea(alvo, area);
        aoMudar();
    }

    return { renderLista, abrir };
}

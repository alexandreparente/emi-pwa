import { readVectorFile } from '#nucleo/vector/readers.js';
import { separarPorTipo } from '#nucleo/vector/por-tipo.js';
import { padraoValido } from '#nucleo/vector/estilo-camada.js';
import { carregarGeopackage } from '#plataforma/catalogos/geopackage.js';
import { CORES, COR_TRILHA, LIMITES_ESTILO, ROTULO_TIPO, camadaDaLeitura, camadasQueRecebem, colunaRotulo, colunasDe, estiloDe, estiloDoSimbolo, faltaSalvar, nomeUnico, opcoesDoEstilo, propriedadesDe, sanearCampos, simboloDaCamada, tipoDasFeicoes } from '../nucleo/camadas-regras.js';
import { trechosTrilha } from '../nucleo/exportar-regras.js';
import { textoDistancia } from '#nucleo/geo/textos.js';
import { tipoDaGeometria } from '../nucleo/geo/feicoes.js';
import { gravarCamadas } from '../persistencia/projeto.js';
import { apagarArquivo, guardarArquivo, lerArquivo } from '../persistencia/arquivos.js';
import { abrirFonte, criarCamadaImagem, lerQuadrosPdf } from './imagem.js';
import { abrirConsulta, criarLeitor } from './consulta.js';
import { criterioDe, filtroAtivo, sanearFiltro } from '../nucleo/filtro-regras.js';
import { byId, fecharPeloFundo } from '#interface/componentes/dom.js';
import { refreshSelect, sincronizarSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { iconeHtml } from '#interface/componentes/govbr-ds-mod/icone/icone.js';
import { linhaCamada, mostrarCamadas } from '#interface/componentes/govbr-ds-mod/lista-camadas/lista-camadas.js';
import { perguntar } from '#interface/componentes/govbr-ds-mod/pergunta/pergunta.js';
import { criarPropriedadesCamada } from '#modulos/editores/propriedades-camada/propriedades-camada.js';
import { bus, camadaEditavel, camadaPorId, medidor, state } from '../nucleo/aplicativo-estado.js';

/**
 * Card 1. Camadas: a lista das camadas (state.camadas) e o desenho delas no mapa.
 *  - Nova camada (botão da barra de ferramentas Principal): janela com Nome e Tipo (polígono, linha ou ponto); a camada nova vai
 *    para o topo, selecionada e em edição.
 *  - Carregar camadas: KML, KMZ, GeoJSON e GPKG (nucleo/vector/readers.js), uma camada por tipo de feição do arquivo (nucleo/vector/por-tipo.js). GeoTIFF/COG
 *    e GeoPDF viram camadas de imagem (imagem.js), guardadas com o arquivo no navegador (persistencia/arquivos.js): ficam
 *    juntas no fim da lista, acima do mapa base e abaixo das vetoriais; sobem e descem entre si; sem edição, tabela nem
 *    exportação. GeoPDF com vários quadros georreferenciados: pergunta qual; sem georreferência ISO 32000: avisa.
 *    FlatGeobuf (.fgb) vira camada de consulta (consulta.js): o arquivo fica guardado no navegador e só as feições da área
 *    visível são lidas e desenhadas, de novo a cada vez que o mapa para; apenas consulta (não se edita); a lista mostra o
 *    total do arquivo; enquadrar vai aos limites dele; a pesquisa procura no arquivo inteiro (bus 'mostrar-feicao-consulta').
 *  - Cada linha é a comum aos três apps (lista-camadas.js): o desenho da feição (na imagem, o ícone de imagem) antes do nome; olho, subir, descer, enquadrar,
 *    propriedades (a janela comum, propriedades-camada.js, com o Rótulo e o Mostrar, que só o EMIMap tem) e excluir. Tocar na linha a seleciona (state.selecionada: a camada que o botão Editar da caixa de
 *    ferramentas edita e a que vai para a exportação). A camada em edição sai do mapa: quem a desenha é a edição.
 *  - Sempre há uma camada selecionada: a camada criada ou aberta, também com outra em edição (que fica inerte até ser
 *    selecionada de novo); ao excluir a selecionada, a primeira da lista; sem camadas, a trilha, se houver.
 *  - Excluir pergunta conforme a situação: com mudanças não salvas na edição (Descartar ou Salvar), depois, se falta
 *    salvar em arquivo (faltaSalvar), Excluir ou Salvar (em arquivo), que pede a confirmação de novo (o navegador
 *    não diz se o arquivo foi mesmo salvo); nas outras, só a confirmação. Sem botão Cancelar: o × da janela (ou Esc) desiste.
 *  - Filtro da camada (nucleo/filtro-regras.js; o diálogo é o da tabela de atributos, bus 'filtro-camada'): com ele ligado,
 *    só as feições que passam vão para o mapa (e para o toque), e a lista diz "N de M feições · filtrada".
 *  - A trilha do GPS aparece no topo da lista, com olho (bus 'trilha-visivel'), enquadrar e apagar (bus 'limpar-trilha').
 *  - Cada camada é uma camada do OpenLayers (a de cima fica por cima). Tudo é guardado no navegador a cada mudança.
 *  - Ferramenta Selecionar (caixa de ferramentas), fora da edição: tocar numa feição da camada selecionada na lista a escolhe
 *    (state.feicaoAtual: Identificar feição e a linha da tabela); tocar fora dela tira a escolha. As feições das outras
 *    camadas, e todas com Selecionar desligado, não respondem ao toque. Trocar a camada selecionada
 *    tira a escolha, e desligar Selecionar também (a escolha feita na tabela ou na pesquisa, com ele desligado, fica). A feição atual fica destacada na cor da feição selecionada (Configurações > Desenho), a mesma da edição. A camada em edição é a edição que seleciona.
 * Escuta: 'filtro-camada' (id, filtro), 'mostrar-feicao-consulta' (id, feição: o resultado da pesquisa numa camada de consulta), 'selecionar-camada' (id), 'salvar-camada' (id, feições, mudaram?), 'salva-em-arquivo' (id), 'criar-camada-derivada' ({ origem, sufixo, tipo, campos, feicoes }), 'criar-camada-da-feicao' (camada, feição), 'edicao', 'trilha',
 * 'campos-camada' (id, colunas criadas na tabela), 'feicao-atual', 'enquadrar-feicao' (feição: o botão Enquadrar da tabela).
 * Recebe: o mapa (mapa/mapa-ol.js), as camadas guardadas e notify(texto). Devolve: nada. Avisa 'camadas', 'selecionada' e 'feicao-atual'.
 */
const novoId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const contarFeicoes = (n) => `${n} ${n === 1 ? 'feição' : 'feições'}`;
/** Distância (px) do toque ao traço ou ao ponto que ainda escolhe a feição */
const ALCANCE = 5;
const ehImagem = (c) => c.tipo === 'imagem';
const FORMATO = (nome) => (/\.pdf$/i.test(nome) ? 'pdf' : /\.tiff?$/i.test(nome) ? 'tif' : null);
const ehFgb = (nome) => /\.fgb$/i.test(nome);

export function iniciarCamadas(mapa, guardadas, notify) {
    const lista = byId('camadas-lista'), contagem = byId('camadas-contagem');
    const vazio = lista.querySelector('.queue-empty-msg');
    /** Desenho de cada camada no mapa: id → { grupo (camada do OpenLayers), itens (feição do mapa de cada feição, na ordem), e, na imagem, fonte e refazer } */
    const vistas = new Map();
    let detalheTrilha = null;
    state.camadas = guardadas;

    const proximaCor = () => CORES[state.camadas.length % CORES.length];

    function guardar() {
        gravarCamadas(state.camadas).catch(e => notify('Não foi possível guardar as camadas (' + e.message + ').', 'erro'));
    }

    /** Camada de imagem: abre o arquivo guardado (uma vez) e põe a grade de blocos no painel dela; mostra, oculta e aplica a transparência */
    function desenharImagem(c, v) {
        if (!v.abrindo) {
            v.abrindo = (v.arquivo ? Promise.resolve(v.arquivo) : lerArquivo(c.imagem.arquivo)).then(blob => {
                if (!blob) throw new Error('o arquivo da imagem não está mais guardado neste navegador; carregue-o de novo');
                return abrirFonte(blob, c.imagem);
            }).then(fonte => {
                v.fonte = fonte;
                let avisou = false;
                const { camada, refazer } = criarCamadaImagem(fonte, { aoErro: (e) => { if (!avisou) { avisou = true; notify(`"${c.nome}": ${e.message}`, 'erro'); } } });
                if (vistas.get(c.id) !== v) return fonte;   // removida enquanto abria
                Object.assign(v, { grupo: camada, refazer });
                camada.set('nome', 'camada-' + c.id);
                mapa.ol.addLayer(camada);
                ordenar();
                desenhar(c);
                mostrarLista();
                return fonte;
            }).catch(e => { v.erro = e.message; notify(`"${c.nome}": ${e.message}`, 'erro'); mostrarLista(); });
        }
        if (!v.grupo) return;
        const e = estiloDe(c);
        v.grupo.setOpacity((100 - e.transparencia) / 100);
        if (v.fonte.formato === 'pdf' && v.fonte.recorte !== (c.imagem.recorte || 'folha')) {
            v.fonte.recorte = c.imagem.recorte || 'folha';
            v.refazer();
        }
        v.grupo.setVisible(c.visivel);
    }

    /** (Re)desenha uma camada; a camada em edição e a oculta ficam fora do mapa */
    function desenhar(c) {
        let v = vistas.get(c.id);
        if (!v) vistas.set(c.id, v = ehImagem(c) ? {} : { grupo: mapa.camada({ nome: 'camada-' + c.id }) });
        if (ehImagem(c)) { desenharImagem(c, v); return; }
        const passa = criterioDe(c);   // a feição que o filtro tira fica sem item
        v.itens = c.feicoes.map((f, i) => (passa(f) ? mapa.ler(f.geometry, { indice: i }) : undefined));
        v.grupo.getSource().clear(true);
        v.grupo.getSource().addFeatures(v.itens.filter(Boolean));
        v.grupo.setStyle(mapa.estilo(opcoesDoEstilo(c)));
        v.grupo.setVisible(c.visivel && state.editando !== c.id);
        destacarAtual();
        if (c.consulta) {   // camada de consulta: lê a área visível na primeira vez e ao voltar a aparecer
            v.leitor = v.leitor || criarLeitor(mapa, c, lida, (t) => { if (!v.erro) notify(`"${c.nome}": ${t}`, 'erro'); v.erro = t; mostrarLista(); });
            if (c.visivel && !v.lida) { v.lida = true; v.leitor.atualizar(); }
            if (!c.visivel) v.lida = false;
        }
    }

    /** Camada de consulta com as feições da área nova: desenho, tabela, rótulos e identificar (não guarda: as feições são do arquivo) */
    function lida(c) {
        const v = vistas.get(c.id);
        if (v) v.erro = null;
        if (camadaPorId(c.id) !== c) return;
        desenhar(c);
        bus.emit('camadas', state.camadas);
    }
    let espera = 0;
    mapa.ao('moveend', () => {
        clearTimeout(espera);
        espera = setTimeout(() => state.camadas.forEach(c => { const v = c.consulta && vistas.get(c.id); if (v && v.leitor) v.leitor.atualizar(); }), 100);
    });

    /** Feição da camada selecionada na lista sob o ponto da tela (px), ou undefined; só ela responde ao toque, e só com Selecionar.
     *  A camada em edição é a edição que seleciona */
    function sobOPonto(pixel) {
        const v = state.ferramenta === 'selecionar' && state.selecionada !== state.editando && vistas.get(state.selecionada);
        return v && v.itens ? mapa.ol.forEachFeatureAtPixel(pixel, f => f, { layerFilter: l => l === v.grupo, hitTolerance: ALCANCE }) : undefined;
    }
    /** Toque com Selecionar: a feição vira a atual; fora das feições, tira a escolha */
    mapa.ao('toque', ({ pixel }) => {
        const f = sobOPonto(pixel), a = state.feicaoAtual;
        if (!f && (state.ferramenta !== 'selecionar' || !a || a.camada === state.editando)) return;
        state.feicaoAtual = f ? { camada: state.selecionada, chave: f.get('indice') } : null;
        bus.emit('feicao-atual', state.feicaoAtual);
    });
    // a mão de apontar sobre a feição que se escolhe (na camada em edição, o cursor é da edição)
    mapa.ol.on('pointermove', (e) => {
        if (e.dragging || (state.editando && state.selecionada === state.editando)) return;
        mapa.elemento.style.cursor = sobOPonto(e.pixel) ? 'pointer' : '';
    });

    /** Destaca a feição atual (fora da edição) e devolve a anterior ao estilo da camada */
    let destacada = null;
    function destacarAtual() {
        if (destacada) { destacada.setStyle(undefined); destacada = null; }
        const a = state.feicaoAtual, c = a && camadaPorId(a.camada), v = c && vistas.get(c.id);
        const item = v && v.itens && a.camada !== state.editando && v.itens[a.chave];
        if (!item) return;
        const o = opcoesDoEstilo(c), cor = state.preferencias.desenho.corSelecao;
        const estilo = mapa.estilo({ ...o, color: cor, fillColor: cor, borda: cor, opacity: 1, weight: o.weight + 2 });
        [estilo].flat().forEach(e => e.setZIndex(1));   // por cima das outras da camada
        item.setStyle(estilo);
        destacada = item;
    }
    bus.on('preferencias', destacarAtual);   // a cor nova vale na hora

    /** Ordem no mapa pela posição na lista (o primeiro, por cima), abaixo da trilha (590) e do desenho (600+); as imagens,
     * entre o mapa base (200) e as camadas vetoriais (410+) */
    function ordenar() {
        const n = state.camadas.length;
        state.camadas.forEach((c, i) => { const { grupo } = vistas.get(c.id); if (grupo) grupo.setZIndex((ehImagem(c) ? 300 : 410) + n - i); });
    }

    function enquadrarImagem(c) {
        const v = vistas.get(c.id);
        if (v && v.fonte) mapa.enquadrar(v.fonte.limites(), { padding: 24 });
        else if (v && v.abrindo) v.abrindo.then(f => { if (f) mapa.enquadrar(f.limites(), { padding: 24 }); });
    }

    function enquadrarConsulta(c) {
        const l = c.consulta.limites;
        if (l) mapa.enquadrar(l, { padding: 24, maxZoom: 18 });
        else notify('O arquivo da camada não diz os limites dela.', 'aviso');
    }

    function enquadrar(feicoes) {
        const b = mapa.limitesDe(feicoes);
        if (b) mapa.enquadrar(b, { padding: 24, maxZoom: 18 });
        else notify('A camada está vazia.', 'aviso');
    }

    /** Troca a camada selecionada e tira a escolha da feição de outra camada (sem refazer a lista nem avisar 'selecionada') */
    function trocarSelecionada(id) {
        state.selecionada = id;
        if (state.feicaoAtual && state.feicaoAtual.camada !== id) { state.feicaoAtual = null; bus.emit('feicao-atual', null); }
    }

    function selecionar(id) {
        if (state.selecionada === id) return;
        trocarSelecionada(id);
        mostrarLista();
        bus.emit('selecionada', id);
    }

    /** Se a selecionada não existe mais (ou não havia nenhuma), seleciona a primeira camada da lista; sem camadas, a trilha */
    function garantirSelecionada() {
        if (state.selecionada === 'trilha' ? temTrilha() : camadaPorId(state.selecionada)) return;
        selecionar(state.camadas.length ? state.camadas[0].id : temTrilha() ? 'trilha' : null);
    }

    /** Pergunta da exclusão, com os botões dados ([valor, rótulo], o último em destaque); devolve o valor, ou null se fechou no × */
    async function perguntarExclusao(texto, ...botoes) {
        return perguntar({ titulo: 'Excluir camada', texto,
            botoes: botoes.map(([valor, rotulo], i) => ({ valor, rotulo, primario: i === botoes.length - 1 })) });
    }

    async function pedirExclusao(c) {
        if (state.editando === c.id && state.pendente) {
            const r = await perguntarExclusao(`A camada "${c.nome}" está em edição, com mudanças não salvas.`, ['descartar', 'Descartar'], ['salvar', 'Salvar']);
            if (!r) return;
            if (r === 'salvar') { bus.emit('salvar-edicao', () => pedirExclusao(c)); return; }
            bus.emit('encerrar-edicao');
        }
        const n = c.feicoes.length, comFeicoes = `a camada "${c.nome}"${n && !c.consulta ? ` e ${n === 1 ? 'a feição' : `as ${n} feições`} dela` : ''}`;
        if (faltaSalvar(c)) {
            const motivo = c.origem === 'arquivo' ? `A camada "${c.nome}" tem alterações que não estão no arquivo original. Salve-a em um novo arquivo antes de excluir, ou as alterações serão perdidas.`
                : `A camada "${c.nome}" só existe neste aplicativo. Salve-a em arquivo antes de excluir, ou ela será perdida.`;
            const r = await perguntarExclusao(motivo, ['excluir', 'Excluir'], ['salvar', 'Salvar']);
            if (!r) return;
            if (r === 'salvar') {
                bus.emit('salvar-em-arquivo', c);
                if (!(await perguntarExclusao(`Confira se o arquivo da camada "${c.nome}" foi salvo. Excluir ${comFeicoes}? Não dá para desfazer.`, ['excluir', 'Excluir']))) return;
            }
        } else if (!(await perguntarExclusao(ehImagem(c) ? `Excluir a imagem "${c.nome}" deste navegador? Para ver de novo, carregue o arquivo outra vez.`
            : c.consulta ? `Excluir ${comFeicoes} deste navegador? Para ver de novo, carregue o arquivo outra vez.`
            : `Excluir ${comFeicoes}? Não dá para desfazer.`, ['excluir', 'Excluir']))) return;
        excluir(c);
    }

    function excluir(c) {
        if (state.editando === c.id) bus.emit('encerrar-edicao');
        const v = vistas.get(c.id);
        if (v) { if (v.grupo) mapa.ol.removeLayer(v.grupo); vistas.delete(c.id); }
        if (ehImagem(c)) apagarArquivo(c.imagem.arquivo).catch(() => {});
        if (c.consulta) apagarArquivo(c.consulta.arquivo).catch(() => {});
        state.camadas.splice(state.camadas.indexOf(c), 1);
        garantirSelecionada();
        mudou();
    }

    function mover(c, d) {
        const i = state.camadas.indexOf(c), j = i + d;
        if (!podeMover(c, d)) return;
        [state.camadas[i], state.camadas[j]] = [state.camadas[j], state.camadas[i]];
        mudou();
    }

    /** Sobe ou desce só entre as do mesmo grupo: as imagens ficam juntas no fim da lista */
    function podeMover(c, d) {
        const o = state.camadas[state.camadas.indexOf(c) + d];
        return !!o && ehImagem(o) === ehImagem(c);
    }

    /** Botões que a trilha e as camadas têm em comum */
    const olho = (visivel, nome, fn, inativo) => ({ acao: 'visibilidade', icone: visivel ? 'eye' : 'eye-slash', ligado: visivel, titulo: visivel ? 'Ocultar' : 'Mostrar', aria: `${visivel ? 'Ocultar' : 'Mostrar'} ${nome}`, inativo, fn });
    const lixeira = (titulo, nome, fn) => ({ acao: 'remover', icone: 'trash-can', titulo, aria: `${titulo} ${nome}`, fn });
    const enquadre = (nome, fn) => ({ acao: 'enquadrar', icone: 'expand', titulo: 'Enquadrar', aria: `Enquadrar ${nome}`, fn });
    const linhaBase = (id, dados) => linhaCamada({ id, selecionada: state.selecionada === id, aoSelecionar: () => selecionar(id), ...dados });

    function detalheCamada(c, n, editando) {
        if (editando) return state.pendente ? 'Camada em edição · mudanças não salvas' : 'Camada em edição';
        if (!filtroAtivo(c)) return `${ROTULO_TIPO[c.tipo]} · ${contarFeicoes(n)}`;
        if (c.consulta) return `${ROTULO_TIPO[c.tipo]} · ${contarFeicoes(n)} · filtrada`;
        const passa = criterioDe(c), m = c.feicoes.filter(passa).length;
        return `${ROTULO_TIPO[c.tipo]} · ${m.toLocaleString('pt-BR')} de ${contarFeicoes(n)} · filtrada`;
    }
    function detalheImagem(c) {
        const v = vistas.get(c.id);
        if (v && v.erro) return 'Imagem · erro: ' + v.erro;
        const f = v && v.fonte;
        return c.imagem.formato === 'pdf' ? `GeoPDF · ${f ? f.quadro.nome + (c.imagem.recorte === 'mapa' ? ' · só o mapa' : ' · folha inteira') : 'abrindo…'}` : `GeoTIFF${f ? '' : ' · abrindo…'}`;
    }

    function linha(c, i) {
        const editando = state.editando === c.id;
        const erro = c.consulta && vistas.get(c.id) && vistas.get(c.id).erro;
        const detalhe = ehImagem(c) ? detalheImagem(c) : erro ? `${ROTULO_TIPO[c.tipo]} · erro: ${erro}`
            : detalheCamada(c, c.consulta ? c.consulta.total : editando ? state.rascunho.length : c.feicoes.length, editando);
        return linhaBase(c.id, {
            nome: c.nome, detalhe, oculta: !c.visivel, classe: [ehImagem(c) && 'camada-imagem', editando && 'camada-em-edicao'].filter(Boolean).join(' '),
            simbolo: ehImagem(c) ? iconeHtml('image') : simboloDaCamada(c), aoAbrir: () => abrirPropriedades(c),
            botoes: [
                olho(c.visivel, c.nome, () => { c.visivel = !c.visivel; mudou(); }, editando),
                { acao: 'subir', icone: 'chevron-up', titulo: 'Subir', aria: `Subir ${c.nome}`, inativo: !podeMover(c, -1), fn: () => mover(c, -1) },
                { acao: 'descer', icone: 'chevron-down', titulo: 'Descer', aria: `Descer ${c.nome}`, inativo: !podeMover(c, 1), fn: () => mover(c, 1) },
                enquadre(c.nome, () => (ehImagem(c) ? enquadrarImagem(c) : c.consulta ? enquadrarConsulta(c) : enquadrar(editando ? state.rascunho : c.feicoes))),
                { acao: 'editar', icone: 'tools', titulo: 'Propriedades da camada', aria: `Propriedades da camada ${c.nome}`, classe: 'queue-item-move queue-item-edit', fn: () => abrirPropriedades(c) },
                lixeira('Excluir', c.nome, () => pedirExclusao(c))]
        }).item;
    }

    function textoTrilha() {
        const m = trechosTrilha(state.trilha).reduce((s, t) => s + medidor().comprimento(t.map(p => [p.lat, p.lon])), 0);
        return `Linha · ${state.trilha.length} pontos · ${textoDistancia(m, state.preferencias.comprimento, state.preferencias.casas.comprimento)}${state.gravandoTrilha ? ' · gravando' : ''}`;
    }

    function linhaTrilha() {
        const nome = 'Trilha do GPS';
        const { item, detalhe } = linhaBase('trilha', {
            nome, detalhe: textoTrilha(), oculta: !state.trilhaVisivel, classe: 'camada-trilha', simbolo: simboloDaCamada({ tipo: 'linha', cor: COR_TRILHA, espessura: 4 }),
            botoes: [
                olho(state.trilhaVisivel, nome, () => {
                    state.trilhaVisivel = !state.trilhaVisivel;
                    bus.emit('trilha-visivel', state.trilhaVisivel);
                    mostrarLista();
                }),
                enquadre(nome, () => {
                    const b = mapa.caixaDe(state.trilha.map(p => [p.lon, p.lat]));
                    if (b) mapa.enquadrar(b, { padding: 24, maxZoom: 18 });
                }),
                lixeira('Apagar', nome, async () => {
                    const r = await perguntar({
                        titulo: 'Apagar trilha', texto: 'Apagar a trilha do GPS guardada neste navegador? Não dá para desfazer. Salve em arquivo antes, se precisar.',
                        botoes: [{ valor: 'nao', rotulo: 'Cancelar' }, { valor: 'sim', rotulo: 'Apagar', primario: true }],
                    });
                    if (r === 'sim') bus.emit('limpar-trilha');
                })]
        });
        detalheTrilha = detalhe;
        return item;
    }

    const temTrilha = () => state.trilha.length > 0 || state.gravandoTrilha;

    function mostrarLista() {
        const linhas = state.camadas.map(linha);
        detalheTrilha = null;
        if (temTrilha()) linhas.unshift(linhaTrilha());
        contagem.textContent = `Camadas (${state.camadas.length + (temTrilha() ? 1 : 0)})`;
        mostrarCamadas(lista, linhas, vazio);
    }

    /** Depois de qualquer mudança nas camadas: mapa, lista, armazenamento e aviso */
    function mudou() {
        state.camadas.forEach(desenhar);
        ordenar();
        mostrarLista();
        guardar();
        bus.emit('camadas', state.camadas);
    }

    function adicionar(camada, editar) {
        camada.semArquivo = camada.origem === 'criada';
        if (ehImagem(camada)) {   // a imagem nova vai para o topo das imagens (abaixo das vetoriais)
            const i = state.camadas.findIndex(ehImagem);
            state.camadas.splice(i < 0 ? state.camadas.length : i, 0, camada);
        } else state.camadas.unshift(camada);
        // a camada nova é sempre a selecionada; a que estiver em edição fica inerte até ser selecionada de novo (edicao/edicao-camada.js)
        trocarSelecionada(camada.id);
        mudou();
        bus.emit('selecionada', camada.id);
        if (editar) bus.emit('pedir-edicao', camada.id);
    }

    // --- janela Nova camada (botão da barra de ferramentas Principal)
    const dlgNova = byId('camada-nova-dialog'), nomeNovo = byId('camada-nova-nome');
    const tipoNovo = () => dlgNova.querySelector('input[name="camada-nova-tipo"]:checked').value;   // Tipo: radio (Polígono, Linha, Ponto)
    dlgNova.querySelectorAll('[data-fechar]').forEach(b => b.addEventListener('click', () => dlgNova.close()));
    fecharPeloFundo(dlgNova);
    byId('ferr-abrir').addEventListener('click', () => byId('camadas-arquivo').click());   // Abrir arquivo: o mesmo de Carregar camadas
    byId('ferr-nova').addEventListener('click', () => {
        nomeNovo.value = '';
        dlgNova.showModal();
        nomeNovo.focus();
    });
    byId('camada-nova-ok').addEventListener('click', () => {
        const nome = nomeUnico(nomeNovo.value, state.camadas);
        dlgNova.close();
        adicionar({ id: novoId(), nome, tipo: tipoNovo(), origem: 'criada', visivel: true, cor: proximaCor(), feicoes: [] }, true);
    });
    nomeNovo.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); byId('camada-nova-ok').click(); } });

    // --- janela Propriedades da camada (botão de ferramentas da lista): a comum aos três apps, com o Rótulo e o Mostrar (GeoPDF) do EMIMap
    const rotulo = byId('camada-rotulo'), recorte = byId('camada-recorte');
    const janela = criarPropriedadesCamada({
        medidas: { unidade: 'px', largura: [...LIMITES_ESTILO.espessura, 0.5], tamanho: [...LIMITES_ESTILO.raio, 1] },
        resolver: (e, tipo) => estiloDoSimbolo({ ...paraCamada(e), tipo: padraoValido('linha', e.padrao) ? tipo : 'misto' }),   // na mista, a linha usa o padrão de polígono
        depois: byId('camada-depois'), semNome: 'Dê um nome à camada.'
    });
    /** Estilo da janela (largura, tamanho) ↔ o da camada (espessura, raio) */
    const paraCamada = ({ largura, tamanho, padrao, ponto, cor, preenchimento, transparencia, transpTraco, transpPonto }) => ({ padrao, ponto, cor, preenchimento, transparencia, transpTraco, transpPonto, espessura: largura, raio: tamanho });

    /** Opções do Rótulo: as colunas da camada (Nome, Observação e as do arquivo ou criadas na tabela), marcada a dos rótulos */
    function opcoesRotulo(c) {
        rotulo.replaceChildren(...colunasDe(c).map(x => new Option(x.rotulo, x.nome)));
        rotulo.value = colunaRotulo(c);
        refreshSelect(rotulo);
        sincronizarSelect(rotulo);
        // com Nome = Número da linha ou Sem rótulo (Configurações > Rótulos), a coluna não vale: o campo fica inativo
        const semColuna = state.preferencias.rotuloNome !== 'camada', bloco = byId('camada-rotulo-bloco');
        bloco.querySelectorAll('.br-select input, .br-select button').forEach(e => { e.disabled = semColuna; });
        bloco.title = semColuna ? 'Inativo: Configurações > Rótulos > Nome não usa a coluna da camada' : '';
    }

    function abrirPropriedades(c) {
        const e = estiloDe(c), img = ehImagem(c), pdf = img && c.imagem.formato === 'pdf';
        byId('camada-rotulo-bloco').hidden = img;
        byId('camada-recorte-bloco').hidden = !pdf;
        if (!img) opcoesRotulo(c);
        if (pdf) { recorte.value = c.imagem.recorte || 'folha'; sincronizarSelect(recorte); }
        janela.abrir({
            nome: c.nome, tipo: c.tipo, estilo: { ...e, largura: e.espessura, tamanho: e.raio },
            salvar({ nome, ...estilo }) {
                if (nome !== c.nome && state.camadas.some(x => x !== c && x.nome === nome)) return 'Já existe uma camada com esse nome.';
                if (img) Object.assign(c, { nome, transparencia: estilo.transparencia });
                else Object.assign(c, { nome, rotulo: rotulo.value }, estiloDe({ ...paraCamada(estilo), tipo: c.tipo }));
                if (pdf) c.imagem = { ...c.imagem, recorte: recorte.value === 'mapa' ? 'mapa' : 'folha' };
                mudou();
            }
        });
    }

    // --- carregar arquivos: pelo botão Carregar camadas (seletor) ou arrastando e soltando sobre ele
    byId('camadas-arquivo').addEventListener('change', (e) => {
        const arquivos = [...e.target.files];
        e.target.value = '';
        carregarArquivos(arquivos);
    });
    const alvo = document.querySelector('.card-camadas .drop-btn');
    const temArquivos = (e) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
    alvo.addEventListener('dragenter', (e) => { if (temArquivos(e)) alvo.classList.add('arrastando'); });
    alvo.addEventListener('dragleave', (e) => { if (!alvo.contains(e.relatedTarget)) alvo.classList.remove('arrastando'); });
    alvo.addEventListener('dragover', (e) => { if (temArquivos(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; alvo.classList.add('arrastando'); } });
    alvo.addEventListener('drop', (e) => {
        if (!temArquivos(e)) return;
        e.preventDefault();
        alvo.classList.remove('arrastando');
        carregarArquivos([...e.dataTransfer.files]);
    });
    // solto fora do botão: o navegador não abre o arquivo no lugar do aplicativo
    window.addEventListener('dragover', (e) => { if (temArquivos(e) && !alvo.contains(e.target)) { e.preventDefault(); e.dataTransfer.dropEffect = 'none'; } });
    window.addEventListener('drop', (e) => { if (temArquivos(e) && !alvo.contains(e.target)) e.preventDefault(); });

    /** Arquivos escolhidos ou soltos: imagens (GeoPDF, GeoTIFF) e vetoriais (KML, KMZ, GeoJSON, GPKG) */
    async function carregarArquivos(arquivos) {
        const novas = [];
        for (const arq of arquivos) {
            if (FORMATO(arq.name)) { await carregarImagem(arq); continue; }
            if (ehFgb(arq.name)) { await carregarConsulta(arq); continue; }
            try {
                const { features } = await readVectorFile(arq, carregarGeopackage);
                separarPorTipo(features).forEach(p => {
                    const { feicoes, campos } = camadaDaLeitura(p.features);
                    novas.push({ id: novoId(), nome: nomeUnico(arq.name.replace(/\.[^.]+$/, '') + p.sufixo, [...state.camadas, ...novas]), tipo: tipoDasFeicoes(feicoes), origem: 'arquivo', semArquivo: false, visivel: true, cor: '', campos, feicoes });
                });
            } catch (err) { notify(`${arq.name}: ${err.message}`, 'erro'); }
        }
        if (!novas.length) return;
        novas.forEach(c => { c.cor = proximaCor(); state.camadas.unshift(c); });
        trocarSelecionada(novas[novas.length - 1].id);
        mudou();
        bus.emit('selecionada', state.selecionada);
        enquadrar(novas.flatMap(c => c.feicoes));
    }

    /** FlatGeobuf: confere o cabeçalho (índice espacial, sistema de coordenadas), guarda o arquivo no navegador (a camada o
     * lê por trechos a cada área) e põe a camada de consulta no topo da lista, enquadrada nos limites do arquivo */
    async function carregarConsulta(arq) {
        try {
            const id = novoId();
            const { tipo, campos, consulta } = await abrirConsulta(arq, id);
            await guardarArquivo(id, arq);
            const c = { id, nome: nomeUnico(arq.name.replace(/\.[^.]+$/, ''), state.camadas), tipo, origem: 'arquivo', visivel: true, cor: proximaCor(), campos, feicoes: [], consulta };
            adicionar(c, false);
            enquadrarConsulta(c);
        } catch (err) { notify(`${arq.name}: ${err.message}`, 'erro'); }
    }

    /** GeoTIFF/COG ou GeoPDF: confere a georreferência, guarda o arquivo no navegador e põe a camada de imagem na lista */
    async function carregarImagem(arq) {
        const formato = FORMATO(arq.name), nomeBase = arq.name.replace(/\.[^.]+$/, '');
        try {
            const imagem = { formato, arquivo: '', nomeArquivo: arq.name, recorte: 'folha' };
            let nome = nomeBase;
            if (formato === 'pdf') {
                const info = await lerQuadrosPdf(arq);
                if (!info.quadros.length) {
                    notify(info.terrago ? `${arq.name}: GeoPDF no formato antigo da TerraGo, que o EMIMap não lê. Gere de novo como GeoPDF ISO 32000 (no QGIS: Exportar como PDF, com "Criar PDF georreferenciado").`
                        : `${arq.name}: o PDF não tem georreferência (GeoPDF ISO 32000), por isso não pode ser posto no mapa.`, 'erro');
                    return;
                }
                let k = 0;
                if (info.quadros.length > 1) {
                    const r = await perguntar({
                        titulo: 'Qual mapa do PDF?', texto: `"${arq.name}" tem ${info.quadros.length} mapas georreferenciados. Qual deve ir para o mapa? A folha é posta pela georreferência dele.`,
                        botoes: info.quadros.map((q, i) => ({ valor: String(i), rotulo: (info.paginas > 1 ? `Página ${q.pagina + 1} · ` : '') + q.nome, primario: i === 0 })),
                    });
                    if (r == null) return;
                    k = Number(r);
                    nome = `${nomeBase} (${info.quadros[k].nome})`;
                }
                Object.assign(imagem, { quadro: k, pagina: info.quadros[k].pagina });
            }
            const c = { id: novoId(), nome: nomeUnico(nome, state.camadas), tipo: 'imagem', origem: 'arquivo', visivel: true, cor: '', transparencia: 0, campos: [], feicoes: [], imagem };
            imagem.arquivo = c.id;
            await guardarArquivo(c.id, arq).catch(e => notify(`${arq.name}: não foi possível guardar no navegador (${e.message}); a imagem vale só até fechar o aplicativo.`, 'erro'));
            vistas.set(c.id, { arquivo: arq });
            adicionar(c, false);
            enquadrarImagem(c);
        } catch (err) { notify(`${arq.name}: ${err.message}`, 'erro'); }
    }

    // --- avisos das outras seções
    bus.on('salvar-camada', (id, feicoes, mudaram = true) => {
        const c = camadaPorId(id);
        if (!c) return;
        c.feicoes = feicoes;
        if (mudaram) c.semArquivo = true;
        mudou();
    });
    bus.on('salva-em-arquivo', (id) => {
        const c = camadaPorId(id);
        if (!c) return;
        c.semArquivo = false;
        guardar();
    });
    bus.on('edicao', () => { state.camadas.forEach(desenhar); mostrarLista(); });
    bus.on('pendente', () => { if (state.editando) mostrarLista(); });   // "mudanças não salvas" na linha da camada em edição
    /** Pedido de seleção vindo de fora da lista (main.js, ao abrir: a primeira camada ou, sem camadas, a trilha) */
    bus.on('selecionar-camada', (id) => { if (id === 'trilha' ? temTrilha() : camadaPorId(id)) selecionar(id); });
    bus.on('feicao-atual', destacarAtual);
    /** Desligar Selecionar (de 'selecionar' para 'pan') tira a escolha; as ferramentas de edição, que usam a feição escolhida, não */
    let ferramentaAntes = state.ferramenta;
    bus.on('ferramenta', (nome) => {
        const desligou = nome === 'pan' && ferramentaAntes === 'selecionar';
        ferramentaAntes = nome;
        if (desligou && state.feicaoAtual) { state.feicaoAtual = null; bus.emit('feicao-atual', null); }
    });
    /** Botões Rótulos e Rotular medidas: liga ou desliga na camada (rotulos | medidas) e guarda */
    bus.on('alternar-rotulos', (id, chave) => {
        const c = camadaPorId(id);
        if (!c || !['rotulos', 'medidas'].includes(chave)) return;
        c[chave] = !c[chave];
        guardar();
    });
    /** Filtro novo (diálogo Filtro da tabela): mapa, lista e armazenamento; a feição escolhida que não passa deixa de ser a atual */
    bus.on('filtro-camada', (id, filtro) => {
        const c = camadaPorId(id);
        if (!c) return;
        c.filtro = sanearFiltro(filtro, colunasDe(c));
        const a = state.feicaoAtual;
        if (a && a.camada === id && state.editando !== id && c.feicoes[a.chave] && !criterioDe(c)(c.feicoes[a.chave])) { state.feicaoAtual = null; bus.emit('feicao-atual', null); }
        mudou();
    });
    bus.on('campos-camada', (id, campos) => {
        const c = camadaPorId(id);
        if (!c) return;
        c.campos = sanearCampos(campos);
        c.semArquivo = true;
        mudou();
    });
    bus.on('enquadrar-feicao', (f) => {
        mapa.enquadrar(mapa.limitesDe([f]), { padding: 48, maxZoom: 18 });
    });
    bus.on('trilha', () => {
        if (temTrilha() !== !!detalheTrilha) mostrarLista();
        else if (detalheTrilha) detalheTrilha.textContent = textoTrilha();
        garantirSelecionada();   // a trilha apagada deixa de ser a selecionada; a que começa, sem camadas, passa a ser
    });
    /** Menu de contexto "Criar camada da seleção": a feição (como está no desenho) numa camada nova do mesmo tipo */
    bus.on('criar-camada-da-feicao', (origem, f) => {
        const tipo = tipoDaGeometria(f.geometry.type);
        const nome = nomeUnico(`${origem.nome} (seleção)`, state.camadas);
        const copia = { type: 'Feature', geometry: JSON.parse(JSON.stringify(f.geometry)), properties: propriedadesDe(f) };
        adicionar({ id: novoId(), nome, tipo, origem: 'criada', visivel: true, cor: proximaCor(), campos: [...(origem.campos || [])], feicoes: [copia] }, false);
        notify(`Camada "${nome}" criada com a feição selecionada.`, 'sucesso');
    });
    /** Resultado da pesquisa numa camada de consulta (pode estar fora da área lida): entra na lista de feições e vira a atual */
    bus.on('mostrar-feicao-consulta', (id, f) => {
        const c = camadaPorId(id);
        if (!c || !c.consulta) return;
        let i = c.feicoes.findIndex(x => x.id === f.id);
        if (i < 0) { c.feicoes = [...c.feicoes, f]; i = c.feicoes.length - 1; }
        state.feicaoAtual = { camada: id, chave: i };
        desenhar(c);
        bus.emit('camadas', state.camadas);
        bus.emit('feicao-atual', state.feicaoAtual);
    });
    /** Feição feita por outra seção (ex.: a rota, rota/): vai para a camada que o próprio aplicativo criou
     *  para isso (c.recebe, que fica ao renomear), criada na primeira vez; uma camada do usuário com o mesmo nome não é tocada.
     *  `para`: o id de uma dessas camadas ou 'nova' (pesquisa/camada-destino.js); sem ele, a que recebeu por último */
    bus.on('criar-camada', ({ nome, tipo, campos = [], feicao, para }) => {
        const possiveis = camadasQueRecebem(state.camadas, nome, state.editando), recebeuEm = Date.now();
        const c = para === 'nova' ? null : possiveis.find(x => x.id === para) || possiveis[0], destino = c ? c.nome : nomeUnico(nome, state.camadas);
        if (c) {
            c.feicoes = [...c.feicoes, feicao];
            c.campos = [...(c.campos || []), ...campos.filter(k => !(c.campos || []).some(x => x.nome === k.nome))];
            c.visivel = true;
            c.semArquivo = true;
            c.recebeuEm = recebeuEm;
            mudou();
        } else adicionar({ id: novoId(), nome: destino, recebe: nome, recebeuEm, tipo, origem: 'criada', visivel: true, cor: proximaCor(), campos: [...campos], feicoes: [feicao] }, false);
        notify(`${feicao.properties.nome || 'Feição'} adicionada à camada "${destino}".`, 'sucesso');
    });
    /** Camada feita de outra (centroides, buffer): "<origem> (<sufixo>)", nova a cada vez */
    // Duplicar (botão do grupo Ferramentas): a camada vetorial selecionada inteira (na camada em edição, como está no
    // desenho; todas as feições, também as que o filtro esconde), com o estilo, os rótulos, as colunas e o filtro, numa
    // camada nova "<nome> (cópia)"; a de consulta (FlatGeobuf, só a área visível) não se duplica
    const bDuplicar = byId('ferr-duplicar');
    const duplicavel = () => camadaEditavel(state.selecionada);
    const estadoDuplicar = () => { bDuplicar.disabled = !duplicavel(); };
    ['selecionada', 'camadas', 'edicao'].forEach(ev => bus.on(ev, estadoDuplicar));
    estadoDuplicar();
    bDuplicar.addEventListener('click', () => {
        const c = duplicavel();
        if (!c) return;
        const fs = (state.editando === c.id ? state.rascunho : c.feicoes).filter(f => f && f.geometry)
            .map(f => ({ type: 'Feature', geometry: JSON.parse(JSON.stringify(f.geometry)), properties: propriedadesDe(f) }));
        const { id, nome, origem, consulta, feicoes, recebe, recebeuEm, ...resto } = c;   // a cópia é do usuário: não recebe rotas nem coordenadas
        const copia = JSON.parse(JSON.stringify(resto));
        const novo = nomeUnico(`${c.nome} (cópia)`, state.camadas);
        adicionar({ ...copia, id: novoId(), nome: novo, origem: 'criada', visivel: true, feicoes: fs }, false);
        notify(`Camada "${novo}" criada com ${contarFeicoes(fs.length)}.`, 'sucesso');
    });
    bus.on('criar-camada-derivada', ({ origem, sufixo, tipo, campos = [], feicoes }) => {
        const nome = nomeUnico(`${origem.nome} (${sufixo})`, state.camadas);
        adicionar({ id: novoId(), nome, tipo, origem: 'criada', visivel: true, cor: proximaCor(), campos: sanearCampos(campos), feicoes }, false);
        notify(`Camada "${nome}" criada com ${feicoes.length} ${feicoes.length === 1 ? 'feição' : 'feições'}.`, 'sucesso');
    });

    state.camadas.forEach(desenhar);
    ordenar();
    mostrarLista();
}

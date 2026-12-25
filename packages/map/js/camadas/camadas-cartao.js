import { readVectorFile } from '#nucleo/vector/readers.js';
import { carregarGeopackage } from '#plataforma/catalogos/geopackage.js';
import { CORES, COR_TRILHA, ROTULO_TIPO, camadaDaLeitura, colunaRotulo, colunasDe, estiloDe, nomeUnico, opcoesLeaflet, propriedadesDe, sanearCampos, tipoDasFeicoes } from '../nucleo/camadas-regras.js';
import { trechosTrilha } from '../nucleo/exportar-regras.js';
import { textoDistancia } from '../nucleo/geo/textos.js';
import { tipoDaGeometria } from '../nucleo/geo/feicoes.js';
import { gravarCamadas } from '../persistencia/projeto.js';
import { apagarArquivo, guardarArquivo, lerArquivo } from '../persistencia/arquivos.js';
import { abrirFonte, criarCamadaImagem, lerQuadrosPdf } from './imagem.js';
import { abrirConsulta, criarLeitor } from './consulta.js';
import { criterioDe, filtroAtivo, sanearFiltro } from '../nucleo/filtro-regras.js';
import { marcaCamada } from '../ui/marca-camada.js';
import { byId, criar, fecharPeloFundo } from '#interface/componentes/dom.js';
import { refreshSelect, sincronizarSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { iconeHtml } from '#interface/componentes/govbr-ds-mod/icone/icone.js';
import { definirFeedback } from '#interface/componentes/govbr-ds-mod/mensagem/mensagem.js';
import { perguntar } from '#interface/componentes/govbr-ds-mod/pergunta/pergunta.js';
import { bus, camadaEditavel, camadaPorId, medidor, state } from '../nucleo/aplicativo-estado.js';

/**
 * Card 1. Camadas: a lista das camadas (state.camadas) e o desenho delas no mapa.
 *  - Adicionar camada (botão da caixa de ferramentas): janela com Nome e Tipo (polígono, linha ou ponto); a camada nova vai
 *    para o topo, selecionada e em edição.
 *  - Carregar camadas: KML, KMZ, GeoJSON e GPKG (nucleo/vector/readers.js); o tipo vem das feições (ou "misto"). GeoTIFF/COG
 *    e GeoPDF viram camadas de imagem (imagem.js), guardadas com o arquivo no navegador (persistencia/arquivos.js): ficam
 *    juntas no fim da lista, acima do mapa base e abaixo das vetoriais; sobem e descem entre si; sem edição, tabela nem
 *    exportação. GeoPDF com vários quadros georreferenciados: pergunta qual; sem georreferência ISO 32000: avisa.
 *    FlatGeobuf (.fgb) vira camada de consulta (consulta.js): o arquivo fica guardado no navegador e só as feições da área
 *    visível são lidas e desenhadas, de novo a cada vez que o mapa para; apenas consulta (não se edita); a lista mostra o
 *    total do arquivo; enquadrar vai aos limites dele; a pesquisa procura no arquivo inteiro (bus 'mostrar-feicao-consulta').
 *  - Cada linha: o quadrado com a cor da camada (na imagem, o ícone de imagem) antes do nome; olho, subir, descer, enquadrar, propriedades (ícone de ferramentas: janela com nome, cor e largura do traço, padrão do traço, transparência do preenchimento
 *    e raio do ponto) e remover. Tocar na linha a seleciona (state.selecionada: a camada que o botão Editar da caixa de
 *    ferramentas edita e a que vai para a exportação). A camada em edição sai do mapa Leaflet: quem a desenha é a edição.
 *  - Filtro da camada (nucleo/filtro-regras.js; o diálogo é o da tabela de atributos, bus 'filtro-camada'): com ele ligado,
 *    só as feições que passam vão para o mapa (e para o toque), e a lista diz "N de M feições · filtrada".
 *  - A trilha do GPS aparece no topo da lista, com olho (bus 'trilha-visivel'), enquadrar e apagar (bus 'limpar-trilha').
 *  - Cada camada tem um painel Leaflet próprio (a de cima fica por cima). Tudo é guardado no navegador a cada mudança.
 *  - Ferramenta Selecionar (caixa de ferramentas), fora da edição: tocar numa feição da camada selecionada na lista a escolhe
 *    (state.feicaoAtual: Identificar feição e a linha da tabela); tocar fora dela tira a escolha. As feições das outras
 *    camadas, e todas com Selecionar desligado, não respondem ao toque (o painel delas fica com .camada-inerte). Trocar a camada selecionada
 *    tira a escolha. A feição atual fica destacada em vermelho. A camada em edição é a edição que seleciona (Terra Draw).
 * Escuta: 'filtro-camada' (id, filtro), 'mostrar-feicao-consulta' (id, feição: o resultado da pesquisa numa camada de consulta), 'selecionar-camada' (id), 'salvar-camada' (id, feições), 'criar-camada-derivada' ({ origem, sufixo, tipo, campos, feicoes }), 'criar-camada-da-feicao' (camada, feição), 'edicao', 'trilha',
 * 'campos-camada' (id, colunas criadas na tabela), 'feicao-atual', 'enquadrar-feicao' (feição: o botão Enquadrar da tabela).
 * Recebe: o mapa Leaflet, as camadas guardadas e notify(texto). Devolve: nada. Avisa 'camadas', 'selecionada' e 'feicao-atual'.
 */
const novoId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const contarFeicoes = (n) => `${n} ${n === 1 ? 'feição' : 'feições'}`;
const COR_ATUAL = '#e52207';
const ehImagem = (c) => c.tipo === 'imagem';
const FORMATO = (nome) => (/\.pdf$/i.test(nome) ? 'pdf' : /\.tiff?$/i.test(nome) ? 'tif' : null);
const ehFgb = (nome) => /\.fgb$/i.test(nome);

export function iniciarCamadas(mapa, guardadas, notify) {
    const lista = byId('camadas-lista'), contagem = byId('camadas-contagem');
    const vazio = lista.querySelector('.queue-empty-msg');
    /** Desenho Leaflet de cada camada: id → { painel, grupo, itens (camada Leaflet de cada feição, na ordem) } */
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
                v.grupo = criarCamadaImagem(fonte, { pane: v.painel, opacity: 1, aoErro: (e) => { if (!avisou) { avisou = true; notify(`"${c.nome}": ${e.message}`, 'erro'); } } });
                if (vistas.get(c.id) === v) { desenhar(c); mostrarLista(); }
                return fonte;
            }).catch(e => { v.erro = e.message; notify(`"${c.nome}": ${e.message}`, 'erro'); mostrarLista(); });
        }
        if (!v.grupo) return;
        const e = estiloDe(c);
        v.grupo.setOpacity((100 - e.transparencia) / 100);
        if (v.fonte.formato === 'pdf' && v.fonte.recorte !== (c.imagem.recorte || 'folha')) {
            v.fonte.recorte = c.imagem.recorte || 'folha';
            v.grupo.options.bounds = v.fonte.limites();
            v.grupo.redraw();
        }
        if (c.visivel && !mapa.hasLayer(v.grupo)) v.grupo.addTo(mapa);
        if (!c.visivel && mapa.hasLayer(v.grupo)) mapa.removeLayer(v.grupo);
    }

    /** (Re)desenha uma camada no painel dela; a camada em edição e a oculta ficam fora do mapa */
    function desenhar(c) {
        let v = vistas.get(c.id);
        if (ehImagem(c)) {
            if (!v) {
                const painel = 'camada-' + c.id;
                if (!mapa.getPane(painel)) mapa.createPane(painel);
                v = { painel };
                vistas.set(c.id, v);
            }
            desenharImagem(c, v);
            return;
        }
        if (!v) {
            const painel = 'camada-' + c.id;
            if (!mapa.getPane(painel)) mapa.createPane(painel);
            v = { painel, grupo: L.featureGroup() };
            vistas.set(c.id, v);
        }
        v.grupo.clearLayers();
        v.itens = [];   // camada Leaflet de cada feição, pela posição na camada (a que o filtro tira fica vazia)
        const estilo = { ...opcoesLeaflet(c), pane: v.painel };
        const passa = criterioDe(c), posicoes = [];
        const visiveis = c.feicoes.filter((f, i) => passa(f) && posicoes.push(i));
        let k = 0;
        L.geoJSON({ type: 'FeatureCollection', features: visiveis }, {
            style: () => estilo,
            pointToLayer: (f, ll) => L.circleMarker(ll, { ...estilo, dashArray: null, fillOpacity: 0.85 }),
            onEachFeature: (f, camada) => {
                const i = posicoes[k++];
                v.itens[i] = camada;
                camada.on('click', () => escolher(c, i));
            },
        }).addTo(v.grupo);
        destacarAtual();
        interatividade();
        const noMapa = c.visivel && state.editando !== c.id;
        if (noMapa && !mapa.hasLayer(v.grupo)) v.grupo.addTo(mapa);
        if (!noMapa && mapa.hasLayer(v.grupo)) mapa.removeLayer(v.grupo);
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
    mapa.on('moveend', () => {
        clearTimeout(espera);
        espera = setTimeout(() => state.camadas.forEach(c => { const v = c.consulta && vistas.get(c.id); if (v && v.leitor) v.leitor.atualizar(); }), 100);
    });

    /** Feição tocada no mapa com a ferramenta Selecionar: vira a atual, se é da camada selecionada na lista */
    let tocouFeicao = false;
    function escolher(c, i) {
        if (state.ferramenta !== 'selecionar' || c.id !== state.selecionada) return;
        tocouFeicao = true;
        state.feicaoAtual = { camada: c.id, chave: i };
        bus.emit('feicao-atual', state.feicaoAtual);
    }
    /** Toque no mapa fora das feições, com Selecionar e fora da edição: tira a escolha */
    mapa.on('click', () => {
        const tocou = tocouFeicao;
        tocouFeicao = false;
        const a = state.feicaoAtual;
        if (tocou || state.ferramenta !== 'selecionar' || !a || a.camada === state.editando) return;
        state.feicaoAtual = null;
        bus.emit('feicao-atual', null);
    });
    /** Só a camada selecionada responde ao toque, e só com Selecionar */
    function interatividade() {
        state.camadas.forEach(c => {
            const v = vistas.get(c.id);
            if (v && v.grupo) mapa.getPane(v.painel).classList.toggle('camada-inerte', !(state.ferramenta === 'selecionar' && c.id === state.selecionada));
        });
    }

    /** Destaca a feição atual (fora da edição) e devolve as outras ao estilo da camada */
    let destacada = null;
    function destacarAtual() {
        if (destacada) { const { camada, item } = destacada; item.setStyle(camada); destacada = null; }
        const a = state.feicaoAtual, c = a && camadaPorId(a.camada), v = c && vistas.get(c.id);
        const item = v && a.camada !== state.editando && v.itens[a.chave];
        if (!item) return;
        const o = opcoesLeaflet(c);
        destacada = { item, camada: item instanceof L.CircleMarker ? { ...o, dashArray: null, fillOpacity: 0.85 } : o };
        item.setStyle({ color: COR_ATUAL, fillColor: COR_ATUAL, weight: o.weight + 2 });
        item.bringToFront();
    }

    /** z-index dos painéis pela posição na lista (o primeiro, por cima), abaixo da trilha (590) e do desenho (600+); as imagens,
     * entre o mapa base (200) e as camadas vetoriais (410+) */
    function ordenar() {
        const n = state.camadas.length;
        state.camadas.forEach((c, i) => { mapa.getPane(vistas.get(c.id).painel).style.zIndex = String((ehImagem(c) ? 300 : 410) + n - i); });
    }

    function enquadrarImagem(c) {
        const v = vistas.get(c.id);
        if (v && v.fonte) mapa.fitBounds(v.fonte.limites(), { padding: [24, 24] });
        else if (v && v.abrindo) v.abrindo.then(f => { if (f) mapa.fitBounds(f.limites(), { padding: [24, 24] }); });
    }

    function enquadrarConsulta(c) {
        const l = c.consulta.limites;
        if (l) mapa.fitBounds([[l[1], l[0]], [l[3], l[2]]], { padding: [24, 24], maxZoom: 18 });
        else notify('O arquivo da camada não diz os limites dela.', 'aviso');
    }

    function enquadrar(feicoes) {
        const b = L.geoJSON({ type: 'FeatureCollection', features: feicoes }).getBounds();
        if (b.isValid()) mapa.fitBounds(b, { padding: [24, 24], maxZoom: 18 });
        else notify('A camada está vazia.', 'aviso');
    }

    function selecionar(id) {
        if (state.selecionada === id) return;
        state.selecionada = id;
        if (state.feicaoAtual && state.feicaoAtual.camada !== id) { state.feicaoAtual = null; bus.emit('feicao-atual', null); }
        mostrarLista();
        interatividade();
        bus.emit('selecionada', id);
    }

    async function remover(c) {
        const n = c.feicoes.length;
        const r = await perguntar({
            titulo: 'Remover camada', texto: ehImagem(c) ? `Remover a imagem "${c.nome}" deste navegador? Para ver de novo, carregue o arquivo outra vez.`
                : c.consulta ? `Remover a camada "${c.nome}" deste navegador? Para ver de novo, carregue o arquivo outra vez.`
                : `Remover a camada "${c.nome}"${n ? ` e ${n === 1 ? 'a feição' : `as ${n} feições`} dela` : ''}? Não dá para desfazer. Exporte antes, se precisar.`,
            botoes: [{ valor: 'nao', rotulo: 'Cancelar' }, { valor: 'sim', rotulo: 'Remover', primario: true }],
        });
        if (r !== 'sim') return;
        if (state.editando === c.id) bus.emit('encerrar-edicao');
        const v = vistas.get(c.id);
        if (v) { if (v.grupo) mapa.removeLayer(v.grupo); vistas.delete(c.id); }
        if (ehImagem(c)) apagarArquivo(c.imagem.arquivo).catch(() => {});
        if (c.consulta) apagarArquivo(c.consulta.arquivo).catch(() => {});
        state.camadas.splice(state.camadas.indexOf(c), 1);
        if (state.selecionada === c.id) { state.selecionada = null; bus.emit('selecionada', null); }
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

    function botao(icone, titulo, fn, classe = 'queue-item-move') {
        const b = criar('button', classe);
        b.type = 'button';
        b.innerHTML = iconeHtml(icone);
        b.title = titulo;
        b.setAttribute('aria-label', titulo);
        b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
        return b;
    }

    /** Linha da lista: marca, nome e detalhe à esquerda, comandos à direita; tocar seleciona */
    function linhaBase(id, titulo, detalhe, comandos, oculta, cor) {
        const item = criar('div', 'br-item queue-item camada-item');
        item.dataset.camada = id;
        item.tabIndex = 0;
        item.setAttribute('role', 'button');
        item.setAttribute('aria-pressed', String(state.selecionada === id));
        item.classList.toggle('active', state.selecionada === id);
        item.classList.toggle('camada-oculta', !!oculta);
        const nome = criar('div', 'queue-item-name queue-item-linhas');
        const t = criar('span');
        t.append(marcaCamada(cor), titulo);
        t.title = titulo;
        const d = criar('span', 'queue-item-detalhe', detalhe);
        nome.append(t, d);
        const acoes = criar('div', 'queue-item-actions queue-item-comandos');
        acoes.append(...comandos);
        item.append(nome, acoes);
        item.addEventListener('click', () => selecionar(id));
        item.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === item) { e.preventDefault(); selecionar(id); } });
        return { item, detalhe: d };
    }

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
        const ed = botao('tools', 'Propriedades', () => abrirPropriedades(c), 'queue-item-move queue-item-edit');
        const olho = botao(c.visivel ? 'eye' : 'eye-slash', c.visivel ? 'Ocultar' : 'Mostrar', () => { c.visivel = !c.visivel; mudou(); });
        olho.disabled = editando;
        const comandos = [
            olho,
            botao('chevron-up', 'Subir', () => mover(c, -1)),
            botao('chevron-down', 'Descer', () => mover(c, 1)),
            botao('expand', 'Enquadrar', () => (ehImagem(c) ? enquadrarImagem(c) : c.consulta ? enquadrarConsulta(c) : enquadrar(editando ? state.rascunho : c.feicoes))),
            ed,
            botao('trash-can', 'Remover', () => remover(c), 'queue-item-remove'),
        ];
        comandos[1].disabled = !podeMover(c, -1);
        comandos[2].disabled = !podeMover(c, 1);
        const erro = c.consulta && vistas.get(c.id) && vistas.get(c.id).erro;
        const detalhe = ehImagem(c) ? detalheImagem(c) : erro ? `${ROTULO_TIPO[c.tipo]} · erro: ${erro}`
            : detalheCamada(c, c.consulta ? c.consulta.total : editando ? state.rascunho.length : c.feicoes.length, editando);
        const { item } = linhaBase(c.id, c.nome, detalhe, comandos, !c.visivel, ehImagem(c) ? null : estiloDe(c).cor);
        item.classList.toggle('camada-imagem', ehImagem(c));
        item.classList.toggle('camada-em-edicao', editando);
        return item;
    }

    function textoTrilha() {
        const m = trechosTrilha(state.trilha).reduce((s, t) => s + medidor().comprimento(t.map(p => [p.lat, p.lon])), 0);
        return `Linha · ${state.trilha.length} pontos · ${textoDistancia(m, state.preferencias.comprimento, state.preferencias.casas.comprimento)}${state.gravandoTrilha ? ' · gravando' : ''}`;
    }

    function linhaTrilha() {
        const { item, detalhe } = linhaBase('trilha', 'Trilha do GPS', textoTrilha(), [
            botao(state.trilhaVisivel ? 'eye' : 'eye-slash', state.trilhaVisivel ? 'Ocultar' : 'Mostrar', () => {
                state.trilhaVisivel = !state.trilhaVisivel;
                bus.emit('trilha-visivel', state.trilhaVisivel);
                mostrarLista();
            }),
            botao('expand', 'Enquadrar', () => {
                const b = L.latLngBounds(state.trilha.map(p => [p.lat, p.lon]));
                if (b.isValid()) mapa.fitBounds(b, { padding: [24, 24], maxZoom: 18 });
            }),
            botao('trash-can', 'Apagar', async () => {
                const r = await perguntar({
                    titulo: 'Apagar trilha', texto: 'Apagar a trilha do GPS guardada neste navegador? Não dá para desfazer. Exporte antes, se precisar.',
                    botoes: [{ valor: 'nao', rotulo: 'Cancelar' }, { valor: 'sim', rotulo: 'Apagar', primario: true }],
                });
                if (r === 'sim') bus.emit('limpar-trilha');
            }, 'queue-item-remove'),
        ], !state.trilhaVisivel, COR_TRILHA);
        item.classList.add('camada-trilha');
        detalheTrilha = detalhe;
        return item;
    }

    const temTrilha = () => state.trilha.length > 0 || state.gravandoTrilha;

    function mostrarLista() {
        const linhas = state.camadas.map(linha);
        detalheTrilha = null;
        if (temTrilha()) linhas.unshift(linhaTrilha());
        contagem.textContent = `Camadas (${state.camadas.length + (temTrilha() ? 1 : 0)})`;
        lista.replaceChildren(...(linhas.length ? linhas : [vazio]));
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
        if (ehImagem(camada)) {   // a imagem nova vai para o topo das imagens (abaixo das vetoriais)
            const i = state.camadas.findIndex(ehImagem);
            state.camadas.splice(i < 0 ? state.camadas.length : i, 0, camada);
        } else state.camadas.unshift(camada);
        // com uma camada em edição, a camada nova (centroide, buffer, cópia, da seleção...) entra sem tirar a seleção dela:
        // senão a camada em edição ficaria inerte (edicao/edicao-camada.js)
        const selecionar = editar || !state.editando;
        if (selecionar) state.selecionada = camada.id;
        mudou();
        if (selecionar) bus.emit('selecionada', camada.id);
        if (editar) bus.emit('pedir-edicao', camada.id);
    }

    // --- janela Adicionar camada (botão da caixa de ferramentas)
    const dlgNova = byId('camada-nova-dialog'), nomeNovo = byId('camada-nova-nome');
    const tipoNovo = () => dlgNova.querySelector('input[name="camada-nova-tipo"]:checked').value;   // Tipo: radio (Polígono, Linha, Ponto)
    [dlgNova, byId('camada-dialog')].forEach(d => {
        d.querySelectorAll('[data-fechar]').forEach(b => b.addEventListener('click', () => d.close()));
        fecharPeloFundo(d);
    });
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

    // --- janela Propriedades da camada (botão de ferramentas da lista)
    const dlg = byId('camada-dialog'), campo = (n) => byId('camada-' + n);
    let editada = null;
    const lerCampos = () => ({ cor: campo('cor').value, espessura: campo('espessura').value, traco: campo('traco').value, transparencia: campo('transparencia').value, raio: campo('raio').value });
    /** Blocos só das camadas vetoriais (estilo do traço, coluna dos rótulos e prévia); a de imagem só tem nome e transparência */
    const BLOCOS_VETOR = ['cor-bloco', 'traco-grupo', 'rotulo-bloco', 'previa'];

    /** Prévia do estilo, à esquerda do Nome: o polígono, a linha e/ou o ponto, conforme o tipo da camada, lado a lado (cada um
     * numa casa de 64 × 48; o quadro se alarga na camada mista) */
    function previa() {
        if (ehImagem(editada)) return;
        const o = opcoesLeaflet({ ...lerCampos() }), t = editada.tipo, partes = [];
        const traco = `stroke="${o.color}" stroke-width="${o.weight}" stroke-linecap="${o.lineCap}"${o.dashArray ? ` stroke-dasharray="${o.dashArray}"` : ''}`;
        const x = () => 4 + partes.length * 64;
        if (t === 'poligono' || t === 'misto') partes.push(`<rect x="${x() + 6}" y="8" width="52" height="32" fill="${o.color}" fill-opacity="${o.fillOpacity}" ${traco}/>`);
        if (t === 'linha' || t === 'misto') { const a = x(); partes.push(`<path d="M${a + 6} 38 L${a + 24} 12 L${a + 40} 30 L${a + 58} 10" fill="none" ${traco}/>`); }
        if (t === 'ponto' || t === 'misto') partes.push(`<circle cx="${x() + 32}" cy="24" r="${o.radius}" fill="${o.color}" fill-opacity="0.85" stroke="${o.color}" stroke-width="${o.weight}"/>`);
        const svg = campo('previa');
        svg.setAttribute('viewBox', `0 0 ${8 + partes.length * 64} 48`);
        svg.innerHTML = partes.join('');
    }

    /** Opções do Rótulo: as colunas da camada (Nome, Observação e as do arquivo ou criadas na tabela), marcada a dos rótulos */
    function opcoesRotulo(c) {
        const sel = campo('rotulo');
        sel.replaceChildren(...colunasDe(c).map(x => new Option(x.rotulo, x.nome)));
        sel.value = colunaRotulo(c);
        refreshSelect(sel);
        sincronizarSelect(sel);
        // com Nome = Número da linha ou Sem rótulo (Configurações > Rótulos), a coluna não vale: o campo fica inativo
        const semColuna = state.preferencias.rotuloNome !== 'camada', bloco = byId('camada-rotulo-bloco');
        bloco.querySelectorAll('.br-select input, .br-select button').forEach(e => { e.disabled = semColuna; });
        bloco.title = semColuna ? 'Inativo: Configurações > Rótulos > Nome não usa a coluna da camada' : '';
    }

    function abrirPropriedades(c) {
        editada = c;
        const e = estiloDe(c), img = ehImagem(c);
        campo('nome').value = c.nome;
        ['cor', 'espessura', 'traco', 'transparencia', 'raio'].forEach(k => { campo(k).value = String(e[k]); });
        BLOCOS_VETOR.forEach(b => { campo(b).toggleAttribute('hidden', img); });   // atributo: a prévia é um <svg>, que não tem a propriedade hidden
        if (!img) {
            sincronizarSelect(campo('traco'));
            campo('traco-bloco').hidden = c.tipo === 'ponto';
            campo('raio-bloco').hidden = !['ponto', 'misto'].includes(c.tipo);
            opcoesRotulo(c);
        }
        campo('transparencia-bloco').hidden = !img && !['poligono', 'misto'].includes(c.tipo);
        campo('recorte-bloco').hidden = !img || c.imagem.formato !== 'pdf';
        if (img) { campo('recorte').value = c.imagem.recorte || 'folha'; sincronizarSelect(campo('recorte')); }
        campo('erro').hidden = true;
        previa();
        dlg.showModal();
        campo('nome').focus();
    }
    ['cor', 'espessura', 'traco', 'transparencia', 'raio'].forEach(k => campo(k).addEventListener(k === 'traco' ? 'change' : 'input', () => { if (editada) previa(); }));
    campo('salvar').addEventListener('click', () => {
        const nome = campo('nome').value.trim();
        if (!nome) { definirFeedback(campo('erro'), 'Dê um nome à camada.'); return; }
        if (nome !== editada.nome && state.camadas.some(x => x !== editada && x.nome === nome)) { definirFeedback(campo('erro'), 'Já existe uma camada com esse nome.'); return; }
        if (ehImagem(editada)) {
            Object.assign(editada, { nome, transparencia: estiloDe(lerCampos()).transparencia });
            if (editada.imagem.formato === 'pdf') editada.imagem = { ...editada.imagem, recorte: campo('recorte').value === 'mapa' ? 'mapa' : 'folha' };
        } else Object.assign(editada, { nome, rotulo: campo('rotulo').value }, estiloDe(lerCampos()));
        dlg.close();
        mudou();
    });
    dlg.addEventListener('close', () => { editada = null; });
    campo('nome').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); campo('salvar').click(); } });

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
                const { feicoes, campos } = camadaDaLeitura(features);
                if (!feicoes.length) { notify(`${arq.name}: nenhuma feição.`, 'erro'); continue; }
                novas.push({ id: novoId(), nome: nomeUnico(arq.name.replace(/\.[^.]+$/, ''), [...state.camadas, ...novas]), tipo: tipoDasFeicoes(feicoes), origem: 'arquivo', visivel: true, cor: '', campos, feicoes });
            } catch (err) { notify(`${arq.name}: ${err.message}`, 'erro'); }
        }
        if (!novas.length) return;
        novas.forEach(c => { c.cor = proximaCor(); state.camadas.unshift(c); });
        state.selecionada = novas[novas.length - 1].id;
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
            const painel = 'camada-' + c.id;
            if (!mapa.getPane(painel)) mapa.createPane(painel);
            vistas.set(c.id, { painel, arquivo: arq });
            adicionar(c, false);
            enquadrarImagem(c);
        } catch (err) { notify(`${arq.name}: ${err.message}`, 'erro'); }
    }

    // --- avisos das outras seções
    bus.on('salvar-camada', (id, feicoes) => {
        const c = camadaPorId(id);
        if (!c) return;
        c.feicoes = feicoes;
        mudou();
    });
    bus.on('edicao', () => { state.camadas.forEach(desenhar); mostrarLista(); });
    bus.on('pendente', () => { if (state.editando) mostrarLista(); });   // "mudanças não salvas" na linha da camada em edição
    /** Pedido de seleção vindo de fora da lista (main.js, ao abrir: a primeira camada) */
    bus.on('selecionar-camada', (id) => { if (camadaPorId(id)) selecionar(id); });
    bus.on('feicao-atual', destacarAtual);
    bus.on('ferramenta', interatividade);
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
        mudou();
    });
    bus.on('enquadrar-feicao', (f) => {
        const b = L.geoJSON(f).getBounds();
        if (b.isValid()) mapa.fitBounds(b, { padding: [48, 48], maxZoom: 18 });
    });
    bus.on('trilha', () => {
        if (temTrilha() !== !!detalheTrilha) mostrarLista();
        else if (detalheTrilha) detalheTrilha.textContent = textoTrilha();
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
    /** Feição feita por outra seção (ex.: a rota, rota/): vai para a camada com esse nome e tipo, criada na primeira vez */
    bus.on('criar-camada', ({ nome, tipo, campos = [], feicao }) => {
        const c = state.camadas.find(x => x.nome === nome && x.tipo === tipo && x.id !== state.editando);
        if (c) {
            c.feicoes = [...c.feicoes, feicao];
            c.campos = [...(c.campos || []), ...campos.filter(k => !(c.campos || []).some(x => x.nome === k.nome))];
            c.visivel = true;
            mudou();
        } else adicionar({ id: novoId(), nome, tipo, origem: 'criada', visivel: true, cor: proximaCor(), campos: [...campos], feicoes: [feicao] }, false);
        notify(`${feicao.properties.nome || 'Feição'} adicionada à camada "${nome}".`, 'sucesso');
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
        const { id, nome, origem, consulta, feicoes, ...resto } = c;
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

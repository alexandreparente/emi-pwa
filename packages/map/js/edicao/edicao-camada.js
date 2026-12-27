import { dividirFeicao } from '../nucleo/edicao/dividir.js';
import { separarParte } from '../nucleo/edicao/separar.js';
import { unirLinhas, unirPoligonos } from '../nucleo/edicao/unir.js';
import { separarSobrepostas } from '../nucleo/edicao/sobrepostas.js';
import { criarHistorico } from '../nucleo/edicao/historico.js';
import { criterioDe } from '../nucleo/filtro-regras.js';
import { arredondarGeometria } from '../nucleo/edicao/arredondar.js';
import { validarPoligono } from '../nucleo/edicao/validar.js';
import { aceita, opcoesDoEstilo, propriedadesDe } from '../nucleo/camadas-regras.js';
import { ehMultipla, medir, partesDe, tipoDaGeometria } from '../nucleo/geo/feicoes.js';
import { textoArea, textoDistancia } from '../nucleo/geo/textos.js';
import { byId } from '#interface/componentes/dom.js';
import { perguntar } from '#interface/componentes/govbr-ds-mod/pergunta/pergunta.js';
import { criarDesenho } from './desenho-ol.js';
import { NAVEGACAO, bus, camadaEditavel, camadaPorId, camadaVetorial, definirFerramenta, medidor, state } from '../nucleo/aplicativo-estado.js';

/**
 * Edição de uma camada: o botão Editar da caixa de ferramentas (ou bus 'pedir-edicao') põe as feições da camada selecionada na lista no desenho
 * (edicao/desenho-ol.js, com as interações do OpenLayers) e liga a caixa de ferramentas; sem camada em edição o desenho fica
 * vazio e as ferramentas de edição ficam inativas (começar a edição mostra a barra de Edição, ui/ferramentas.js). Ferramentas: selecionar e editar vértices (mover; inserir pelo ponto do meio), desenhar
 * polígono, linha ou ponto (só o tipo da camada), dividir (nucleo/edicao/dividir.js; linha tracejada), ativo com um
 * polígono ou uma linha selecionados, simples ou múltiplos (só as partes atravessadas se dividem; a original fica com o
 * maior pedaço de cada uma e com as partes intactas, e os outros pedaços viram feições com os atributos copiados), unir (unir.js), ativo
 * com um polígono ou uma linha selecionados (vizinhos viram uma feição simples; separados, um multipolígono ou uma
 * multilinha), separar (separar.js), ativo com uma feição múltipla selecionada (a parte tocada vira uma feição com os
 * mesmos atributos; a original fica com as outras, simples se sobrou uma), separar sobrepostas (sobrepostas.js), ativo com um
 * polígono selecionado (ele e o tocado viram a parte só de cada um e a comum, sem atributos), excluir vértice (com um polígono ou uma linha selecionados: os vértices aparecem marcados e
 * cada toque apaga o mais perto; recusa se faltarem vértices ou se o polígono ficar inválido, JSTS), excluir, desfazer e
 * refazer (historico.js), Colar feição (a geometria copiada pelo menu de contexto, state.feicaoCopiada, entra como feição nova,
 * sem atributos, e fica selecionada; inativo sem cópia; recusado, com aviso, se a camada não aceita o tipo) e Salvar, que devolve as feições à camada (bus 'salvar-camada'). Terminar a edição com mudanças
 * não salvas pergunta se deve salvar. As feições do desenho ficam em state.rascunho (bus 'rascunho').
 * Com o filtro da camada ligado (nucleo/filtro-regras.js), só as feições que passam nele vão para o desenho; as outras ficam
 * guardadas e voltam à camada, no lugar, ao salvar. A feição nova ou mudada que não passa fica no desenho até salvar; ao
 * salvar, sai dele (o app avisa).
 * Ao traçar polígono ou linha, cada vértice aparece como um círculo com borda; no polígono, o
 * vértice que faria as bordas se cruzarem é recusado, com um aviso; o arrastado que as cruza volta para onde estava ao soltar. Salvar valida os polígonos novos ou mudados (nucleo/edicao/validar.js, JSTS): com algum inválido, marca o
 * ponto do erro no mapa e pergunta: Voltar a editar ou Salvar assim mesmo.
 * Feições múltiplas (MultiPolygon, MultiLineString, MultiPoint): como as simples; o multipolígono e a multilinha selecionados
 * mostram os vértices de todas as partes, que se movem e se inserem (cada mudança é um passo de desfazer). Ao sair da seleção,
 * aviso se o JSTS achar o multipolígono inválido; o Salvar confere de novo.
 * Escuta: 'pedir-edicao' (id), 'encerrar-edicao' (sem perguntar), 'ferramenta', 'criar-feicao' (feição GeoJSON),
 * 'atributos' (id, { coluna: valor }), 'excluir-feicao' (id), 'salvar-edicao' (Salvar da
 * tabela; com uma função, a chama depois de salvar), 'feicao-atual' (a tabela escolheu uma feição: seleciona no desenho). Avisa 'pendente' (há mudança não salva,
 * também em state.pendente) e 'feicao-atual' ({ camada, chave: id do desenho }, ao selecionar no mapa).
 * Recebe: o mapa (mapa/mapa-ol.js) e notify(texto, tipo) (tipo 'dica': orientação ao escolher a ferramenta, que pode estar desligada). Devolve: nada. Avisa 'edicao' (id ou null).
 */
/** Tipo GeoJSON → tipo da feição ('poligono', 'linha', 'ponto'), simples ou múltipla */
const tipoDe = (f) => f && tipoDaGeometria(f.geometry.type);
/** Ferramenta → tipos de camada em que ela vale (as outras valem em todas) */
/** Ferramentas que só aparecem com uma camada em edição (as de desenho também, só a do tipo da camada) */
/** Botões de desenho, um por tipo de camada */
const DESENHO = ['poligono', 'linha', 'ponto'];
const SO_EM = { poligono: ['poligono', 'misto'], linha: ['linha', 'misto'], ponto: ['ponto', 'misto'], dividir: ['poligono', 'linha', 'misto'], unir: ['poligono', 'linha', 'misto'], sobrepostas: ['poligono', 'misto'], vertice: ['poligono', 'linha', 'misto'] };
/** Geometrias com vértices que se excluem e editam */
const COM_VERTICES = ['Polygon', 'LineString', 'MultiPolygon', 'MultiLineString'];

/** Feição do desenho → feição da camada (a geometria e os atributos, sem o id do desenho) */
const paraCamada = (f) => ({ type: 'Feature', geometry: f.geometry, properties: propriedadesDe(f) });

export function iniciarEdicao(mapa, notify) {
    let ultimoAviso = 0;
    const desenho = criarDesenho(mapa, {
        aoTracar(geometry) { adicionar([{ geometry, properties: {} }]); registrar(); },
        aoCortar: cortar, aoTocar: tocar, aoEditar: () => registrar(),
        aoRecusar() {
            if (Date.now() - ultimoAviso < 2500) return;
            ultimoAviso = Date.now();
            notify('Vértice recusado: as bordas do polígono se cruzariam.', 'erro');
        },
        estiloInerte: () => opcoesDoEstilo(camada() || {}),
    });
    // Configurações > Desenho: a aderência e as cores valem na hora, também no meio de um traçado
    bus.on('preferencias', desenho.redesenhar);
    // pontos dos erros de geometria achados ao salvar (somem na próxima mudança)
    let marcasErro = [];
    const limparErros = () => { marcasErro.forEach(mapa.tirarMarca); marcasErro = []; };

    let selecionado = null;      // id da feição selecionada no desenho
    let aoSelecionar = '';       // a geometria dela ao ser selecionada (JSON)
    // camada em edição inerte: outra camada está selecionada na lista. A edição continua (desenho, mudanças não salvas e
    // histórico), mas o desenho não responde, fica no estilo da camada e as ferramentas refletem a camada
    // selecionada; voltarA: a feição que estava selecionada, que volta selecionada com a camada
    let inerte = false, voltarA = null;
    let alvo = null;             // feição escolhida antes de Dividir, Mesclar, Separar, Separar sobrepostas ou Excluir vértice
    let historico = criarHistorico([]);
    let salvo = '[]';            // feições da camada como estão guardadas (JSON), para saber se há mudança não salva
    // feições que o filtro da camada tira do desenho: { f (feição da camada), i (posição na camada) }; voltam no lugar ao salvar
    let ocultas = [];
    let ultimoId = 0;
    // id no desenho → posição na camada salva: ao terminar a edição, a feição escolhida continua escolhida
    let posicoes = new Map();

    // --- as feições do desenho: as do mapa (desenho.feicoes, na ordem da camada) vistas como GeoJSON
    const lidas = new WeakMap();   // feição do mapa → { g, revisao, geometry }, para não converter a cada consulta o que não mudou
    function paraGeoJson(f) {
        const g = f.getGeometry(), revisao = g.getRevision();
        let l = lidas.get(f);
        if (!l || l.g !== g || l.revisao !== revisao) lidas.set(f, l = { g, revisao, geometry: mapa.escrever(g) });
        return { type: 'Feature', id: f.getId(), geometry: l.geometry, properties: f.get('atributos') };
    }
    const feicoes = () => desenho.feicoes.getArray().map(paraGeoJson);
    const doMapa = (id) => desenho.feicoes.getArray().find(f => f.getId() === id) || null;
    const feicao = (id) => { const f = doMapa(id); return f && paraGeoJson(f); };
    const lugarDe = (id) => desenho.feicoes.getArray().indexOf(doMapa(id));
    const textoAtual = () => JSON.stringify(feicoes().map(paraCamada));
    const alterada = () => !!state.editando && textoAtual() !== salvo;
    const camada = () => camadaPorId(state.editando);

    /** Põe feições no desenho, a partir da posição `lugar` (senão, no fim); devolve os ids, na ordem da lista */
    function adicionar(lista, lugar = desenho.feicoes.getLength()) {
        return lista.map((f, i) => {
            const nova = mapa.ler(f.geometry, { atributos: f.properties });
            nova.setId(f.id || 'd' + (++ultimoId));
            desenho.feicoes.insertAt(lugar + i, nova);
            return nova.getId();
        });
    }
    const removerDoDesenho = (ids) => ids.forEach(id => desenho.feicoes.remove(doMapa(id)));

    const novaFeicao = (geometry, properties = {}) => ({ type: 'Feature', geometry: arredondarGeometria(geometry), properties: { nome: '', observacao: '', ...properties } });

    /** Escolhe a feição de Dividir, Mesclar...: ela em destaque e as demais em cinza (null: todas voltam ao normal) */
    function escolherAlvo(id) {
        alvo = id ? feicao(id) : null;
        desenho.destacar(id ? doMapa(id) : null);
    }

    // --- caixa de ferramentas
    const botoesFerramenta = [...document.querySelectorAll('.caixa-ferramentas [data-ferramenta]')].filter(b => !NAVEGACAO.includes(b.dataset.ferramenta));   // Selecionar vale fora da edição (ui/ferramentas.js)
    const bEditar = byId('ferr-editar');
    const bColar = byId('ferr-colar');
    // inerte e voltarA: ver atualizarInercia (abaixo)
    function atualizarInercia() {
        const agora = !!state.editando && state.selecionada !== state.editando;
        if (agora === inerte) { if (inerte) desenho.redesenhar(); return; }   // já inerte: o estilo da camada pode ter mudado
        if (agora) {
            voltarA = selecionado;
            desselecionar();
            anunciar(null);
            if (!NAVEGACAO.includes(state.ferramenta)) definirFerramenta('selecionar');
            inerte = true;
            desenho.usar('pan');
            desenho.inerte(true);
        } else {
            inerte = false;
            desenho.inerte(false);
            desenho.usar(state.ferramenta);
            const f = voltarA && feicao(voltarA);
            voltarA = null;
            if (f) selecionar(f.id);
        }
    }
    const bExcluir = byId('ferr-excluir'), bDesfazer = byId('ferr-desfazer'), bRefazer = byId('ferr-refazer'), bSalvar = byId('ferr-salvar');
    function botoes() {
        const c = inerte ? null : camada();   // inerte: os botões refletem a camada selecionada, fora da edição
        const consulta = !c && !!(camadaVetorial(state.selecionada) || {}).consulta;   // camada de consulta: o Editar fica inativo e a dica diz por quê
        bEditar.disabled = !c && !camadaEditavel(state.selecionada);
        bEditar.classList.toggle('ativa', !!c);
        bEditar.setAttribute('aria-pressed', String(!!c));
        bEditar.title = consulta ? 'Apenas consulta' : 'Editar camada';
        bEditar.toggleAttribute('data-dica-sempre', consulta);
        botoesFerramenta.forEach(b => { b.disabled = !c || (SO_EM[b.dataset.ferramenta] && !SO_EM[b.dataset.ferramenta].includes(c.tipo)); });
        // desenho: só o botão do tipo da camada em edição (na camada mista, os três); fora da edição, nenhum
        const tipo = (c || camadaVetorial(state.selecionada) || {}).tipo || 'poligono';
        DESENHO.forEach(t => { byId('ferr-' + t).hidden = tipo !== 'misto' && tipo !== t; });
        // Dividir e Unir: com um polígono ou uma linha (simples ou múltiplos) selecionados; Separar: com uma feição múltipla
        // (ou enquanto a ferramenta está em uso)
        const sel = selecionado && feicao(selecionado);
        const poliLinha = sel && ['poligono', 'linha'].includes(tipoDe(sel)), multipla = sel && ehMultipla(sel.geometry);
        [['dividir', poliLinha], ['unir', poliLinha], ['separar', multipla], ['sobrepostas', sel && tipoDe(sel) === 'poligono']].forEach(([n, ok]) => { const b = byId('ferr-' + n); if (!b.disabled && !ok && state.ferramenta !== n) b.disabled = true; });
        // Excluir vértice: só com um polígono ou uma linha selecionados (ou enquanto a ferramenta está em uso)
        const comVertices = selecionado && feicao(selecionado) && COM_VERTICES.includes(feicao(selecionado).geometry.type);
        const bVertice = byId('ferr-vertice');
        if (!bVertice.disabled && !comVertices && state.ferramenta !== 'vertice') bVertice.disabled = true;
        bExcluir.disabled = !c || !selecionado;
        bColar.disabled = !c || !state.feicaoCopiada;
        bDesfazer.disabled = !c || !historico.podeDesfazer();
        bRefazer.disabled = !c || !historico.podeRefazer();
        const pendente = alterada();
        bSalvar.disabled = !c || !pendente;   // inerte: a camada selecionada não tem o que salvar (a mudança da em edição segue pendente)
        bSalvar.classList.toggle('pendente', !bSalvar.disabled);
        if (state.pendente !== pendente) { state.pendente = pendente; bus.emit('pendente', pendente); }
    }

    /** Feição atual (tabela e mapa): a selecionada no desenho */
    function anunciar(id) {
        const atual = id ? { camada: state.editando, chave: id } : null;
        const antes = state.feicaoAtual;
        if (!id && !(antes && antes.camada === state.editando)) return;
        if (antes && atual && antes.camada === atual.camada && antes.chave === atual.chave) return;
        state.feicaoAtual = atual;
        bus.emit('feicao-atual', atual);
    }

    /** Depois de cada mudança terminada: rascunho, histórico e botões */
    function registrar() {
        limparErros();
        const lista = feicoes();
        state.rascunho = lista;
        historico.registrar(lista);
        bus.emit('rascunho', lista);
        botoes();
    }

    /** Tira a seleção; avisa se o multipolígono que sai dela ficou inválido */
    function desselecionar() {
        const f = selecionado && feicao(selecionado);
        selecionado = null;
        desenho.selecionar(null);
        const erro = f && f.geometry.type === 'MultiPolygon' && JSON.stringify(f.geometry) !== aoSelecionar && validarPoligono(f.geometry);
        if (erro) notify(`O multipolígono ficou inválido (${erro.motivo}): corrija os vértices antes de salvar.`, 'erro');
    }

    function selecionar(id) {
        if (state.ferramenta !== 'selecionar') definirFerramenta('selecionar');
        if (selecionado && selecionado !== id) desselecionar();
        if (selecionado !== id) aoSelecionar = JSON.stringify(feicao(id).geometry);
        selecionado = id;
        desenho.selecionar(doMapa(id));
        botoes();
        anunciar(id);
    }

    function restaurar(lista) {
        if (!lista) return;
        desselecionar();
        desenho.feicoes.clear();
        adicionar(lista);
        if (alvo) definirFerramenta('selecionar');   // a escolhida pode não existir mais
        state.rascunho = feicoes();
        bus.emit('rascunho', state.rascunho);
        botoes();
    }

    // --- entrar e sair da edição
    function comecar(id) {
        const c = camadaEditavel(id);
        if (!c) return;
        state.editando = id;
        inerte = false; voltarA = null;
        desenho.inerte(false);
        desenho.feicoes.clear();
        const aceitas = c.feicoes.filter(f => aceita(c.tipo, f.geometry.type));
        // com o filtro da camada ligado, só as que passam vão para o desenho; as outras ficam guardadas (ocultas)
        const passa = criterioDe(c), visiveis = aceitas.filter(passa);
        ocultas = aceitas.map((f, i) => ({ f, i })).filter(x => !passa(x.f));
        state.ocultasEdicao = ocultas.length;
        const ids = adicionar(visiveis.map(f => novaFeicao(f.geometry, f.properties)));
        posicoes = new Map(ids.map((d, k) => [d, c.feicoes.indexOf(visiveis[k])]));
        // a feição escolhida na tabela (pela posição na camada) continua escolhida, agora pelo id no desenho
        const a = state.feicaoAtual, antes = a && a.camada === id && typeof a.chave === 'number' ? ids[visiveis.indexOf(c.feicoes[a.chave])] || null : null;
        if (a && a.camada === id) { state.feicaoAtual = null; bus.emit('feicao-atual', null); }
        state.rascunho = feicoes();
        salvo = textoAtual();
        historico = criarHistorico(state.rascunho);
        selecionado = null;
        bus.emit('edicao', id);
        bus.emit('rascunho', state.rascunho);
        definirFerramenta(c.tipo === 'misto' || c.feicoes.length ? 'selecionar' : c.tipo);
        if (antes) selecionar(antes);
        notify(`Editando "${c.nome}".`);
    }

    function terminar() {
        const a = state.feicaoAtual, era = a && a.camada === state.editando && NAVEGACAO.includes(state.ferramenta) ? { camada: a.camada, chave: posicoes.get(a.chave) } : null;
        desselecionar();
        anunciar(null);
        limparErros();
        escolherAlvo(null);
        desenho.feicoes.clear();
        ocultas = [];
        state.ocultasEdicao = 0;
        state.editando = null;
        inerte = false; voltarA = null;
        state.rascunho = [];
        salvo = '[]';
        historico = criarHistorico([]);
        definirFerramenta(state.ferramenta === 'selecionar' ? 'selecionar' : 'pan');   // fora da edição, só 'pan' (Selecionar desligado) e Selecionar
        bus.emit('edicao', null);
        bus.emit('rascunho', []);
        // com uma ferramenta de edição em uso, a escolha acaba com ela
        if (era && era.chave !== undefined) { state.feicaoAtual = era; bus.emit('feicao-atual', era); }
    }

    /** Polígonos novos ou mudados desde o último Salvar que são inválidos: [{ f, erro }] */
    function invalidas() {
        const salvas = new Set(JSON.parse(salvo).map(f => JSON.stringify(f.geometry)));
        return feicoes().filter(f => tipoDe(f) === 'poligono' && !salvas.has(JSON.stringify(f.geometry)))
            .map(f => ({ f, erro: validarPoligono(f.geometry) })).filter(x => x.erro);
    }

    const nomeDe = (f, i) => (f.properties.nome ? `"${f.properties.nome}"` : `nº ${i + 1}`);

    /** Marca no mapa o ponto do erro de cada polígono inválido e enquadra o primeiro, se estiver fora da tela */
    function marcarErros(lista) {
        limparErros();
        lista.forEach(({ erro }) => {
            if (erro.ponto) marcasErro.push(mapa.marca(erro.ponto, '<span></span>', 'marca-erro-geometria'));
        });
        const p = lista.find(x => x.erro.ponto);
        if (!p) return;
        const [lon, lat] = p.erro.ponto, [o, sul, l, n] = mapa.limites();
        if (lon < o || lon > l || lat < sul || lat > n) mapa.centrar([lat, lon]);
    }

    /** Feições do desenho com as ocultas pelo filtro de volta, cada uma na posição que tinha na camada */
    function comOcultas(lista) {
        const saida = [];
        let k = 0;
        ocultas.forEach(({ f, i }) => {
            while (saida.length < i && k < lista.length) saida.push(lista[k++]);
            saida.push(f);
        });
        return [...saida, ...lista.slice(k)];
    }

    /** Grava as feições do desenho na camada (com as ocultas pelo filtro). As do desenho que não passam no filtro (novas ou
     * mudadas) saem do desenho, ficam ocultas, e o app avisa */
    function gravar(c) {
        const vis = feicoes(), lista = vis.map(paraCamada), todas = comOcultas(lista), passa = criterioDe(c);
        const sairam = vis.filter((f, k) => !passa(lista[k]));
        bus.emit('salvar-camada', c.id, todas, alterada());
        ocultas = todas.map((f, i) => ({ f, i })).filter(x => !passa(x.f));
        posicoes = new Map(vis.map((f, k) => [f.id, todas.indexOf(lista[k])]).filter((x, k) => passa(lista[k])));
        state.ocultasEdicao = ocultas.length;
        if (sairam.length) {
            desselecionar();
            removerDoDesenho(sairam.map(f => f.id));
            state.rascunho = feicoes();
            historico = criarHistorico(state.rascunho);   // o desfazer não devolve ao desenho o que agora está oculto
            bus.emit('rascunho', state.rascunho);
        }
        salvo = textoAtual();
        botoes();
        const salva = `"${c.nome}" salva (${todas.length} ${todas.length === 1 ? 'feição' : 'feições'}).`;
        if (!sairam.length) notify(salva, 'sucesso');
        else notify(`${salva} ${sairam.length === 1 ? 'Uma feição não passa' : `${sairam.length} feições não passam`} no filtro da camada e ${sairam.length === 1 ? 'saiu' : 'saíram'} do mapa; continua${sairam.length === 1 ? '' : 'm'} na camada (desligue o filtro para ver).`, 'aviso');
    }

    /** Salvar: valida os polígonos mudados e, com algum inválido, pergunta o que fazer. Devolve true se gravou */
    async function salvar() {
        const c = camada();
        if (!c) return false;
        desselecionar();
        const ruins = invalidas();
        if (ruins.length) {
            marcarErros(ruins);
            const todas = feicoes();
            const lista = ruins.map(({ f, erro }) => `${nomeDe(f, todas.indexOf(f))}: ${erro.motivo}`).join('; ');
            const r = await perguntar({
                titulo: ruins.length === 1 ? 'Polígono inválido' : `${ruins.length} polígonos inválidos`,
                texto: `${ruins.length === 1 ? 'O polígono' : 'Os polígonos'} ${lista}. O ponto do erro está marcado em vermelho no mapa. `
                    + 'Salvar assim mesmo grava a geometria inválida: a área pode sair errada e outros programas podem recusar o arquivo.',
                botoes: [{ valor: 'assim', rotulo: 'Salvar assim mesmo' }, { valor: 'voltar', rotulo: 'Voltar a editar', primario: true }],
            });
            if (!state.editando || camada() !== c) return false;
            if (r !== 'assim') {
                const primeiro = ruins.find(x => feicao(x.f.id));
                if (primeiro) selecionar(primeiro.f.id);
                return false;
            }
            limparErros();
        }
        gravar(c);
        return true;
    }

    /** Sai da edição; com mudança não salva, pergunta. Devolve false se o usuário cancelou */
    async function sair() {
        if (!state.editando) return true;
        if (alterada()) {
            const r = await perguntar({
                titulo: 'Salvar a edição?', texto: `A camada "${camada().nome}" tem mudanças não salvas. Salvar antes de sair da edição?`,
                botoes: [{ valor: 'descartar', rotulo: 'Descartar alterações' }, { valor: 'salvar', rotulo: 'Salvar', primario: true }],
            });
            if (!r) return false;   // janela fechada sem escolher: continua editando
            if (r === 'salvar' && !(await salvar())) return false;
        }
        terminar();
        return true;
    }

    bus.on('pedir-edicao', async (id) => {
        const mesma = state.editando === id;   // pedir a camada em edição termina a edição
        if (!(await sair())) return;
        if (!mesma) comecar(id);
    });
    bus.on('encerrar-edicao', () => { if (state.editando) terminar(); });
    // outra barra de ferramentas no lugar da de edição (ui/ferramentas.js): a camada continua em edição, sem ferramenta de desenho
    bus.on('barra-ferramentas', (nome) => { if (nome !== 'edicao' && !NAVEGACAO.includes(state.ferramenta)) definirFerramenta('selecionar'); });
    bEditar.addEventListener('click', () => {
        // inerte: Editar vale para a camada selecionada (pergunta se salva a em edição e passa a editar a selecionada)
        if (inerte) { if (camadaEditavel(state.selecionada)) bus.emit('pedir-edicao', state.selecionada); return; }
        if (state.editando) { sair(); return; }
        if (camadaEditavel(state.selecionada)) comecar(state.selecionada);
        else notify(camadaPorId(state.selecionada) ? 'Camada de imagem: não se edita.' : 'Selecione na lista a camada a editar.');
    });
    bus.on('selecionada', () => { atualizarInercia(); botoes(); });
    bus.on('camadas', () => { if (inerte) desenho.redesenhar(); botoes(); });
    bSalvar.addEventListener('click', salvar);
    window.addEventListener('beforeunload', (e) => { if (alterada()) { e.preventDefault(); e.returnValue = ''; } });

    bus.on('feicao-atual', (a) => {
        if (!a || a.camada !== state.editando || a.chave === selecionado || !feicao(a.chave)) return;
        desselecionar();
        selecionar(a.chave);
    });
    // depois: o que fazer com a edição salva (excluir a camada, camadas/camadas-cartao.js); não se chama se o usuário voltou a editar
    bus.on('salvar-edicao', async (depois) => { if ((!alterada() || await salvar()) && depois) depois(); });
    // --- ferramentas
    // ferramentas que esperam o toque numa feição do mapa (Mesclar, Separar, Separar sobrepostas, Excluir vértice): a mão de
    // apontar no lugar da mão de mover o mapa (app.css, .escolher-feicao)
    const ESCOLHEM_FEICAO = ['unir', 'separar', 'sobrepostas', 'vertice'];
    bus.on('ferramenta', (nome) => {
        const sim = !!state.editando && ESCOLHEM_FEICAO.includes(nome);
        mapa.elemento.classList.toggle('escolher-feicao', sim);
    });
    bus.on('ferramenta', (nome) => {
        let escolhida = null;
        if (nome === 'vertice') {
            const f = selecionado && feicao(selecionado);
            if (!f || !COM_VERTICES.includes(f.geometry.type)) {
                notify('Selecione um polígono ou uma linha.', 'aviso');
                definirFerramenta('selecionar');
                return;
            }
            escolhida = f.id;
            notify('Toque nos vértices a excluir.', 'dica');
        } else if (nome === 'dividir' || nome === 'unir') {
            const f = selecionado && feicao(selecionado);
            if (!f || !['poligono', 'linha'].includes(tipoDe(f))) {
                notify('Selecione um polígono ou uma linha.', 'aviso');
                definirFerramenta('selecionar');
                return;
            }
            escolhida = f.id;
            const linha = tipoDe(f) === 'linha';
            notify(nome === 'dividir' ? `Trace a linha de corte ${linha ? 'cruzando a linha' : 'atravessando o polígono'}${ehMultipla(f.geometry) ? ' (só as partes atravessadas se dividem)' : ''}.`
                : linha ? 'Toque na linha a mesclar.' : 'Toque no polígono a mesclar.', 'dica');
        } else if (nome === 'sobrepostas') {
            const f = selecionado && feicao(selecionado);
            if (!f || tipoDe(f) !== 'poligono') {
                notify('Selecione um polígono.', 'aviso');
                definirFerramenta('selecionar');
                return;
            }
            escolhida = f.id;
            notify('Toque no polígono sobreposto.', 'dica');
        } else if (nome === 'separar') {
            const f = selecionado && feicao(selecionado);
            if (!f || !ehMultipla(f.geometry)) {
                notify('Selecione uma feição múltipla (multipolígono, multilinha ou multiponto).', 'aviso');
                definirFerramenta('selecionar');
                return;
            }
            escolhida = f.id;
            notify('Toque na parte a separar.', 'dica');
        }
        if (nome !== 'selecionar' && selecionado) desselecionar();
        if (nome === 'pan') voltarA = null;   // Selecionar desligado com a edição inerte: ao voltar a ela, nada selecionado
        escolherAlvo(escolhida);
        desenho.usar(inerte ? 'pan' : nome);
        botoes();
    });

    /** Texto da medida de uma geometria (área do polígono, comprimento da linha) */
    function textoMedida(g) {
        const m = medir(g, medidor());
        return m.tipo === 'linha' ? textoDistancia(m.comprimentoM, state.preferencias.comprimento, state.preferencias.casas.comprimento) : textoArea(m.areaM2, state.preferencias.area, false, state.preferencias.casas.area);
    }

    /** O que as ferramentas de escolher feição fazem depois de escolhida: `fazer(original)`; com erro, avisa e volta a selecioná-la */
    function comAlvo(fazer) {
        const original = alvo;
        escolherAlvo(null);
        try { fazer(original); } catch (e) {
            notify(e.message, 'erro');
            definirFerramenta('selecionar');
            selecionar(original.id);
        }
    }

    /** Dividir: a linha de corte terminada divide a feição escolhida (nucleo/edicao/dividir.js). A original (mesmo lugar e
     *  mesmo id) fica com o maior pedaço de cada parte atravessada e com as partes não atravessadas; os outros
     *  pedaços viram feições com os atributos dela, logo depois */
    function cortar(linha) {
        if (!alvo) { definirFerramenta('selecionar'); return; }
        comAlvo((original) => {
            const { fica, novos, pedacos, intactas } = dividirFeicao(original.geometry, linha);
            const props = original.properties, lugar = lugarDe(original.id);
            removerDoDesenho([original.id]);
            adicionar([{ ...novaFeicao(fica, props), id: original.id }, ...novos.map(g => novaFeicao(g, props))], lugar);
            registrar();
            definirFerramenta('selecionar');
            const medidas = pedacos.map(textoMedida).join('; ');
            const cortadas = partesDe(original.geometry).length - intactas;
            const resto = !ehMultipla(original.geometry) ? ''
                : ` O maior pedaço${cortadas > 1 ? ' de cada parte' : ''} ficou na feição original${intactas ? `, com ${intactas === 1 ? 'a parte não atravessada' : `as ${intactas} partes não atravessadas`}` : ''}.`;
            notify(`Dividido em ${pedacos.length} pedaços: ${medidas}.${resto}`, 'sucesso');
        });
    }

    // --- o toque no mapa, conforme a ferramenta
    function tocar(pixel) {
        if (!state.editando || inerte) return;
        const fazer = { selecionar: tocarSelecionar, vertice: apagarVertice, separar, unir, sobrepostas: separarAsSobrepostas }[state.ferramenta];
        if (fazer && (state.ferramenta === 'selecionar' || alvo)) fazer(pixel);
    }

    function tocarSelecionar(pixel) {
        if (desenho.alca(pixel)) return;   // o vértice pode ficar fora da área da feição
        const f = desenho.sob(pixel);
        if (f) { if (f.getId() !== selecionado) selecionar(f.getId()); return; }
        if (!selecionado) return;
        desselecionar();
        botoes();
        anunciar(null);
    }

    /** Outra feição do desenho sob o toque, do tipo dado */
    function outraSob(pixel, tipo) {
        const f = desenho.sob(pixel, x => x.getId() !== alvo.id && tipoDaGeometria(x.getGeometry().getType()) === tipo);
        return f && paraGeoJson(f);
    }

    /** Separar: a parte tocada da feição múltipla escolhida vira uma feição com os mesmos atributos, logo depois da original
     *  (mesmo id e lugar), que fica com as outras. Enquanto a original continua múltipla, a ferramenta segue nela; senão, volta a
     *  Selecionar com a parte separada selecionada */
    function separar(pixel) {
        const i = desenho.parteSob(pixel);
        if (i < 0) { notify('Toque numa das partes da feição em vermelho.'); return; }
        comAlvo((original) => {
            const { parte, resto } = separarParte(original.geometry, i);
            const props = original.properties, lugar = lugarDe(original.id);
            removerDoDesenho([original.id]);
            const [idResto, idParte] = adicionar([{ ...novaFeicao(resto, props), id: original.id }, novaFeicao(parte, props)], lugar);
            registrar();
            const medida = tipoDaGeometria(parte.type) === 'ponto' ? '' : `: ${textoMedida(parte)}`;
            if (ehMultipla(resto)) {
                escolherAlvo(idResto);
                notify(`Parte separada${medida}. A original ficou com ${resto.coordinates.length} partes: toque em outra para separar.`, 'sucesso');
            } else {
                selecionar(idParte);
                notify(`Parte separada${medida}. A original voltou a ser uma feição simples.`, 'sucesso');
            }
        });
    }

    /** Mesclar: a feição escolhida e a tocada, do mesmo tipo (polígono com polígono, linha com linha), no lugar da primeira
     *  das duas; vizinhas viram uma feição simples, separadas, uma múltipla */
    function unir(pixel) {
        const tipo = tipoDe(alvo), outra = outraSob(pixel, tipo);
        if (!outra) { notify(tipo === 'linha' ? 'Toque numa linha da mesma camada.' : 'Toque num polígono da mesma camada.'); return; }
        comAlvo((original) => {
            const unido = tipo === 'linha' ? unirLinhas([original.geometry, outra.geometry]) : unirPoligonos([original.geometry, outra.geometry]);
            const lugar = Math.min(lugarDe(original.id), lugarDe(outra.id));
            removerDoDesenho([original.id, outra.id]);
            const [id] = adicionar([novaFeicao(unido, original.properties)], lugar);
            registrar();
            selecionar(id);
            const multipla = ehMultipla(unido), medida = textoMedida(unido);
            notify(`${tipo === 'linha' ? (multipla ? 'Multilinha' : 'Linhas mescladas') : (multipla ? 'Multipolígono' : 'Polígonos mesclados')}: ${medida}.`, 'sucesso');
        });
    }

    /** Separar feições sobrepostas: o polígono escolhido (A) e o tocado (B) viram A sem B, B sem A e a área comum, sem
     *  atributos, no lugar do primeiro dos dois; a comum fica selecionada (nucleo/edicao/sobrepostas.js) */
    function separarAsSobrepostas(pixel) {
        const outra = outraSob(pixel, 'poligono');
        if (!outra) { notify('Toque num polígono da mesma camada que se sobreponha ao selecionado.'); return; }
        comAlvo((original) => {
            const { soA, soB, comum } = separarSobrepostas(original.geometry, outra.geometry);
            const lugar = Math.min(lugarDe(original.id), lugarDe(outra.id)), novas = [soA, soB, comum].filter(Boolean);
            removerDoDesenho([original.id, outra.id]);
            const ids = adicionar(novas.map(g => novaFeicao(g)), lugar);
            registrar();
            selecionar(ids[ids.length - 1]);
            notify(`${novas.length} polígonos: ${[soA && 'só do primeiro ' + textoMedida(soA), soB && 'só do segundo ' + textoMedida(soB), 'comum ' + textoMedida(comum)].filter(Boolean).join('; ')}.`, 'sucesso');
        });
    }

    /** Excluir vértice: apaga o da feição escolhida mais perto do toque. Recusa, com aviso, se o anel do polígono (ou da parte)
     *  ficaria com menos de 3 vértices, a linha (ou a parte) com menos de 2, ou o polígono inválido (JSTS) */
    function apagarVertice(pixel) {
        const multipla = ehMultipla(alvo.geometry), poligono = tipoDe(alvo) === 'poligono', antes = desenho.tirarVertice(pixel);
        if (antes === 'longe') { notify('Toque sobre um dos vértices marcados.'); return; }
        if (antes === 'minimo') {
            notify(poligono ? (multipla ? 'Cada parte do multipolígono precisa de pelo menos 3 vértices.' : 'O polígono precisa de pelo menos 3 vértices.')
                : multipla ? 'Cada parte da multilinha precisa de pelo menos 2 vértices.' : 'A linha precisa de pelo menos 2 vértices.', 'erro');
            return;
        }
        const erro = poligono && validarPoligono(feicao(alvo.id).geometry);
        if (erro) {
            doMapa(alvo.id).setGeometry(antes);
            notify(`Vértice mantido: sem ele, o ${multipla ? 'multipolígono' : 'polígono'} ficaria inválido (${erro.motivo}).`, 'erro');
            return;
        }
        alvo = feicao(alvo.id);
        registrar();
    }

    function excluir(id) {
        if (!feicao(id)) return;
        if (selecionado === id) desselecionar();
        removerDoDesenho([id]);
        registrar();
    }
    bus.on('excluir-feicao', excluir);

    /** Colar feição: a geometria copiada (menu de contexto) entra como feição nova da camada em edição, sem atributos */
    function colar() {
        const c = camada(), g = state.feicaoCopiada;
        if (!c || !g) return;
        if (!aceita(c.tipo, g.type)) { notify(`A camada "${c.nome}" não aceita ${{ poligono: 'polígono', linha: 'linha', ponto: 'ponto' }[tipoDaGeometria(g.type)]}: a feição não foi colada.`, 'erro'); return; }
        desselecionar();
        const [id] = adicionar([novaFeicao(g)]);
        registrar();
        selecionar(id);
        notify(`Feição colada em "${c.nome}".`, 'sucesso');
    }
    bColar.addEventListener('click', colar);
    bus.on('feicao-copiada', botoes);
    bExcluir.addEventListener('click', () => { if (selecionado) excluir(selecionado); });
    bDesfazer.addEventListener('click', () => restaurar(historico.desfazer()));
    bRefazer.addEventListener('click', () => restaurar(historico.refazer()));
    document.addEventListener('keydown', (e) => {
        if (document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
        if (e.key === 'Delete' && selecionado) excluir(selecionado);
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && state.editando) { e.preventDefault(); salvar(); }
    });

    /** Feição nova vinda do centroide: entra na camada em edição, se o tipo couber */
    bus.on('criar-feicao', (f) => {
        const c = camada();
        if (!c) return;
        if (!aceita(c.tipo, f.geometry.type)) { notify(`A camada "${c.nome}" não aceita ${{ poligono: 'polígono', linha: 'linha', ponto: 'ponto' }[tipoDaGeometria(f.geometry.type)]}.`, 'erro'); return; }
        adicionar([novaFeicao(f.geometry, f.properties)]);
        registrar();
    });

    bus.on('atributos', (id, props) => {
        const f = doMapa(id);
        if (!f) return;
        f.set('atributos', { ...f.get('atributos'), ...props }, true);
        registrar();
    });

    definirFerramenta(state.ferramenta);
    botoes();
}


import { larguraNaPagina, onMapChange } from './controls.js';
import { state } from '../nucleo/aplicativo-estado.js';
import { coresDoTema, estiloNovo, LIMITES_MM, medidasPadrao, resolverEstilo, TIPO_DA_FEICAO, TRACO_PADRAO, validarEstilo } from '../nucleo/geo/estilo-sobreposicao.js';
import { parseVector, readVectorFile } from '#nucleo/vector/readers.js';
import { parteDoTipo, separarPorTipo } from '#nucleo/vector/por-tipo.js';
import { rotuloTipo, simboloSvg } from '#nucleo/vector/estilo-camada.js';
import { carregarGeopackage } from '#plataforma/catalogos/geopackage.js';
import { byId, criar } from '#interface/componentes/dom.js';
import { linhaCamada, mostrarCamadas } from '#interface/componentes/govbr-ds-mod/lista-camadas/lista-camadas.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';
import { criarPropriedadesCamada } from '#modulos/editores/propriedades-camada/propriedades-camada.js';

const MAX_NOME = 80;
let serie = 0;   // identifica cada camada lida, na lista e no cache dos mapas

/** Camada de sobreposição de um arquivo lido (nucleo/vector/readers.js): o texto, que as definições guardam, as feições, se está visível e
 *  o estilo (nucleo/geo/estilo-sobreposicao.js). `parte`: as feições de um tipo só (nucleo/vector/por-tipo.js) */
export function criarCamada(file, text, { kind, sufixo, features }) {
    let minLa = 90, maxLa = -90, minLo = 180, maxLo = -180;
    features.forEach(f => (f.kind === 'point' ? [f.c] : f.kind === 'line' ? f.coords : f.rings.flat()).forEach(([la, lo]) => {
        minLa = Math.min(minLa, la); maxLa = Math.max(maxLa, la); minLo = Math.min(minLo, lo); maxLo = Math.max(maxLo, lo);
    }));
    const id = 'camada-' + (++serie);
    return { id, file, text, tipo: kind, sufixo, visivel: true, estilo: estiloNovo(TIPO_DA_FEICAO[kind]), data: { name: file.replace(/\.[^.]+$/, '') + sufixo, features, bounds: [[minLa, minLo], [maxLa, maxLo]], sig: id } };
}

/** Camada das definições salvas ({ file, text, tipo, nome, visivel, estilo }), relida do texto */
export function relerCamada({ file, text, tipo, nome, visivel, estilo }) {
    const l = criarCamada(file, text, parteDoTipo(parseVector(text, file), tipo));
    if (typeof nome === 'string' && nome.trim()) l.data.name = nome.trim().slice(0, MAX_NOME);
    l.visivel = visivel !== false;
    if (estilo) l.estilo = validarEstilo(estilo, TIPO_DA_FEICAO[l.tipo]);
    return l;
}

/** Camadas carregadas (KML, KMZ, GeoJSON, GPKG), uma por tipo de feição do arquivo, na ordem da lista: a primeira fica por cima no mapa.
 *  state.kmlData reúne as visíveis para o desenho (da de baixo para a de cima) e o enquadramento */
export const kmlLayers = [];

export function rebuildKml() {
    const visiveis = kmlLayers.filter(l => l.visivel).reverse();
    if (!visiveis.length) { state.kmlData = null; return; }
    const cantos = visiveis.map(l => l.data.bounds), lim = (f, i, j) => Math[f](...cantos.map(b => b[i][j]));
    state.kmlData = {
        camadas: visiveis.map(l => ({ features: l.data.features, tipo: TIPO_DA_FEICAO[l.tipo], estilo: l.estilo })),
        bounds: [[lim('min', 0, 0), lim('min', 0, 1)], [lim('max', 1, 0), lim('max', 1, 1)]],
        sig: visiveis.map(l => l.data.sig + JSON.stringify(l.estilo)).join('+')
    };
}

/** Cores do tema em uso (report/render.js avisa a cada desenho): as da lista e da prévia; antes do primeiro relatório, preto no branco */
let cores = { marker: { fill: '#ffffff', stroke: '#111111' }, overlay: { line: '#111111' } };
export function usarCoresDoTema(novas) {
    if (JSON.stringify(novas) === JSON.stringify(cores)) return;
    cores = novas;
    renderKmlList();
}

const tracoPadrao = () => larguraNaPagina() * TRACO_PADRAO;
const mudou = () => { rebuildKml(); renderKmlList(); onMapChange(); };
const detalheDe = (l) => `${l.file} · ${rotuloTipo(TIPO_DA_FEICAO[l.tipo])} · ${l.data.features.length} ${l.data.features.length === 1 ? 'feição' : 'feições'}`;

function linha(l, i) {
    const nome = l.data.name, tipo = TIPO_DA_FEICAO[l.tipo], trocar = (d) => { [kmlLayers[i], kmlLayers[i + d]] = [kmlLayers[i + d], l]; mudou(); };
    return linhaCamada({
        id: l.id, nome, detalhe: detalheDe(l), oculta: !l.visivel, simbolo: simboloSvg(resolverEstilo(l.estilo, tipo, cores, tracoPadrao()), tipo, { largura: '22px', altura: '11px' }),
        aoAbrir: () => abrirPropriedades(l),
        botoes: [
            { acao: 'visibilidade', icone: l.visivel ? 'eye' : 'eye-slash', ligado: l.visivel, titulo: l.visivel ? 'Ocultar camada' : 'Mostrar camada', aria: `${l.visivel ? 'Ocultar' : 'Mostrar'} a camada ${nome}`, fn: () => { l.visivel = !l.visivel; mudou(); } },
            { acao: 'subir', icone: 'chevron-up', titulo: 'Subir', aria: `Subir a camada ${nome}`, inativo: i === 0, fn: () => trocar(-1) },
            { acao: 'descer', icone: 'chevron-down', titulo: 'Descer', aria: `Descer a camada ${nome}`, inativo: i === kmlLayers.length - 1, fn: () => trocar(1) },
            { acao: 'editar', icone: 'tools', titulo: 'Propriedades da camada', aria: `Propriedades da camada ${nome}`, fn: () => abrirPropriedades(l) },
            { acao: 'excluir', icone: 'trash-can', titulo: 'Remover camada', aria: `Remover a camada ${nome}`, fn: () => { kmlLayers.splice(i, 1); mudou(); } }]
    }).item;
}

export function renderKmlList() {
    byId('kml-count-label').textContent = 'Camadas (' + kmlLayers.length + ')';
    byId('kml-remove').disabled = !kmlLayers.length;
    mostrarCamadas(byId('kml-list'), kmlLayers.map(linha), criar('div', 'queue-empty-msg', 'Nenhuma camada carregada.'));
}

/* ---------------- Propriedades da camada ---------------- */
let janela = null;

function criarJanela() {
    const tema = byId('camada-tema');
    janela = criarPropriedadesCamada({
        medidas: { unidade: 'mm', ...LIMITES_MM }, maxNome: MAX_NOME, depois: byId('camada-depois'),
        resolver: (e, tipo) => resolverEstilo({ ...e, tema: tema.checked }, tipo, cores, tracoPadrao())
    });
    tema.addEventListener('change', () => aplicarTema(tema.dataset.tipo));
}

/** Com as cores do tema, os campos de cor mostram as dele e ficam inativos */
function aplicarTema(tipo) {
    const sim = byId('camada-tema').checked;
    janela.coresAtivas(!sim);
    janela.preencher(sim ? coresDoTema(cores, tipo) : {});
}

function abrirPropriedades(l) {
    const tipo = TIPO_DA_FEICAO[l.tipo], tema = byId('camada-tema'), pad = medidasPadrao(tracoPadrao()), mm = (v) => Math.round(v * 100) / 100;
    tema.checked = l.estilo.tema; tema.dataset.tipo = tipo;
    janela.abrir({
        nome: l.data.name, tipo, estilo: l.estilo, resumo: detalheDe(l),
        padroes: { largura: mm(tipo === 'ponto' ? pad.larguraPonto : pad.largura), tamanho: mm(pad.tamanho) },
        salvar: ({ nome, ...estilo }) => { l.data.name = nome; l.estilo = validarEstilo({ ...estilo, tema: tema.checked }, tipo); mudou(); }
    });
    aplicarTema(tipo);
}

export function initKml() {
    criarJanela();
    document.getElementById('kml-upload').addEventListener('change', async (e) => {
        const files = Array.from(e.target.files);
        for (const file of files) {
            try {
                const { text, features } = await readVectorFile(file, carregarGeopackage);
                kmlLayers.unshift(...separarPorTipo(features).map(p => criarCamada(file.name, text, p)).reverse());   // por cima das que já estavam; pontos sobre linhas sobre polígonos
            } catch (err) {
                showToast('Não foi possível ler ' + file.name + ': ' + err.message, 'erro');
            }
        }
        e.target.value = '';
        mudou();
    });
    document.getElementById('kml-remove').addEventListener('click', () => {
        kmlLayers.length = 0;
        mudou();
    });
    renderKmlList();
}

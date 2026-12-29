import { bus } from '#nucleo/util/bus.js';
import { fontesPadrao, rotulosPadrao } from './rotulos-opcoes.js';
import { desenhoPadrao } from './desenho-opcoes.js';
import { casasPadrao } from '#nucleo/geo/casas-decimais.js';
import { medidorDe } from '#nucleo/geo/medicao.js';

/**
 * Estado do EMIMap e barramento de eventos (CLAUDE.md, seção 8): um só objeto, importado pelas seções; o que muda se
 * anuncia pelo `bus`. Eventos principais: 'camadas' (a lista ou uma camada mudou), 'pedir-edicao' (id), 'edicao' (id ou
 * null), 'rascunho' (feições da camada em edição), 'ferramenta' (nome), 'selecionada' (id), 'salvar-camada',
 * 'criar-feicao', 'atributos', 'excluir-feicao', 'pedir-centroides' (camada), 'criar-camada-derivada', 'gps', 'trilha', 'trilha-visivel',
 * 'limpar-trilha', 'preferencias', 'ajustar', 'minha-posicao', 'pendente', 'salvar-edicao', 'feicao-atual',
 * 'campos-camada' (id, campos), 'enquadrar-feicao' (feição), 'pedir-buffer' (camada), 'criar-camada' ({ nome, tipo, campos, feicao }: a rota que vira camada), 'abrir-configuracoes' (aba),
 * 'salvar-em-arquivo' (camada: baixa o GeoJSON) e 'salva-em-arquivo' (id).
 */
export const state = {
    /** Camadas, na ordem da lista (a de cima fica por cima no mapa): ver nucleo/camadas-regras.js */
    camadas: [],
    /** Camada selecionada na lista (id, ou 'trilha'), usada na exportação */
    selecionada: null,
    /** Camada em edição (id) ou null; sem ela, as ferramentas de edição ficam inativas */
    editando: null,
    /** Feições da camada em edição como estão no desenho (ainda não salvas) */
    rascunho: [],
    /** Feições da camada em edição que o filtro dela tira do desenho (ficam guardadas e voltam a ela ao salvar): quantas */
    ocultasEdicao: 0,
    /** Geometria copiada pelo menu de contexto (Copiar feição), para Colar feição na camada em edição; null sem cópia (bus 'feicao-copiada') */
    feicaoCopiada: null,
    /** A camada em edição tem mudança não salva? (bus 'pendente') */
    pendente: false,
    /** Feição escolhida na tabela ou no mapa: { camada (id), chave (id no desenho, na camada em edição, ou posição na camada) } ou null */
    feicaoAtual: null,
    /** Ferramenta ativa: 'pan' (só mover o mapa, a inicial) ou 'selecionar' (feições da camada selecionada na lista), as duas
     * com ou sem edição; e, só com camada em edição: poligono, linha, ponto, dividir, unir (Mesclar feições), separar, sobrepostas (Separar feições sobrepostas), vertice */
    ferramenta: 'pan',
    /** Última leitura boa do GPS: { lat, lon, precisao, alt, t } ou null */
    gps: null,
    /** Trilha gravada: [{ lat, lon, alt, precisao, t, inicio? }], se está gravando e se aparece no mapa */
    trilha: [],
    gravandoTrilha: false,
    trilhaVisivel: true,
    /** Configurações > Geral, Cálculos, Unidades, Rótulos, Desenho e Mapa base (persistencia/preferencias.js) */
    preferencias: { coordenadas: 'decimal', area: 'ha', comprimento: 'auto', casas: casasPadrao(), dicas: false, rotulos: rotulosPadrao(), rotuloNome: 'camada', rotulosFonte: fontesPadrao(), desenho: desenhoPadrao(), mapasBase: [], mapaBase: '', cacheMapaBase: { ligado: false, mb: 200 }, enderecos: [] },
};

export { bus };

/** Ferramentas que valem sem camada em edição */
export const NAVEGACAO = ['pan', 'selecionar'];

/** Troca a ferramenta ativa e avisa a caixa de ferramentas e as seções. Sem camada em edição, só 'pan' (Selecionar desligado) e Selecionar (uma
 * ferramenta de edição vira 'pan') */
export function definirFerramenta(nome) {
    state.ferramenta = state.editando || NAVEGACAO.includes(nome) ? nome : 'pan';
    nome = state.ferramenta;
    bus.emit('ferramenta', nome);
}

/** Camada pelo id */
export const camadaPorId = (id) => state.camadas.find(c => c.id === id) || null;
/** Camada vetorial pelo id (a de imagem, GeoPDF ou GeoTIFF, não se edita, não tem tabela nem se exporta): null se não for */
export const camadaVetorial = (id) => { const c = camadaPorId(id); return c && c.tipo !== 'imagem' ? c : null; };
/** Camada vetorial que se edita (a de consulta, FlatGeobuf, é apenas consulta): null se não for */
export const camadaEditavel = (id) => { const c = camadaVetorial(id); return c && !c.consulta ? c : null; };
/** Medidor do método escolhido em Configurações > Cálculos (nucleo/geo/medicao.js): área, comprimento, perímetro */
export const medidor = () => medidorDe(state.preferencias && state.preferencias.medicao);

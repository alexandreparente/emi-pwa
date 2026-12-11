/**
 * Campos do editor de temas do EMILayout: as variáveis --rp-* que um tema pode definir, agrupadas como o editor as mostra
 * (uma aba por grupo). É daqui que saem a lista de variáveis obrigatórias (`obrig`) e as abas do editor.
 * O `report.css` usa cada variável; o motor (leitura, escrita e validação do CSS) está em tema-vars.js e theme-css.js.
 *
 * Cada variável: { v: nome, rot: descrição, tipo, obrig?, padrao? } (tipos em tema-vars.js).
 */
import { modeloDeTema } from '#nucleo/tema/tema-vars.js';
import { FONTES, ALINH, CAIXA, PESOS, ESTILOS } from '#nucleo/tema/tema-listas.js';

/** Variáveis de uma faixa de texto: tamanho, peso, cor, fundo, contorno e espaço interno */
const faixa = (p, nome, tam, peso = '400') => [
    { v: `--rp-${p}-size`, rot: `${nome}: tamanho da fonte (pt)`, tipo: 'tamanho', padrao: tam },
    { v: `--rp-${p}-weight`, rot: `${nome}: peso da fonte`, tipo: 'sel', opcoes: PESOS, padrao: peso },
    { v: `--rp-${p}-color`, rot: `${nome}: cor do texto`, tipo: 'cor', padrao: '#111111' },
    { v: `--rp-${p}-bg`, rot: `${nome}: fundo da faixa`, tipo: 'cor', padrao: '#e5e5e5', transp: true },
    { v: `--rp-${p}-border`, rot: `${nome}: contorno da faixa (mm)`, tipo: 'borda' },
    { v: `--rp-${p}-padding`, rot: `${nome}: espaço interno (mm)`, tipo: 'padding' }
];

/** Aparência de um papel do bloco Texto (Normal, Destaque ou Nota) */
const papel = (p, nome, tam, peso, estilo) => [
    { v: `--rp-${p}-size`, rot: `${nome}: tamanho da fonte (pt)`, tipo: 'tamanho', padrao: tam },
    { v: `--rp-${p}-weight`, rot: `${nome}: peso da fonte`, tipo: 'sel', opcoes: PESOS, padrao: peso },
    { v: `--rp-${p}-style`, rot: `${nome}: estilo da fonte`, tipo: 'sel', opcoes: ESTILOS, padrao: estilo },
    { v: `--rp-${p}-color`, rot: `${nome}: cor do texto`, tipo: 'cor', padrao: '#111111' },
    { v: `--rp-${p}-bg`, rot: `${nome}: fundo`, tipo: 'cor', padrao: '#fff3b0', transp: true },
    { v: `--rp-${p}-border`, rot: `${nome}: contorno (mm)`, tipo: 'borda' },
    { v: `--rp-${p}-padding`, rot: `${nome}: espaço interno (mm)`, tipo: 'padding' }
];

const GRUPOS = [
    { id: 'geral', nome: 'Geral', vars: [
        { v: '--rp-font', rot: 'Fonte do texto das páginas', tipo: 'fonte', obrig: true, padrao: FONTES[0][1] },
        { v: '--rp-text', rot: 'Cor do texto, da escala gráfica e da seta de norte', tipo: 'cor', obrig: true, padrao: '#111111' },
        { v: '--rp-font-size', rot: 'Tamanho da fonte padrão do documento (pt)', tipo: 'tamanho', obrig: true, padrao: 7.5 },
        { v: '--rp-line-height', rot: 'Altura das linhas de texto (1,25 = padrão)', tipo: 'numero', padrao: 1.25 },
        { v: '--rp-page-bg', rot: 'Fundo da página', tipo: 'cor', padrao: '#ffffff' },
        { v: '--rp-map-bg', rot: 'Fundo dos mapas (onde não há imagem)', tipo: 'cor', padrao: '#e5e5e5' },
        { v: '--rp-border', rot: 'Linhas das tabelas e molduras dos mapas', tipo: 'cor', obrig: true, padrao: '#111111' },
        { v: '--rp-grid', rot: 'Linhas da grade de coordenadas', tipo: 'cor', obrig: true, padrao: '#111111' },
        { v: '--rp-area-stroke', rot: 'Contorno da área', tipo: 'cor', obrig: true, padrao: '#e01b1b' },
        { v: '--rp-area-fill', rot: 'Preenchimento da área (transparência, %)', tipo: 'coralfa', obrig: true, padrao: 'rgba(224, 27, 27, .14)' }
    ] },
    { id: 'blocos', nome: 'Blocos', vars: [
        { v: '--rp-block-bg', rot: 'Fundo dos blocos de texto (dados, legenda, fontes...)', tipo: 'cor', padrao: '#f4f7fc', transp: true },
        { v: '--rp-block-border', rot: 'Moldura dos blocos (mm)', tipo: 'borda' },
        { v: '--rp-block-radius', rot: 'Cantos arredondados dos blocos (mm)', tipo: 'medida' },
        { v: '--rp-block-padding', rot: 'Espaço entre a moldura e o texto (mm)', tipo: 'padding' },
        { v: '--rp-block-gap', rot: 'Espaço abaixo do título do bloco (mm)', tipo: 'medida', padrao: 1 },
        { v: '--rp-label-weight', rot: 'Peso dos rótulos do bloco Dados', tipo: 'sel', opcoes: PESOS, padrao: '400' },
        { v: '--rp-legend-group-style', rot: 'Estilo dos nomes dos grupos da legenda', tipo: 'sel', opcoes: ESTILOS, padrao: 'italic' },
        { v: '--rp-overlay-bg', rot: 'Fundo dos blocos sobre o mapa ("fundo branco") (transparência, %)', tipo: 'coralfa', padrao: 'rgba(255, 255, 255, .94)' },
        { v: '--rp-overlay-border', rot: 'Contorno dos blocos sobre o mapa (transparência, %)', tipo: 'coralfa', padrao: 'rgba(0, 0, 0, .55)' },
        { v: '--rp-overlay-padding', rot: 'Espaço interno dos blocos sobre o mapa (mm)', tipo: 'medida', padrao: 1.4 },
        { v: '--rp-frame-border', rot: 'Bloco Moldura: borda (mm)', tipo: 'borda' },
        { v: '--rp-frame-radius', rot: 'Bloco Moldura: cantos arredondados (mm)', tipo: 'medida' }
    ] },
    { id: 'titulo-bloco', nome: 'Título do bloco', vars: [
        { v: '--rp-title-size', rot: 'Tamanho da fonte (pt)', tipo: 'tamanho', padrao: 9 },
        { v: '--rp-title-weight', rot: 'Peso da fonte', tipo: 'sel', opcoes: PESOS, padrao: '700' },
        { v: '--rp-title-style', rot: 'Estilo da fonte', tipo: 'sel', opcoes: ESTILOS, padrao: 'normal' },
        { v: '--rp-title-color', rot: 'Cor do texto', tipo: 'cor', padrao: '#111111' },
        { v: '--rp-title-bg', rot: 'Fundo da faixa', tipo: 'cor', padrao: '#e5e5e5', transp: true },
        { v: '--rp-title-border', rot: 'Contorno da faixa (mm)', tipo: 'borda' },
        { v: '--rp-title-radius', rot: 'Cantos arredondados da faixa (mm)', tipo: 'medida' },
        { v: '--rp-title-padding', rot: 'Espaço interno da faixa (mm)', tipo: 'padding' },
        { v: '--rp-title-align', rot: 'Alinhamento', tipo: 'sel', opcoes: ALINH },
        { v: '--rp-title-transform', rot: 'Letras', tipo: 'sel', opcoes: CAIXA },
        { v: '--rp-title-spacing', rot: 'Espaço entre as letras (mm)', tipo: 'medida' }
    ] },
    { id: 'tabela', nome: 'Tabela', vars: [
        { v: '--rp-th-bg', rot: 'Fundo do cabeçalho da tabela', tipo: 'cor', padrao: '#e5e5e5', transp: true },
        { v: '--rp-th-weight', rot: 'Peso do texto do cabeçalho da tabela', tipo: 'sel', opcoes: PESOS, padrao: '700' },
        { v: '--rp-th-color', rot: 'Texto do cabeçalho da tabela', tipo: 'cor', padrao: '#111111' },
        { v: '--rp-td-bg', rot: 'Fundo das células', tipo: 'cor', padrao: '#ffffff', transp: true },
        { v: '--rp-td-alt-bg', rot: 'Fundo das linhas pares (listrado)', tipo: 'cor', padrao: '#f2f2f2', transp: true },
        { v: '--rp-table-border', rot: 'Linhas da tabela (mm)', tipo: 'borda', padrao: '0.15mm solid #94a3b8' },
        { v: '--rp-table-radius', rot: 'Cantos arredondados da moldura da tabela (mm)', tipo: 'medida' },
        { v: '--rp-cell-border', rot: 'Contorno de cada célula (mm; use com o espaço entre células)', tipo: 'borda' },
        { v: '--rp-cell-radius', rot: 'Cantos arredondados de cada célula (mm)', tipo: 'medida' },
        { v: '--rp-cell-gap', rot: 'Espaço entre as células (mm)', tipo: 'medida' },
        { v: '--rp-table-padding', rot: 'Espaço interno das células (mm)', tipo: 'padding' },
        ...faixa('tbcap', 'Título da tabela (ex.: Lista de Vértices)', 8, '700')
    ] },
    { id: 'layout', nome: 'Título do layout', vars: [...faixa('h1', 'Título', 13, '700'), ...faixa('h2', 'Subtítulo', 9.5, '400')] },
    { id: 'timbre', nome: 'Timbre', vars: [...faixa('tb1', 'Linha 1', 8, '700'), ...faixa('tb2', 'Linha 2', 7.2, '700'), ...faixa('tbn', 'Demais linhas', 6.8, '400')] },
    { id: 'rodape', nome: 'Rodapé', vars: faixa('rodape', 'Rodapé', 7, '400') },
    { id: 'texto', nome: 'Bloco Texto', vars: [...papel('textblock', 'Normal', 7.5, '400', 'normal'), ...papel('textblock-destaque', 'Destaque', 7.5, '700', 'normal'), ...papel('textblock-nota', 'Nota', 6.4, '400', 'italic')] },
    { id: 'mapa', nome: 'Texto do mapa', vars: [
        { v: '--rp-map-label-color', rot: 'Cor dos rótulos dos vértices', tipo: 'cor', padrao: '#ffffff' },
        { v: '--rp-map-label-size', rot: 'Tamanho dos rótulos dos vértices (mm no papel)', tipo: 'medida', un: 'px', padrao: 2.1 }
    ] },
    { id: 'localizacao', nome: 'Mapa de localização', vars: [
        { v: '--rp-loc-mar', rot: 'Fundo (mar e margem)', tipo: 'cor', padrao: '#ffffff' },
        { v: '--rp-loc-vizinhos', rot: 'Municípios vizinhos', tipo: 'cor', padrao: '#e4e4e4' },
        { v: '--rp-loc-estado', rot: 'Estado (UF)', tipo: 'cor', padrao: '#a9a9a9' },
        { v: '--rp-loc-municipio', rot: 'Município destacado', tipo: 'cor', padrao: '#3a3a3a' },
        { v: '--rp-loc-divisa', rot: 'Linhas de divisa entre municípios', tipo: 'cor', padrao: '#ffffff' },
        { v: '--rp-loc-area', rot: 'Área do dado: preenchimento e anel', tipo: 'cor', padrao: '#c0392b' },
        { v: '--rp-loc-area-borda', rot: 'Área do dado: contorno', tipo: 'cor', padrao: '#6d1d14' },
        { v: '--rp-loc-moldura', rot: 'Moldura e marcas de graduação', tipo: 'cor', padrao: '#222222' },
        { v: '--rp-loc-texto', rot: 'Coordenadas da graduação', tipo: 'cor', padrao: '#222222' },
        { v: '--rp-loc-nome', rot: 'Nome do município', tipo: 'cor', padrao: '#111111' },
        { v: '--rp-loc-nome-vizinhos', rot: 'Sigla da UF e nomes dos vizinhos', tipo: 'cor', padrao: '#555555' },
        { v: '--rp-loc-coord-size', rot: 'Tamanho das coordenadas (mm no papel)', tipo: 'medida', un: 'px', padrao: 1.5 },
        { v: '--rp-loc-nome-size', rot: 'Tamanho do nome do município (mm no papel; sigla e vizinhos proporcionais)', tipo: 'medida', un: 'px', padrao: 2.1 }
    ] }
];

export const MODELO = modeloDeTema(GRUPOS, { aplicativo: 'EMILayout' });

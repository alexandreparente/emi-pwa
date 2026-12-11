/**
 * Campos do editor de temas do EMIPhoto: as variáveis --rp-* que um tema pode definir, agrupadas como o editor as mostra
 * (uma aba por grupo). É daqui que saem a lista de variáveis obrigatórias (`obrig`) e as abas do editor.
 * O `css/report.css` usa cada variável, com o valor padrão como alternativa: `var(--rp-cell-border, .15mm solid ...)`.
 * O motor (leitura, escrita e validação do CSS) está em tema-vars.js e theme-css.js, compartilhados com o EMILayout.
 *
 * Cada variável: { v: nome, rot: descrição, tipo, obrig?, padrao? } (tipos em tema-vars.js). O `padrao` é o que o
 * `report.css` usa quando o tema não define a variável.
 */
import { modeloDeTema } from '#nucleo/tema/tema-vars.js';
import { FONTES, ALINH, CAIXA, PESOS, ESTILOS } from '#nucleo/tema/tema-listas.js';

const cor = (v, rot, padrao, extra = {}) => ({ v, rot, tipo: 'cor', obrig: true, padrao, ...extra });

const GRUPOS = [
    { id: 'cores', nome: 'Cores', vars: [
        cor('--rp-bg-color', 'Fundo da página', '#ffffff'),
        cor('--rp-text-color', 'Texto geral (timbre, título, dados do processo, responsáveis)', '#15306e'),
        cor('--rp-border-color', 'Linhas da grade, das células e dos mapas', '#94a3b8'),
        cor('--rp-cell-bg', 'Fundo de cada célula da grade (foto + descrição)', '#f8fafc'),
        cor('--rp-photo-bg', 'Fundo do quadro da foto e do mapa (aparece nas sobras da imagem)', '#f1f5f9'),
        cor('--rp-desc-bg', 'Fundo da descrição da foto', '#f8fafc'),
        cor('--rp-desc-color', 'Texto da descrição da foto', '#0f172a'),
        cor('--rp-section-bg', 'Fundo da faixa de título de seção (use "sem cor" para só a barra ou a linha)', '#f1f5f9', { transp: true }),
        cor('--rp-section-color', 'Texto da faixa de título de seção', '#15306e'),
        cor('--rp-num-color', 'Número da página', '#64748b'),
        cor('--rp-focus-color', 'Contorno ao editar um texto na pré-visualização', '#0ea5e9'),
        { v: '--rp-page-shadow', rot: 'Sombra da página na tela (não sai no PDF)', tipo: 'texto', obrig: true, padrao: '0 20px 25px -5px rgba(0, 0, 0, .5)' }
    ] },
    { id: 'pagina', nome: 'Página', vars: [
        { v: '--rp-font', rot: 'Fonte do relatório (a escolhida em 2. Estilo Visual e Cores tem prioridade)', tipo: 'fonte', padrao: FONTES[0][1] },
        { v: '--rp-page-padding', rot: 'Margens internas da página: cima, direita, baixo, esquerda (mm)', tipo: 'padding', padrao: '10mm 10mm 12mm' },
        { v: '--rp-num-bottom', rot: 'Número da página: distância da borda de baixo (mm)', tipo: 'medida', padrao: 5 },
        { v: '--rp-num-right', rot: 'Número da página: distância da borda direita (mm)', tipo: 'medida', padrao: 10 },
        { v: '--rp-num-size', rot: 'Número da página: tamanho da fonte (pt)', tipo: 'tamanho', padrao: 7 },
        { v: '--rp-num-weight', rot: 'Número da página: peso da fonte', tipo: 'sel', opcoes: PESOS, padrao: '400' }
    ] },
    { id: 'grade', nome: 'Fotos', vars: [
        { v: '--rp-cell-border', rot: 'Moldura de cada célula, foto + descrição (mm)', tipo: 'borda', padrao: '0.15mm solid #94a3b8' },
        { v: '--rp-cell-radius', rot: 'Cantos arredondados da célula (mm)', tipo: 'medida' },
        { v: '--rp-desc-border', rot: 'Linha entre a foto e a descrição (mm)', tipo: 'borda' },
        { v: '--rp-desc-line', rot: 'Descrição: altura das linhas (1,35 = padrão)', tipo: 'numero', padrao: 1.35 },
        { v: '--rp-desc-style', rot: 'Descrição: estilo da fonte', tipo: 'sel', opcoes: ESTILOS, padrao: 'normal' },
        { v: '--rp-desc-padding', rot: 'Descrição: espaço interno (mm)', tipo: 'padding', padrao: '1.6mm 2.2mm' },
        { v: '--rp-desc-bold-color', rot: 'Descrição: cor dos itens em negrito (ex.: "Foto 01")', tipo: 'cor', padrao: '#b91c1c' },
        { v: '--rp-desc-bold-transform', rot: 'Descrição: letras dos itens em negrito', tipo: 'sel', opcoes: CAIXA }
    ] },
    { id: 'secao', nome: 'Faixa de seção', vars: [
        { v: '--rp-section-border-left', rot: 'Barra à esquerda (mm)', tipo: 'borda' },
        { v: '--rp-section-border-bottom', rot: 'Linha embaixo (mm)', tipo: 'borda' },
        { v: '--rp-section-radius', rot: 'Cantos arredondados (mm)', tipo: 'medida', padrao: 1 },
        { v: '--rp-section-padding', rot: 'Espaço interno (mm)', tipo: 'padding', padrao: '1.6mm 3mm' },
        { v: '--rp-section-margin-top', rot: 'Espaço acima (mm)', tipo: 'medida', padrao: 0 },
        { v: '--rp-section-margin-bottom', rot: 'Espaço abaixo (mm)', tipo: 'medida', padrao: 3 },
        { v: '--rp-section-size', rot: 'Tamanho da fonte (pt)', tipo: 'tamanho', padrao: 11 },
        { v: '--rp-section-weight', rot: 'Peso da fonte', tipo: 'sel', opcoes: PESOS, padrao: '700' },
        { v: '--rp-section-align', rot: 'Alinhamento', tipo: 'sel', opcoes: ALINH },
        { v: '--rp-section-transform', rot: 'Letras', tipo: 'sel', opcoes: CAIXA }
    ] },
    { id: 'cabecalho', nome: 'Cabeçalho', vars: [
        { v: '--rp-head-padding-bottom', rot: 'Cabeçalho: espaço abaixo do timbre, antes da linha (mm)', tipo: 'medida' },
        { v: '--rp-head-border', rot: 'Cabeçalho: linha separadora embaixo (mm)', tipo: 'borda' },
        { v: '--rp-timbre1-size', rot: 'Timbre, linha 1: tamanho da fonte (pt)', tipo: 'tamanho', padrao: 9.5 },
        { v: '--rp-timbre1-spacing', rot: 'Timbre, linha 1: espaço entre as letras (mm)', tipo: 'medida' },
        { v: '--rp-timbre2-size', rot: 'Timbre, linha 2: tamanho da fonte (pt)', tipo: 'tamanho', padrao: 8.5 },
        { v: '--rp-timbre2-color', rot: 'Timbre, linha 2: cor do texto', tipo: 'cor', padrao: '#1d4ed8' },
        { v: '--rp-timbren-size', rot: 'Timbre, demais linhas: tamanho da fonte (pt)', tipo: 'tamanho', padrao: 7.5 },
        { v: '--rp-timbren-transform', rot: 'Timbre, demais linhas: letras', tipo: 'sel', opcoes: CAIXA },
        { v: '--rp-title1-size', rot: 'Título, linha 1: tamanho da fonte (pt)', tipo: 'tamanho', padrao: 14 },
        { v: '--rp-title1-spacing', rot: 'Título, linha 1: espaço entre as letras (mm)', tipo: 'medida' },
        { v: '--rp-title1-transform', rot: 'Título, linha 1: letras', tipo: 'sel', opcoes: CAIXA },
        { v: '--rp-titlen-size', rot: 'Título, demais linhas: tamanho da fonte (pt)', tipo: 'tamanho', padrao: 10 },
        { v: '--rp-titlen-weight', rot: 'Título, demais linhas: peso da fonte', tipo: 'sel', opcoes: PESOS, padrao: '700' },
        { v: '--rp-process-padding', rot: 'Dados do processo: espaço interno (mm)', tipo: 'padding' },
        { v: '--rp-process-border', rot: 'Dados do processo: moldura (mm)', tipo: 'borda' },
        { v: '--rp-process-bg', rot: 'Dados do processo: fundo', tipo: 'cor', padrao: '#f8fafc', transp: true }
    ] },
    { id: 'mapa', nome: 'Mapas', vars: [
        { v: '--rp-mapbox-border', rot: 'Moldura do mapa (mm)', tipo: 'borda' },
        { v: '--rp-mapcap-size', rot: 'Legenda: tamanho da fonte (pt)', tipo: 'tamanho', padrao: 8 },
        { v: '--rp-mapcap-style', rot: 'Legenda: estilo da fonte', tipo: 'sel', opcoes: ESTILOS, padrao: 'normal' },
        { v: '--rp-mapcap-align', rot: 'Legenda: alinhamento', tipo: 'sel', opcoes: ALINH },
        { v: '--rp-mapcap-color', rot: 'Legenda: cor do texto', tipo: 'cor', padrao: '#111111' }
    ] },
    { id: 'resp', nome: 'Responsáveis', vars: [
        { v: '--rp-resp-name-size', rot: 'Nome: tamanho da fonte (pt)', tipo: 'tamanho', padrao: 11 },
        { v: '--rp-resp-name-transform', rot: 'Nome: letras', tipo: 'sel', opcoes: CAIXA },
        { v: '--rp-resp-role-style', rot: 'Cargo: estilo da fonte', tipo: 'sel', opcoes: ESTILOS, padrao: 'normal' },
        { v: '--rp-resp-role-color', rot: 'Cargo: cor do texto', tipo: 'cor', padrao: '#475569' },
        { v: '--rp-resp-gap', rot: 'Espaço entre um responsável e outro (mm)', tipo: 'medida', padrao: 10 }
    ] }
];

export const MODELO = modeloDeTema(GRUPOS, { aplicativo: 'EMIPhoto' });

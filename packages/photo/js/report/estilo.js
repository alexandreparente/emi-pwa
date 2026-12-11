import { reportThemeSelect } from '../ui/elementos.js';
import { cssColorToHex } from '../nucleo/util/cor-formato.js';

/**
 * Leitura do estilo do relatório (Card 2): transforma o tema escolhido em um objeto.
 * É lida uma vez por desenho (ver report/options.js) e passada adiante; quem desenha não consulta o DOM.
 * Todas as cores e tamanhos vêm do CSS do tema (os de itens/temas/ e os criados em Configurações > Temas).
 */

/** Tema selecionado (vazio se a lista de temas não carregou: valem então os padrões do CSS das páginas) */
export function currentTheme() {
    return (reportThemeSelect && reportThemeSelect.value) || '';
}

/** Tamanho de fonte (1 = 100%) lido de uma variável do tema; sem valor válido, 1 */
function scaleVar(style, name) {
    const v = parseFloat(style.getPropertyValue(name));
    return Number.isFinite(v) && v > 0 ? v : 1;
}

/**
 * Lê do CSS do tema pronto, em uma página de teste escondida: a cor da tabela (célula), a cor do texto e os
 * tamanhos de fonte (`--rp-doc-scale`, `--rp-section-scale` e `--rp-table-scale`; 1 quando o tema não os define).
 * @returns {{fill: string|null, text: string|null, doc: number, section: number, table: number}}
 */
function themeCss(theme) {
    const probe = document.createElement('div');
    probe.className = 'rpage';
    probe.dataset.theme = theme;
    probe.hidden = true;
    const cell = document.createElement('div');
    cell.className = 'rp-cell';
    probe.appendChild(cell);
    document.body.appendChild(probe);
    const pageStyle = getComputedStyle(probe);
    const out = {
        fill: cssColorToHex(getComputedStyle(cell).backgroundColor),
        text: cssColorToHex(pageStyle.color),
        doc: scaleVar(pageStyle, '--rp-doc-scale'),
        section: scaleVar(pageStyle, '--rp-section-scale'),
        table: scaleVar(pageStyle, '--rp-table-scale')
    };
    probe.remove();
    return out;
}

/**
 * Lê o estilo atual.
 *
 * `mapFillColor` e `mapTextColor` são as cores dos mapas e as escalas são os tamanhos de fonte (1 = 100%),
 * todos lidos do CSS do tema.
 *
 * @returns {{theme: string, mapFillColor: string, mapTextColor: string,
 *   docFontScale: number, sectionFontScale: number, tableFontScale: number}}
 */
export function resolveStyle() {
    const theme = currentTheme();
    const own = themeCss(theme);
    return {
        theme,
        mapFillColor: own.fill || '#ffffff',
        mapTextColor: own.text || '#000000',
        docFontScale: own.doc,
        sectionFontScale: own.section,
        tableFontScale: own.table
    };
}

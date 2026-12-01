import { logoScaleInput, processAlign, processScope, processText, rpCompress, rpFit, rpGap, rpLayout, rpNumber, rpOrient, rpOverview, rpRestart, rpSecMaps, rpSecNumbers, rpSections, rpTitles, tAlign, tScope, timbreText, titleAlign, titleScope, titleText } from '../ui/elementos.js';
import { resolveStyle } from './estilo.js';

/** Níveis de compressão das imagens do relatório: resolução (dpi) e qualidade JPEG */
const COMPRESSION_LEVELS = {
    original: null,
    light: { dpi: 200, q: 0.85 },
    medium: { dpi: 150, q: 0.75 },
    strong: { dpi: 100, q: 0.6 }
};

const splitLines = (text) => text.split('\n').map(l => l.trim()).filter(Boolean);

/** Lê os controles da página e devolve as opções do relatório como um objeto simples */
export function readReportOptions() {
    const [cols, rows] = rpLayout.value.split('x').map(Number);
    const landscape = rpOrient.value === 'landscape';
    return {
        cols,
        rows,
        perPage: cols * rows,
        landscape,
        /** Dimensões da página em mm */
        W: landscape ? 297 : 210,
        H: landscape ? 210 : 297,
        fit: rpFit.value,
        gap: rpGap.value,
        compressKey: rpCompress.value,
        compress: COMPRESSION_LEVELS[rpCompress.value],
        numbering: rpNumber.checked,
        // "Agrupar", "Numerar seções" e "Reiniciar numeração das imagens" só valem com "Exibir títulos de seção" marcado
        titles: rpTitles.checked,
        sections: rpTitles.checked && rpSections.checked,
        // "Numerar seções" (1. , 2. ...) vale com os títulos ligados; não depende de "Agrupar" nem de "Reiniciar numeração das imagens"
        sectionNumbers: rpTitles.checked && rpSecNumbers.checked,
        restart: rpTitles.checked && rpSections.checked && rpRestart.checked,
        sectionMaps: rpSecMaps.checked,
        overview: rpOverview.checked,
        timbre: { lines: splitLines(timbreText.value), scope: tScope.value, align: tAlign.value },
        title: { lines: splitLines(titleText.value), scope: titleScope.value, align: titleAlign.value },
        process: { lines: splitLines(processText.value), scope: processScope.value, align: processAlign.value },
        /** Estilo visual (Card 2), lido uma vez: quem desenha o recebe por aqui */
        style: resolveStyle(),
        textAlign: document.getElementById('report-text-align').value,
        logo: { scale: parseFloat(logoScaleInput.value) / 100 },
        zoomSection: Number(document.getElementById('map-zoom-section').value),
        zoomOverview: Number(document.getElementById('map-zoom-overview').value)
    };
}

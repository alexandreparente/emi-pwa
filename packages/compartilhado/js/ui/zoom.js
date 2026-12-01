const ZOOM_MIN = 0.1, ZOOM_MAX = 3;

/**
 * Zoom e arrasto da pré-visualização, comuns aos dois aplicativos: zoom manual (botões e Ctrl + roda) ou "ajustar à
 * largura". `getWidthMm` devolve a largura da página, para o ajuste automático.
 */
export function createZoom({ viewport, pages, levelLabel, getWidthMm }) {
    let user = null;
    const now = () => parseFloat(pages.style.zoom) || 1;
    const limitar = (z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
    function fit() {
        const px = getWidthMm() * 96 / 25.4;
        const auto = Math.min(1.25, Math.max(0.1, (viewport.clientWidth - 48) / px));
        const z = user == null ? auto : user;
        pages.style.zoom = z;
        levelLabel.textContent = Math.round(z * 100) + '%';
    }
    function init() {
        document.getElementById('rp-zoom-in').addEventListener('click', () => { user = limitar(now() * 1.25); fit(); });
        document.getElementById('rp-zoom-out').addEventListener('click', () => { user = limitar(now() * 0.8); fit(); });
        document.getElementById('rp-zoom-reset').addEventListener('click', () => { user = null; fit(); });
        window.addEventListener('resize', fit);
        viewport.addEventListener('wheel', (e) => {
            if (!(e.ctrlKey || e.metaKey)) return;   // sem Ctrl, a roda rola as páginas
            e.preventDefault();
            user = limitar(now() * (e.deltaY > 0 ? 0.9 : 1.1));
            fit();
        }, { passive: false });
        let pan = null;
        viewport.addEventListener('mousedown', (e) => {
            // textos editáveis (descrição, faixa de título, legenda do mapa) recebem o clique; no resto, arrastar move a página
            if (e.button !== 0 || e.target.closest('[contenteditable="true"]')) return;
            e.preventDefault();
            pan = { x: e.clientX, y: e.clientY, sl: viewport.scrollLeft, st: viewport.scrollTop };
        });
        window.addEventListener('mousemove', (e) => {
            if (!pan) return;
            viewport.scrollLeft = pan.sl - (e.clientX - pan.x);
            viewport.scrollTop = pan.st - (e.clientY - pan.y);
        });
        window.addEventListener('mouseup', () => { pan = null; });
    }
    return { fit, init };
}

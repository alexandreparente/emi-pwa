import { alvosDe, mover, redimensionar } from './grade.js';
import { PAGINA } from './editor-modelos-estado.js';
import { rotuloBloco, margensDe, gradeDe } from '../../nucleo/layout/model.js';
import { marcarEstouros } from '../../nucleo/render/estouro.js';
import { esc } from '../../nucleo/util/texto.js';

/**
 * Canvas do editor: mostra a página (a mesma renderização do layout final, em escala), as margens, a grade e uma
 * camada de edição com um retângulo por bloco: selecionar, arrastar, redimensionar pelas alças, soltar blocos da
 * biblioteca. O zoom muda só a escala da tela (px por mm); as medidas do modelo não mudam.
 */
const MM = 96 / 25.4;
const ALCAS = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

export function criarCanvas(vp, estado, { paginas, aoGeometria = () => {}, aoRenderizar = () => {} }) {
    let k = 2, ajustado = true, dims = { w: 297, h: 420 };
    vp.replaceChildren();   // cada abertura do editor cria um canvas novo: sem isso as páginas se acumulam
    const palco = document.createElement('div'); palco.className = 'ed-palco'; vp.appendChild(palco);
    const margemPx = 24;   // = --ui-espaco-8: editor-modelos.css desconta esta margem da folga dos botões flutuantes

    function paginaHtml() {
        const out = paginas(estado.modelo);
        dims = out.pagina;
        const v = estado.vista;
        const i = Math.max(0, out.ids.indexOf(v));
        return out.paginas[i] || '';
    }

    function ajustar() {
        const d = dims;
        const cs = getComputedStyle(vp), folga = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);   // espaço dos botões flutuantes (editor.css)
        k = Math.max(0.3, Math.min((vp.clientWidth - 2 * margemPx) / d.w, (vp.clientHeight - folga - 2 * margemPx) / d.h));
        ajustado = true;
    }

    function render() {
        const html = paginaHtml(), m = estado.modelo, g = gradeDe(m.pagina), mg = margensDe(m.pagina), d = dims;
        if (ajustado) ajustar();
        const grade = g.visivel && g.dx * k >= 3 && g.dy * k >= 3
            ? `background-image:linear-gradient(to right,rgba(0,90,200,.18) 1px,transparent 1px),linear-gradient(to bottom,rgba(0,90,200,.18) 1px,transparent 1px);background-size:${g.dx * k}px ${g.dy * k}px;` : '';
        const blocos = estado.blocosDaVista();
        const sel = estado.selecionado;
        palco.style.width = d.w * k + 2 * margemPx + 'px'; palco.style.height = d.h * k + 2 * margemPx + 'px';
        palco.innerHTML = `<div class="ed-pg" style="left:${margemPx}px;top:${margemPx}px;width:${d.w * k}px;height:${d.h * k}px">
<div class="ed-prev" style="width:${d.w}mm;height:${d.h}mm;transform:scale(${k / MM})">${html}</div>
<div class="ed-ov" style="${grade}">
<div class="ed-mg" style="left:${mg.e * k}px;top:${mg.s * k}px;width:${(d.w - mg.e - mg.d) * k}px;height:${(d.h - mg.s - mg.i) * k}px"></div>
${blocos.map(b => `<div class="ed-bk${sel === b.id ? ' sel' : ''}" data-id="${esc(b.id)}" style="${pos(b)}"><span class="ed-rot">${esc(rotuloBloco(b))}</span>${sel === b.id ? ALCAS.map(a => `<i class="ed-h ${a}" data-alca="${a}"></i>`).join('') : ''}</div>`).join('')}
<div class="ed-guia v" hidden></div><div class="ed-guia h" hidden></div></div></div>`;
        const estouros = marcarEstouros(palco.querySelector('.ed-prev'));
        palco.querySelectorAll('.ed-bk').forEach(el => el.classList.toggle('estouro', estouros.includes(el.dataset.id)));
        aoRenderizar(estouros);
    }
    const pos = (b) => `left:${b.x * k}px;top:${b.y * k}px;width:${b.w * k}px;height:${b.h * k}px`;

    /* ---- arrastar / redimensionar / panorâmica ---- */
    palco.addEventListener('pointerdown', (ev) => {
        const ov = palco.querySelector('.ed-ov'); if (!ov || !ov.contains(ev.target)) return;
        const alcaEl = ev.target.closest('.ed-h'), bkEl = ev.target.closest('.ed-bk');
        if (!bkEl) { estado.selecionar(PAGINA); iniciarPan(ev); return; }
        const id = bkEl.dataset.id;
        if (estado.selecionado !== id) { estado.selecionar(id); }
        const b = estado.bloco(id); if (!b) return;
        ev.preventDefault();
        const orig = { x: b.x, y: b.y, w: b.w, h: b.h }, x0 = ev.clientX, y0 = ev.clientY, m = estado.modelo, grade = gradeDe(m.pagina);
        const outros = estado.blocosDaVista().filter(o => o.id !== id);
        const alvos = alvosDe(dims, margensDe(m.pagina), outros), alca = alcaEl && alcaEl.dataset.alca;
        let mexeu = false;
        const el = () => palco.querySelector(`.ed-bk[data-id="${CSS.escape(id)}"]`), prevEl = () => palco.querySelector(`.ed-prev .bk[data-bloco="${CSS.escape(id)}"]`);
        const move = (e2) => {
            const dx = (e2.clientX - x0) / k, dy = (e2.clientY - y0) / k;
            const r = alca ? redimensionar(orig, alca, dx, dy, dims, grade, alvos) : mover(orig, dx, dy, dims, grade, alvos);
            mexeu = true;
            estado.geometriaSilenciosa(id, r.rect);
            const o = el(); if (o) o.style.cssText = pos(r.rect);
            const p = prevEl(); if (p) { p.style.left = r.rect.x + 'mm'; p.style.top = r.rect.y + 'mm'; p.style.width = r.rect.w + 'mm'; p.style.height = r.rect.h + 'mm'; }
            guias(r.guias);
            aoGeometria(id, r.rect);
        };
        const fim = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', fim); if (mexeu) { estado.confirmar(); } else guias({ x: [], y: [] }); };
        window.addEventListener('pointermove', move); window.addEventListener('pointerup', fim);
    });
    function guias(g) {
        const v = palco.querySelector('.ed-guia.v'), h = palco.querySelector('.ed-guia.h'); if (!v) return;
        v.hidden = !g.x.length; if (g.x.length) v.style.left = g.x[0] * k + 'px';
        h.hidden = !g.y.length; if (g.y.length) h.style.top = g.y[0] * k + 'px';
    }
    function iniciarPan(ev) {
        const x0 = ev.clientX, y0 = ev.clientY, sx = vp.scrollLeft, sy = vp.scrollTop;
        const mv = (e) => { vp.scrollLeft = sx - (e.clientX - x0); vp.scrollTop = sy - (e.clientY - y0); };
        const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
        window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
    }

    /* ---- soltar da biblioteca ---- */
    palco.addEventListener('dragover', (ev) => { if (ev.dataTransfer.types.includes('text/x-bloco')) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; } });
    palco.addEventListener('drop', (ev) => {
        const tipo = ev.dataTransfer.getData('text/x-bloco'); if (!tipo) return;
        ev.preventDefault();
        const pg = palco.querySelector('.ed-pg').getBoundingClientRect();
        estado.adicionar(tipo, { x: (ev.clientX - pg.left) / k, y: (ev.clientY - pg.top) / k });
    });

    /* ---- zoom (só a escala da tela) ---- */
    const zoom = (f) => { ajustado = false; k = Math.min(12, Math.max(0.3, k * f)); render(); };
    vp.onwheel = (ev) => { if (!ev.ctrlKey) return; ev.preventDefault(); zoom(ev.deltaY < 0 ? 1.1 : 1 / 1.1); };
    return {
        render, zoomIn: () => zoom(1.25), zoomOut: () => zoom(0.8), ajustar: () => { ajustado = true; render(); },
        zoomPct: () => Math.round(k / (MM) * 100), get k() { return k; }, get dims() { return dims; }
    };
}

import { TIPOS } from '../../nucleo/blocos/tipos.js';
import { PAGINAS } from '../../nucleo/blocos/tipos.js';
import { rotuloBloco, margensDe, gradeDe, pageDims } from '../../nucleo/layout/model.js';
import { PAGINA } from './editor-modelos-estado.js';
import { esc } from '../../nucleo/util/texto.js';
import { initSelects } from '#interface/componentes/govbr-ds-mod/select/select.js';

/**
 * Painel de propriedades: da página (formato, orientação, margens, grade) ou do bloco selecionado
 * (X, Y, largura, altura e os campos do esquema do tipo). Gera o formulário a partir do esquema,
 * então um tipo novo de bloco não exige código aqui.
 */
const num = (id, rotulo, v, extra = '') => `<div class="br-input small ed-f"><label for="${id}">${esc(rotulo)}</label><input id="${id}" type="number" step="${extra.passo ?? 0.5}" ${extra.min != null ? `min="${extra.min}"` : ''} ${extra.max != null ? `max="${extra.max}"` : ''} value="${v ?? ''}">${extra.ajuda ? `<small class="ed-ajuda">${esc(extra.ajuda)}</small>` : ''}</div>`;
const sel = (id, rotulo, v, ops, ajuda) => `<div class="select-field ed-f"><label for="${id}">${esc(rotulo)}</label><select data-br-select id="${id}">${ops.map(([k, t]) => `<option value="${esc(k)}"${String(k) === String(v) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>${ajuda ? `<small class="ed-ajuda">${esc(ajuda)}</small>` : ''}</div>`;
const chk = (id, rotulo, v) => `<div class="br-checkbox small ed-f"><input id="${id}" type="checkbox"${v ? ' checked' : ''}><label for="${id}">${esc(rotulo)}</label></div>`;
const txt = (id, rotulo, v) => `<div class="br-input small ed-f"><label for="${id}">${esc(rotulo)}</label><input id="${id}" type="text" maxlength="400" value="${esc(v ?? '')}"></div>`;
const multi = (id, rotulo, v) => `<div class="br-textarea ed-f"><label for="${id}">${esc(rotulo)}</label><textarea id="${id}" rows="4" maxlength="2000">${esc(v ?? '')}</textarea></div>`;

/** Reduz a imagem para caber no modelo (lado maior de 900 px, PNG/JPEG) e devolve um data URL */
async function lerImagem(arq, maxPx = 900) {
    const bmp = await createImageBitmap(arq);
    const k = Math.min(1, maxPx / Math.max(bmp.width, bmp.height)), cv = document.createElement('canvas');
    cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    const png = cv.toDataURL('image/png');
    return png.length < 250000 ? png : cv.toDataURL('image/jpeg', 0.85);
}

export function montarPropriedades(el, estado, aviso) {
    const m = estado.modelo;
    if (estado.selecionado === PAGINA || !estado.bloco(estado.selecionado)) {
        const p = m.pagina, mg = margensDe(p), g = gradeDe(p), d = pageDims(p);
        el.innerHTML = `<h4>Página <small>${d.w}×${d.h} mm</small></h4>
${sel('pg-tam', 'Formato', p.tamanho, Object.keys(PAGINAS).map(k => [k, k]))}${sel('pg-ori', 'Orientação', p.orientacao, [['retrato', 'Retrato'], ['paisagem', 'Paisagem']])}
<fieldset><legend>Margens (mm)</legend><div class="ed-2">${num('pg-ms', 'Superior', mg.s, { min: 0 })}${num('pg-mi', 'Inferior', mg.i, { min: 0 })}${num('pg-me', 'Esquerda', mg.e, { min: 0 })}${num('pg-md', 'Direita', mg.d, { min: 0 })}</div></fieldset>
<fieldset><legend>Grade (mm)</legend><div class="ed-2">${num('pg-dx', 'Espaçamento horizontal', g.dx, { min: 0.5 })}${num('pg-dy', 'Espaçamento vertical', g.dy, { min: 0.5 })}</div>${chk('pg-vis', 'Mostrar grade', g.visivel)}${chk('pg-snap', 'Ajustar à grade (snap)', g.snap)}</fieldset>`;
        initSelects(el);
        const liga = (id, fn, evento = 'input') => el.querySelector('#' + id).addEventListener(evento, (ev) => fn(ev.target));
        liga('pg-tam', t => estado.pagina({ tamanho: t.value }), 'change'); liga('pg-ori', t => estado.pagina({ orientacao: t.value }), 'change');
        [['pg-ms', 's'], ['pg-mi', 'i'], ['pg-me', 'e'], ['pg-md', 'd']].forEach(([id, k]) => liga(id, t => { const v = parseFloat(t.value); if (v >= 0) estado.pagina({ margens: { [k]: v } }, 'mg' + k); }));
        [['pg-dx', 'dx'], ['pg-dy', 'dy']].forEach(([id, k]) => liga(id, t => { const v = parseFloat(t.value); if (v >= 0.5) estado.pagina({ grade: { [k]: v } }, 'gr' + k); }));
        liga('pg-vis', t => estado.pagina({ grade: { visivel: t.checked } }), 'change'); liga('pg-snap', t => estado.pagina({ grade: { snap: t.checked } }), 'change');
        return;
    }
    const b = estado.bloco(estado.selecionado), def = TIPOS[b.tipo], d = pageDims(m.pagina);
    const campos = def.esquema.map(c => {
        const id = 'pr-' + c.k, v = (b.props || {})[c.k] ?? (def.padrao.props || {})[c.k];
        if (c.tipo === 'num') return num(id, c.rotulo, v, c);
        if (c.tipo === 'bool') return chk(id, c.rotulo, v);
        if (c.tipo === 'sel') return sel(id, c.rotulo, v, typeof c.opcoes === 'function' ? c.opcoes(m) : c.opcoes, c.ajuda);
        if (c.tipo === 'multi') return multi(id, c.rotulo, v);
        if (c.tipo === 'imagem') return `<div class="ed-f"><span>${esc(c.rotulo)}</span><input id="${id}" type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp">${v ? `<img class="ed-mini" src="${esc(v)}" alt=""><button type="button" class="br-button secondary small" id="${id}-x">Remover imagem</button>` : ''}</div>`;
        return txt(id, c.rotulo, v);
    }).join('');
    el.innerHTML = `<h4>${esc(rotuloBloco(b))} <small>${esc(def.nome)}</small></h4>${def.ligado ? `<p class="ed-lig">Ligado a: ${esc(def.ligado)}</p>` : ''}
<div class="ed-2">${num('bk-x', 'X (mm)', b.x, { min: 0, max: d.w })}${num('bk-y', 'Y (mm)', b.y, { min: 0, max: d.h })}${num('bk-w', 'Largura (mm)', b.w, { min: 1, max: d.w })}${num('bk-h', 'Altura (mm)', b.h, { min: 1, max: d.h })}</div>${campos}`;
    initSelects(el);
    ['x', 'y', 'w', 'h'].forEach(k => el.querySelector('#bk-' + k).addEventListener('input', (ev) => {
        const v = parseFloat(ev.target.value); if (!isFinite(v)) return;
        const r = { x: b.x, y: b.y, w: b.w, h: b.h }; r[k] = v;
        r.w = Math.min(Math.max(1, r.w), d.w); r.h = Math.min(Math.max(1, r.h), d.h);
        r.x = Math.min(Math.max(0, r.x), d.w - r.w); r.y = Math.min(Math.max(0, r.y), d.h - r.h);
        estado.geometria(b.id, r, 'g' + k);
    }));
    def.esquema.forEach(c => {
        const inp = el.querySelector('#pr-' + c.k); if (!inp) return;
        if (c.tipo === 'imagem') {
            inp.addEventListener('change', async () => { try { if (inp.files[0]) estado.propriedade(b.id, c.k, await lerImagem(inp.files[0])); } catch (e) { aviso('Não foi possível ler a imagem: ' + e.message); } });
            const x = el.querySelector('#pr-' + c.k + '-x'); if (x) x.addEventListener('click', () => estado.propriedade(b.id, c.k, ''));
        } else if (c.tipo === 'bool') inp.addEventListener('change', () => estado.propriedade(b.id, c.k, inp.checked));
        else if (c.tipo === 'sel') inp.addEventListener('change', () => estado.propriedade(b.id, c.k, c.numero ? Number(inp.value) : inp.value));
        else if (c.tipo === 'num') inp.addEventListener('input', () => { const v = parseFloat(inp.value); if (isFinite(v)) estado.propriedade(b.id, c.k, v, 'p' + c.k); });
        else inp.addEventListener('input', () => estado.propriedade(b.id, c.k, inp.value, 'p' + c.k));
    });
}

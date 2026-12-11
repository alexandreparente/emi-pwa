import { registrarRender } from './blocos-registro.js';
import { blocosDo } from '../layout/model.js';
import { esc } from '../util/texto.js';
import { formatarDataHora } from '#nucleo/util/data.js';
import { TIPOS } from './tipos.js';

const AL = { left: 'left', center: 'center', right: 'right' };
const linhas = (t) => String(t || '').split('\n').map(esc).join('<br>');

registrarRender('titulo', (b, { st, modelo }) => {
    // um só texto, como no EMIPhoto: a 1ª linha é o título (h1) e cada linha seguinte, um subtítulo (h2)
    const l = String(st.titulo || modelo.textos.titulo || '').split('\n').map(s => s.trim()).filter(Boolean);
    if (!l.length) return null;
    const al = AL[(b.props || {}).alinh] || 'center';
    return `<div class="ttl"><h1 style="text-align:${al}">${esc(l[0])}</h1>${l.slice(1).map(t => `<h2 style="text-align:${al}">${esc(t)}</h2>`).join('')}</div>`;
});

registrarRender('timbre', (b, { st }) => {
    const l = String(st.timbre || '').split('\n').map(s => s.trim()).filter(Boolean);
    if (!l.length) return null;
    return `<div class="timbre" style="text-align:${AL[(b.props || {}).alinh] || 'center'}">${l.map((t, i) => `<span class="tb${i < 2 ? i + 1 : 'n'}">${esc(t)}</span>`).join('')}</div>`;
});

registrarRender('logotipo', (b, { st, modelo }) => {
    // o 1º bloco Logotipo do modelo mostra o 1º logotipo da lista do card 5, o 2º bloco o 2º, e assim por diante
    const i = blocosDo(modelo, 'logotipo').findIndex(x => x.id === b.id);
    const logo = (Array.isArray(st.logos) ? st.logos : [])[i];
    return logo ? `<div class="logos"><img class="logo" src="${esc(logo.src)}" alt="" style="max-width:100%"></div>` : null;
});

registrarRender('texto', (b) => {
    const p = { ...TIPOS.texto.padrao.props, ...(b.props || {}) };
    if (!String(p.texto || '').trim()) return null;
    const papel = ['destaque', 'nota'].includes(p.papel) ? p.papel : 'normal';
    return `<div class="txt txt-${papel}" style="text-align:${AL[p.alinh] || 'left'}">${linhas(p.texto)}</div>`;
});

registrarRender('imagem', (b) => {
    const p = b.props || {};
    if (!p.src) return null;
    return `<img class="img-bk" src="${esc(p.src)}" alt="" style="object-fit:${p.ajuste === 'cover' ? 'cover' : 'contain'}">`;
});

registrarRender('moldura', () => '<div class="mold"></div>');

registrarRender('rodape', (b, { st, n, total }) => {
    const p = { ...TIPOS.rodape.padrao.props, ...(b.props || {}) };
    const pos = (v) => (['left', 'center', 'right'].includes(v) ? v : 'left');
    const slots = { left: [], center: [], right: [] };
    const dh = [p.local ? String(st.respLocal || '').trim() : '', p.dataHora ? formatarDataHora(st.agora || new Date(), p.formatoDataHora) : ''].filter(Boolean).join(', ');
    if (dh) slots[pos(p.posData)].push(dh);
    const pag = p.numeroPagina && p.totalPaginas ? `${n} / ${total}` : p.numeroPagina ? String(n) : p.totalPaginas ? String(total) : '';
    if (pag) slots[pos(p.posPagina)].push(pag);
    return `<div class="rod">${['left', 'center', 'right'].map(k => `<span style="text-align:${k}">${slots[k].map(esc).join(' · ')}</span>`).join('')}</div>`;
});

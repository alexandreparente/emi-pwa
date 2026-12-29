import { registrarRender } from './blocos-registro.js';
import { esc } from '../util/texto.js';
import { simboloSvg } from '#nucleo/vector/estilo-camada.js';
import { simboloFixo, municipiosDoMapa } from '../camadas/camadas-ordem.js';
import { nomeFixa, legendaFixa } from '../camadas/estilo-fixas.js';
import { formatarData } from '#nucleo/util/data.js';
import { parseDate } from '#nucleo/util/data.js';
import { TIPOS } from './tipos.js';
import { dadosDoBloco, BLOCOS_DADOS } from '../util/dados-blocos.js';
import { resolverDado } from '../util/dados-auto.js';
import { tituloBloco } from './titulo.js';
import { imagensDoLayout } from '../layout/imagens.js';

const linhas = (t) => String(t || '').split('\n').map(esc).join('<br>');
const TITULOS = { dados: 'Dados', caracterizacao: 'Caracterização da área', car: 'Dados do CAR' };

registrarRender('dados', (b, { doc, st }) => {
    // a lista do card 7 manda: o centroide e as áreas calculadas entram nela e seguem a ordem do usuário; uma seção por grupo
    const secoes = BLOCOS_DADOS.map(({ id: g }) => {
        const itens = dadosDoBloco(st.dados, g).map(d => resolverDado(d, { st, doc })).filter(x => x && x.valor);
        return itens.length ? tituloBloco({ id: b.id + ':' + g }, st, TITULOS[g]) + itens.map(({ rotulo, valor }) => `<p><span class="k">${esc(rotulo)}:</span> ${esc(valor)}</p>`).join('') : '';
    }).filter(Boolean);
    return secoes.length ? `<section class="bl dados">${secoes.join('')}</section>` : null;
});

registrarRender('legenda', (b, { doc, st }) => {
    if (!doc) return null;
    // uma linha por camada, na ordem do card 1 (camadas de arquivo e fixas): o centróide só em polígonos, os vértices se alguma camada gera a tabela e a divisão municipal se está visível
    const item = (svg, rotulo) => `<div class="lg-i">${svg}<span>${esc(rotulo)}</span></div>`;
    const porId = new Map(doc.camadas.map(c => [c.id, c]));
    const itens = (doc.ordem || []).map(id => {
        if (porId.has(id)) { const c = porId.get(id); return c.legenda !== false ? item(simboloSvg(c.estilo, c.tipo), c.nome) : ''; }
        const fx = (ok) => (ok && legendaFixa(st.estiloFixas, id) ? item(simboloFixo(id, { estilos: st.estiloFixas }), nomeFixa(st.estiloFixas, id)) : '');
        if (id === '@centroide') return fx(doc.temCentroide);
        if (id === '@vertices') return fx(doc.areas.length);
        if (id === '@municipios') return fx(municipiosDoMapa(st, doc));
        return '';
    }).filter(Boolean);
    const cols = st.legendaColunas ?? Math.min(4, Math.max(1, Math.round(Number((b.props || {}).colunas) || 1)));
    const esp = (b.props || {}).espacamento, mm = esp === '' || esp == null || !isFinite(Number(esp)) ? 2 : Math.min(10, Math.max(0, Number(esp)));   // espaço entre as caixas dos itens (padrão 2 mm)
    return `<section class="bl">${tituloBloco(b, st, (b.props || {}).titulo)}<div class="lg-g${cols > 1 ? ' lg-cols' : ''}" style="--lg-esp:${mm}mm${cols > 1 ? `;grid-template-columns:repeat(${cols},1fr)` : ''}">${itens.join('')}</div></section>`;
});

registrarRender('fontes', (b, { st }) => {
    // só aparece com fontes informadas pelo usuário (card 9); sem elas, é quadro cinza como os demais blocos
    const txt = (st.fontesLista || []).join('\n');
    if (!String(txt || '').trim()) return null;
    return `<section class="bl">${tituloBloco(b, st, (b.props || {}).titulo)}<p class="fn">${linhas(txt)}</p></section>`;
});

registrarRender('cenas', (b, { modelo, st }) => {
    // na ordem dos mapas (o par ligado dá as duas cenas); arquivo local não tem cena
    const it = imagensDoLayout(modelo, st.imagens).flatMap(([b, v]) => [v.im, v.par].filter(Boolean).map(im => [b, im])).filter(([, v]) => v.item || v.provider);
    if (!it.length) return null;
    return `<section class="bl">${tituloBloco(b, st, (b.props || {}).titulo)}<p class="fn mono">${it.map(([, v]) => esc(v.tipo === 'xyz' ? v.provider.name : v.item.cena)).join('<br>')}</p></section>`;
});

registrarRender('notas', (b, { st }) => {
    // o texto vem do card 10 (Notas do Mapa), um por bloco; sem texto é quadro cinza como os demais blocos
    const txt = String((st.notas || {})[b.id] || '');
    if (!txt.trim()) return null;
    return `<section class="bl">${tituloBloco(b, st, (b.props || {}).titulo)}<p class="nt">${linhas(txt)}</p></section>`;
});

registrarRender('responsavel', (b, { st }) => {
    const p = { ...TIPOS.responsavel.padrao.props, ...(b.props || {}) }, lista = st.respList || [];
    const local = p.local ? String(st.respLocal || '').trim() : '', data = p.data ? formatarData(parseDate(st.respData), p.formatoData) : '';
    const linha = [local, data].filter(Boolean).join(', ');
    // a data já vem preenchida com o dia de hoje: sozinha ela não conta; sem responsável nem local, é quadro cinza
    if (!lista.length && !String(st.respLocal || '').trim()) return null;
    const al = ['left', 'center', 'right'].includes(p.posicao) ? p.posicao : 'left', ass = ['left', 'center', 'right'].includes(p.posAssinatura) ? p.posAssinatura : 'left';
    return `<section class="bl">${tituloBloco(b, st, p.titulo)}${linha ? `<p style="text-align:${al}">${esc(linha)}</p>` : ''}${lista.map(r => `<p class="ass-esp">&nbsp;</p><p style="text-align:${ass}"><b>${esc(r.name)}</b>${r.role ? '<br>' + linhas(r.role) : ''}</p>`).join('')}</section>`;
});

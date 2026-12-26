import { fromUtm } from '#nucleo/geo/utm.js';
import { localizar, localizacaoSvg, extensaoMunicipio } from '../nucleo/geo/ibge.js';
import { malhaDoPonto, malhaDaExtensao } from './malha-ibge.js';
import { blocosDo } from '../nucleo/layout/model.js';
import { gradeDe, molduraDe } from '../nucleo/render/moldura.js';
import { areaLocalizacao, TITULO_BLOCO_H } from '../nucleo/layout/blocos-geom.js';
import { renderDados } from './dados-cartao.js';
import { state } from '../nucleo/aplicativo-estado.js';

/** Localização: mapa de localização do município e item automático "Município" (malha IBGE offline, dividida por estado e carregada só quando o modelo precisa) */


/** Altura real (mm) do título do bloco de localização na tela: o tema pode aumentá-la (--rp-title-padding, --rp-title-border, --rp-block-gap...) e o mapa ocupa o resto */
export function medirTituloLocalizacao() {
    const h = document.querySelector('#report-pages .bk-localizacao .bl h4'), mapa = h && h.parentElement.querySelector('.loc.map'), pg = h && h.closest('.rpage');
    if (!mapa || !pg) return;
    const pxPorMm = pg.getBoundingClientRect().width / pg.offsetWidth * (96 / 25.4);   // escala da tela (zoom) × px de layout por mm
    const mm = Math.round((mapa.getBoundingClientRect().top - h.getBoundingClientRect().top) / pxPorMm * 10) / 10;
    if (mm > 0 && Math.abs(mm - (state.tituloH ?? TITULO_BLOCO_H)) > 0.15) state.tituloH = mm;
}
/** Anéis [lon, lat] destacados no mapa de localização: o polígono da área ou o quadro do mapa (retângulo do mapa principal) */
function areasLocalizacao(doc, b) {
    if ((b.props || {}).exibir !== 'quadro') return doc.principal.map(p => p.ll.map(q => [q[1], q[0]]));
    const q = doc.quadro, n = 8, pts = [];
    const lado = (x0, y0, x1, y1) => { for (let i = 0; i < n; i++) pts.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]); };
    lado(q.x0, q.y0, q.x1, q.y0); lado(q.x1, q.y0, q.x1, q.y1); lado(q.x1, q.y1, q.x0, q.y1); lado(q.x0, q.y1, q.x0, q.y0);
    return [pts.map(([e, nn]) => { const g = fromUtm(e, nn, doc.zone, doc.south); return [g.lon, g.lat]; })];
}
export async function atualizarLocalizacao(agendar) {
    const doc = state.doc, blocos = blocosDo(state.modelo, 'localizacao');
    if (!doc || !blocos.length) return;
    state.localizacoes = state.localizacoes || {};
    const ptKey = doc.centroide.lat.toFixed(5) + ',' + doc.centroide.lon.toFixed(5);
    const pendentes = blocos.filter(b => {
        const ar = areaLocalizacao(b, state.tituloH ?? TITULO_BLOCO_H), lado = Math.round(ar.w * 10) / 10, alt = Math.round(ar.h * 10) / 10, chave = [ptKey, lado, alt, b.props.enquadramento, b.props.exibir === 'quadro' ? 'quadro:' + [doc.quadro.x0, doc.quadro.y0, doc.quadro.x1, doc.quadro.y1].map(Math.round).join(',') : 'poligono', state.decorarLocalizacao ? gradeDe(state.grade) + molduraDe(state.moldura) : 'simples'].join('@'), a = state.localizacoes[b.id];
        if (a && (a.chave === chave || a.carregando === chave)) return false;
        state.localizacoes[b.id] = { chave, carregando: chave, lado, alt };
        return true;
    });
    if (!pendentes.length) return;
    const pedidos = new Map(pendentes.map(b => [b.id, state.localizacoes[b.id]]));
    try {
        const daUf = await malhaDoPonto(doc.centroide.lat, doc.centroide.lon);
        const l = localizar(daUf, doc.centroide.lat, doc.centroide.lon);
        const estilo = state.decorarLocalizacao ? { grade: gradeDe(state.grade), moldura: molduraDe(state.moldura) } : {};
        await Promise.all(pendentes.map(async (b) => {
            const a = pedidos.get(b.id), estado = b.props.enquadramento === 'estado', areas = l ? areasLocalizacao(doc, b) : [];
            // o quadro do município mostra também os vizinhos, que podem ser de outra UF
            const malhaIbge = !l || estado ? daUf : await malhaDaExtensao(extensaoMunicipio(l, areas, a.lado, a.alt, estilo));
            if (state.localizacoes[b.id] !== a) return;   // outro pedido mais novo
            state.localizacoes[b.id] = l ? { chave: a.chave, municipio: l.municipio, uf: l.uf, codigo: l.codigo, distDivisaM: l.distDivisaM,
                svg: localizacaoSvg(malhaIbge, l, areas, a.lado, 2, estado ? 'estado' : 'municipio', a.alt, { ...estilo, exibir: b.props.exibir === 'quadro' ? 'quadro' : 'poligono' }) }
                : { chave: a.chave, erro: 'O centroide da área está fora dos municípios da malha do IBGE.' };
        }));
    } catch (e) { pedidos.forEach((a, id) => { if (state.localizacoes[id] === a) state.localizacoes[id] = { chave: a.chave, erro: 'Malha do IBGE indisponível: ' + e.message }; }); }
    agendar();
}

/** Município do centroide (malha do IBGE), para o item automático "Município" da lista da seção Dados */
export async function atualizarMunicipio(agendar) {
    const doc = state.doc;
    if (!state.dados.some(d => d.auto === 'municipio') || !doc || !doc.temCentroide) return;
    const chave = doc.centroide.lat.toFixed(5) + ',' + doc.centroide.lon.toFixed(5);
    if (state.municipio && state.municipio.chave === chave) return;
    state.municipio = { chave, valor: '' };
    try {
        const l = localizar(await malhaDoPonto(doc.centroide.lat, doc.centroide.lon), doc.centroide.lat, doc.centroide.lon);
        if (state.municipio.chave !== chave) return;   // outro pedido mais novo
        state.municipio = { chave, valor: l ? l.municipio + ' - ' + l.uf : '' };
    } catch { state.municipio = { chave, valor: '' }; }   // sem a malha, o item fica vazio e o usuário o preenche; o aviso já aparece no bloco de localização
    renderDados(); agendar();
}

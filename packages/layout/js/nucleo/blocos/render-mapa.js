import { registrarRender } from './blocos-registro.js';
import { esc } from '../util/texto.js';
import { mapSvg } from '../render/map-svg.js';
import { scaleBarSvg, modeloEscala } from '../render/escala-svg.js';
import { formatNumberPt } from '#nucleo/geo/coordenadas-formato.js';
import { legendaValores, preencher } from '../stac/client.js';
import { tituloBloco } from './titulo.js';
import { ordemDoMapa } from '../layout/model.js';
import { vagaDoMapa, itemDoPar } from '../layout/imagens.js';
import { TIPOS } from './tipos.js';
import { linhasDoCalculo, semLinhaDeCalculo } from '../util/calculo-texto.js';
import { MEDIDAS_PADRAO } from '../medidas-opcoes.js';
import { municipiosDoMapa } from '../camadas/camadas-ordem.js';

const linhas = (t) => String(t || '').split('\n').map(esc).join('<br>');

registrarRender('mapa', (b, { modelo, doc, st }) => {
    if (!doc) return null;
    const fr = doc.molduras.find(m => m.id === b.id);
    if (!fr) return null;
    const vaga = vagaDoMapa(modelo, st.imagens, b.id), im = vaga && vaga.im;
    // par ligado (diferença de duas datas): a legenda dá o período e as duas cenas
    const itemLegenda = vaga && vaga.par ? itemDoPar(vaga.im, vaga.par) : im && im.item;
    const pend = !im || !(im.item || im.provider || im.arquivo) ? 'sem imagem de fundo' : im.erro ? 'falha ao carregar a imagem: ' + im.erro : im.carregando ? (im.url ? 'atualizando imagem…' : 'carregando imagem…') : '';
    const n = ordemDoMapa(b);   // Imagem 1 é a do mapa de ordem 1
    const cap = !fr.legendaAltura || !im ? '' : im.tipo === 'xyz' ? `Imagem ${n}: ${im.provider.credit || im.provider.name}.` : im.item ? preencher(modelo.legendaImagem, { n, nome: fr.nome, ...legendaValores(itemLegenda, im.fonte) }) : '';
    return `<div class="mf">${mapSvg(doc, fr, { imagemUrl: im && im.url, pendente: pend, grade: st.grade, moldura: st.moldura, municipios: municipiosDoMapa(st, doc), estiloFixas: st.estiloFixas })}</div>${fr.legendaAltura ? `<div class="cap" style="height:${fr.legendaAltura}mm">${esc(cap)}</div>` : ''}`;
});

registrarRender('localizacao', (b, { st }) => {
    const L = (st.localizacoes || {})[b.id];
    if (!L) return null;
    if (!L.svg) return { ph: L.erro || 'carregando malha do IBGE…' };
    const p = b.props || {};
    return `<section class="bl locb">${tituloBloco(b, st, p.titulo ?? 'Localização')}<div class="loc map">${L.svg}</div></section>`;
});

// mostra a seta do topo da lista (card Decorações do Mapa); lista vazia = quadro cinza
registrarRender('norte', (b, { doc, st }) => {
    // todos os blocos Norte do modelo usam a mesma seta (st.norte)
    const n = doc ? st.norte : null;
    return n ? `<div class="esc"><img class="north-img" src="${esc(n.src)}" alt="Seta de norte"></div>` : null;
});
registrarRender('escala', (b, { doc, st }) => {
    if (!doc) return null;
    // tamanho (mm) = comprimento da barra na folha: entre o mínimo e o máximo do bloco, e nunca além da largura do bloco (menos os 12 mm dos números nas pontas)
    const p = { ...TIPOS.escala.padrao.props, ...(b.props || {}) }, teto = Math.max(10, b.w - 12);
    const max = Math.min(Math.max(5, Number(p.tamanhoMax) || teto), teto), min = Math.min(Math.max(0, Number(p.tamanhoMin) || 0), max);
    return `<div class="esc">${scaleBarSvg(doc.escala, max, modeloEscala(st.escalasGraficas, st.escalaModelo), st.escalaSubdiv, min)}</div>`;
});

registrarRender('dadosCartograficos', (b, { doc, modelo, st }) => {
    if (!doc) return null;
    const p = b.props || {};
    const ref = preencher(modelo.referencia || '', { zona: doc.zone, hemisferio: doc.south ? 'S' : 'N' });
    const calculo = linhasDoCalculo((st.medidas || MEDIDAS_PADRAO).medicao, doc.camadas.some(c => c.linhas.length)), texto = [semLinhaDeCalculo(ref), ...calculo].filter(Boolean).join('\n');
    const partes = [p.escalaNumerica !== false && `Escala Numérica: 1:${formatNumberPt(doc.escala)}`, p.referencia !== false && linhas(texto)].filter(Boolean);
    return `<section class="bl esc">${tituloBloco(b, st, p.titulo)}<p class="ref">${partes.join('<br>')}</p></section>`;
});

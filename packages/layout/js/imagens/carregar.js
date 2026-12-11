import { lerRecorte, lerBanda } from '#nucleo/raster/cog.js';
import { combinarRgb, combinarIndice, combinarDiferenca } from '../nucleo/raster/composicao.js';
import { bandasDaReceita } from '../nucleo/stac/composicoes.js';
import { lerXyz } from './ler-xyz.js';
import { assinarHref } from './assinar.js';
import { parseTileTemplate } from '#nucleo/util/mapa-xyz.js';
import { imagensDoLayout, imagemDoMapa, antesDepois } from '../nucleo/layout/imagens.js';
import { lugarDoQuadro, iniciarLeitura, concluirLeitura, falharLeitura } from '../nucleo/layout/leitura-imagem.js';
import { byId as $ } from '#interface/componentes/dom.js';
import { state, bus } from '../nucleo/aplicativo-estado.js';

/**
 * Imagens do layout → pixels: COG por Range ou XYZ, reprojetados para o quadro do mapa (js/raster/). A imagem k da lista
 * state.imagens vai para o mapa de ordem k (nucleo/layout/imagens.js); as que passam do número de mapas não são lidas.
 * Endereços do Azure com token SAS (Planetary Computer) são assinados na hora da leitura (assinar.js). Item com composição
 * (item.composicao) lê cada banda e as combina (nucleo/raster/composicao.js); um par ligado (diferença de duas datas,
 * nucleo/layout/imagens.js) lê as bandas das duas cenas e pinta antes − depois. O resultado fica na imagem de cima do par.
 * O resultado (URL de blob) fica na própria imagem (im.url); `carregarImagens` só lê o que mudou desde a última chamada
 * (a chave inclui o quadro: a imagem que muda de mapa é lida de novo). Quando o quadro muda de lugar (outra feição, outra
 * zona), a imagem antiga sai na hora: não fica no mapa, fora da sua posição (nucleo/layout/leitura-imagem.js).
 */

/** Níveis de compressão das imagens do mapa: resolução (dpi) e qualidade JPEG (null = PNG sem perda) */
const NIVEIS_COMPRESSAO = { original: { dpi: 300, q: null }, light: { dpi: 200, q: 0.85 }, medium: { dpi: 150, q: 0.75 }, strong: { dpi: 100, q: 0.6 } };
const MAX_PIXELS_IMAGEM = 40e6;   // teto de pixels da imagem de saída (memória do navegador); acima disso a resolução cai sozinha
const MAX_JANELA_COG = 6144;      // lado máximo (px) lido do GeoTIFF antes de recorrer a um nível mais grosso da pirâmide
const MAX_PIXELS_COMPOSICAO = 16e6; // composições guardam cada banda em ponto flutuante: teto menor
const MAX_PIXELS_DIFERENCA = 8e6;   // a diferença guarda as bandas das duas cenas
const MAX_JANELA_BANDA = 4096;
const revogar = (url) => URL.revokeObjectURL(url);
const nivelCompressao = (state) => NIVEIS_COMPRESSAO[state.compressao] || NIVEIS_COMPRESSAO.medium;
export function carregarImagens(agendar) {
    const doc = state.doc; if (!doc) return;
    imagensDoLayout(state.modelo, state.imagens).forEach(([mapa, { im, par }]) => {
        const n = mapa.id, fr = doc.molduras.find(m => m.id === n);
        if (!fr || (im.tipo === 'stac' && !im.item.ativo)) return;
        const nivel = nivelCompressao(state), q = fr.quadro;
        let dw = Math.round(fr.mapW * nivel.dpi / 25.4), dh = Math.round(fr.mapH * nivel.dpi / 25.4);
        const comp = im.tipo === 'stac' ? im.item.composicao : null, teto = par ? MAX_PIXELS_DIFERENCA : comp ? MAX_PIXELS_COMPOSICAO : MAX_PIXELS_IMAGEM;
        if (dw * dh > teto) { const f = Math.sqrt(teto / (dw * dh)); dw = Math.round(dw * f); dh = Math.round(dh * f); }
        const origem = im.tipo === 'arquivo' ? ['arquivo', im.nome, im.arquivo.size, im.arquivo.lastModified].join(':') : im.tipo === 'xyz' ? im.provider.url
            : im.item.id + '|' + (comp ? JSON.stringify(comp) : im.item.ativo.href) + (par ? '|par|' + par.item.id + '|' + JSON.stringify(par.item.composicao) : '');
        const lugar = lugarDoQuadro(q, doc.zone, doc.south);
        const chave = [origem, lugar, dw, dh, nivel.q, state.reamostragem].join('|');
        if (im.chave === chave || im.carregando === chave) return;
        iniciarLeitura(im, chave, lugar, revogar); agendar();
        (async () => {
            const onStatus = m => { $('stac-info').textContent = `${fr.nome}: ${m}`; };
            let r;
            if (im.tipo === 'xyz') {
                const t = parseTileTemplate(im.provider.url); if (!t.ok) throw new Error(t.error);
                r = await lerXyz({ modelo: im.provider.url, quadro: q, zona: doc.zone, sul: doc.south, dw, dh, metodo: state.reamostragem, onStatus });
            } else if (im.tipo === 'arquivo') {
                r = await lerRecorte({ fonte: im.arquivo, quadro: q, zona: doc.zone, sul: doc.south, dw, dh, maxPx: MAX_JANELA_COG, metodo: state.reamostragem, onStatus });
            } else if (par) {
                r = await lerDiferenca(im, par, { quadro: q, zona: doc.zone, sul: doc.south, dw, dh, maxPx: MAX_JANELA_BANDA, metodo: state.reamostragem, onStatus });
            } else if (comp) {
                r = await lerComposicao(im, comp, { quadro: q, zona: doc.zone, sul: doc.south, dw, dh, maxPx: MAX_JANELA_BANDA, metodo: state.reamostragem, onStatus });
            } else {
                // o endereço assinado vence: é assinado a cada leitura, e a chave guarda o endereço sem token
                const href = await assinarHref(im.fonte, im.item.ativo.href, im.item.colecao);
                r = await lerRecorte({ fonte: href, item: im.item, quadro: q, zona: doc.zone, sul: doc.south, dw, dh, maxPx: MAX_JANELA_COG, metodo: state.reamostragem, onStatus });
            }
            const cv = document.createElement('canvas'); cv.width = r.dw; cv.height = r.dh;
            cv.getContext('2d').putImageData(new ImageData(r.rgba, r.dw, r.dh), 0, 0);
            // JPEG não tem transparência: a área sem imagem vira branco (a página é branca)
            let saida = cv;
            if (nivel.q != null) {
                saida = document.createElement('canvas'); saida.width = r.dw; saida.height = r.dh;
                const g = saida.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, r.dw, r.dh); g.drawImage(cv, 0, 0);
            }
            const blob = await new Promise((ok, err) => saida.toBlob(b => b ? ok(b) : err(new Error('falha ao gerar imagem')), nivel.q != null ? 'image/jpeg' : 'image/png', nivel.q != null ? nivel.q : undefined));
            return URL.createObjectURL(blob);
        })().then(url => {
            if (imagemDoMapa(state.modelo, state.imagens, n) !== im) { revogar(url); return; }
            if (concluirLeitura(im, chave, lugar, url, revogar)) { $('stac-info').textContent = `${fr.nome}: imagem carregada.`; bus.emit('imagens-lidas'); agendar(); }
        }).catch(e => {
            if (imagemDoMapa(state.modelo, state.imagens, n) === im && falharLeitura(im, chave, e, revogar)) { $('stac-info').textContent = `${fr.nome}: ${im.erro}`; bus.emit('imagens-lidas'); agendar(); }
        });
    });
}

/** Lê as bandas da composição em paralelo (cada uma assinada, se preciso); devolve { nome: Float32Array } */
async function lerBandas(im, comp, p, rotulo, avisar) {
    const nomes = bandasDaReceita(comp);
    const bandas = await Promise.all(nomes.map(async (n) => {
        const f = comp.fontes[n];
        const href = await assinarHref(im.fonte, f.href, im.item.colecao);
        const b = await lerBanda({ ...p, fonte: href, item: im.item, escala: f.escala, desloc: f.desloc, nodata: f.nodata, onStatus: () => {} });
        avisar(rotulo);
        return b.valores;
    }));
    return Object.fromEntries(nomes.map((n, i) => [n, bandas[i]]));
}

/** Composição de uma cena: bandas → RGBA */
async function lerComposicao(im, comp, p) {
    const total = bandasDaReceita(comp).length;
    let prontas = 0;
    const porNome = await lerBandas(im, comp, p, '', () => p.onStatus(`${comp.nome}: ${++prontas} de ${total} bandas lidas…`));
    p.onStatus(`${comp.nome}: combinando bandas…`);
    const rgba = comp.tipo === 'rgb' ? combinarRgb(comp.bandas.map(n => porNome[n])) : combinarIndice(comp, porNome);
    return { rgba, dw: p.dw, dh: p.dh };
}

/** Diferença de duas datas: as bandas das duas cenas, em paralelo, e antes − depois (antes e depois pela data) */
async function lerDiferenca(a, b, p) {
    const [antes, depois] = antesDepois(a, b), comp = antes.item.composicao, total = 2 * bandasDaReceita(comp).length;
    let prontas = 0;
    const avisar = () => p.onStatus(`${comp.nome}, duas datas: ${++prontas} de ${total} bandas lidas…`);
    const [ba, bd] = await Promise.all([lerBandas(antes, comp, p, '', avisar), lerBandas(depois, depois.item.composicao, p, '', avisar)]);
    p.onStatus(`${comp.nome}: calculando antes − depois…`);
    return { rgba: combinarDiferenca(comp, ba, bd), dw: p.dw, dh: p.dh };
}

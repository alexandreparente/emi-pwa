/* Infraestrutura dos testes: servidor estático, abertura do app e asserções mínimas. */
const fs = require('fs');
const path = require('path');
const servidor = require('./servidor.cjs');

const RAIZ = path.resolve(__dirname, '..');

/** Serve a pasta do aplicativo numa porta livre de 127.0.0.1 (servidor único do projeto: tests/servidor.cjs). */
const servir = () => servidor.servir({ raiz: RAIZ, indice: 'app.html' });

const espera = (ms) => new Promise(r => setTimeout(r, ms));

/** Erros de página e de console (ignora falhas de rede externas, que não existem no ambiente de teste). */
function coletarErros(page) {
    const erros = [];
    page.on('pageerror', e => erros.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/ERR_TUNNEL|ERR_NAME|ERR_INTERNET|Failed to load resource/.test(m.text())) erros.push(m.text()); });
    return erros;
}

/** Abre o app e devolve a página e a lista de erros. */
async function abrir(ctx, { largura = 1600, altura = 1000 } = {}) {
    const page = await ctx.browser.newPage({ viewport: { width: largura, height: altura }, reducedMotion: 'reduce' })   // sem as animações dos grupos da caixa de ferramentas;
    const erros = coletarErros(page);
    await page.goto(ctx.url + '/app.html');
    await page.waitForFunction(() => document.querySelectorAll('.br-select').length > 0, null, { timeout: 15000 });
    await mapaPronto(page);
    return { page, erros };
}

/** Define o valor de um <select> (inclusive o br-select) como o app espera: value + "change". */
async function escolher(page, id, valor) {
    await page.evaluate(([i, v]) => { const s = document.getElementById(i); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, [id, valor]);
}

class Falha extends Error {}
/** Espera a condição valer na página, mesmo assíncrona: page.waitForFunction não aguarda a promessa de uma função async e
 *  segue na primeira tentativa. Passado o tempo, falha. */
async function esperarAte(page, condicao, { timeout = 30000 } = {}) {
    const fim = Date.now() + timeout;
    while (!(await page.evaluate(condicao))) {
        if (Date.now() > fim) throw new Falha(`condição não atendida em ${timeout} ms: ${condicao}`);
        await espera(50);
    }
}
const afirmar = {
    ok(cond, msg) { if (!cond) throw new Falha(msg); },
    igual(real, esperado, msg) { if (JSON.stringify(real) !== JSON.stringify(esperado)) throw new Falha(`${msg}: esperado ${JSON.stringify(esperado)}, obtido ${JSON.stringify(real)}`); },
    perto(real, esperado, tol, msg) { if (!(Math.abs(real - esperado) <= tol)) throw new Falha(`${msg}: esperado ≈${esperado} (±${tol}), obtido ${real}`); },
    semErros(erros) { if (erros.length) throw new Falha('erros no console/página: ' + erros.slice(0, 3).join(' | ')); }
};

module.exports = { RAIZ, servir, espera, esperarAte, abrir, escolher, afirmar, Falha };

/** Módulo ES do app (na árvore montada) carregado no Node, com as bibliotecas globais (jsts, proj4, geodesic) que o núcleo usa */
async function modulo(rel) {
    const vm = require('vm'), { pathToFileURL } = require('url');
    if (!globalThis.jsts) vm.runInThisContext(fs.readFileSync(path.join(RAIZ, 'base/nucleo/vendor/jsts/jsts.min.js'), 'utf8'));
    if (!globalThis.proj4) vm.runInThisContext(fs.readFileSync(path.join(RAIZ, 'base/nucleo/vendor/proj4/proj4.js'), 'utf8'));
    if (!globalThis.geodesic) { globalThis.window = globalThis.window || globalThis; vm.runInThisContext(fs.readFileSync(path.join(RAIZ, 'base/nucleo/vendor/geographiclib/geographiclib-geodesic.min.js'), 'utf8')); }
    return import(pathToFileURL(path.join(RAIZ, rel)).href);
}
module.exports.modulo = modulo;

/** Bibliotecas do GeoPackage no Node, as mesmas que o app carrega (plataforma/catalogos/geopackage.js) */
async function libsGeopackage() {
    const { pathToFileURL } = require('url'), VENDOR = path.join(RAIZ, 'base/nucleo/vendor');
    const { WKB, GeoJSON } = await import(pathToFileURL(path.join(VENDOR, 'ol-wkb/ol-wkb.min.js')).href);
    const m = { exports: {} };   // script clássico: em Node, exporta por module.exports (o app montado é "type": "module")
    require('vm').runInThisContext('(function (module, exports, require, __filename, __dirname) {' + fs.readFileSync(path.join(VENDOR, 'sqljs/sql-asm-memory-growth.js'), 'utf8') + '\n})')(m, m.exports, require, path.join(VENDOR, 'sqljs/x.js'), path.join(VENDOR, 'sqljs'));
    return { SQL: await m.exports(), WKB, GeoJSON };
}
module.exports.libsGeopackage = libsGeopackage;

/** Abre um grupo da barra de ferramentas, se estiver fechado: 'principal' | 'edicao' | 'geo' | 'rotulos' (ui/ferramentas.js) */
async function grupo(page, nome) {
    if (await page.getAttribute('#abre-' + nome, 'aria-expanded') !== 'true') await page.click('#abre-' + nome);
}
module.exports.grupo = grupo;

/** Toca numa ferramenta (#ferr-<nome>); se o grupo dela estiver fechado, abre-o antes */
async function tocarFerramenta(page, nome) {
    const id = '#ferr-' + nome;
    if (!(await page.isVisible(id))) await grupo(page, await page.$eval(id, b => b.closest('.ferramenta-grupo').id.replace('grupo-', '')));
    await page.click(id);
}
module.exports.tocarFerramenta = tocarFerramenta;

/** Liga Selecionar (o botão liga e desliga: só toca se estiver desligado; ao entrar na edição, o app já pode tê-lo ligado) */
async function ligarSelecionar(page) {
    if (!(await page.$('#ferr-selecionar.ativa'))) await tocarFerramenta(page, 'selecionar');
}
module.exports.ligarSelecionar = ligarSelecionar;

/** Grava as mudanças sem terminar a edição, para o teste seguir nela (na tela, a edição se salva ao terminar) */
async function salvarEdicao(page) {
    await page.evaluate(async () => { (await import('./js/nucleo/aplicativo-estado.js')).bus.emit('salvar-edicao'); });
}
module.exports.salvarEdicao = salvarEdicao;

/** Escolhe uma aba da barra lateral (Camadas, Tabela ou Identificar: 'camadas' | 'tabela' | 'identificar', ui/partes.js) */
async function aba(page, nome) {
    await page.click(`.painel-aba[data-parte="${nome}"]`);
}
module.exports.aba = aba;

/**
 * O mapa pronto e, na página, o que os testes consultam dele (o OpenLayers desenha em canvas: não há um elemento por feição):
 *   __formas(nome?)  as formas desenhadas pelas camadas visíveis, com getAttribute('stroke' | 'stroke-width' | 'stroke-dasharray' | 'fill' | 'fill-opacity') e
 *                    getBoundingClientRect(). nome: o da camada do mapa ('camada-<id>', 'desenho', 'rota', ...); 'camada-': as da
 *                    lista; 'multiplas': as feições múltiplas do desenho não selecionadas; 'vertices-excluir': os vértices marcados
 *   __camada(nome), __base()   a camada do mapa com aquele nome e a do mapa base;  __pixel(camada, x, y) → [r, g, b, a] da imagem dela
 *                    naquele ponto da página, ou null
 *   __mapaTeste      { getZoom, getCenter, setView, tela } em latitude e longitude
 */
async function mapaPronto(page) {
    await page.waitForSelector('#mapa .ol-viewport');
    await page.evaluate(async () => {
        const { mapaAberto: m } = await import('./js/mapa/mapa.js');
        const { state } = await import('./js/nucleo/aplicativo-estado.js');
        const hex = (c) => { const n = c && /rgba?\((\d+), (\d+), (\d+)/.exec(c); return n ? '#' + n.slice(1).map(v => Number(v).toString(16).padStart(2, '0')).join('') : null; };
        const forma = (g, traco, preenche, raio) => ({
            geometria: g,
            getAttribute: (a) => (a === 'stroke' ? hex(traco && traco.getColor()) : a === 'fill' ? hex(preenche && preenche.getColor()) : a === 'stroke-width' ? traco && String(traco.getWidth())
                : a === 'fill-opacity' ? preenche && preenche.getColor().replace(/.*, (.*)\)/, '$1') : a === 'stroke-dasharray' && traco && traco.getLineDash() ? traco.getLineDash().join(' ') : null),
            getBoundingClientRect() {
                const [o, s, l, n] = g.getExtent(), a = m.tela(m.emGraus([o, n])), b = m.tela(m.emGraus([l, s])), r = m.elemento.getBoundingClientRect();
                return new DOMRect(r.x + a.x - raio, r.y + a.y - raio, b.x - a.x + 2 * raio, b.y - a.y + 2 * raio);
            },
        });
        // selecionada: com pontos de apoio e fora da cor da edição (as não selecionadas também mostram os vértices e os pontos do meio)
        const daCamada = (c) => c.getSource().getFeatures().flatMap(f => {
            const e = f.getStyle() || c.getStyle(), lista = [typeof e === 'function' ? e(f, m.ol.getView().getResolution()) : e].flat().filter(Boolean);
            return lista.flatMap((x, i) => {
                const g = x.getGeometryFunction()(f), ponto = /Point/.test(g.getType()), im = x.getImage();
                if (ponto && !im) return [];
                const alvos = ponto && i > 0 && g.getPoints ? g.getPoints() : [g];
                return alvos.map(y => Object.assign(forma(y, ponto ? im.getStroke() : x.getStroke(), ponto ? im.getFill() : x.getFill(), ponto ? im.getRadius() : 0), { feicao: f, apoio: i > 0, selecionada: lista.length > 1 && hex((lista[0].getStroke() || lista[0].getImage().getStroke()).getColor()) !== state.preferencias.desenho.cor }));
            });
        });
        window.__formas = (nome = '') => {
            const vetoriais = m.ol.getAllLayers().filter(c => c.getSource() && c.getSource().getFeatures && c.getVisible());
            const de = (n) => vetoriais.filter(c => (c.get('nome') || '').startsWith(n)).flatMap(daCamada);
            if (nome === 'multiplas') return de('desenho').filter(x => /Multi/.test(x.feicao.getGeometry().getType()) && !x.apoio && !x.selecionada);
            if (nome === 'vertices-excluir') return de('desenho').filter(x => x.apoio && x.getAttribute('stroke') === '#e52207' && x.getAttribute('fill') === '#ffffff');
            const tracados = nome ? [] : m.ol.getInteractions().getArray().filter(i => i.finishDrawing).flatMap(i => daCamada(i.getOverlay()));
            return [...de(nome), ...tracados];
        };
        window.__camada = (nome) => m.ol.getAllLayers().find(c => c.get('nome') === nome);
        window.__base = () => m.ol.getAllLayers().find(c => !c.get('nome'));
        window.__pixel = (camada, x, y) => { const r = m.elemento.getBoundingClientRect(), d = camada && camada.getData([x - r.x, y - r.y]); return d ? [...d] : null; };
        window.__mapaTeste = {
            getZoom: () => m.zoom(), setView: (c, z) => m.centrar(c, z),
            getCenter: () => { const [lng, lat] = m.emGraus(m.ol.getView().getCenter()); return { lat, lng }; },
            tela: (lon, lat) => { const p = m.tela([lon, lat]), r = m.elemento.getBoundingClientRect(); return [r.x + p.x, r.y + p.y]; },
        };
    });
}
module.exports.mapaPronto = mapaPronto;

/** O leitor de KML do app (nucleo/vector/readers.js) numa página: o do OpenLayers precisa do DOMParser, que o Node não tem.
 *  Devolve { ler(texto) → promessa com as feições, fechar } */
async function leitorKml(ctx) {
    const page = await ctx.browser.newPage();
    await page.goto(ctx.url + '/app.html');
    const gravar = (qual) => (...dados) => page.evaluate(async ([q, d]) => (await import('./js/exportar/gravar-kml-gpx.js'))[q](...d), [qual, dados]);
    return { paraKml: gravar('paraKml'), paraGpx: gravar('paraGpx'), ler: (texto) => page.evaluate(async (t) => (await import('./base/nucleo/vector/readers.js')).parseKml(t), texto), fechar: () => page.close() };
}
module.exports.leitorKml = leitorKml;

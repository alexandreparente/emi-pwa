import { criterioDe } from '../nucleo/filtro-regras.js';
import { ehMultipla, medir, partesDe, tipoDaGeometria } from '../nucleo/geo/feicoes.js';
import { contemPonto } from '../nucleo/edicao/jsts.js';
import { ROTULO_TIPO } from '../nucleo/camadas-regras.js';
import { coordenadaParaCopiar, textoArea, textoCoordenada, textoDistancia } from '../nucleo/geo/textos.js';
import { byId, criar } from '#interface/componentes/dom.js';
import { iconeHtml } from '#interface/componentes/govbr-ds-mod/icone/icone.js';
import { bus, camadaPorId, medidor, state } from '../nucleo/aplicativo-estado.js';

/**
 * Menu de contexto do mapa: botão direito ou, na tela de toque, tocar e manter o dedo (evento 'contextmenu' do Leaflet).
 * As opções de feição valem só para a camada selecionada na lista (a ativa; a em edição, como está no desenho): a feição sob
 * o ponto é procurada só nela. Fora dela (outra camada, ou nenhuma feição), o menu tem só Copiar coordenada daqui.
 *  - Propriedades: janela com a camada, o tipo, as medidas (área em Albers e perímetro geodésico; comprimento; coordenada) e
 *    o centroide (ponto na superfície); só leitura (nome e observação se mudam na tabela de atributos).
 *  - Copiar coordenada: a do ponto (feição ponto) ou a do lugar tocado.
 *  - Copiar feição: guarda a geometria (sem os atributos) em state.feicaoCopiada (bus 'feicao-copiada'), para Colar feição
 *    na camada em edição (edicao/edicao-camada.js).
 *  - Criar centroide (polígono) e Criar buffer: de todas as feições da camada tocada, numa camada nova (bus
 *    'pedir-centroides', 'pedir-buffer').
 *  - Criar camada da seleção (bus 'criar-camada-da-feicao'): a feição numa camada nova do mesmo tipo, em qualquer camada
 *    (na de consulta, FlatGeobuf, é o jeito de editar a feição numa camada comum).
 *  - Na camada em edição: Excluir feição (bus 'excluir-feicao').
 *    Excluir vértice fica na caixa de ferramentas.
 * Na caixa de ferramentas, Copiar feição e Criar camada da seleção fazem o mesmo com a feição selecionada da camada
 * selecionada (inativos sem ela).
 * Recebe: o mapa Leaflet e notify(texto). Devolve: nada.
 */
const ALCANCE = 12;   // px do toque até uma linha ou um ponto

/** Distância (px) do ponto p ao segmento a–b (pontos da tela) */
function distSegmento(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function iniciarContexto(mapa, notify) {
    const menu = criar('div', 'br-list tabela-menu-lista menu-contexto');
    menu.setAttribute('role', 'menu');
    menu.hidden = true;
    document.body.append(menu);
    const tela = ([lon, lat]) => mapa.latLngToContainerPoint([lat, lon]);

    /** A geometria está sob o ponto da tela p ([lon, lat] em ll)? */
    function toca(g, p, ll) {
        if (g.type === 'Point') return tela(g.coordinates).distanceTo(p) <= ALCANCE;
        if (tipoDaGeometria(g.type) === 'linha') return partesDe(g).some(l => l.coordinates.some((c, i) => i > 0 && distSegmento(p, tela(l.coordinates[i - 1]), tela(c)) <= ALCANCE));
        try { return contemPonto(g, ll); } catch { return false; }
    }

    /** Feição da camada selecionada (a ativa) sob o ponto: { camada, feicao, editavel } ou null. Pontos e linhas antes dos
     *  polígonos (ficam por cima) */
    function procurar(p, ll) {
        const poli = (f) => tipoDaGeometria(f.geometry.type) === 'poligono';
        const ordem = (lista) => [...lista].sort((a, b) => poli(a) - poli(b));
        const c = camadaPorId(state.selecionada);
        if (!c || c.tipo === 'imagem') return null;
        if (c.id === state.editando) {
            const f = ordem(state.rascunho).find(x => toca(x.geometry, p, ll));
            return f ? { camada: c, feicao: f, editavel: true } : null;
        }
        if (!c.visivel) return null;
        const f = ordem(c.feicoes.filter(criterioDe(c))).find(x => toca(x.geometry, p, ll));   // a que o filtro tira não está no mapa
        return f ? { camada: c, feicao: f, editavel: false } : null;
    }

    async function copiar(lat, lon) {
        const texto = coordenadaParaCopiar(lat, lon);
        try { await navigator.clipboard.writeText(texto); notify('Coordenada copiada: ' + texto, 'sucesso'); }
        catch { notify('Não foi possível copiar. Coordenada: ' + texto, 'erro'); }
    }

    /** Copiar feição: só a geometria, para colar noutra camada (Colar feição, na edição) */
    function copiarFeicao(f) {
        state.feicaoCopiada = JSON.parse(JSON.stringify(f.geometry));
        bus.emit('feicao-copiada', state.feicaoCopiada);
        const tipo = { poligono: 'polígono', linha: 'linha', ponto: 'ponto' }[tipoDaGeometria(f.geometry.type)];
        notify(`Feição copiada (${tipo}). Para colar, edite uma camada de ${tipo === 'polígono' ? 'polígonos' : tipo + 's'} e toque em Colar feição.`, 'sucesso');
    }

    function fechar() { menu.hidden = true; }

    function abrir(itens, x, y) {
        menu.replaceChildren(...itens.map(({ rotulo, icone, fn, perigo }) => {
            const b = criar('button', 'br-item' + (perigo ? ' menu-contexto-perigo' : ''));
            b.type = 'button';
            b.setAttribute('role', 'menuitem');
            b.innerHTML = iconeHtml(icone) + ' ';
            b.append(rotulo);
            b.addEventListener('click', () => { fechar(); fn(); });
            return b;
        }));
        menu.hidden = false;
        menu.style.left = Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8)) + 'px';
        menu.style.top = Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8)) + 'px';
        menu.querySelector('.br-item').focus({ preventScroll: true });
    }

    mapa.on('contextmenu', (e) => {
        const p = e.containerPoint, ll = [e.latlng.lng, e.latlng.lat];
        const achada = procurar(p, ll);
        const itens = [];
        if (achada) {
            const { feicao: f, editavel } = achada;
            const m = medir(f.geometry, medidor());
            itens.push({ rotulo: 'Propriedades', icone: 'circle-info', fn: () => propriedades(achada) });
            const [lat, lon] = m.tipo === 'ponto' ? m.ponto : [e.latlng.lat, e.latlng.lng];
            itens.push({ rotulo: m.tipo === 'ponto' ? 'Copiar coordenada do ponto' : 'Copiar coordenada daqui', icone: 'copy', fn: () => copiar(lat, lon) });
            itens.push({ rotulo: 'Copiar feição', icone: 'clone', fn: () => copiarFeicao(f) });
            if (m.tipo === 'poligono') itens.push({ rotulo: 'Criar centroide', icone: 'circle-dot', fn: () => bus.emit('pedir-centroides', achada.camada) });
            itens.push({ rotulo: 'Criar buffer', icone: 'bacon', fn: () => bus.emit('pedir-buffer', achada.camada) });
            itens.push({ rotulo: 'Criar camada da seleção', icone: 'layer-group', fn: () => bus.emit('criar-camada-da-feicao', achada.camada, f) });
            if (editavel) itens.push({ rotulo: 'Excluir feição', icone: 'trash-can', perigo: true, fn: () => bus.emit('excluir-feicao', f.id) });
        } else itens.push({ rotulo: 'Copiar coordenada daqui', icone: 'copy', fn: () => copiar(e.latlng.lat, e.latlng.lng) });
        const ev = e.originalEvent;
        abrir(itens, ev.clientX, ev.clientY);
    });

    document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !menu.contains(e.target)) fechar(); }, true);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) fechar(); });
    mapa.on('movestart zoomstart', fechar);
    window.addEventListener('resize', fechar);

    // --- janela Propriedades
    function linhaInfo(rotulo, valor) {
        const p = criar('p', 'info-linha');
        p.append(criar('span', 'info-rotulo', rotulo), criar('span', 'info-valor', valor));
        return p;
    }

    function propriedades({ camada, feicao: f }) {
        const pref = state.preferencias, med = medidor(), m = medir(f.geometry, med);
        const corpo = criar('div', 'br-modal-body propriedades-corpo');
        corpo.append(linhaInfo('Camada', camada.nome), linhaInfo('Tipo', ROTULO_TIPO[tipoDaGeometria(f.geometry.type)] + (ehMultipla(f.geometry) ? ` (${f.geometry.coordinates.length} partes)` : '')));
        if (m.tipo === 'poligono') corpo.append(linhaInfo('Área', textoArea(m.areaM2, pref.area, true, pref.casas.area)), linhaInfo('Perímetro', textoDistancia(m.perimetroM, pref.comprimento, pref.casas.comprimento)));
        if (m.tipo === 'linha') corpo.append(linhaInfo('Comprimento', textoDistancia(m.comprimentoM, pref.comprimento, pref.casas.comprimento)));
        if (m.tipo !== 'ponto') corpo.append(linhaInfo('Medição', (m.tipo === 'poligono' ? `área ${med.descricao.area}; perímetro ` : '') + med.descricao.comprimento));
        if (m.ponto) corpo.append(linhaInfo(m.tipo === 'ponto' ? 'Coordenada' : 'Centroide', textoCoordenada(m.ponto[0], m.ponto[1], pref.coordenadas, pref.casas[pref.coordenadas])));

        const dlg = criar('dialog', 'help-dialog pergunta-dialog propriedades-dialog');
        dlg.setAttribute('aria-labelledby', 'propriedades-titulo');
        const modal = criar('div', 'br-modal');
        const topo = criar('div', 'br-modal-header');
        const titulo = criar('h2', 'modal-title', 'Propriedades');
        titulo.id = 'propriedades-titulo';
        const x = criar('button', 'br-button close circle');
        x.type = 'button';
        x.setAttribute('aria-label', 'Fechar');
        x.innerHTML = iconeHtml('xmark');
        x.addEventListener('click', () => dlg.close());
        topo.append(titulo, x);
        const pe = criar('div', 'br-modal-footer justify-content-end');
        const botao = (rotulo, estilo, fn) => { const b = criar('button', `br-button ${estilo} small`, rotulo); b.type = 'button'; b.addEventListener('click', fn); pe.append(b); return b; };
        botao('Fechar', 'primary', () => dlg.close());
        modal.append(topo, corpo, pe);
        dlg.append(modal);
        dlg.addEventListener('close', () => dlg.remove());
        document.body.append(dlg);
        dlg.showModal();
        x.focus();
    }

    // --- caixa de ferramentas: Copiar feição e Criar camada da seleção, para a feição selecionada (state.feicaoAtual) da
    // camada selecionada; inativos sem feição selecionada
    const bCopiar = byId('ferr-copiar'), bCamada = byId('ferr-camada-selecao');
    function feicaoSelecionada() {
        const a = state.feicaoAtual, c = a && camadaPorId(a.camada);
        if (!c || c.id !== state.selecionada) return null;
        const f = c.id === state.editando ? state.rascunho.find(x => x.id === a.chave) : c.feicoes[a.chave];
        return f ? { camada: c, feicao: f } : null;
    }
    function botoesSelecao() {
        const s = feicaoSelecionada();
        bCopiar.disabled = bCamada.disabled = !s;
    }
    bCopiar.addEventListener('click', () => { const s = feicaoSelecionada(); if (s) copiarFeicao(s.feicao); });
    bCamada.addEventListener('click', () => { const s = feicaoSelecionada(); if (s) bus.emit('criar-camada-da-feicao', s.camada, s.feicao); });
    ['feicao-atual', 'selecionada', 'edicao', 'rascunho', 'camadas'].forEach(ev => bus.on(ev, botoesSelecao));
    botoesSelecao();

}

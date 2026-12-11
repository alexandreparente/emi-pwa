import { ehMultipla, medir, partesDe, tipoDaGeometria } from '../nucleo/geo/feicoes.js';
import { contemPonto } from '../nucleo/edicao/jsts.js';
import { ROTULO_TIPO } from '../nucleo/camadas-regras.js';
import { coordenadaParaCopiar, textoArea, textoCoordenada, textoDistancia } from '../nucleo/geo/textos.js';
import { criar } from '#interface/componentes/dom.js';
import { iconeHtml } from '#interface/componentes/govbr-ds-mod/icone/icone.js';
import { bus, camadaPorId, medidor, state } from '../nucleo/aplicativo-estado.js';

/**
 * Menu de contexto do mapa: botão direito ou, na tela de toque, tocar e manter o dedo (evento 'contextmenu' do Leaflet).
 * Procura a feição sob o ponto: primeiro na camada em edição (state.rascunho), depois nas camadas visíveis, de cima para baixo.
 *  - Propriedades: janela com a camada, o tipo, as medidas (área em Albers e perímetro geodésico; comprimento; coordenada) e
 *    o centroide (ponto na superfície); nome e observação, editáveis se a camada está em edição (bus 'atributos').
 *  - Copiar coordenada: a do ponto (feição ponto) ou a do lugar tocado.
 *  - Criar centroide (polígono; o ponto na superfície): bus 'criar-centroide'. Criar buffer: bus 'pedir-buffer'.
 *  - Na camada em edição: Criar camada da seleção (bus 'criar-camada-da-feicao'), Excluir vértice (o mais perto do toque) e
 *    Excluir feição (bus 'excluir-vertice', 'excluir-feicao').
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

    /** Feição sob o ponto: { camada, feicao, editavel } ou null. Pontos e linhas antes dos polígonos (ficam por cima) */
    function procurar(p, ll) {
        const poli = (f) => tipoDaGeometria(f.geometry.type) === 'poligono';
        const ordem = (lista) => [...lista].sort((a, b) => poli(a) - poli(b));
        if (state.editando) {
            const f = ordem(state.rascunho).find(x => toca(x.geometry, p, ll));
            if (f) return { camada: camadaPorId(state.editando), feicao: f, editavel: true };
        }
        for (const c of state.camadas) {
            if (!c.visivel || c.id === state.editando) continue;
            const f = ordem(c.feicoes).find(x => toca(x.geometry, p, ll));
            if (f) return { camada: c, feicao: f, editavel: false };
        }
        return null;
    }

    async function copiar(lat, lon) {
        const texto = coordenadaParaCopiar(lat, lon);
        try { await navigator.clipboard.writeText(texto); notify('Coordenada copiada: ' + texto, 'sucesso'); }
        catch { notify('Não foi possível copiar. Coordenada: ' + texto, 'erro'); }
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
            if (m.tipo === 'poligono' && m.ponto) itens.push({ rotulo: 'Criar centroide', icone: 'map-pin', fn: () => bus.emit('criar-centroide', [m.ponto[1], m.ponto[0]]) });
            itens.push({ rotulo: 'Criar buffer', icone: 'circle-dot', fn: () => bus.emit('pedir-buffer', achada.camada, f) });
            if (editavel) itens.push({ rotulo: 'Criar camada da seleção', icone: 'layer-group', fn: () => bus.emit('criar-camada-da-feicao', achada.camada, f) });
            if (editavel && m.tipo !== 'ponto') itens.push({ rotulo: 'Excluir vértice', icone: 'xmark', fn: () => bus.emit('excluir-vertice', f.id, p) });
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

    function campo(id, rotulo, valor, multilinha, ativo) {
        const caixa = criar('div', multilinha ? 'br-textarea small' : 'br-input small');
        const l = criar('label', null, rotulo);
        const entrada = criar(multilinha ? 'textarea' : 'input');
        entrada.id = id;
        l.htmlFor = id;
        if (multilinha) entrada.rows = 3; else entrada.type = 'text';
        entrada.value = valor || '';
        entrada.maxLength = multilinha ? 500 : 120;
        entrada.disabled = !ativo;
        caixa.append(l, entrada);
        return { caixa, entrada };
    }

    function propriedades({ camada, feicao: f, editavel }) {
        const pref = state.preferencias, med = medidor(), m = medir(f.geometry, med), props = f.properties || {};
        const corpo = criar('div', 'br-modal-body propriedades-corpo');
        corpo.append(linhaInfo('Camada', camada.nome), linhaInfo('Tipo', ROTULO_TIPO[tipoDaGeometria(f.geometry.type)] + (ehMultipla(f.geometry) ? ` (${f.geometry.coordinates.length} partes)` : '')));
        if (m.tipo === 'poligono') corpo.append(linhaInfo('Área', textoArea(m.areaM2, pref.area)), linhaInfo('Perímetro', textoDistancia(m.perimetroM, pref.comprimento)));
        if (m.tipo === 'linha') corpo.append(linhaInfo('Comprimento', textoDistancia(m.comprimentoM, pref.comprimento)));
        if (m.tipo !== 'ponto') corpo.append(linhaInfo('Medição', (m.tipo === 'poligono' ? `área ${med.descricao.area}; perímetro ` : '') + med.descricao.comprimento));
        if (m.ponto) corpo.append(linhaInfo(m.tipo === 'ponto' ? 'Coordenada' : 'Centroide', textoCoordenada(m.ponto[0], m.ponto[1], pref.coordenadas)));
        const nome = campo('propriedades-nome', 'Nome', props.nome, false, editavel);
        const obs = campo('propriedades-observacao', 'Observação', props.observacao, true, editavel);
        corpo.append(nome.caixa, obs.caixa);
        if (!editavel) corpo.append(criar('p', 'report-info', 'Para mudar o nome ou a observação, edite a camada (selecione-a na lista e toque em Editar, na caixa de ferramentas).'));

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
        if (editavel) {
            botao('Cancelar', 'secondary', () => dlg.close());
            botao('Aplicar', 'primary', () => {
                bus.emit('atributos', f.id, { nome: nome.entrada.value.trim(), observacao: obs.entrada.value.trim() });
                dlg.close();
            }).id = 'propriedades-aplicar';
        } else botao('Fechar', 'primary', () => dlg.close());
        modal.append(topo, corpo, pe);
        dlg.append(modal);
        dlg.addEventListener('close', () => dlg.remove());
        document.body.append(dlg);
        dlg.showModal();
        (editavel ? nome.entrada : x).focus();
    }
}

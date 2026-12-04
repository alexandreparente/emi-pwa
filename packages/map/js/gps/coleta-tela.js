import { mediaLeituras, leituraBoa } from '../nucleo/gps/coleta.js';
import { formatNumberPt } from '../nucleo/geo/format.js';
import { byId } from '../../componentes/dom.js';
import { refreshSelect } from '../../componentes/govbr-ds-mod/select/select.js';
import { bus, camadaPorId, definirFerramenta, state } from '../nucleo/estado.js';

/**
 * Coleta pelo GPS (ferramenta "Coletar pelo GPS"): painel sobre o mapa para coletar polígono, linha ou ponto vértice a
 * vértice. Cada vértice é a média ponderada das leituras boas do tempo escolhido (nucleo/gps/coleta.js); "Concluir" entrega
 * o desenho à camada em edição (bus 'criar-feicao'; o tipo é o da camada). Trocar de ferramenta ou fechar o painel descarta a coleta.
 * Recebe: o mapa Leaflet, a posição (posicao.js) e notify. Devolve: nada.
 */
const MINIMO = { poligono: 3, linha: 2, ponto: 1 };

export function iniciarColeta(mapa, posicao, notify) {
    const painel = byId('coleta'), estado = byId('coleta-estado'), tipo = byId('coleta-tipo'), tempo = byId('coleta-tempo');
    const bColetar = byId('coleta-vertice'), bDesfazer = byId('coleta-desfazer'), bConcluir = byId('coleta-concluir');
    const rascunho = L.layerGroup().addTo(mapa);
    const opcoes = [...tipo.options];
    let vertices = [], leituras = null, relogio = 0;

    function desenhar() {
        rascunho.clearLayers();
        const ll = vertices.map(v => [v.lat, v.lon]);
        if (ll.length > 1) (tipo.value === 'poligono' && ll.length > 2 ? L.polygon(ll, { pane: 'gps', color: '#ff7a00', dashArray: '6 4', fillOpacity: 0.1 }) : L.polyline(ll, { pane: 'gps', color: '#ff7a00', dashArray: '6 4' })).addTo(rascunho);
        ll.forEach(p => L.circleMarker(p, { pane: 'gps', radius: 5, color: '#ffffff', weight: 2, fillColor: '#ff7a00', fillOpacity: 1 }).addTo(rascunho));
    }

    function mostrarEstado(msg) {
        if (msg) { estado.textContent = msg; return; }
        const n = vertices.length;
        estado.textContent = n ? `${n} ${n === 1 ? 'vértice' : 'vértices'}; precisão média ${formatNumberPt(vertices.reduce((s, v) => s + v.precisao, 0) / n, 1)} m.` : 'Nenhum vértice.';
        bDesfazer.disabled = !n || !!leituras;
        bConcluir.disabled = n < MINIMO[tipo.value] || !!leituras || tipo.value === 'ponto';
        bColetar.disabled = !!leituras;
    }

    function limpar() {
        clearInterval(relogio);
        leituras = null;
        vertices = [];
        desenhar();
        mostrarEstado();
    }

    function concluir() {
        const ll = vertices.map(v => [v.lon, v.lat]);
        const geometry = tipo.value === 'poligono' ? { type: 'Polygon', coordinates: [[...ll, ll[0]]] }
            : tipo.value === 'linha' ? { type: 'LineString', coordinates: ll } : { type: 'Point', coordinates: ll[0] };
        const precisao = vertices.reduce((s, v) => s + v.precisao, 0) / vertices.length;
        bus.emit('criar-feicao', { type: 'Feature', geometry, properties: { observacao: `Coletado pelo GPS: ${vertices.length} ${vertices.length === 1 ? 'vértice' : 'vértices'}, precisão média ${formatNumberPt(precisao, 1)} m` } });
        limpar();
        definirFerramenta('selecionar');
    }

    function coletar() {
        if (!posicao.ligar()) return;
        const segundos = Number(tempo.value);
        leituras = [];
        if (state.gps && Date.now() - state.gps.t < 2000) leituras.push(state.gps);
        let falta = segundos;
        const contar = () => mostrarEstado(`Coletando… fique parado: ${falta} s, ${leituras.filter(leituraBoa).length} leituras boas.`);
        contar();
        relogio = setInterval(() => {
            falta--;
            if (falta > 0) { contar(); return; }
            clearInterval(relogio);
            const m = mediaLeituras(leituras);
            leituras = null;
            if (!m) { notify('Nenhuma leitura boa (precisão até 15 m) nesse tempo. Espere o sinal melhorar e colete de novo.'); mostrarEstado(); return; }
            vertices.push(m);
            desenhar();
            mostrarEstado();
            if (tipo.value === 'ponto') concluir();
        }, 1000);
    }

    bus.on('gps', (l) => { if (leituras) leituras.push(l); });
    // o tipo da coleta é o da camada em edição (na camada mista, à escolha)
    bus.on('edicao', (id) => {
        const c = id && camadaPorId(id);
        if (!c) return;
        tipo.replaceChildren(...opcoes.filter(o => c.tipo === 'misto' || o.value === c.tipo));
        tipo.value = tipo.options[0].value;
        refreshSelect(tipo);
        mostrarEstado();
    });
    bus.on('ferramenta', (nome) => {
        const ativa = nome === 'coleta';
        if (ativa && painel.hidden) { posicao.ligar(); limpar(); }
        if (!ativa && !painel.hidden) limpar();
        painel.hidden = !ativa;
    });
    bColetar.addEventListener('click', coletar);
    bDesfazer.addEventListener('click', () => { vertices.pop(); desenhar(); mostrarEstado(); });
    bConcluir.addEventListener('click', concluir);
    tipo.addEventListener('change', () => { desenhar(); mostrarEstado(); });
    byId('coleta-fechar').addEventListener('click', () => definirFerramenta('selecionar'));
    mostrarEstado();
}

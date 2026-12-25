import { entraNaTrilha } from '../nucleo/gps/leituras.js';
import { trechosTrilha } from '../nucleo/exportar-regras.js';
import { COR_TRILHA } from '../nucleo/camadas-regras.js';
import { textoDistancia } from '../nucleo/geo/textos.js';
import { gravarTrilha } from '../persistencia/projeto.js';
import { byId } from '#interface/componentes/dom.js';
import { bus, medidor, state } from '../nucleo/aplicativo-estado.js';

/**
 * Trilha do GPS (botão da caixa de ferramentas): grava as leituras boas (até 15 m de precisão), uma a cada 3 m ou mais
 * (nucleo/gps/leituras.js), desenha a linha no mapa e guarda no navegador. Enquanto grava, pede ao navegador que mantenha a tela
 * acesa (Wake Lock) e pede de novo quando a página volta a ficar visível. Cada retomada começa um trecho novo (inicio: true).
 * A trilha aparece na lista de camadas (camadas/), que a mostra ou oculta (bus 'trilha-visivel') e apaga (bus 'limpar-trilha').
 * Recebe: o mapa (mapa/mapa-ol.js), a posição (posicao.js), a trilha guardada e notify. Devolve: nada.
 */
export function iniciarTrilha(mapa, posicao, guardada, notify) {
    const linhas = mapa.camada({ nome: 'trilha', z: 590, estilo: mapa.estilo({ color: COR_TRILHA, weight: 4, opacity: 0.85, fillOpacity: null }) });
    bus.on('trilha-visivel', (v) => linhas.setVisible(v));
    const botao = byId('ferr-trilha');
    let tela = null, gravar = 0, novoTrecho = true;
    state.trilha = guardada;

    const trechos = () => trechosTrilha(state.trilha).map(t => t.map(p => [p.lat, p.lon]));

    function desenhar() {
        linhas.getSource().clear();
        linhas.getSource().addFeatures(trechosTrilha(state.trilha).map(t => mapa.ler({ type: 'LineString', coordinates: t.map(p => [p.lon, p.lat]) })));
    }

    function texto() {
        if (!state.trilha.length && !state.gravandoTrilha) return '';
        const m = trechos().reduce((s, t) => s + medidor().comprimento(t), 0);
        return `Trilha: ${state.gravandoTrilha ? 'gravando' : 'parada'}, ${state.trilha.length} pontos, ${textoDistancia(m, state.preferencias.comprimento, state.preferencias.casas.comprimento)}`;
    }

    /** Grava a trilha no navegador: agrupada durante a gravação; na hora ao parar, apagar ou sair da página */
    function guardar(agora = false) {
        clearTimeout(gravar);
        const fazer = () => gravarTrilha(state.trilha).catch(e => notify('Não foi possível guardar a trilha (' + e.message + ').', 'erro'));
        if (agora) fazer(); else gravar = setTimeout(fazer, 1500);
    }

    async function manterTelaAcesa() {
        if (!state.gravandoTrilha || tela || !navigator.wakeLock || document.visibilityState !== 'visible') return;
        try {
            tela = await navigator.wakeLock.request('screen');
            tela.addEventListener('release', () => { tela = null; });
        } catch { tela = null; }
    }

    function iniciar() {
        if (!posicao.ligar()) return;
        state.gravandoTrilha = true;
        novoTrecho = true;
        botao.classList.add('ativa');
        botao.setAttribute('aria-pressed', 'true');
        manterTelaAcesa();
        if (!navigator.wakeLock) notify('Este navegador não mantém a tela acesa: não deixe a tela apagar, ou a gravação para.', 'erro');
        else notify('Gravando a trilha (mantenha a tela acesa).');
        posicao.atualizarDica();
        bus.emit('trilha', state.trilha);
    }

    function parar() {
        state.gravandoTrilha = false;
        botao.classList.remove('ativa');
        botao.setAttribute('aria-pressed', 'false');
        if (tela) tela.release().catch(() => {});
        tela = null;
        guardar(true);
        posicao.atualizarDica();
        bus.emit('trilha', state.trilha);
    }

    botao.addEventListener('click', () => (state.gravandoTrilha ? parar() : iniciar()));
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden' && state.gravandoTrilha) guardar(true);
        manterTelaAcesa();
    });

    bus.on('gps', (l) => {
        if (!state.gravandoTrilha) return;
        const ultimo = novoTrecho ? null : state.trilha[state.trilha.length - 1];
        if (!entraNaTrilha(ultimo, l)) return;
        state.trilha.push({ lat: l.lat, lon: l.lon, alt: l.alt, precisao: l.precisao, t: l.t, ...(novoTrecho && state.trilha.length ? { inicio: true } : {}) });
        novoTrecho = false;
        desenhar();
        guardar();
        bus.emit('trilha', state.trilha);
    });
    bus.on('gps-desligado', () => { if (state.gravandoTrilha) parar(); });
    bus.on('limpar-trilha', () => {
        if (state.gravandoTrilha) parar();
        state.trilha = [];
        novoTrecho = true;
        desenhar();
        guardar(true);
        posicao.atualizarDica();
        bus.emit('trilha', state.trilha);
    });

    posicao.definirTextoTrilha(texto);
    desenhar();
}

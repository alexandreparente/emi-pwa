import { medir } from '../nucleo/geo/feicoes.js';
import { propriedadesDe } from '../nucleo/camadas-regras.js';
import { byId } from '#interface/componentes/dom.js';
import { bus, medidor } from '../nucleo/aplicativo-estado.js';
import { feicoesDaCamada, ligarBotao } from './buffer-ferramenta.js';

/**
 * Centroides de uma camada de polígonos: o botão Centroide da caixa de ferramentas (a camada selecionada na lista) e o
 * item do menu de contexto (a camada da feição tocada) pedem (bus 'pedir-centroides', camada). Cada polígono dá o seu
 * ponto na superfície (interiorPoint do JSTS, o mesmo do QGIS e do EMILayout), numa camada nova de pontos,
 * "<camada> (centroide)" (bus 'criar-camada-derivada'), com os atributos da feição.
 * Devolve: nada.
 */
export function iniciarCentroide() {
    ligarBotao(byId('ferr-centroide'), ['poligono'],
        c => `Centroide: o ponto na superfície de cada polígono de "${c.nome}", numa camada nova`,
        'Centroide: selecione na lista uma camada de polígonos', 'pedir-centroides');
    bus.on('pedir-centroides', (camada) => {
        if (!camada) return;
        const med = medidor();
        const feicoes = feicoesDaCamada(camada).flatMap(f => {
            const p = medir(f.geometry, med).ponto;
            return p ? [{ type: 'Feature', geometry: { type: 'Point', coordinates: [p[1], p[0]] }, properties: propriedadesDe(f) }] : [];
        });
        if (feicoes.length) bus.emit('criar-camada-derivada', { origem: camada, sufixo: 'centroide', tipo: 'ponto', campos: [...(camada.campos || [])], feicoes });
    });
}

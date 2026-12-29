import { medir } from '../nucleo/geo/feicoes.js';
import { propriedadesDe } from '../nucleo/camadas-regras.js';
import { byId } from '#interface/componentes/dom.js';
import { bus, medidor } from '../nucleo/aplicativo-estado.js';
import { janelaDaCamada, ligarBotao } from './buffer-ferramenta.js';

/**
 * Centroides de uma camada de polígonos: o botão Centroide da caixa de ferramentas (a camada selecionada na lista) e o
 * item do menu de contexto (a camada da feição tocada) pedem (bus 'pedir-centroides', camada). A
 * janela tem Criar centroide para cada parte (no multipolígono, um ponto por parte) e Apenas feições selecionadas. Cada polígono dá o seu
 * ponto pela função escolhida em Configurações > Cálculos (ponto na superfície ou centroide, do JSTS), numa camada nova de pontos,
 * "<camada> (centroide)" (bus 'criar-camada-derivada'), com os atributos da feição.
 * Devolve: nada.
 */
export function iniciarCentroide() {
    const partes = byId('centroide-partes');
    const abrir = janelaDaCamada('centroide', {
        aoAbrir() { partes.checked = false; },
        confirmar(camada, escolhidas) {
            const med = medidor();
            const feicoes = escolhidas.flatMap(f => geometrias(f.geometry, partes.checked).flatMap(g => {
                const p = medir(g, med).ponto;
                return p ? [{ type: 'Feature', geometry: { type: 'Point', coordinates: [p[1], p[0]] }, properties: propriedadesDe(f) }] : [];
            }));
            if (feicoes.length) bus.emit('criar-camada-derivada', { origem: camada, sufixo: 'centroide', tipo: 'ponto', campos: [...(camada.campos || [])], feicoes });
        },
    });
    ligarBotao(byId('ferr-centroide'), ['poligono'], 'pedir-centroides');
    bus.on('pedir-centroides', abrir);
}

/** A geometria inteira ou, por partes, cada polígono do multipolígono */
const geometrias = (g, porPartes) => (porPartes && g.type === 'MultiPolygon' ? g.coordinates.map(coordinates => ({ type: 'Polygon', coordinates })) : [g]);

import { leituraParaAderir } from '../nucleo/gps/leituras.js';
import { bus, state } from '../nucleo/aplicativo-estado.js';

/**
 * Aderência do desenho à posição do GPS (Configurações > Desenho, preferencias.desenho.aderenciaGps; desligada por padrão): a
 * posição entra como mais um ponto da aderência do OpenLayers (Snap), que escolhe o vértice mais próximo do toque. Só com o GPS
 * ligado e com a última leitura boa e recente (nucleo/gps/leituras.js): ao desligar o GPS ou perder o sinal, nada atrai.
 * Recebe: o mapa (mapa/mapa-ol.js) e a Collection de feições que atraem. Devolve: atualizar(), a chamar antes de cada movimento.
 */
export function aderenciaGps(mapa, atraem) {
    let leitura = null, ponto = null;
    // a idade conta da chegada: a hora da leitura é a do GPS, e o relógio do aparelho pode estar errado (sem rede, em campo)
    bus.on('gps', (l) => { leitura = { ...l, t: Date.now() }; });
    bus.on('gps-desligado', () => { leitura = null; });

    return () => {
        const vale = state.preferencias.desenho.aderenciaGps && leituraParaAderir(leitura) ? leitura : null;
        if (ponto && ponto.get('leitura') === vale) return;
        if (ponto) atraem.remove(ponto);
        ponto = vale && mapa.ler({ type: 'Point', coordinates: [vale.lon, vale.lat] }, { leitura: vale });
        if (ponto) atraem.push(ponto);
    };
}

import { caixaDelimitadora } from '../nucleo/edicao/caixa.js';
import { propriedadesDe } from '../nucleo/camadas-regras.js';
import { byId } from '#interface/componentes/dom.js';
import { bus } from '../nucleo/aplicativo-estado.js';
import { feicoesDaCamada, ligarBotao } from './buffer-ferramenta.js';

/**
 * Caixa delimitadora (botão do grupo Ferramentas): da camada de polígonos ou de linhas selecionada na lista (na camada
 * em edição, o desenho), um retângulo por feição (nucleo/edicao/caixa.js), numa camada nova de polígonos,
 * "<camada> (caixa delimitadora)" (bus 'criar-camada-derivada'), com os atributos de cada feição. A feição sem área no
 * retângulo (linha só norte-sul ou leste-oeste) fica de fora.
 * Devolve: nada (o aviso de sucesso é o do 'criar-camada-derivada').
 */
export function iniciarCaixaDelimitadora(notify) {
    ligarBotao(byId('ferr-caixa'), ['poligono', 'linha', 'misto'], 'pedir-caixa');
    bus.on('pedir-caixa', (camada) => {
        if (!camada) return;
        const feicoes = feicoesDaCamada(camada).flatMap(f => {
            const g = caixaDelimitadora(f.geometry);
            return g ? [{ type: 'Feature', geometry: g, properties: propriedadesDe(f) }] : [];
        });
        if (!feicoes.length) { notify('Nenhuma feição com área no retângulo (pontos não têm caixa delimitadora).', 'erro'); return; }
        bus.emit('criar-camada-derivada', { origem: camada, sufixo: 'caixa delimitadora', tipo: 'poligono', campos: [...(camada.campos || [])], feicoes });
    });
}

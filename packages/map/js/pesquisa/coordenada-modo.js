import { textoCoordenada } from '#nucleo/geo/textos.js';
import { criarCamadaDestino } from './camada-destino.js';
import { lerLatLon } from '../nucleo/coordenada-ler.js';
import { byId } from '#interface/componentes/dom.js';
import { bus, state } from '../nucleo/aplicativo-estado.js';

/**
 * Modo Lat, lon da barra de pesquisa (pesquisa/pesquisa-barra.js liga e desliga): ao digitar, a lista mostra a coordenada
 * identificada (nucleo/coordenada-ler.js: sempre latitude, longitude), no formato e com as casas de Configurações > Unidades.
 * Escolher centra o mapa no ponto, põe uma marca nele e mostra, abaixo do campo, a coordenada e Criar camada, que guarda o
 * ponto na camada de pontos "Coordenadas" (bus 'criar-camada') ou na escolhida no botão (pesquisa/camada-destino.js), como a rota. Depois de gravar, essa parte fecha (a marca e o
 * texto ficam); Enter ou ↵ a abre de novo. A marca e o botão saem ao mudar o texto, limpar ou deixar o modo.
 * itensDeCoordenada(texto) → o item da lista (ou nenhum), que a Origem e o Destino da rota (pesquisa/rota-modo.js) também usam.
 * Recebe: { mapa, lista (pesquisa/pesquisa-resultados.js) }. Devolve: { procurar(campo), escolher(item), limpar() }.
 */

export function itensDeCoordenada(texto) {
    const { coordenadas: formato, casas } = state.preferencias;
    const c = lerLatLon(texto);
    return c ? [{ ...c, icone: 'location-dot', nome: textoCoordenada(c.lat, c.lon, formato, casas[formato]), detalhe: 'Latitude, longitude' }] : [];
}

export function criarModoCoordenada({ mapa, lista }) {
    const detalhe = byId('coordenada-detalhe'), resumo = byId('coordenada-resumo');
    let marca = null, ponto = null;   // ponto: { lat, lon, nome } escolhido

    function limpar() {
        if (marca) mapa.tirarMarca(marca);
        marca = ponto = null;
        detalhe.hidden = true;
    }

    function procurar(campo) {
        if (!campo.value.trim()) { lista.esconder(); return; }
        const itens = itensDeCoordenada(campo.value);
        lista.mostrar(campo, itens, itens.length ? '' : 'Digite a latitude e depois a longitude: -7,123456 -34,567890 ou 7°07\'24"S 34°34\'04"W');
    }

    function escolher({ lat, lon, nome }) {
        limpar();
        ponto = { lat, lon, nome };
        resumo.textContent = nome;
        detalhe.hidden = false;
        destino.mostrar();
        marca = mapa.marca([lon, lat], '<span aria-hidden="true" class="icone icone-location-dot"></span>', 'coordenada-marca');
        mapa.centrar([lat, lon], Math.max(mapa.zoom(), 16));
        lista.esconder();
    }

    const destino = criarCamadaDestino('coordenada-camada', 'Coordenadas', (para) => {
        if (!ponto) return;
        detalhe.hidden = true;
        bus.emit('criar-camada', { para, nome: 'Coordenadas', tipo: 'ponto', feicao: { type: 'Feature', geometry: { type: 'Point', coordinates: [ponto.lon, ponto.lat] }, properties: { nome: ponto.nome } } });
    });

    return { procurar, escolher, limpar };
}

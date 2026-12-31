import { textoCoordenada } from '#nucleo/geo/textos.js';
import { lerCoordenadas } from '../nucleo/coordenada-ler.js';
import { byId } from '#interface/componentes/dom.js';
import { bus, state } from '../nucleo/aplicativo-estado.js';

/**
 * Modo Lat, lon da barra de pesquisa (pesquisa/pesquisa-barra.js liga e desliga): ao digitar, a lista mostra a coordenada
 * identificada (nucleo/coordenada-ler.js), escrita no formato e com as casas de Configurações > Unidades, e como ela foi lida.
 * Escolher centra o mapa no ponto, põe uma marca nele e mostra, abaixo do campo, a coordenada e Criar camada, que guarda o
 * ponto na camada de pontos "Coordenadas" (bus 'criar-camada', como a rota). A marca e o botão saem ao mudar o texto, limpar ou deixar o modo.
 * itensDeCoordenada(texto) → os itens da lista, que a Origem e o Destino da rota (pesquisa/rota-modo.js) também usam.
 * Recebe: { mapa, lista (pesquisa/pesquisa-resultados.js) }. Devolve: { procurar(campo), escolher(item), limpar() }.
 */
const ORDENS = { latlon: 'latitude, longitude', lonlat: 'longitude, latitude' };

export function itensDeCoordenada(texto) {
    const { coordenadas: formato, casas } = state.preferencias;
    return lerCoordenadas(texto).map(c => ({ ...c, icone: 'location-dot', nome: textoCoordenada(c.lat, c.lon, formato, casas[formato]), detalhe: 'Lida como ' + ORDENS[c.ordem] }));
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
        lista.mostrar(campo, itens, itens.length ? '' : 'Digite as duas coordenadas: -7,123456 -34,567890 ou 7°07\'24"S 34°34\'04"W');
    }

    function escolher({ lat, lon, nome }) {
        limpar();
        ponto = { lat, lon, nome };
        resumo.textContent = nome;
        detalhe.hidden = false;
        marca = mapa.marca([lon, lat], '<span aria-hidden="true" class="icone icone-location-dot"></span>', 'coordenada-marca');
        mapa.centrar([lat, lon], Math.max(mapa.zoom(), 16));
        lista.esconder();
    }

    byId('coordenada-camada').addEventListener('click', () => {
        if (ponto) bus.emit('criar-camada', { nome: 'Coordenadas', tipo: 'ponto', feicao: { type: 'Feature', geometry: { type: 'Point', coordinates: [ponto.lon, ponto.lat] }, properties: { nome: ponto.nome } } });
    });

    return { procurar, escolher, limpar };
}

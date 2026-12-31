import { textoCoordenada } from '#nucleo/geo/textos.js';
import { lerCoordenadas } from '../nucleo/coordenada-ler.js';
import { state } from '../nucleo/aplicativo-estado.js';

/**
 * Modo x,y da barra de pesquisa (pesquisa/pesquisa-barra.js liga e desliga): ao digitar, a lista mostra a coordenada
 * identificada (nucleo/coordenada-ler.js), escrita no formato e com as casas de Configurações > Unidades, e como ela foi lida.
 * Escolher centra o mapa no ponto e põe uma marca nele, que sai ao mudar o texto, limpar ou deixar o modo.
 * Recebe: { mapa, lista (pesquisa/pesquisa-resultados.js) }. Devolve: { procurar(campo), escolher(item), limpar() }.
 */
const ORDENS = { latlon: 'latitude, longitude', lonlat: 'longitude, latitude' };

export function criarModoCoordenada({ mapa, lista }) {
    let marca = null;

    function limpar() {
        if (marca) mapa.tirarMarca(marca);
        marca = null;
    }

    function procurar(campo) {
        if (!campo.value.trim()) { lista.esconder(); return; }
        const { coordenadas: formato, casas } = state.preferencias;
        const itens = lerCoordenadas(campo.value).map(c => ({ ...c, icone: 'location-dot', nome: textoCoordenada(c.lat, c.lon, formato, casas[formato]), detalhe: 'Lida como ' + ORDENS[c.ordem] }));
        lista.mostrar(campo, itens, itens.length ? '' : 'Digite as duas coordenadas: -7,123456 -34,567890 ou 7°07\'24"S 34°34\'04"W');
    }

    function escolher({ lat, lon }) {
        limpar();
        marca = mapa.marca([lon, lat], '<span aria-hidden="true" class="icone icone-location-dot"></span>', 'coordenada-marca');
        mapa.centrar([lat, lon], Math.max(mapa.zoom(), 16));
        lista.esconder();
    }

    return { procurar, escolher, limpar };
}

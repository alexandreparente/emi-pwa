import { paraGeoJson, trechosTrilha } from '../nucleo/exportar-regras.js';
import { paraGpx, paraKml } from './gravar-kml-gpx.js';
import { camadaDaTrilha } from '../nucleo/camadas-regras.js';
import { baixarArquivo, byId } from '#interface/componentes/dom.js';
import { bus, camadaVetorial, medidor, state } from '../nucleo/aplicativo-estado.js';

/**
 * Botão Salvar em arquivo do rodapé (menu de js/ui/menu-tabela.js): baixa a camada selecionada na lista (state.selecionada) em GeoJSON
 * (nucleo/exportar-regras.js) ou KML (gravar-kml-gpx.js), com as colunas criadas na tabela; numa camada de um tipo só, as geometrias saem como
 * MultiPolygon, MultiLineString ou MultiPoint, e a trilha do GPS em GPX (e, com a trilha selecionada, também em GeoJSON e
 * KML). O nome do arquivo leva o nome da camada e a data. Da camada em edição sai o que foi salvo. Os itens sem o que
 * exportar ficam inativos, e a dica de cada um diz o que sai. Cada camada baixada se avisa ('salva-em-arquivo', id).
 * Escuta: 'salvar-em-arquivo' (camada: baixa o GeoJSON dela). Recebe: notify. Devolve: nada.
 */
const hoje = () => new Date().toISOString().slice(0, 10);
const nomeArquivo = (nome) => (nome.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'camada') + '-' + hoje();

export function iniciarExportar(notify) {
    const bGeo = byId('exportar-geojson'), bKml = byId('exportar-kml'), bGpx = byId('exportar-gpx');

    /** Camada a exportar: a selecionada, ou a da trilha (como linha) */
    function escolhida() {
        if (state.selecionada === 'trilha') return state.trilha.length >= 2 ? camadaDaTrilha(trechosTrilha(state.trilha)) : null;
        return camadaVetorial(state.selecionada);
    }

    function atualizar() {
        const c = escolhida();
        const n = c ? c.feicoes.length : 0;
        bGeo.disabled = bKml.disabled = !n;
        bGpx.disabled = state.trilha.length < 2;
    }

    function baixar(c, ext, fazer, tipo) {
        if (!c || !c.feicoes.length) { notify('A camada selecionada está vazia.', 'aviso'); return; }
        baixarArquivo(`${nomeArquivo(c.nome)}.${ext}`, fazer(c, medidor()), tipo);
        bus.emit('salva-em-arquivo', c.id);
    }
    const baixarGeoJson = (c) => baixar(c, 'geojson', paraGeoJson, 'application/geo+json');

    bGeo.addEventListener('click', () => baixarGeoJson(escolhida()));
    bKml.addEventListener('click', () => baixar(escolhida(), 'kml', paraKml, 'application/vnd.google-earth.kml+xml'));
    bus.on('salvar-em-arquivo', baixarGeoJson);   // Salvar em arquivo, na janela de excluir a camada (camadas/camadas-cartao.js)
    bGpx.addEventListener('click', () => baixarArquivo(`trilha-${hoje()}.gpx`, paraGpx(state.trilha), 'application/gpx+xml'));
    ['camadas', 'selecionada', 'trilha', 'edicao'].forEach(ev => bus.on(ev, atualizar));
    atualizar();
}

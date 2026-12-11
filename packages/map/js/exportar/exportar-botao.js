import { trechosTrilha, paraGeoJson, paraGpx, paraKml } from '../nucleo/exportar-regras.js';
import { camadaDaTrilha } from '../nucleo/camadas-regras.js';
import { baixarArquivo, byId } from '#interface/componentes/dom.js';
import { bus, camadaPorId, camadaVetorial, medidor, state } from '../nucleo/aplicativo-estado.js';

/**
 * Botão Exportar do rodapé (menu de js/ui/menu-tabela.js): baixa a camada selecionada na lista (state.selecionada) em GeoJSON
 * ou KML (nucleo/exportar-regras.js, com as colunas criadas na tabela; numa camada de um tipo só, as geometrias saem como
 * MultiPolygon, MultiLineString ou MultiPoint) e a trilha do GPS em GPX (e, com a trilha selecionada, também em GeoJSON e
 * KML). O nome do arquivo leva o nome da camada e a data. Da camada em edição sai o que foi salvo. Os itens sem o que
 * exportar ficam inativos, e a dica de cada um diz o que sai. Recebe: notify. Devolve: nada.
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
        const dica = !c ? (camadaPorId(state.selecionada) ? 'Camada de imagem: não se exporta.' : 'Selecione uma camada na lista para exportar.') : !n ? `A camada "${c.nome}" está vazia.`
            : `"${c.nome}": ${n} ${n === 1 ? 'feição' : 'feições'}` + (state.editando === state.selecionada ? ' (em edição: sai o que foi salvo).' : '.');
        bGeo.disabled = bKml.disabled = !n;
        bGeo.title = bKml.title = dica;
        bGpx.disabled = state.trilha.length < 2;
        bGpx.title = bGpx.disabled ? 'A trilha do GPS ainda não tem pontos.' : 'Trilha do GPS, com data e hora de cada ponto.';
    }

    function baixar(ext, fazer, tipo) {
        const c = escolhida();
        if (!c || !c.feicoes.length) { notify('A camada selecionada está vazia.', 'aviso'); return; }
        baixarArquivo(`${nomeArquivo(c.nome)}.${ext}`, fazer(c, medidor()), tipo);
    }

    bGeo.addEventListener('click', () => baixar('geojson', paraGeoJson, 'application/geo+json'));
    bKml.addEventListener('click', () => baixar('kml', paraKml, 'application/vnd.google-earth.kml+xml'));
    bGpx.addEventListener('click', () => baixarArquivo(`trilha-${hoje()}.gpx`, paraGpx(state.trilha), 'application/gpx+xml'));
    ['camadas', 'selecionada', 'trilha', 'edicao'].forEach(ev => bus.on(ev, atualizar));
    atualizar();
}

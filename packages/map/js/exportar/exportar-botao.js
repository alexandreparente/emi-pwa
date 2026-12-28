import { paraGeoJson, trechosTrilha } from '../nucleo/exportar-regras.js';
import { paraGpx, paraKml } from './gravar-kml-gpx.js';
import { camadaDaTrilha, faltaSalvar } from '../nucleo/camadas-regras.js';
import { baixarArquivo, byId } from '#interface/componentes/dom.js';
import { bus, camadaVetorial, medidor, state } from '../nucleo/aplicativo-estado.js';

/**
 * Botão Salvar do rodapé (menu de js/ui/menu-tabela.js): baixa a camada selecionada na lista (state.selecionada) em GeoJSON
 * (nucleo/exportar-regras.js) ou KML (gravar-kml-gpx.js), com as colunas criadas na tabela; numa camada de um tipo só, as geometrias saem como
 * MultiPolygon, MultiLineString ou MultiPoint, e a trilha do GPS em GPX (e, com a trilha selecionada, também em GeoJSON e
 * KML). O nome do arquivo leva o nome da camada e a data. Da camada em edição sai o que foi salvo, com um aviso se houver mudança não salva. Os itens sem o que
 * exportar ficam inativos, e a dica de cada um diz o que sai. Cada camada baixada se avisa ('salva-em-arquivo', id).
 * Salvar todas: um GeoJSON por camada nova ou alterada (faltaSalvar), com o nome da camada, na pasta escolhida (File System
 * Access API); sem a API (Firefox, Safari, iPhone) ou no app Android (a ponte dele a desliga), baixa um a um. O arquivo que já
 * está na pasta não é trocado: o novo sai como "nome (2)".
 * Escuta: 'salvar-em-arquivo' (camada: baixa o GeoJSON dela). Recebe: notify. Devolve: nada.
 */
const hoje = () => new Date().toISOString().slice(0, 10);
const nomeArquivo = (nome) => (nome.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'camada') + '-' + hoje();

/** O nome da camada como nome de arquivo: só troca o que os sistemas não aceitam */
const nomeDaCamada = (nome) => nome.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/^[. ]+|[. ]+$/g, '') || 'camada';

/** Arquivo novo na pasta, com um nome que ainda não está nela */
async function arquivoNovo(pasta, nome, ext) {
    for (let k = 1; ; k++) {
        const n = `${nome}${k > 1 ? ` (${k})` : ''}.${ext}`;
        try { await pasta.getFileHandle(n); } catch (e) {
            if (e.name === 'NotFoundError') return pasta.getFileHandle(n, { create: true });
            if (e.name !== 'TypeMismatchError') throw e;   // há uma pasta com esse nome: tenta o próximo
        }
    }
}

export function iniciarExportar(notify) {
    const bGeo = byId('exportar-geojson'), bKml = byId('exportar-kml'), bGpx = byId('exportar-gpx'), bTodas = byId('exportar-todas');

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
        bTodas.disabled = !state.camadas.some(faltaSalvar);
    }

    const FORA = 'As mudanças não salvas da edição ficaram de fora.';
    function baixar(c, ext, fazer, tipo) {
        if (!c || !c.feicoes.length) { notify('A camada selecionada está vazia.', 'aviso'); return; }
        baixarArquivo(`${nomeArquivo(c.nome)}.${ext}`, fazer(c, medidor()), tipo);
        bus.emit('salva-em-arquivo', c.id);
        if (state.editando === c.id && state.pendente) notify(FORA, 'aviso');
    }
    const baixarGeoJson = (c) => baixar(c, 'geojson', paraGeoJson, 'application/geo+json');

    const contar = (n) => (n === 1 ? '1 camada salva' : `${n} camadas salvas`);
    async function salvarTodas() {
        const lista = state.camadas.filter(faltaSalvar);
        const pendente = state.pendente ? ' ' + FORA : '';
        if (typeof window.showDirectoryPicker !== 'function') {
            for (const c of lista) {
                baixarArquivo(`${nomeDaCamada(c.nome)}.geojson`, paraGeoJson(c, medidor()), 'application/geo+json');
                bus.emit('salva-em-arquivo', c.id);
                await new Promise(ok => setTimeout(ok, 300));   // baixados todos de uma vez, o navegador pode perder algum
            }
            notify(`${contar(lista.length)}, um download para cada uma (aqui não dá para escolher a pasta).${pendente}`, pendente ? 'aviso' : 'sucesso');
            return;
        }
        let pasta;
        try { pasta = await window.showDirectoryPicker({ id: 'emimap-camadas', mode: 'readwrite' }); }
        catch (e) { if (e.name !== 'AbortError') notify(`Não foi possível abrir a pasta (${e.message}).`, 'erro'); return; }
        const falhas = [];
        for (const c of lista) {
            const feicoes = c.feicoes;
            try {
                const arq = await (await arquivoNovo(pasta, nomeDaCamada(c.nome), 'geojson')).createWritable();
                await arq.write(paraGeoJson(c, medidor()));
                await arq.close();
                if (c.feicoes === feicoes) bus.emit('salva-em-arquivo', c.id);   // mudada enquanto gravava: continua por salvar
            } catch (e) { falhas.push(`"${c.nome}" (${e.message})`); }
        }
        const salvas = lista.length - falhas.length;
        if (falhas.length) notify(`Não foi possível salvar ${falhas.join(', ')}.${salvas ? ` ${contar(salvas)} na pasta "${pasta.name}".` : ''}${pendente}`, 'erro');
        else notify(`${contar(salvas)} na pasta "${pasta.name}".${pendente}`, pendente ? 'aviso' : 'sucesso');
    }
    bTodas.addEventListener('click', salvarTodas);

    bGeo.addEventListener('click', () => baixarGeoJson(escolhida()));
    bKml.addEventListener('click', () => baixar(escolhida(), 'kml', paraKml, 'application/vnd.google-earth.kml+xml'));
    bus.on('salvar-em-arquivo', baixarGeoJson);   // Salvar, na janela de excluir a camada (camadas/camadas-cartao.js)
    bGpx.addEventListener('click', () => baixarArquivo(`trilha-${hoje()}.gpx`, paraGpx(state.trilha), 'application/gpx+xml'));
    ['camadas', 'selecionada', 'trilha', 'edicao', 'salva-em-arquivo'].forEach(ev => bus.on(ev, atualizar));
    atualizar();
}

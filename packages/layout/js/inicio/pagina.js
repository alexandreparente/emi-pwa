/**
 * Ligações da página: troca de modelo, escala, título, timbre, cabeçalho, carga de arquivos
 * (seletor e arrastar e soltar), impressão e arquivo de definições (salvar e carregar).
 * Recebe o estado e os módulos que comanda; não guarda estado próprio.
 */
import { planoGeorref } from '../nucleo/geopdf/georref.js';
import { aplicarDados } from '../ui/geopdf.js';
import { coletar } from '../ui/settings-file.js';
import { validar } from '../persistencia/definicoes-arquivo.js';
import { byId as $, baixarArquivo } from '#interface/componentes/dom.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';
import { state } from '../nucleo/aplicativo-estado.js';

export function initPagina({ agendar, render, modelos, imagens, carga, definicoes }) {
    /** Imprime com o desenho em dia; antes de qualquer impressão (botão ou Ctrl+P), as marcas de dados recebem o que o
     *  GeoPDF precisa: o PDF impresso basta para georreferenciar */
    function imprimir() {
        render();
        window.print();
    }
    window.addEventListener('beforeprint', () => aplicarDados(planoGeorref(state.modelo, state.doc)));
    $('modelo').addEventListener('change', () => {
        // Trocar de modelo mantém a escala e a lista de imagens: a imagem k vai para o mapa de ordem k do novo modelo
        modelos.aplicar($('modelo').value); imagens.atualizarMapas();
    });
    $('escala').addEventListener('change', () => { state.escala = Number($('escala').value); agendar(); });
    const liga = (id, fn) => $(id).addEventListener('input', () => { fn($(id).value); agendar(); });
    liga('titulo', v => { state.titulo = v; });
    liga('timbre-text', v => { state.timbre = v; });
    $('cabecalho-paginas').addEventListener('change', () => { state.cabecalho = $('cabecalho-paginas').value; agendar(); });
    $('arquivo').addEventListener('change', async (e) => { const f = [...e.target.files]; e.target.value = ''; await carga.carregarArquivos(f); });
    // Arrastar e soltar arquivos vetoriais em qualquer ponto da janela
    const temArquivos = (ev) => ev.dataTransfer && [...ev.dataTransfer.types].includes('Files');
    let arrasto = 0;
    window.addEventListener('dragenter', (ev) => { if (temArquivos(ev)) { arrasto++; document.body.classList.add('arrastando-arquivo'); } });
    window.addEventListener('dragleave', (ev) => { if (temArquivos(ev) && --arrasto <= 0) { arrasto = 0; document.body.classList.remove('arrastando-arquivo'); } });
    window.addEventListener('dragover', (ev) => { if (temArquivos(ev)) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; } });
    window.addEventListener('drop', async (ev) => {
        if (!temArquivos(ev)) return;
        ev.preventDefault(); arrasto = 0; document.body.classList.remove('arrastando-arquivo');
        const f = [...ev.dataTransfer.files].filter(x => /\.(kml|kmz|geojson|json|gpkg)$/i.test(x.name));
        if (f.length) await carga.carregarArquivos(f);
    });
    $('report-print-btn').addEventListener('click', imprimir);
    $('salvar').addEventListener('click', () => baixarArquivo('layout-definicoes.json', JSON.stringify(coletar(), null, 1), 'application/json'));
    $('carregar').addEventListener('click', () => $('arq-def').click());
    $('arq-def').addEventListener('change', async (e) => {
        try { definicoes.aplicar(validar(await e.target.files[0].text())); } catch (err) { showToast(err.message, 5000, 'erro'); }
        e.target.value = '';
    });

}

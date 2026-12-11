import { georreferenciarPdf } from '../nucleo/geopdf/georref.js';
import { codificarPlano } from '../nucleo/geopdf/geopdf-dados.js';
import { marcasDadosHtml } from '../nucleo/geopdf/geopdf-marcas.js';
import { carregarPdfLib } from '#plataforma/catalogos/pdf-lib.js';
import { criarMensagem } from '#interface/componentes/govbr-ds-mod/mensagem/mensagem.js';
import { byId as $, baixarArquivo, fecharPeloFundo } from '#interface/componentes/dom.js';

/**
 * GeoPDF na tela: a gravação do plano de georreferenciamento nas marcas de dados de cada página (antes de imprimir) e o
 * diálogo "Georreferenciar PDF" (carrega o PDF impresso, que já traz tudo, e baixa o GeoPDF). As regras ficam em nucleo/geopdf/.
 */

/** Grava o plano (`planoGeorref`) nas marcas de dados de todas as páginas de `raiz`; sem plano, tira as marcas de dados */
export function aplicarDados(plano, raiz = $('report-pages')) {
    const bits = codificarPlano(plano), html = bits ? marcasDadosHtml(bits) : '';
    raiz?.querySelectorAll('.rpage').forEach(pg => {
        pg.querySelectorAll('.reg.rd').forEach(el => el.remove());
        if (html) pg.insertAdjacentHTML('beforeend', html);
    });
}

/** Liga o diálogo "Georreferenciar PDF" */
export function initGeoPdf() {
    const dlg = $('geopdf-dialog');
    let pdf = null;
    // br-message do DS: 'info', 'sucesso' ou 'erro'; o erro fica até o X, os demais somem em 3 s (como os outros avisos)
    let apagar = 0;
    const msg = (itens, tipo) => {
        clearTimeout(apagar);
        $('geopdf-msg').replaceChildren(...itens.map(t => criarMensagem(t, tipo)));
        if (tipo !== 'erro') apagar = setTimeout(() => $('geopdf-msg').replaceChildren(), 3000);
    };
    $('geopdf-abrir').addEventListener('click', () => { msg([]); dlg.showModal(); });
    $('geopdf-close').addEventListener('click', () => dlg.close());
    fecharPeloFundo(dlg);
    $('geopdf-pdf').addEventListener('change', (e) => {
        pdf = e.target.files[0] || null; e.target.value = '';
        $('geopdf-pdf-nome').textContent = pdf ? pdf.name : 'Nenhum arquivo'; msg([]);
        $('geopdf-run').disabled = !pdf;
    });
    $('geopdf-run').addEventListener('click', async () => {
        $('geopdf-run').disabled = true; msg(['Verificando o PDF…'], 'info');
        try {
            const r = await georreferenciarPdf(await carregarPdfLib(), new Uint8Array(await pdf.arrayBuffer()));
            if (!r.ok) { msg(r.mensagens, 'erro'); return; }
            baixarArquivo(pdf.name.replace(/\.pdf$/i, '') + '-geopdf.pdf', r.bytes, 'application/pdf');
            msg([`GeoPDF gerado com ${r.mapas} mapa(s) georreferenciado(s).`], 'sucesso');
        } catch (err) { msg(['Não foi possível georreferenciar: ' + err.message], 'erro'); }
        finally { $('geopdf-run').disabled = !pdf; }
    });
}

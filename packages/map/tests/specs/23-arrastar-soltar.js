/* Arrastar e soltar (Chromium): arquivos soltos sobre Carregar camadas carregam como pelo botão, vários de uma vez (o botão
 * destaca enquanto passam por cima); solto fora dele, nada é carregado e o navegador não abre o arquivo no lugar do app. */
const { afirmar } = require('../lib');
const { abrirMapa } = require('./01-carga');

/** Arrasta arquivos ([nome, texto]) até o seletor e solta; devolve se o botão destacou e se o navegador foi impedido de abrir */
const soltar = (page, seletor, arquivos) => page.evaluate(({ seletor, arquivos }) => {
    const dt = new DataTransfer();
    arquivos.forEach(([nome, texto]) => dt.items.add(new File([texto], nome)));
    const alvo = document.querySelector(seletor), botao = document.querySelector('.card-camadas .drop-btn');
    const ev = (tipo) => { const e = new DragEvent(tipo, { bubbles: true, cancelable: true, dataTransfer: dt }); alvo.dispatchEvent(e); return e; };
    ev('dragenter');
    const sobre = ev('dragover');
    const destacou = botao.classList.contains('arrastando');
    const solto = ev('drop');
    return { destacou, impedido: sobre.defaultPrevented && solto.defaultPrevented, depois: botao.classList.contains('arrastando') };
}, { seletor, arquivos });
const ponto = (lon) => JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { nome: 'P' }, geometry: { type: 'Point', coordinates: [lon, -15.9] } }] });

module.exports = {
    nome: 'Arrastar e soltar em Carregar camadas: vários arquivos, destaque do botão; solto fora, nada carregado',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        const nomes = () => page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.camadas.map(c => c.nome).sort());

        const fora = await soltar(page, '#mapa', [['fora.geojson', ponto(-47.8)]]);
        await page.waitForTimeout(300);
        afirmar.ok(fora.impedido && !fora.destacou && (await nomes()).length === 0 && page.url().endsWith('/app.html'), 'solto fora do botão: o navegador não abre o arquivo e nada é carregado');

        const r = await soltar(page, '.card-camadas .drop-btn span', [['a.geojson', ponto(-47.8)], ['b.geojson', ponto(-47.7)]]);
        afirmar.ok(r.destacou && r.impedido && !r.depois, 'o botão destaca durante o arrasto e aceita os arquivos: ' + JSON.stringify(r));
        await page.waitForFunction(() => document.querySelectorAll('.camada-item').length === 2);
        afirmar.igual(await nomes(), ['a', 'b'], 'os dois arquivos viram camadas');
        afirmar.semErros(erros);
        await page.close();
    },
};

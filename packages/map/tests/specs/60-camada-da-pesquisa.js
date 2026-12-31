/* Criar camada da pesquisa (Lat, lon e rota) (Chromium): grava só na camada que o próprio aplicativo criou. Camada do usuário com
 * o mesmo nome (carregada ou criada) não muda, e a do aplicativo ganha número no nome; a do aplicativo recebe os próximos itens
 * também depois de renomeada e de recarregar; excluída, ou na cópia de Duplicar, começa outra. */
const { afirmar, tocarFerramenta } = require('../lib');
const { abrirMapa } = require('./01-carga');

const arquivo = (geometry) => JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'do usuário', dono: 'eu' }, geometry }] });

module.exports = {
    nome: 'Criar camada da pesquisa: só na camada criada pelo aplicativo (mesmo nome do usuário, renomear, recarregar, duplicar, excluir)',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        const camadas = () => page.evaluate(async () => (await import('./js/nucleo/aplicativo-estado.js')).state.camadas.map(c => `${c.nome}|${c.feicoes.length}|${c.campos.map(k => k.nome).join()}`).sort());
        const quantas = (n) => page.waitForFunction((q) => document.querySelectorAll('.camada-item[data-camada]').length === q, n);
        const carregar = async (nome, geometry, n) => {
            await page.setInputFiles('#camadas-arquivo', { name: nome + '.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(arquivo(geometry)) });
            await quantas(n);
        };
        const coordenada = async (texto) => {
            await page.click('#pesquisa-modo');
            await page.click('#pesquisa-menu-xy');
            await page.fill('#pesquisa-campo', texto);
            await page.keyboard.press('Enter');
            await page.click('#coordenada-camada');
            await page.click('#pesquisa-limpar');
            await page.click('#pesquisa-limpar');
        };
        const rota = () => page.evaluate(async () => {   // o mesmo pedido do botão Criar camada da rota (spec 18), sem precisar de uma rede de ruas
            const { bus } = await import('./js/nucleo/aplicativo-estado.js');
            bus.emit('criar-camada', { nome: 'Rotas', tipo: 'linha', campos: [{ nome: 'distancia_m', tipo: 'numero' }], feicao: { type: 'Feature', geometry: { type: 'LineString', coordinates: [[-47.9, -15.8], [-47.8, -15.8]] }, properties: { nome: 'Rota', distancia_m: 1 } } });
        });

        await carregar('Coordenadas', { type: 'Point', coordinates: [-48, -16] }, 1);
        await carregar('Rotas', { type: 'LineString', coordinates: [[-48, -16], [-48.1, -16]] }, 2);
        const doUsuario = await camadas();
        await coordenada('-15,8 -47,9');
        await rota();
        await quantas(4);
        afirmar.igual((await camadas()).filter(c => !/\(2\)/.test(c)), doUsuario, 'as camadas do usuário não mudam');
        await coordenada('-15,7 -47,8');
        await rota();
        const doApp = async () => (await camadas()).filter(c => !doUsuario.includes(c));
        afirmar.igual(await doApp(), ['Coordenadas (2)|2|', 'Rotas (2)|2|distancia_m'], 'as do aplicativo, com número no nome, acumulam');

        // renomeada e recarregada, continua recebendo
        await page.evaluate(async () => {
            const { state, bus } = await import('./js/nucleo/aplicativo-estado.js');
            const { gravarCamadas } = await import('./js/persistencia/projeto.js');
            state.camadas.find(c => c.nome === 'Coordenadas (2)').nome = 'Vistoria';
            await gravarCamadas(state.camadas);
            bus.emit('camadas', state.camadas);
        });
        await page.reload();
        await quantas(4);
        await coordenada('-15,6 -47,7');
        await rota();
        afirmar.igual(await doApp(), ['Rotas (2)|3|distancia_m', 'Vistoria|3|'], 'renomeada e recarregada: continua recebendo');

        // a cópia é do usuário; excluída a do aplicativo, começa outra
        await page.evaluate(async () => { const { state, bus } = await import('./js/nucleo/aplicativo-estado.js'); bus.emit('selecionar-camada', state.camadas.find(c => c.nome === 'Vistoria').id); });
        await tocarFerramenta(page, 'duplicar');
        await quantas(5);
        await page.evaluate(async () => { const { state, bus } = await import('./js/nucleo/aplicativo-estado.js'); state.camadas.splice(state.camadas.findIndex(c => c.nome === 'Vistoria'), 1); bus.emit('camadas', state.camadas); });
        await coordenada('-15,5 -47,6');
        afirmar.igual(await doApp(), ['Coordenadas (2)|1|', 'Rotas (2)|3|distancia_m', 'Vistoria (cópia)|3|'], 'a cópia não recebe; sem a do aplicativo, começa outra');
        afirmar.semErros(erros);
        await page.close();
    }
};

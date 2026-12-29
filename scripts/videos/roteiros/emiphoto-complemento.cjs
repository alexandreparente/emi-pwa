const fotos = require('../dados/fotos.cjs');
const complemento = require('../dados/complemento.cjs');
const galeria = '#logo-gallery-btn';
const abrirFotos = async G => { await G.page.setInputFiles('#files-upload', fotos); await G.espera(3500); await G.page.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center' }), galeria); await G.espera(300); };
module.exports = {
    app: 'photo', titulo: 'Instalar um complemento', pagina: 'emiphoto/configuracoes.html#complementos',
    instalado: true,
    resultado: 'os três logotipos e os dois timbres do complemento de exemplo nas listas e na galeria',
    async preparar(G) { await G.page.evaluate(() => navigator.serviceWorker.ready.then(() => null)); await G.espera(1500); await abrirFotos(G); },
    async gravar(G) {
        const aba = id => G.clicar('#settings-tab-' + id, 350);
        await G.legenda('Antes: a galeria está vazia'); await G.clicar(galeria, 400); await G.espera(500); await G.clicar('#logo-gallery-close', 350);
        await G.legenda('Em Configurações, sem logotipos nem timbres'); await G.clicar('#settings-btn', 400); await aba('logos'); await G.espera(500); await aba('timbres'); await G.espera(500);
        await G.legenda('1. Em Geral, clique em Instalar complementos'); await aba('geral'); await G.arquivo('label[for="pref-complementos"]', complemento()); await G.espera(500);
        await G.legenda('2. Clique em Atualizar agora'); const p = await G.ir('.pergunta-dialog .br-button.primary', 400); await G.page.evaluate(() => __gv.clique()); await G.espera(350);
        G.cortar(); await G.page.mouse.click(...p); await G.espera(500);   // o recarregamento fica fora do vídeo
        await G.reabrir('Os logotipos e os timbres entraram nas listas', () => abrirFotos(G));
        await G.clicar('#settings-btn', 400); await aba('logos'); await G.espera(550); await aba('timbres'); await G.espera(550); await G.clicar('#settings-close', 350);
        await G.legenda('Pronto: os logotipos estão na galeria'); await G.clicar(galeria, 450); await G.espera(1500);
    },
    conferir: G => G.page.evaluate(() => { const n = document.querySelectorAll('#logo-gallery .gallery-tile').length, t = document.getElementById('settings-timbres-list'); return n === 3 && (!t || /Minha Divisão/.test(t.textContent)) ? null : `galeria com ${n}`; })
};

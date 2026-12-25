/* Mapa base sem internet (Chromium): na aba Mapa base, o cadastro vem antes da lista e o Uso sem internet no fim; ligado,
 * os ladrilhos vistos ficam no Cache Storage e, sem rede, o mapa usa as cópias; o tamanho máximo apaga os mais antigos;
 * desligar apaga tudo; a preferência é saneada. Os ladrilhos do OpenStreetMap são servidos pelo próprio teste (page.route). */
const { afirmar } = require('../lib');
const { abrirMapa } = require('./01-carga');

// PNG 1×1 válido
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const CORS = { 'access-control-allow-origin': '*' };

module.exports = {
    nome: 'Mapa base sem internet: ordem da aba, ladrilhos vistos guardados, cópia sem rede, tamanho máximo e desligar',
    async run(ctx) {
        const { page, erros } = await abrirMapa(ctx, 1400, 850);
        let rede = true;
        await page.route(/tile\.openstreetmap\.org|grande\.test/, (r) => {
            if (!rede) return r.abort('internetdisconnected');
            const grande = r.request().url().includes('grande.test');
            return r.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'image/png' }, body: grande ? Buffer.alloc(300 * 1024, 1) : PNG });
        });
        afirmar.igual(await page.evaluate(async () => (await import('./js/persistencia/preferencias.js')).sanearPreferencias({ cacheMapaBase: { ligado: 'sim', mb: 7 } }).cacheMapaBase),
            { ligado: false, mb: 200 }, 'preferência inválida: desligado, 200 MB');

        await page.click('#settings-btn');
        await page.click('#settings-tab-mapabase');
        const ordem = await page.evaluate(() => ['settings-mapabase-nome', 'settings-mapabase-add', 'settings-mapabase-list', 'settings-mapabase-cache', 'settings-mapabase-cache-limpar']
            .map(id => document.getElementById(id)).every((el, i, l) => !i || (l[i - 1].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)));
        afirmar.ok(ordem, 'cadastro antes da lista; Uso sem internet no fim');
        afirmar.ok(await page.isHidden('#settings-mapabase-cache-mb-campo') && !(await page.isChecked('#settings-mapabase-cache')), 'desligado por padrão, sem o tamanho');

        await page.click('label[for="settings-mapabase-cache"]');
        await page.waitForSelector('#settings-mapabase-cache-mb-campo', { state: 'visible' });
        await page.click('#settings-close');
        // o mapa refaz o mapa base pela camada com cache: os ladrilhos vistos entram no Cache Storage
        await page.waitForFunction(async () => (await (await caches.open('emimap-ladrilhos')).keys()).length > 0, null, { timeout: 15000 });
        const guardados = await page.evaluate(async () => (await (await caches.open('emimap-ladrilhos')).keys()).map(r => r.url));
        afirmar.ok(guardados.every(u => u.startsWith('https://tile.openstreetmap.org/')), `${guardados.length} ladrilhos guardados`);
        afirmar.ok(await page.evaluate(() => { const m = document.getElementById('mapa').getBoundingClientRect(); return !!__pixel(__base(), m.x + m.width / 2, m.y + m.height / 2); }), 'ladrilhos na tela pela cópia buscada');

        // sem rede: o guardado vem da cópia; o que não foi visto falha
        rede = false;
        const semRede = await page.evaluate(async (url) => {
            const { ladrilho } = await import('./js/persistencia/ladrilhos.js');
            const visto = await ladrilho(url).then(b => b.size, () => -1);
            const novo = await ladrilho('https://tile.openstreetmap.org/19/1/1.png').then(() => 'ok', () => 'falhou');
            return { visto, novo };
        }, guardados[0]);
        afirmar.igual(semRede, { visto: PNG.length, novo: 'falhou' }, 'sem rede, a cópia do visto; o não visto falha');
        rede = true;

        // tamanho máximo (1 MB aqui): cinco de 300 KB, ficam os mais novos, até 90% do limite
        const poda = await page.evaluate(async () => {
            const m = await import('./js/persistencia/ladrilhos.js');
            await m.limparCache();
            m.configurarCache({ ligado: true, mb: 1 });
            for (let i = 1; i <= 5; i++) await m.ladrilho(`https://grande.test/${i}.png`);
            const uso = await m.usoCache();
            const urls = (await (await caches.open('emimap-ladrilhos')).keys()).map(r => r.url.replace('https://grande.test/', ''));
            return { uso, urls };
        });
        afirmar.ok(poda.uso <= 1024 * 1024 && poda.urls.includes('5.png') && !poda.urls.includes('1.png'), 'passado o limite, saem os mais antigos: ' + JSON.stringify(poda));

        // desligar apaga as cópias
        await page.click('#settings-btn');
        await page.click('#settings-tab-mapabase');
        await page.click('label[for="settings-mapabase-cache"]');
        await page.waitForFunction(async () => !(await caches.has('emimap-ladrilhos')) || !(await (await caches.open('emimap-ladrilhos')).keys()).length);
        afirmar.ok(await page.isHidden('#settings-mapabase-cache-mb-campo'), 'desligado: sem o tamanho, cópias apagadas');
        afirmar.semErros(erros);
        await page.close();
    },
};

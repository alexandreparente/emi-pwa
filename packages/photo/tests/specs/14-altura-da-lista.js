/* Lista de imagens do card 1: cresce com as imagens até mostrar 10 inteiras; a rolagem só aparece a partir da 11ª. */
const { afirmar, abrir } = require('../lib');

const foto = (i) => ({ name: `foto-${String(i).padStart(2, '0')}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from('JPEG ' + i) });

module.exports = {
    nome: 'Lista de imagens: até 10 visíveis, rolagem a partir da 11ª',
    async run(ctx) {
        const { page } = await abrir(ctx);
        const medir = async (de, ate) => {
            await page.setInputFiles('#files-upload', Array.from({ length: ate - de + 1 }, (_, k) => foto(de + k)));
            await page.waitForFunction((n) => document.querySelectorAll('#queue-list .queue-item').length === n, ate);
            return page.evaluate(() => {
                const l = document.getElementById('queue-list'), q = l.getBoundingClientRect();
                const inteiras = [...l.children].filter(i => { const r = i.getBoundingClientRect(); return r.top >= q.top - 0.5 && r.bottom <= q.bottom + 0.5; }).length;
                return { inteiras, rola: l.scrollHeight > l.clientHeight, altura: Math.round(q.height), linha: l.children[0].getBoundingClientRect().height };
            });
        };
        const tres = await medir(1, 3), dez = await medir(4, 10), onze = await medir(11, 11);
        afirmar.igual([tres.inteiras, tres.rola], [3, false], '3 imagens, sem rolagem ' + JSON.stringify(tres));
        afirmar.igual([dez.inteiras, dez.rola], [10, false], '10 imagens, sem rolagem ' + JSON.stringify(dez));
        afirmar.igual([onze.inteiras, onze.rola, onze.altura], [10, true, dez.altura], '11 imagens: 10 à vista e rolagem ' + JSON.stringify(onze));
        await page.close();
    }
};

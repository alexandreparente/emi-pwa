const { abrir, afirmar } = require('../lib');

/* Cada item dos itens oficiais (logotipos, setas de norte) tem de apontar para um SVG que o servidor entrega:
 * pega erros de caminho relativo (import.meta.url) que os testes estáticos não veem. */
module.exports = {
    nome: 'Itens oficiais: logotipos e setas de norte carregam seus SVGs',
    async run(ctx) {
        const { page, erros } = await abrir(ctx, {});
        const r = await page.evaluate(async () => {
            const { LOGOS, logoUrl } = await import('/base/plataforma/catalogos/logotipos.js');
            const { NORTES, norteUrl } = await import('/js/catalogos/nortes.js');
            const checar = async (lista, url) => Promise.all(lista.map(async x => { const r = await fetch(url(x)); const t = r.ok ? await r.text() : ''; return { id: x.id, ok: r.ok && t.includes('<svg') }; }));
            return { logos: await checar(LOGOS, logoUrl), nortes: await checar(NORTES, norteUrl) };
        });
        afirmar.ok(r.logos.length > 0 && r.nortes.length > 0, 'itens oficiais vazios');
        const falhas = [...r.logos, ...r.nortes].filter(x => !x.ok).map(x => x.id);
        afirmar.ok(!falhas.length, 'SVG não carregou: ' + falhas.join(', '));
        afirmar.semErros(erros);
        await page.close();
    }
};

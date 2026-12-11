const { abrir, afirmar } = require('../lib');

/* Tela pequena, nos 3 aplicativos: os botões do cabeçalho (Configurações, Ajuda) e do rodapé (Salvar, Imprimir) viram
 * círculos só com o ícone, e o ícone fica no centro (o SVG com .icone não ganha margem além do gap do botão). */
module.exports = {
    nome: 'Tela pequena: botões do cabeçalho e do rodapé redondos, com o ícone no centro',
    async run(ctx) {
        const { page, erros } = await abrir(ctx, { largura: 400, altura: 800 });
        const botoes = await page.evaluate(() => [...document.querySelectorAll('.header-actions .br-button.small, .footer-acoes .br-button.small')]
            .filter(b => b.offsetParent).map(b => { const r = b.getBoundingClientRect(), i = b.querySelector('.icone').getBoundingClientRect();
                return { id: b.id, w: r.width, h: r.height, raio: getComputedStyle(b).borderRadius, dx: Math.abs((i.left + i.width / 2) - (r.left + r.width / 2)), dy: Math.abs((i.top + i.height / 2) - (r.top + r.height / 2)) }; }));
        afirmar.ok(botoes.some(b => b.id === 'settings-btn') && botoes.some(b => b.id === 'help-btn'), 'Configurações e Ajuda no cabeçalho: ' + botoes.map(b => b.id).join(', '));
        for (const b of botoes) afirmar.ok(b.w === b.h && b.raio === '50%' && b.dx < 1 && b.dy < 1, `${b.id}: redondo e com o ícone no centro: ` + JSON.stringify(b));
        await page.close();
        afirmar.semErros(erros);
    }
};

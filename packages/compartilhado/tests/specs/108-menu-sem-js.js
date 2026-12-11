/* V5. Menu sem JavaScript: com o JS desabilitado, em viewport de celular (390×844), o botão hamburger que mostra a barra
 * lateral (.painel-alternar, escrito no app.html) já está na página, visível, com caixa não nula, nome acessível
 * (aria-label), aria-expanded="false" e aria-controls apontando para a barra (.sidebar). Prova que o botão aparece no
 * primeiro desenho sem depender dos módulos JS nem de requisições de dados (plano de reestruturação, D2 e D3).
 * O ícone é SVG inline: não depende de baixar o arquivo do ícone. Na tela grande o botão fica oculto (barra fixa). */
const { afirmar } = require('../lib');

module.exports = {
    nome: 'Menu sem JS: botão hamburger visível no celular, com nome acessível, sem depender do JavaScript',
    async run(ctx) {
        const verificar = async (largura, altura) => {
            const contexto = await ctx.browser.newContext({ javaScriptEnabled: false, viewport: { width: largura, height: altura }, serviceWorkers: 'block' });
            const page = await contexto.newPage();
            await page.route(u => !u.href.startsWith(ctx.url), r => r.abort());
            await page.goto(ctx.url + '/app.html', { waitUntil: 'load' });
            const info = await page.evaluate(() => {
                const b = document.querySelector('.painel-alternar');
                if (!b) return null;
                const r = b.getBoundingClientRect(), cs = getComputedStyle(b);
                const alvo = document.getElementById(b.getAttribute('aria-controls') || '');
                const svg = b.querySelector('svg');
                return {
                    largura: r.width, altura: r.height, visivel: cs.display !== 'none' && cs.visibility !== 'hidden',
                    rotulo: b.getAttribute('aria-label') || '', expandido: b.getAttribute('aria-expanded'),
                    controlaBarra: !!alvo && alvo.classList.contains('sidebar'),
                    icone: !!svg && svg.getAttribute('aria-hidden') === 'true' && svg.getBoundingClientRect().width > 0
                };
            });
            await contexto.close();
            return info;
        };
        const cel = await verificar(390, 844);
        afirmar.ok(cel, 'sem .painel-alternar no app.html');
        afirmar.ok(cel.visivel && cel.largura > 0 && cel.altura > 0, `botão invisível no celular sem JS (${cel.largura}×${cel.altura})`);
        afirmar.ok(cel.rotulo.trim(), 'botão sem aria-label');
        afirmar.igual(cel.expandido, 'false', 'aria-expanded inicial');
        afirmar.ok(cel.controlaBarra, 'aria-controls não aponta para a .sidebar');
        afirmar.ok(cel.icone, 'ícone SVG inline ausente, sem aria-hidden ou sem tamanho');
        const grande = await verificar(1600, 1000);
        afirmar.ok(!grande.visivel || grande.largura === 0, 'na tela grande o botão deveria ficar oculto');
    }
};

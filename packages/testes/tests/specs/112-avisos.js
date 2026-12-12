const { abrir, afirmar } = require('../lib');

/* Avisos flutuantes (toast.js, F2c C13), nos 3 aplicativos: as 4 variantes do br-message do DS (info, success, warning,
 * danger) com o ícone de cada uma e o texto no .message-body; o erro é anunciado na hora (role="alert") e fica até ser
 * fechado pelo X, o único ponto do aviso que recebe cliques; os demais (role="status") somem sozinhos em 3 s (DURACAO). */
module.exports = {
    nome: 'Avisos: variantes do DS, erro com role="alert" fica até o X (também numa janela aberta); os demais somem sozinhos',
    async run(ctx) {
        const { page, erros } = await abrir(ctx, { largura: 1440, altura: 900 });
        const mostrar = (texto, tipo) => page.evaluate(async ([t, k]) => {
            const { showToast } = await import('./base/interface/componentes/govbr-ds-mod/toast/toast.js'); showToast(t, k);
        }, [texto, tipo]);
        const estado = () => page.evaluate(() => {
            const el = document.getElementById('toast'), x = el.querySelector('.toast-fechar');
            return { visivel: el.classList.contains('show'), classes: ['info', 'success', 'warning', 'danger'].filter(c => el.classList.contains(c)),
                icone: [...el.querySelector('.icon .icone').classList].find(c => c.startsWith('icone-')), texto: el.querySelector('.message-body').textContent,
                papel: el.getAttribute('role'), x: !!x && !x.hidden, cliqueAviso: getComputedStyle(el).pointerEvents, cliqueX: x ? getComputedStyle(x).pointerEvents : '' };
        });

        const esperado = { info: ['info', 'icone-circle-info'], sucesso: ['success', 'icone-circle-check'], aviso: ['warning', 'icone-triangle-exclamation'] };
        for (const [tipo, [classe, icone]] of Object.entries(esperado)) {
            await mostrar('Teste ' + tipo, tipo);
            const e = await estado();
            afirmar.igual([e.visivel, e.classes, e.icone, e.texto, e.papel, e.x], [true, [classe], icone, 'Teste ' + tipo, 'status', false], `aviso ${tipo}`);
        }
        // o tempo na tela é o mesmo para todos (3 s): o último continua aos 2,5 s e some até os 3,5 s
        await page.waitForTimeout(2500);
        afirmar.ok((await estado()).visivel, 'aviso ainda na tela aos 2,5 s');
        await page.waitForTimeout(1000);
        afirmar.ok(!(await estado()).visivel, 'aviso some sozinho em 3 s');

        await mostrar('Teste erro', 'erro');
        let e = await estado();
        afirmar.igual([e.classes, e.icone, e.papel, e.x, e.cliqueAviso, e.cliqueX], [['danger'], 'icone-triangle-exclamation', 'alert', true, 'none', 'auto'], 'erro: vermelho, role="alert", com o X (só ele recebe cliques)');
        await page.waitForTimeout(3500);
        afirmar.ok((await estado()).visivel, 'o erro continua na tela depois de 3 s');
        await page.click('#toast .toast-fechar');
        await page.waitForTimeout(100);
        e = await estado();
        afirmar.ok(!e.visivel && e.cliqueX === 'none', 'o X fecha o erro (e, fora da tela, não recebe cliques)');

        // com a janela de Configurações (modal) aberta, o resto da página fica inerte: o erro vai para dentro dela e o X fecha
        await page.click('#settings-btn');
        await page.waitForSelector('dialog[open]');
        await mostrar('Erro na janela', 'erro');
        afirmar.ok(await page.evaluate(() => !!document.getElementById('toast').closest('dialog[open]')), 'erro com a janela aberta: dentro dela');
        await page.click('#toast .toast-fechar', { timeout: 3000 });
        await page.waitForTimeout(100);
        afirmar.ok(!(await estado()).visivel, 'o X fecha o erro com a janela aberta');
        await page.close();
        afirmar.semErros(erros);
    }
};

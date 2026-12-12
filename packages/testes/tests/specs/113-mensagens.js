const { abrir, afirmar } = require('../lib');

/* Mensagens fixas na tela (mensagem.js, F2c C18), nos 3 aplicativos: o br-message em bloco e o feedback em linha do DS,
 * com a cor e o ícone de cada tipo; o erro é anunciado na hora (role="alert") e tem o X, que o tira da tela; o feedback
 * que não é erro some sozinho em 3 s; feedback vazio some da tela. */
module.exports = {
    nome: 'Mensagens fixas: br-message e feedback do DS, erro com role="alert" e X, feedback some em 3 s (o erro não)',
    async run(ctx) {
        const { page, erros } = await abrir(ctx, { largura: 1440, altura: 900 });
        const r = await page.evaluate(async () => {
            const { criarMensagem, definirFeedback } = await import('./base/interface/componentes/govbr-ds-mod/mensagem/mensagem.js');
            const cor = (v) => { const d = document.createElement('div'); d.style.color = `var(${v})`; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; };
            const caixa = document.createElement('div'); document.body.append(caixa);
            const bloco = (tipo) => { const m = criarMensagem('Texto ' + tipo, tipo); caixa.append(m);
                return { x: !!m.querySelector('.mensagem-fechar'), classe: [...m.classList].filter(c => c !== 'br-message'), papel: m.getAttribute('role'), icone: [...m.querySelector('.icon .icone').classList].find(c => c.startsWith('icone-')),
                    texto: m.querySelector('.content .message-body').textContent, fundo: getComputedStyle(m).backgroundColor }; };
            const res = { info: bloco('info'), sucesso: bloco('sucesso'), aviso: bloco('aviso'), erro: bloco('erro'),
                claros: { info: cor('--info-alternative'), success: cor('--success-alternative'), warning: cor('--warning-alternative'), danger: cor('--danger-alternative') } };
            const p = document.createElement('p'); p.className = 'report-info'; caixa.append(p);
            definirFeedback(p, 'Informe o nome.');
            res.feedErro = { classe: [...p.classList], papel: p.getAttribute('role'), fundo: getComputedStyle(p).backgroundColor, perigo: cor('--danger'), texto: p.textContent, visivel: !p.hidden && p.getBoundingClientRect().height > 0 };
            definirFeedback(p, 'Salvo.', 'sucesso');
            res.feedOk = { classe: [...p.classList], papel: p.getAttribute('role'), fundo: getComputedStyle(p).backgroundColor, sucesso: cor('--success') };
            definirFeedback(p, '');
            res.vazio = { hidden: p.hidden, altura: p.getBoundingClientRect().height };
            // o X do erro: no bloco, tira o bloco; no feedback, esconde a linha
            const b = caixa.querySelector('.br-message.danger'); b.querySelector('.mensagem-fechar').click();
            res.blocoFechado = !b.isConnected;
            definirFeedback(p, 'Informe o nome.'); p.querySelector('.mensagem-fechar').click();
            res.feedFechado = p.hidden;
            // tempo na tela: o sucesso some sozinho em 3 s; o erro fica
            const q = document.createElement('p'); caixa.append(q);
            definirFeedback(p, 'Salvo.', 'sucesso'); definirFeedback(q, 'Erro.');
            res.semX = !p.querySelector('.mensagem-fechar');
            await new Promise(ok => setTimeout(ok, 2500)); res.aos25 = [p.hidden, q.hidden];
            await new Promise(ok => setTimeout(ok, 1000)); res.aos35 = [p.hidden, q.hidden];
            caixa.remove();
            return res;
        });
        const esperado = { info: ['info', 'icone-circle-info', 'status'], sucesso: ['success', 'icone-circle-check', 'status'], aviso: ['warning', 'icone-triangle-exclamation', 'status'], erro: ['danger', 'icone-triangle-exclamation', 'alert'] };
        for (const [tipo, [classe, icone, papel]] of Object.entries(esperado)) {
            const b = r[tipo];
            afirmar.igual([b.classe, b.icone, b.papel, b.texto, b.fundo, b.x], [[classe], icone, papel, 'Texto ' + tipo, r.claros[classe], tipo === 'erro'], `br-message ${tipo} (X só no erro)`);
        }
        afirmar.igual([r.feedErro.classe, r.feedErro.papel, r.feedErro.fundo, r.feedErro.texto, r.feedErro.visivel], [['feedback', 'danger'], 'alert', r.feedErro.perigo, 'Informe o nome.', true], 'feedback de erro: fundo --danger, role="alert", sem a classe antiga');
        afirmar.igual([r.feedOk.classe, r.feedOk.papel, r.feedOk.fundo], [['feedback', 'success'], 'status', r.feedOk.sucesso], 'feedback de sucesso: fundo --success, role="status"');
        afirmar.igual(r.vazio, { hidden: true, altura: 0 }, 'feedback vazio some da tela');
        afirmar.igual([r.blocoFechado, r.feedFechado], [true, true], 'o X fecha o erro (bloco e feedback)');
        afirmar.igual([r.semX, r.aos25, r.aos35], [true, [false, false], [true, false]], 'feedback de sucesso sem X, some em 3 s; o erro fica');
        await page.close();
        afirmar.semErros(erros);
    }
};

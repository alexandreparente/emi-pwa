const { abrir, esperarRender, afirmar } = require('../lib');

module.exports = {
    nome: 'Definições: coletar/validar sem `subtitulo` e ida e volta do título multilinha',
    async run(ctx) {
        const { page, erros } = await abrir(ctx, { kml: 'area.kml' });
        await page.fill('#titulo', 'Título\nSub');
        await esperarRender(page, 600);
        const r = await page.evaluate(async () => {
            const { coletar } = await import('/js/ui/settings-file.js');
            const { validar } = await import('/js/persistencia/definicoes-arquivo.js');
            const j = coletar();
            const volta = validar(JSON.stringify(j));
            let erro = null; try { validar('{"app":"outro"}'); } catch (e) { erro = e.message; }
            return { temSub: 'subtitulo' in j, titulo: volta.titulo, app: volta.app, arquivos: j.arquivos.length, erro };
        });
        afirmar.ok(!r.temSub, 'definições ainda gravam `subtitulo`');
        afirmar.igual(r.titulo, 'Título\nSub', 'título na ida e volta');
        afirmar.igual(r.app, 'emilayout', 'campo app');
        afirmar.igual(r.arquivos, 1, 'camadas gravadas');
        afirmar.ok(/não é uma definição/.test(r.erro || ''), 'validar deve rejeitar arquivo de outro app');
        afirmar.semErros(erros);
        await page.close();
    }
};

const fs = require('fs'), path = require('path');
const { pathToFileURL } = require('url');
const { afirmar, RAIZ } = require('../lib');

/* Endereço de mapa base XYZ (nucleo/util/mapa-xyz.js, compartilhado): o que é aceito e o que é recusado. */
module.exports = {
    nome: 'Mapa base XYZ: validação do endereço e lista de provedores',
    async run() {
        const { parseTileTemplate, customProvider, providerCredit, parseProviderList } = await import(pathToFileURL(path.join(RAIZ, 'base/nucleo/util/mapa-xyz.js')).href);
        const ok = parseTileTemplate('https://tile.exemplo.com/{z}/{x}/{y}.png');
        afirmar.igual([ok.ok, ok.host], [true, 'tile.exemplo.com'], 'endereço simples');
        const s = parseTileTemplate('https://{s}.exemplo.com/{z}/{x}/{y}.png');
        afirmar.igual([s.ok, s.host], [true, 'exemplo.com'], 'endereço com {s}');
        const recusas = {
            '': /Informe/, 'http://a.com/{z}/{x}/{y}': /https/, 'https://a.com/{z}/{x}': /Faltou o marcador \{y\}/,
            'https://a.com/{z}/{x}/{y}/{q}': /Marcador não aceito/, 'https://u:p@a.com/{z}/{x}/{y}': /usuário e senha/, 'https://localhost/{z}/{x}/{y}': /completo/,
        };
        for (const [texto, esperado] of Object.entries(recusas)) {
            const r = parseTileTemplate(texto);
            afirmar.ok(!r.ok && esperado.test(r.error), `"${texto}" deve ser recusado (${r.error})`);
        }
        // provedor com endereço próprio
        const cp = customProvider(s, ' © Fulano ');
        afirmar.igual([cp.url(3, 4, 6), cp.attr, cp.credit], ['https://b.exemplo.com/3/4/6.png', '© Fulano', 'Mapa base: © Fulano'], '{s} alterna entre a, b e c; crédito sem espaços nas pontas');
        afirmar.igual(customProvider(ok, '').attr, 'tile.exemplo.com', 'sem crédito, vale o servidor');
        const zyx = parseTileTemplate('https://s.exemplo.com/tile/{z}/{y}/{x}');
        afirmar.igual(customProvider(zyx, '').url(1, 2, 3), 'https://s.exemplo.com/tile/1/3/2', 'a ordem dos marcadores é livre');

        // lista de provedores (provedores.json)
        const lista = parseProviderList({ padrao: 'b', provedores: [
            { id: 'a', nome: 'A', url: 'https://a.com/{z}/{x}/{y}.png', credito: ' © A ' },
            { id: 'a', nome: 'Repetido', url: 'https://a2.com/{z}/{x}/{y}.png' },
            { id: 'custom', url: 'https://c.com/{z}/{x}/{y}.png' },
            { id: 'x y', url: 'https://c.com/{z}/{x}/{y}.png' },
            { id: 'ruim', url: 'http://c.com/{z}/{x}/{y}.png' },
            { id: 'b', url: 'https://b.com/{z}/{x}/{y}.png' }, null,
        ] });
        afirmar.igual(lista.providers.map(p => p.id), ['a', 'b'], 'só provedores válidos');
        afirmar.igual(lista.ignored.length, 5, 'cinco entradas ignoradas, cada uma com o motivo: ' + lista.ignored.join(' | '));
        afirmar.igual(lista.defaultId, 'b', 'padrão da lista');
        afirmar.igual([lista.providers[0].name, lista.providers[0].template, lista.providers[0].creditText], ['A', 'https://a.com/{z}/{x}/{y}.png', '© A'], 'campos do provedor');
        afirmar.igual(lista.providers[1].name, 'b', 'sem nome, vale o id');
        afirmar.igual(parseProviderList({ padrao: 'zzz', provedores: [{ id: 'a', url: 'https://a.com/{z}/{x}/{y}.png' }] }).defaultId, 'a', 'padrão inexistente cai no 1º');
        afirmar.igual(parseProviderList(null).providers.length, 0, 'sem lista');
        afirmar.igual(providerCredit({ name: 'N', attr: 'C' }), 'Mapa base: N (C)', 'crédito da legenda');

        // lista real do aplicativo: sem entradas ignoradas
        const real = parseProviderList(JSON.parse(fs.readFileSync(path.join(RAIZ, 'itens/provedores/provedores.json'), 'utf8')));
        afirmar.igual(real.ignored, [], 'provedores.json sem entradas inválidas');
        afirmar.ok(real.providers.length >= 1 && real.defaultId, 'provedores.json tem os provedores e o padrão');
    }
};

/* Filtro da camada (Node, nucleo/filtro-regras.js): regras de texto (sem acento nem maiúsculas) e de número, célula vazia,
 * E e OU na ordem da lista (A E B OU C = (A e B) ou C), filtro desligado ou sem regras deixa passar todas, saneamento ao
 * ler (coluna que saiu, valor inválido), texto da regra; a pesquisa respeita o filtro. */
const { afirmar, modulo } = require('../lib');

const lanca = (fn, re, msg) => { let e = null; try { fn(); } catch (x) { e = x; } afirmar.ok(e && re.test(e.message), `${msg}: ${e ? e.message : 'não lançou'}`); };

module.exports = {
    nome: 'Filtro: regras de texto e número, E e OU na ordem, desligado, saneamento, texto da regra, pesquisa com filtro',
    async run() {
        const { novaRegra, passaNoFiltro, sanearFiltro, filtroAtivo, criterioDe, textoRegra } = await modulo('js/nucleo/filtro-regras.js');
        const { colunasDe } = await modulo('js/nucleo/camadas-regras.js');
        const { pesquisar } = await modulo('js/nucleo/pesquisa-regras.js');
        const c = { campos: [{ nome: 'municipio', tipo: 'texto' }, { nome: 'hectares', tipo: 'numero' }] }, cols = colunasDe(c);
        const f = (nome, municipio, hectares) => ({ properties: { nome, observacao: '', municipio, hectares } });
        const fs = [f('A', 'São Paulo', 10), f('B', 'Santos', 60), f('C', 'são josé', ''), f('D', '', 100.5)];
        const passam = (regras, ligado = true) => fs.filter(x => passaNoFiltro(x, { ligado, regras }, cols)).map(x => x.properties.nome).join('');

        // regras de texto e de número
        afirmar.igual(passam([novaRegra('municipio', 'texto', 'contem', 'SAO')]), 'AC', 'contém, sem acento nem maiúsculas');
        afirmar.igual(passam([novaRegra('municipio', 'texto', 'igual', 'santos')]), 'B', 'igual a');
        afirmar.igual(passam([novaRegra('municipio', 'texto', 'diferente', 'Santos')]), 'ACD', 'diferente de');
        afirmar.igual(passam([novaRegra('municipio', 'texto', 'vazio', 'ignorado')]), 'D', 'vazio (sem valor)');
        afirmar.igual(passam([novaRegra('hectares', 'numero', 'gt', '50')]), 'BD', '> (célula vazia não passa)');
        afirmar.igual(passam([novaRegra('hectares', 'numero', 'eq', '100,5')]), 'D', '= com vírgula decimal');
        afirmar.igual(passam([novaRegra('hectares', 'numero', 'le', '60')]), 'AB', '≤');
        afirmar.igual(passam([novaRegra('hectares', 'numero', 'ne', '10')]), 'BD', '≠ (vazia não passa)');

        // E e OU, na ordem da lista
        const sao = novaRegra('municipio', 'texto', 'contem', 'sao'), grande = novaRegra('hectares', 'numero', 'gt', '50', 'e');
        const ouSantos = novaRegra('municipio', 'texto', 'igual', 'santos', 'ou'), ouGrande = novaRegra('hectares', 'numero', 'gt', '50', 'ou');
        afirmar.igual(passam([sao, grande]), '', 'A E B');
        afirmar.igual(passam([sao, ouGrande]), 'ABCD', 'A OU B');
        afirmar.igual(passam([sao, grande, ouSantos]), 'B', 'A E B OU C = (A e B) ou C');
        afirmar.igual(passam([sao, ouSantos, grande]), 'B', 'A OU C E B = (A ou C) e B');

        // desligado, sem regras, saneamento
        afirmar.igual(passam([sao], false), 'ABCD', 'filtro desligado: todas passam');
        afirmar.igual(passam([]), 'ABCD', 'sem regras: todas passam');
        const s = sanearFiltro({ ligado: true, regras: [sao, { coluna: 'saiu', regra: 'contem', valor: 'x' }, { coluna: 'hectares', regra: 'gt', valor: 'dez' }, { coluna: 'municipio', regra: 'gt', valor: 'x' }] }, cols);
        afirmar.igual(s, { ligado: true, regras: [sao] }, 'saneamento: caem a coluna que saiu, o número inválido e a regra de outro tipo');
        afirmar.igual(sanearFiltro({ ligado: true, regras: [] }, cols), { ligado: false, regras: [] }, 'sem regras: desligado');
        afirmar.igual(sanearFiltro(undefined, cols), { ligado: false, regras: [] }, 'sem filtro');
        afirmar.ok(filtroAtivo({ filtro: { ligado: true, regras: [sao] } }) && !filtroAtivo({ filtro: { ligado: false, regras: [sao] } }) && !filtroAtivo({}), 'filtroAtivo');
        afirmar.igual(fs.filter(criterioDe({ ...c, filtro: { ligado: true, regras: [grande] } })).length, 2, 'criterioDe da camada');
        afirmar.igual(fs.filter(criterioDe(c)).length, 4, 'criterioDe sem filtro: todas');

        // novaRegra recusa e textoRegra
        lanca(() => novaRegra('municipio', 'texto', 'contem', '  '), /valor/, 'sem valor');
        lanca(() => novaRegra('hectares', 'numero', 'gt', 'dez'), /não é um número/, 'número inválido');
        lanca(() => novaRegra('hectares', 'numero', 'contem', '1'), /regra/, 'regra de outro tipo');
        afirmar.igual([textoRegra(sao, cols), textoRegra(novaRegra('hectares', 'numero', 'ge', '2,5'), cols), textoRegra(novaRegra('nome', 'texto', 'vazio', ''), cols)],
            ['municipio contém sao', 'hectares ≥ 2,5', 'Nome vazio'], 'texto das regras');

        // a pesquisa só acha as que passam
        const r = pesquisar(fs, cols, 'sa', 50, criterioDe({ ...c, filtro: { ligado: true, regras: [grande] } }));
        afirmar.igual(r.achadas.map(a => fs[a.indice].properties.nome), ['B'], 'pesquisa com o filtro: só as que passam');
    },
};

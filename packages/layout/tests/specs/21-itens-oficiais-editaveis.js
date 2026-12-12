const fs = require('fs'), path = require('path');
const { pathToFileURL } = require('url');
const { afirmar, RAIZ } = require('../lib');

/* Itens do aplicativo editáveis (ESPECIFICACAO F11-US06, nucleo/util/substituicoes.js): cada aba que os tem usa
 * `fixosEditaveis` com `mesclarOficiais`, e cada lista do aplicativo junta oficiais e itens do usuário pela mesma função
 * (a versão do usuário fica no lugar do oficial, com o mesmo id). Fontes, logotipos, temas e modelos de layout ficam de fora. */
const ler = (rel) => fs.readFileSync(path.join(RAIZ, rel), 'utf8');
const importar = (rel) => import(pathToFileURL(path.join(RAIZ, rel)).href);

module.exports = {
    nome: 'Itens do aplicativo editáveis: abas e listas do aplicativo usam a versão do usuário',
    async run() {
        const app = ler('js/ui/configuracoes/configuracoes-composicao.js'), lista = ler('base/modulos/ui/configuracoes/configuracoes-lista.js');
        ['stacs', 'composicoes', 'legendas', 'dados', 'fontes'].forEach(k => afirmar.ok(new RegExp(`fixosEditaveis\\('${k}', mesclarOficiais\\(`).test(app) && new RegExp(`items: proprios\\(c\\.${k}\\)`).test(app), `aba ${k}: oficiais editáveis`));
        ['providers', 'roles', 'timbres'].forEach(k => afirmar.ok(new RegExp(`fixosEditaveis\\('${k}', mesclarOficiais\\(`).test(lista) && new RegExp(`items: proprios\\(c\\.${k}\\)`).test(lista), `aba comum ${k}: oficiais editáveis`));
        ['stacs', 'legendas', 'dados', 'composicoes', 'fontes'].forEach(k => afirmar.ok(new RegExp(`${k}: \\(id\\) =>`).test(app), `${k} registrado como oficial`));
        afirmar.ok(!/nomeFixo: 'settings-dado-nome'/.test(app) && /nomeFixo: 'settings-timbre-name'/.test(ler('base/modulos/ui/configuracoes/comuns.js')), 'dados: o nome se edita (a chave é o rótulo original); timbres: o nome não muda na versão do usuário');
        // listas do aplicativo: sempre pela junção de substituicoes.js (listaEfetiva, ou entradasEfetivas quando seguem o arranjo de Configurações)
        [['js/imagens/imagens-cartao.js', /listaEfetiva\(state\.fonteStacOficiais/], ['js/imagens/imagens-cartao.js', /listaEfetiva\(state\.composicoesOficiais/], ['js/camadas/carga.js', /mesclarOficiais\(state\.legendasOficiais/],
         ['js/report/dados-cartao.js', /entradasEfetivas\(state\.dadosOficiais/], ['js/catalogos/provedores.js', /listaEfetiva\(XYZ_OFICIAIS/], ['base/modulos/equipe/team.js', /entradasEfetivas\(defaultRoles/], ['base/modulos/equipe/timbre.js', /entradasEfetivas\(defaultTimbres/]]
            .forEach(([arq, re]) => afirmar.ok(re.test(ler(arq)), `${arq}: junção pela lista efetiva`));
        afirmar.ok(!/\[\.\.\.state\.(fonteStacOficiais|composicoesOficiais|dadosOficiais|legendasOficiais), \.\.\.userCatalog/.test(ler('js/imagens/imagens-cartao.js') + ler('js/report/dados-cartao.js') + ler('js/camadas/carga.js')), 'nenhuma junção por concatenação');

        // fonte STAC: a versão do usuário mantém o id, a descrição e os campos da do aplicativo
        const { stacSobreOficial } = await importar('js/persistencia/itens-usuario.js');
        const oficial = { id: 'bdc', nome: 'BDC', raiz: 'https://a/', descricao: 'Satélite Sentinel 2', colecoes: ['x'], recursos: ['TCI'], campos: { nuvens: 'eo:cloud_cover' }, atribuicao: 'INPE' };
        const v = stacSobreOficial({ name: 'BDC (meu)', url: 'https://b/', colecoes: 'y, z', recursos: '', miniatura: '', assinatura: '' }, oficial);
        afirmar.igual([v.id, v.nome, v.raiz, v.colecoes, v.descricao, v.atribuicao, 'recursos' in v], ['bdc', 'BDC (meu)', 'https://b/', ['y', 'z'], 'Satélite Sentinel 2', 'INPE', false], 'campos do formulário por cima da fonte do aplicativo');
    },
};

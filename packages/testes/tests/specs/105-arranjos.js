const fs = require('fs'), path = require('path');
const { pathToFileURL } = require('url');
const { afirmar, RAIZ } = require('../lib');

/* Arranjo das listas de Configurações (persistencia/criar-arranjos.js): ordem com subir e descer e itens do aplicativo ocultos
 * (olho). As listas do aplicativo usam as mesmas chaves (nucleo/util/substituicoes.js, entradasEfetivas) e passam pelo arranjo.
 * Clicar num item da lista o mostra inativo (editores/configuracoes/configuracoes-edicao.js, visualizar*). Roda no Node. */
const imp = (rel) => import(pathToFileURL(path.join(RAIZ, rel)).href);
const ler = (rel) => fs.readFileSync(path.join(RAIZ, rel), 'utf8');

module.exports = {
    nome: 'Arranjo das listas: ordem (subir e descer), ocultos (olho) e clique que mostra o item inativo',
    async run() {
        const { criarArranjos } = await imp('base/plataforma/persistencia/criar-arranjos.js');
        const a = criarArranjos('teste.arranjos');
        const itens = ['a', 'b', 'c'].map(id => ({ id }));
        const ids = (l) => l.map(x => x.id).join('');
        afirmar.ok(ids(a.arranjar('logos', itens, x => x.id)) === 'abc', 'sem arranjo, vale a ordem de chegada');
        await a.moverItem('logos', ['a', 'b', 'c'], 'c', -1);
        afirmar.ok(ids(a.arranjar('logos', itens, x => x.id)) === 'acb', 'descer/subir troca o item com o vizinho');
        await a.moverItem('logos', ['a', 'c', 'b'], 'a', -1);
        afirmar.ok(ids(a.arranjar('logos', itens, x => x.id)) === 'acb', 'o primeiro não sobe');
        afirmar.ok(ids(a.arranjar('logos', [...itens, { id: 'd' }], x => x.id)) === 'acbd', 'item novo vem depois dos arranjados');
        await a.alternarOculto('logos', 'c');
        afirmar.ok(a.ehOculto('logos', 'c') && ids(a.arranjar('logos', itens, x => x.id)) === 'ab', 'oculto sai da lista do aplicativo');
        afirmar.ok(ids(a.arranjar('logos', itens, x => x.id, { comOcultos: true })) === 'acb', 'a lista de Configurações mostra o oculto');
        await a.alternarOculto('logos', 'c');
        afirmar.ok(!a.ehOculto('logos', 'c'), 'o olho mostra de novo');
        afirmar.ok(ids(a.arranjar('nortes', itens, x => x.id)) === 'abc', 'cada tipo de lista tem o seu arranjo');

        const { entradasEfetivas } = await imp('base/nucleo/util/substituicoes.js');
        const e = entradasEfetivas([{ id: 'o1', name: 'O1' }], [{ id: 'u1', substitui: 'o1', name: 'C' }, { id: 'u2', name: 'U2' }], { converter: (u, o) => ({ ...(o || {}), name: u.name }) });
        afirmar.ok(e.map(x => x.chave).join() === 'o1,u2' && e[0].item.name === 'C', 'a cópia do usuário fica com a chave do oficial; o item próprio, com o seu id');

        // listas de Configurações com arranjo e as listas do aplicativo que o seguem (o EMIMap não tem essas listas)
        if (!fs.existsSync(path.join(RAIZ, 'js/catalogos/temas.js'))) return;
        const lista = ler('base/modulos/ui/configuracoes/configuracoes-lista.js');
        ['logos', 'themes', 'providers', 'roles', 'timbres'].forEach(t => afirmar.ok(lista.includes(`arranjo: { tipo: '${t}'`), 'Configurações > ' + t + ' sem arranjo'));
        [['base/modulos/logotipos/logotipos-galeria.js', "arranjar('logos'"], ['base/modulos/equipe/team.js', "arranjar('roles'"], ['base/modulos/equipe/timbre.js', "arranjar('timbres'"],
         ['js/catalogos/temas.js', "arranjar('themes'"]].forEach(([arq, txt]) => afirmar.ok(ler(arq).includes(txt), arq + ' não segue o arranjo'));
        const item = ler('base/modulos/editores/configuracoes/item-lista.js');
        afirmar.ok(/oculto/.test(item) && /eye-slash/.test(item) && /chevron-up/.test(item) && /chevron-down/.test(item), 'item de lista sem olho ou setas de ordem');
        const ed = ler('base/modulos/editores/configuracoes/configuracoes-edicao.js');
        afirmar.ok(['visualizar(', 'visualizarOficial(', 'visualizarFixo(', 'is-visualizando'].every(t => ed.includes(t)), 'configuracoes-edicao.js sem o modo de visualização');
        afirmar.ok(ler('base/interface/css/settings.css').includes('.settings-panel.is-visualizando'), 'settings.css sem o cinza do modo de visualização');
    },
};

import { criarMensagem } from '#interface/componentes/govbr-ds-mod/mensagem/mensagem.js';
import { readVectorFile } from '#nucleo/vector/readers.js';
import { separarPorTipo } from '#nucleo/vector/por-tipo.js';
import { carregarGeopackage } from '#plataforma/catalogos/geopackage.js';
import { todosModelos, novaCamada, novoIdArquivo, normalizarModelo } from '../nucleo/camadas/modelo-camada.js';
import { mesclarOficiais, proprios } from '#nucleo/util/substituicoes.js';
import { arranjar } from '../persistencia/padroes.js';
import { reconciliar, ordenarArquivos } from '../nucleo/camadas/camadas-ordem.js';
import { avisosDaCamada, textoInvalidez } from '../nucleo/camadas/avisos.js';
import { validarFeicoes } from '#nucleo/geo/geometria.js';
import { userCatalog } from '../persistencia/itens-usuario.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';
import { byId as $ } from '#interface/componentes/dom.js';
import { state } from '../nucleo/aplicativo-estado.js';

/**
 * Lista de camadas do layout (state.arquivos): leitura dos arquivos, camada principal, exclusão e ordem.
 * A primeira camada da lista é a principal: é ela que enquadra o layout.
 * @param {object} o { agendar, camadas, dados } — `camadas` é função que devolve o card Camadas (criado depois deste módulo);
 *   `dados` liga a seção Dados sem importá-la: { inserirArea(camada), tirarOrfas(), render() } (entregue pelo main.js)
 */
export function initCarga({ agendar, camadas, dados }) {
    const principalDe = () => state.arquivos.find(c => c.principal) || state.arquivos[0];
    const tiposPoli = (c) => c.features.some(f => f.kind === 'poly');

    /** Modelos de camada: os do aplicativo (ou a versão do usuário que os substitui, com o mesmo id) e os do usuário, na ordem de Configurações e sem os ocultos lá */
    const modelosCamada = () => {
        const u = userCatalog().legendas;
        return arranjar('legendas', todosModelos(mesclarOficiais(state.legendasOficiais, u, { id: m => (normalizarModelo(m) || {}).id, converter: c => ({ ...c, id: c.substitui }) }).map(e => e.item), proprios(u)), m => m.id);
    };

    /** Aviso quando a camada principal (a primeira) não tem polígonos: sem eles não há layout */
    function avisarPrincipal(erros = []) {
        // br-message do DS: erro em vermelho, atenção em amarelo (marcas .aviso e .erro para os testes)
        const msgs = erros.map(e => criarMensagem(e, 'erro', 'aviso erro'));
        const nome = (c) => { const s = document.createElement('strong'); s.textContent = c.nome; return s; };
        // dados da camada a conferir: mais de uma feição, sobreposição, polígonos minúsculos, pontos em comum (nucleo/camadas/avisos.js)
        state.arquivos.forEach(c => {
            try { avisosDaCamada(c).forEach(m => msgs.push(criarMensagem([nome(c), ': ' + m], 'aviso', 'aviso'))); }
            catch (e) { msgs.push(criarMensagem([nome(c), `: não foi possível verificar a geometria (${e.message}).`], 'aviso', 'aviso')); }
        });
        const p = principalDe();
        if (p && !p.features.length) msgs.push(criarMensagem(`A camada principal ("${p.nome}") não tem feições, e o layout é enquadrado por ela. Exclua-a.`, 'aviso', 'aviso'));
        $('avisos-vetor').replaceChildren(...msgs);
        // erro de leitura: a lista pode estar fora da vista (arquivo solto na janela, barra rolada): leva o aviso até a vista
        if (erros.length) $('avisos-vetor').firstElementChild.scrollIntoView({ block: 'nearest' });
    }

    /** Garante uma única principal (a primeira inserida, se nenhuma estiver marcada) */
    function acertarPrincipal() {
        const p = principalDe();
        state.arquivos.forEach(c => { c.principal = c === p; });
    }

    function aoMudar(erros = []) {
        acertarPrincipal(); state.ordem = reconciliar(state.ordem, state.arquivos); state.arquivos = ordenarArquivos(state.ordem, state.arquivos); dados.tirarOrfas(); camadas().renderLista(); avisarPrincipal(erros); agendar();
    }

    /** Lê os arquivos escolhidos e já os insere como camadas, na ordem, uma por tipo de feição do arquivo; a primeira inserida é a principal */
    async function carregarArquivos(files) {
        const erros = [], modelos = modelosCamada();
        let n = 0;
        for (const f of files) {
            try {
                const { text, features } = await readVectorFile(f, carregarGeopackage);
                const novas = [];
                separarPorTipo(features).forEach(p => {
                    // camada com polígono inválido (contorno que se cruza, furo fora etc.): avisa e não carrega; as dos outros tipos entram
                    const invalida = textoInvalidez(validarFeicoes(p.features));
                    if (invalida) { erros.push(`Não foi possível ler ${f.name}: ${invalida} A camada${p.sufixo} não foi carregada.`); return; }
                    const todas = [...state.arquivos, ...novas];
                    novas.push(novaCamada({ id: novoIdArquivo(), file: f.name, text, geometria: p.kind, features: p.features }, todas.length, modelos, todas.map(x => x.cor), p.sufixo));
                });
                state.arquivos.push(...[...novas].reverse());   // na lista, a de cima fica por cima: pontos, linhas e polígonos
                novas.filter(c => c.principal && c.tabelaVertices).forEach(c => dados.inserirArea(c));   // a principal (a primeira inserida) já nasce com a área calculada
                n += novas.length;
            } catch (e) {
                erros.push(`Não foi possível ler ${f.name}: ${e.message}`);   // só na barra lateral, junto da lista (avisarPrincipal), sem repetir no aviso flutuante
            }
        }
        if (n) showToast(n === 1 ? 'Camada adicionada. Use a ferramenta para mudar as propriedades.' : `${n} camadas adicionadas. Use a ferramenta para mudar as propriedades de cada uma.`, 'sucesso');
        aoMudar(erros);
    }

    /** A camada que passa a ser a principal ganha as opções padrão dela (área e tabela de vértices) */
    function tornarPrincipal(nova) {
        state.arquivos.forEach(c => { c.principal = c === nova; });
        nova.tabelaVertices = true; dados.inserirArea(nova);
        showToast(`"${nova.nome}" é agora a camada principal.`, 'sucesso');
    }

    /** Exclui a camada i; se era a principal, a primeira da tabela que tenha polígonos passa a ser */
    function remover(i) {
        const c = state.arquivos[i]; if (!c) return;
        state.arquivos.splice(i, 1);
        if (c.principal && state.arquivos.length) tornarPrincipal(state.arquivos.find(tiposPoli) || state.arquivos[0]);
        aoMudar();
    }

    /**
     * Troca a camada `id` (de arquivo ou fixa) com a vizinha na lista do card 1 (d = -1 sobe, +1 desce). A ordem vale para o
     * mapa (sobreposição) e para a legenda; entre as camadas de arquivo ela também ordena state.arquivos. A principal não muda.
     */
    function mover(id, d) {
        const ordem = reconciliar(state.ordem, state.arquivos), i = ordem.indexOf(id), j = i + d;
        if (i < 0 || j < 0 || j >= ordem.length) return;
        [ordem[i], ordem[j]] = [ordem[j], ordem[i]];
        state.ordem = ordem; state.arquivos = ordenarArquivos(ordem, state.arquivos);
        dados.render(); aoMudar();
    }

    return { modelosCamada, aoMudar, carregarArquivos, tornarPrincipal, remover, mover };
}

import { byId } from '#interface/componentes/dom.js';
import { bus, definirFerramenta, state } from '../nucleo/aplicativo-estado.js';

/**
 * Barra de ferramentas (coluna à direita, #caixa-ferramentas): Selecionar, os grupos Principal, Edição, Geo e Rótulos, e
 * Gravar trilha, fora dos grupos.
 *  - O botão de cada grupo (data-abre="<nome>", no app.html) abre e fecha o grupo (#grupo-<nome>, logo abaixo dele; a classe
 *    .aberto anima a abertura, app.css), um de cada vez; ao abrir o aplicativo, todos fechados. Se o grupo aberto não couber
 *    na altura, a barra rola até ele. Começar a edição (bus 'edicao') abre o de Edição.
 *  - Cada troca avisa 'grupo-ferramentas' (nome, ou null com todos fechados): fora do de Edição, a camada continua em edição,
 *    sem ferramenta de desenho (edicao/), e o botão do grupo Edição fica com o destaque do botão Editar.
 * Destaca a ferramenta ativa (aria-pressed e .ativa) e troca a ferramenta pelos botões com data-ferramenta. Selecionar liga e
 * desliga: desligado, a ferramenta é 'pan' (só mover o mapa, sem botão); as de desenho só valem com camada em edição.
 * Atalhos: Esc volta a Selecionar; Ctrl+Z e Ctrl+Y vão aos botões Desfazer e Refazer.
 * Recebe: nada. Devolve: nada.
 */
export function iniciarFerramentas() {
    const botoes = [...document.querySelectorAll('.caixa-ferramentas [data-ferramenta]')];
    const marcar = (nome) => botoes.forEach(b => {
        const ativo = b.dataset.ferramenta === nome;
        b.classList.toggle('ativa', ativo);
        b.setAttribute('aria-pressed', String(ativo));
    });
    // Selecionar liga e desliga: desligado, a ferramenta é 'pan' (só mover o mapa, a inicial), que não tem botão
    botoes.forEach(b => b.addEventListener('click', () => {
        const nome = b.dataset.ferramenta;
        definirFerramenta(nome === 'selecionar' && state.ferramenta === 'selecionar' ? 'pan' : nome);
    }));
    bus.on('ferramenta', marcar);
    marcar(state.ferramenta);

    // a barra rola sem barra de rolagem: .rola-abaixo esmaece a borda de baixo enquanto houver botões abaixo do que se vê
    const rolagem = byId('caixa-rolagem');
    const esmaecer = () => rolagem.classList.toggle('rola-abaixo', rolagem.scrollTop + rolagem.clientHeight < rolagem.scrollHeight - 1);
    rolagem.addEventListener('scroll', esmaecer, { passive: true });
    new ResizeObserver(esmaecer).observe(rolagem);
    // botões que aparecem e somem (o de desenho é o do tipo da camada)
    new MutationObserver(esmaecer).observe(rolagem, { subtree: true, attributes: true, attributeFilter: ['hidden'] });

    // --- os grupos
    const abridores = [...rolagem.querySelectorAll('[data-abre]')];
    const grupoDe = (abridor) => byId('grupo-' + abridor.dataset.abre);
    const nomes = new Map(abridores.map(b => [b, b.title]));   // a dica (tooltip.js) pode tirar o title enquanto aparece
    let aberto = null;

    function marcarGrupos() {
        abridores.forEach(b => {
            const sim = b.dataset.abre === aberto, editando = b.dataset.abre === 'edicao' && !!state.editando && !sim;
            grupoDe(b).classList.toggle('aberto', sim);
            b.classList.toggle('ativa', sim || editando);
            b.classList.toggle('botao-editar', editando);   // fechado com a camada em edição: o destaque do Editar (app.css)
            b.setAttribute('aria-expanded', String(sim));
            b.setAttribute('aria-label', `Grupo ${nomes.get(b)}${editando ? ', camada em edição' : ''}`);
        });
    }

    /** Terminada a animação: rola o que faltar para o grupo aberto aparecer (com o botão dele, se couberem) */
    async function acomodar() {
        const nome = aberto;
        await Promise.allSettled(rolagem.getAnimations({ subtree: true }).map(a => a.finished));
        if (nome !== aberto) return;
        const b = abridores.find(x => x.dataset.abre === nome);
        if (b) {
            const topo = rolagem.getBoundingClientRect().top - rolagem.scrollTop;
            const inicio = b.getBoundingClientRect().top - topo, fim = grupoDe(b).getBoundingClientRect().bottom - topo;
            rolagem.scrollTop = Math.min(inicio, Math.max(rolagem.scrollTop, fim - rolagem.clientHeight));
        }
        esmaecer();
    }

    function abrirGrupo(nome) {
        if (nome === aberto) return;
        aberto = nome;
        marcarGrupos();
        acomodar();
        bus.emit('grupo-ferramentas', nome);
    }
    abridores.forEach(b => b.addEventListener('click', () => abrirGrupo(aberto === b.dataset.abre ? null : b.dataset.abre)));
    bus.on('edicao', () => { if (state.editando) abrirGrupo('edicao'); marcarGrupos(); });

    document.addEventListener('keydown', (e) => {
        if (document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
        if (e.key === 'Escape' && state.editando && state.ferramenta !== 'selecionar') definirFerramenta('selecionar');
        const ctrl = e.ctrlKey || e.metaKey;
        if (ctrl && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); byId('ferr-desfazer').click(); }
        if (ctrl && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); byId('ferr-refazer').click(); }
    });
}

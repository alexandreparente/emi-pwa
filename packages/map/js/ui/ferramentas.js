import { byId } from '#interface/componentes/dom.js';
import { bus, definirFerramenta, state } from '../nucleo/aplicativo-estado.js';

/**
 * Caixa de ferramentas (coluna à direita): destaca a ferramenta ativa (aria-pressed e .ativa) e troca a ferramenta pelos
 * botões com data-ferramenta. Selecionar vale sempre e liga e desliga: desligado, a ferramenta é 'pan' (só mover o mapa, sem
 * botão); as ferramentas se excluem;
 * as de desenho só com camada em edição (edicao/ as deixa inativas). O que cada ferramenta faz fica nas seções (camadas/,
 * edicao/, gps/), que escutam 'ferramenta'.
 * Os botões de grupo (Adicionar camada, Ferramentas; data-abre no app.html) mostram e ocultam os botões do grupo,
 * um grupo de cada vez, exclusivos com as ferramentas de edição (aberto na edição, elas se recolhem e a camada continua em
 * edição; Editar as mostra de novo); separadores sem botão à vista entre eles ficam ocultos.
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

    // a caixa rola sem barra: .rola-abaixo esmaece a borda de baixo enquanto houver botões abaixo do que se vê
    const caixa = byId('caixa-ferramentas');
    const rolagem = () => caixa.classList.toggle('rola-abaixo', caixa.scrollTop + caixa.clientHeight < caixa.scrollHeight - 1);
    /** Separador sem botão visível entre ele e o anterior (ou o começo) fica oculto (só muda o que difere: o observador
     *  abaixo não volta a disparar) */
    function ocultarSeparadores() {
        let visivel = false;
        for (const el of caixa.children) {
            if (el.classList.contains('ferramenta-sep')) { if (el.hidden !== !visivel) el.hidden = !visivel; visivel = false; } else if (!el.hidden) visivel = true;
        }
    }
    caixa.addEventListener('scroll', rolagem, { passive: true });
    new ResizeObserver(rolagem).observe(caixa);
    // botões que aparecem e somem (edição, grupo Ferramentas, desenho do tipo da camada)
    new MutationObserver(() => { ocultarSeparadores(); rolagem(); }).observe(caixa, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
    ocultarSeparadores();

    // Grupos: o botão com data-abre="<grupo>" mostra e oculta os botões com data-grupo="<grupo>", logo abaixo dele; um
    // grupo aberto de cada vez, e exclusivo com as ferramentas de edição: aberto na edição, elas se recolhem (bus
    // 'grupo-ferramentas', com o nome do grupo ou null; a camada continua em edição); Editar, com elas recolhidas, e
    // começar a edição fecham o grupo aberto
    const abridores = [...caixa.querySelectorAll('[data-abre]')];
    let aberto = null;
    function abrirGrupo(nome) {
        if (nome === aberto) return;
        aberto = nome;
        caixa.querySelectorAll('[data-grupo]').forEach(b => { b.hidden = b.dataset.grupo !== nome; });
        abridores.forEach(b => {
            const sim = b.dataset.abre === nome;
            b.classList.toggle('ativa', sim);
            b.setAttribute('aria-expanded', String(sim));
        });
        bus.emit('grupo-ferramentas', nome);
    }
    abridores.forEach(b => b.addEventListener('click', () => abrirGrupo(aberto === b.dataset.abre ? null : b.dataset.abre)));
    bus.on('fechar-ferramentas', () => abrirGrupo(null));
    bus.on('edicao', () => { if (state.editando) abrirGrupo(null); });

    document.addEventListener('keydown', (e) => {
        if (document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
        if (e.key === 'Escape' && state.editando && state.ferramenta !== 'selecionar') definirFerramenta('selecionar');
        const ctrl = e.ctrlKey || e.metaKey;
        if (ctrl && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); byId('ferr-desfazer').click(); }
        if (ctrl && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); byId('ferr-refazer').click(); }
    });
}

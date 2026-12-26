import { byId, criar } from '#interface/componentes/dom.js';
import { iconeEl } from '#interface/componentes/govbr-ds-mod/icone/icone.js';
import { criarAlternador } from '#interface/componentes/painel-alternar.js';
import { bus, definirFerramenta, state } from '../nucleo/aplicativo-estado.js';

/**
 * Barras de ferramentas (coluna à direita, #caixa-ferramentas): Principal, Edição, Geo e Rótulos, uma por vez.
 *  - Os grupos do app.html (#grupo-<nome>, com data-icone e aria-label) são as barras; Selecionar é um botão só, comum às de
 *    data-barras. Abre na Principal; começar a edição (bus 'edicao') mostra a de Edição. Cada troca avisa 'barra-ferramentas'
 *    (nome): fora da de Edição, a camada continua em edição, sem ferramenta de desenho (edicao/).
 *  - O botão acima da barra abre e recolhe o painel (componentes/painel-alternar.js, como a barra lateral: a caixa de
 *    ferramentas vira seta), com uma coluna por barra: ícone, nome e a barra como fica no mapa. Escolher uma coluna recolhe
 *    o painel e mostra a barra; recolher sem escolher mostra a última. Tocar fora do painel ou Esc também o recolhe.
 *  - O X no fim da barra a oculta, até escolher uma barra, recolher o painel ou começar a edição.
 * Destaca a ferramenta ativa (aria-pressed e .ativa) e troca a ferramenta pelos botões com data-ferramenta. Selecionar liga e
 * desliga: desligado, a ferramenta é 'pan' (só mover o mapa, sem botão); as de desenho só valem com camada em edição.
 * Atalhos: Esc volta a Selecionar; Ctrl+Z e Ctrl+Y vão aos botões Desfazer e Refazer.
 * Recebe: o alternador da barra lateral (interface/ui/painel.js), para os dois painéis não ficarem abertos juntos. Devolve: nada.
 */
export function iniciarFerramentas(lateral = null) {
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
    const caixa = byId('caixa-ferramentas'), rolagem = byId('caixa-rolagem');
    const esmaecer = () => rolagem.classList.toggle('rola-abaixo', rolagem.scrollTop + rolagem.clientHeight < rolagem.scrollHeight - 1);
    rolagem.addEventListener('scroll', esmaecer, { passive: true });
    new ResizeObserver(esmaecer).observe(rolagem);
    // botões que aparecem e somem (o de desenho é o do tipo da camada) e a troca de barra
    new MutationObserver(esmaecer).observe(rolagem, { subtree: true, attributes: true, attributeFilter: ['hidden'] });

    // --- as barras
    const comum = byId('grupo-comum'), painel = byId('ferramentas-painel');
    const barras = [...rolagem.querySelectorAll('.ferramenta-grupo[data-icone]')].map(grupo => ({ nome: grupo.id.replace('grupo-', ''), rotulo: grupo.getAttribute('aria-label'), icone: grupo.dataset.icone, grupo }));
    const temComum = (nome) => comum.dataset.barras.split(' ').includes(nome);
    let atual = 'principal';

    const exibir = (sim) => caixa.classList.toggle('oculta', !sim);
    function mostrarBarra(nome) {
        atual = nome;
        barras.forEach(b => { b.grupo.hidden = b.nome !== nome; });
        comum.hidden = !temComum(nome);
        caixa.setAttribute('aria-label', 'Ferramentas: ' + barras.find(b => b.nome === nome).rotulo);
        rolagem.scrollTop = 0;
        bus.emit('barra-ferramentas', nome);
    }

    // --- o painel: uma coluna por barra, refeita ao abrir (o botão de desenho muda com a camada)
    function desenharColunas() {
        byId('ferramentas-colunas').replaceChildren(...barras.map(b => {
            const coluna = criar('button', 'ferramentas-coluna'), icone = criar('span', 'ferramentas-coluna-icone'), nome = criar('span', 'ferramentas-coluna-nome'), itens = criar('span', 'ferramentas-coluna-itens');
            coluna.type = 'button';
            coluna.dataset.barra = b.nome;
            if (b.nome === atual) coluna.setAttribute('aria-current', 'true');
            icone.append(iconeEl(b.icone));
            nome.textContent = b.rotulo;
            [...(temComum(b.nome) ? comum.children : []), ...b.grupo.children].filter(el => !el.hidden).forEach(el => {
                if (el.classList.contains('ferramenta-sep')) { itens.append(criar('span', 'ferramenta-sep')); return; }
                const item = criar('span', 'ferramentas-coluna-item');
                item.append(el.querySelector('.icone').cloneNode(true));
                itens.append(item);
            });
            coluna.append(icone, nome, itens);
            coluna.addEventListener('click', () => { mostrarBarra(b.nome); recolher(); });
            return coluna;
        }));
    }
    const alt = criarAlternador({
        painel, icones: ['toolbox', 'arrow-right'], botao: byId('ferramentas-alternar'), rotulos: ['Mostrar barras de ferramentas', 'Ocultar barras de ferramentas'],
        aoMudar(aberto) {
            if (aberto) { desenharColunas(); if (lateral && lateral.aberto()) lateral.definir(false); }
            exibir(!aberto);   // aberto, o painel fica no lugar da barra
        },
    });
    const recolher = () => { alt.definir(false); alt.botao.focus(); };
    byId('ferramentas-veu').addEventListener('click', recolher);
    if (lateral) lateral.botao.addEventListener('click', () => { if (alt.aberto()) alt.definir(false); });
    byId('ferr-ocultar').addEventListener('click', () => { exibir(false); alt.botao.focus(); });
    bus.on('edicao', () => { if (state.editando) { mostrarBarra('edicao'); alt.definir(false); } });

    document.addEventListener('keydown', (e) => {
        if (document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
        if (e.key === 'Escape' && alt.aberto()) { recolher(); return; }
        if (e.key === 'Escape' && state.editando && state.ferramenta !== 'selecionar') definirFerramenta('selecionar');
        const ctrl = e.ctrlKey || e.metaKey;
        if (ctrl && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); byId('ferr-desfazer').click(); }
        if (ctrl && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); byId('ferr-refazer').click(); }
    });
}

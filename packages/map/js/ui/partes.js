import { iconeEl } from '#interface/componentes/govbr-ds-mod/icone/icone.js';
import { byId, criar } from '#interface/componentes/dom.js';
import { TELA_PEQUENA } from '#interface/componentes/painel-alternar.js';

/**
 * Barra lateral do EMIMap em três abas, nas duas telas. Na tela pequena, fechada, só o botão sanduíche (ui/painel.js, comum
 * aos apps) fica no mapa; aberta, o topo dela mostra quatro botões em linha: Recolher (o próprio sanduíche, que vira seta)
 * e as abas (na tela grande, só as abas, no lugar do Recolher)
 *  - Camadas: Carregar camadas e a lista de camadas;
 *  - Tabela: a tabela de atributos da camada selecionada (liga o botão Tabela de atributos; inativa como ele, sem
 *    camada vetorial selecionada);
 *  - Identificar feição: o painel Identificar (liga o botão dele; inativa como ele, sem camada vetorial selecionada).
 * Uma aba por vez (data-parte no card das camadas, app.css); ao abrir de novo, volta a última usada. Fecha pelo Recolher,
 * pelo Esc ou arrastando a barra para a esquerda (o arrasto não vale onde a tabela rola para os lados, nem em campos).
 * Os botões Tabela de atributos e Identificar feição ficam ocultos (as abas os ligam).
 * Recebe: o alternador da barra (ui/painel.js). Devolve: nada.
 */
const ARRASTO_MIN = 60;   // px para a esquerda que fecham a barra

export function iniciarPartes(alt) {
    if (!alt) return;
    const barra = document.querySelector('.sidebar'), card = document.querySelector('.card-camadas');
    const bTabela = byId('tabela-abrir'), bIdentificar = byId('identificar-abrir');
    let parte = 'camadas';

    const abas = criar('div', 'painel-abas');
    abas.setAttribute('role', 'tablist');
    abas.setAttribute('aria-label', 'Partes da barra lateral');
    function aba(nome, icone, rotulo, ligar) {
        const b = criar('button', 'painel-aba botao-flutuante');
        b.type = 'button';
        b.dataset.parte = nome;
        b.setAttribute('role', 'tab');
        b.setAttribute('aria-controls', barra.id);
        b.setAttribute('aria-label', rotulo);
        b.title = rotulo;
        b.append(iconeEl(icone));
        b.addEventListener('click', () => mostrar(nome));
        abas.append(b);
        return { botao: b, ligar, rotulo };
    }
    const partes = {
        camadas: aba('camadas', 'layer-group', 'Camadas', null),
        tabela: aba('tabela', 'table', 'Tabela de atributos', bTabela),
        identificar: aba('identificar', 'circle-info', 'Identificar feição', bIdentificar),
    };
    alt.botao.after(abas);

    /** Escolhe a aba: liga a tabela ou o Identificar, se preciso; sem camada vetorial, a Tabela cai em Camadas */
    function mostrar(nome) {
        const p = partes[nome];
        if (p.ligar?.disabled) nome = 'camadas';
        else if (p.ligar && !p.ligar.classList.contains('ativa')) p.ligar.click();
        parte = nome;
        marcar();
    }

    function marcar() {
        if (partes[parte].ligar?.disabled) parte = 'camadas';
        abas.hidden = matchMedia(TELA_PEQUENA).matches && !alt.aberto();   // na tela grande, a barra está sempre à vista
        card.dataset.parte = parte;
        Object.entries(partes).forEach(([nome, p]) => {
            p.botao.classList.toggle('ativa', parte === nome);
            p.botao.setAttribute('aria-selected', String(parte === nome));
            p.botao.disabled = !!p.ligar?.disabled;
            p.botao.title = p.ligar?.disabled ? p.ligar.title : p.rotulo;
        });
    }

    // ao abrir, a última aba usada (religa a tabela ou o Identificar, se outro botão os desligou)
    let estavaAberta = alt.aberto();
    new MutationObserver(() => {
        const aberta = alt.aberto();
        if (aberta && !estavaAberta) mostrar(parte); else marcar();
        estavaAberta = aberta;
    }).observe(barra, { attributes: true, attributeFilter: ['class'] });
    [bTabela, bIdentificar].forEach(b => new MutationObserver(marcar).observe(b, { attributes: true, attributeFilter: ['disabled', 'title'] }));
    matchMedia(TELA_PEQUENA).addEventListener('change', marcar);
    arrastarParaFechar(barra, alt);
    marcar();
}

/** Arrastar a barra para a esquerda a fecha (toque). Eventos de toque, e não de ponteiro: o navegador cancela o ponteiro
 *  quando começa a rolar, e o toque segue até o fim. Não começa em campos nem onde dá para rolar para os lados */
function arrastarParaFechar(barra, alt) {
    barra.classList.add('sidebar-arrastavel');
    let inicio = null, ultimo = null;
    const rolaDeLado = (el) => {
        for (; el && el !== barra; el = el.parentElement) if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible') return true;
        return false;
    };
    barra.addEventListener('touchstart', (e) => {
        inicio = null;
        if (e.touches.length !== 1 || !alt.aberto() || !matchMedia(TELA_PEQUENA).matches) return;
        if (e.target.closest('input, select, textarea, [contenteditable]') || rolaDeLado(e.target)) return;
        const t = e.touches[0];
        inicio = ultimo = { x: t.clientX, y: t.clientY };
    }, { passive: true });
    barra.addEventListener('touchmove', (e) => {
        if (inicio) ultimo = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }, { passive: true });
    barra.addEventListener('touchend', () => {
        if (!inicio) return;
        const dx = ultimo.x - inicio.x, dy = ultimo.y - inicio.y;
        inicio = null;
        if (dx < -ARRASTO_MIN && Math.abs(dx) > 1.5 * Math.abs(dy)) alt.definir(false);
    });
    barra.addEventListener('touchcancel', () => { inicio = null; });
}

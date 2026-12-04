import { iconeEl } from '../../componentes/govbr-ds-mod/icone/icone.js';
import { byId, criar } from '../../componentes/dom.js';
import { TELA_PEQUENA } from '../../componentes/painel-alternar.js';

/**
 * Barra lateral do EMIMap em tela pequena, dividida em três partes, cada uma com o seu botão no canto do mapa, um abaixo
 * do outro (com a barra aberta, os três ficam em linha no topo dela):
 *  - sanduíche (o de ui/painel.js, comum aos apps): Carregar camadas e a lista de camadas;
 *  - Tabela: a tabela de atributos da camada selecionada (liga o botão Tabela de atributos, se estiver desligado);
 *  - Identificar feição: o painel Identificar (liga o botão dele).
 * Abrir uma parte fecha as outras (é a mesma barra, mostrando só a parte escolhida: data-parte no card das camadas,
 * app.css); tocar no botão da parte aberta fecha a barra. O botão Tabela fica inativo quando o Tabela de atributos está
 * (sem camada vetorial selecionada). Na tela grande os botões não aparecem e a barra mostra tudo, como antes.
 * Recebe: o alternador da barra (ui/painel.js). Devolve: nada.
 */
export function iniciarPartes(alt) {
    if (!alt) return;
    const barra = document.querySelector('.sidebar'), card = document.querySelector('.card-camadas');
    const bTabela = byId('tabela-abrir'), bIdentificar = byId('identificar-abrir');
    let parte = 'camadas';

    function botao(icone, rotulo, classe) {
        const b = criar('button', 'painel-alternar painel-parte ' + classe);
        b.type = 'button';
        b.setAttribute('aria-controls', barra.id);
        b.setAttribute('aria-label', rotulo);
        b.title = rotulo;
        b.append(iconeEl(icone));
        return b;
    }
    const partes = {
        tabela: { botao: botao('table', 'Tabela de atributos', 'painel-parte-tabela'), ligar: bTabela },
        identificar: { botao: botao('circle-info', 'Identificar feição', 'painel-parte-identificar'), ligar: bIdentificar },
    };
    alt.botao.after(partes.tabela.botao, partes.identificar.botao);

    function marcar() {
        const aberta = alt.aberto();
        card.dataset.parte = parte;
        Object.entries(partes).forEach(([nome, p]) => {
            const ativa = aberta && parte === nome;
            p.botao.classList.toggle('ativa', ativa);
            p.botao.classList.toggle('em-linha', aberta);
            p.botao.setAttribute('aria-expanded', String(ativa));
        });
        partes.tabela.botao.disabled = bTabela.disabled;
        partes.tabela.botao.title = bTabela.disabled ? bTabela.title : 'Tabela de atributos';
    }

    Object.entries(partes).forEach(([nome, p]) => p.botao.addEventListener('click', () => {
        if (alt.aberto() && parte === nome) { alt.definir(false); return; }
        parte = nome;
        if (!p.ligar.classList.contains('ativa') && !p.ligar.disabled) p.ligar.click();   // mostra a tabela ou o Identificar
        alt.definir(true);
    }));
    // o sanduíche abre a parte das camadas
    alt.botao.addEventListener('click', () => { if (alt.aberto()) { parte = 'camadas'; marcar(); } });

    new MutationObserver(marcar).observe(barra, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(marcar).observe(bTabela, { attributes: true, attributeFilter: ['disabled', 'title'] });
    matchMedia(TELA_PEQUENA).addEventListener('change', () => { parte = 'camadas'; marcar(); });
    marcar();
}

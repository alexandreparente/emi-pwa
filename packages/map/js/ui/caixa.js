import { byId } from '../../componentes/dom.js';
import { TELA_PEQUENA } from '../../componentes/painel-alternar.js';

/**
 * Caixa de ferramentas recolhível em tela pequena. O botão fixo à direita do Mapa base (#caixa-alternar) liga e desliga
 * a caixa: ligado, ela aparece flutuante logo abaixo dele (classe "aberta", app.css); desligado, ela some, e a ferramenta
 * escolhida continua valendo. Começa recolhida; na tela grande a caixa é a coluna fixa à direita e o botão não aparece.
 * Recebe: nada (lê #caixa-alternar e #caixa-ferramentas). Devolve: nada.
 */
export function iniciarCaixa() {
    const botao = byId('caixa-alternar'), caixa = byId('caixa-ferramentas');
    if (!botao || !caixa) return;
    const definir = (abrir) => {
        caixa.classList.toggle('aberta', abrir);
        botao.setAttribute('aria-pressed', String(abrir));
    };
    botao.addEventListener('click', () => definir(!caixa.classList.contains('aberta')));
    matchMedia(TELA_PEQUENA).addEventListener('change', () => definir(false));
    definir(false);
}

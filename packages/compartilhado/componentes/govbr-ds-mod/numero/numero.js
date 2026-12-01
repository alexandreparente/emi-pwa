/**
 * Campo numérico com setas (spin), no padrão visual do GovBR-DS.
 *
 * O <input type="number"> do navegador mostra setas minúsculas e de aparência própria. Este componente esconde-as
 * e põe no lugar dois botões (caret-up e caret-down do Font Awesome, os mesmos ícones do restante da interface)
 * dentro do campo, à direita. Os botões respeitam `min`, `max` e `step` do input (stepUp/stepDown) e disparam
 * "input" e "change", como se o valor tivesse sido digitado. Segurar o botão repete o passo.
 *
 * Uso: nenhum. Todo <input type="number"> da página, presente ou criado depois (o editor de modelos e o de temas
 * montam campos em tempo de execução), recebe as setas sozinho. Para um campo ficar de fora: data-numero="nao".
 *
 * Marcação gerada:
 *   <span class="numero-campo"><input type="number"> <span class="numero-spin">
 *       <button type="button" class="numero-mais" tabindex="-1" aria-label="Aumentar"><span class="icone icone-caret-up"></span></button>
 *       <button type="button" class="numero-menos" tabindex="-1" aria-label="Diminuir"><span class="icone icone-caret-down"></span></button>
 *   </span></span>
 * O teclado continua igual (setas ↑ ↓ do próprio campo): por isso os botões ficam fora da ordem de tabulação.
 */
const ATRASO = 400, INTERVALO = 70;

function passo(input, dir) {
    if (input.disabled || input.readOnly) return;
    try { dir > 0 ? input.stepUp() : input.stepDown(); } catch (e) { return; }
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
}

function botao(classe, icone, rotulo) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = classe; b.tabIndex = -1; b.setAttribute('aria-label', rotulo);
    b.innerHTML = `<span class="icone ${icone}" aria-hidden="true"></span>`;
    return b;
}

/** Põe as setas num <input type="number"> (uma vez só) */
export function aprimorarNumero(input) {
    if (!(input instanceof HTMLInputElement) || input.type !== 'number' || input.dataset.numero) return;
    input.dataset.numero = 'sim';
    const campo = document.createElement('span'); campo.className = 'numero-campo';
    const spin = document.createElement('span'); spin.className = 'numero-spin';
    const mais = botao('numero-mais', 'icone-caret-up', 'Aumentar'), menos = botao('numero-menos', 'icone-caret-down', 'Diminuir');
    spin.append(mais, menos);
    input.replaceWith(campo); campo.append(input, spin);
    // as margens do campo passam para o invólucro: assim ele tem exatamente a altura do input e as setas ficam centradas nele
    const m = getComputedStyle(input);
    campo.style.margin = `${m.marginTop} ${m.marginRight} ${m.marginBottom} ${m.marginLeft}`;
    input.style.setProperty('margin', '0', 'important');
    [[mais, 1], [menos, -1]].forEach(([b, dir]) => {
        let t = null;
        const parar = () => { clearTimeout(t); clearInterval(t); t = null; };
        b.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            e.preventDefault(); input.focus();   // sem tirar o foco do campo
            passo(input, dir);
            t = setTimeout(() => { t = setInterval(() => passo(input, dir), INTERVALO); }, ATRASO);
        });
        ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, parar));
    });
}

function varrer(raiz) {
    if (raiz.nodeType !== 1) return;
    if (raiz.matches && raiz.matches('input[type="number"]')) aprimorarNumero(raiz);
    raiz.querySelectorAll && raiz.querySelectorAll('input[type="number"]:not([data-numero])').forEach(aprimorarNumero);
}

export function iniciarNumero(raiz = document) {
    raiz.querySelectorAll('input[type="number"]:not([data-numero])').forEach(aprimorarNumero);
    new MutationObserver((ms) => ms.forEach(m => m.addedNodes.forEach(varrer))).observe(document.body, { childList: true, subtree: true });
}

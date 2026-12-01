import { iconeEl } from '../icone/icone.js';

/**
 * Ponte entre o <select> nativo e o componente br-select do GovBR-DS (vendor/govbr-ds/core.min.js).
 *
 * O br-select do DS não é um <select>: é um campo de texto (só exibição) mais uma lista de
 * br-item com br-radio. O valor fica no radio marcado e a mudança sai como o evento próprio
 * "onChange" (não como "change"). Já o restante do aplicativo — estado, arquivo de definições,
 * temas e testes — lê e grava `select.value` e escuta "change". Por isso o <select> nativo
 * continua no HTML, escondido, como fonte de verdade, e este módulo mantém os dois em sincronia:
 *
 *   - clique no br-select  -> `select.value` recebe o valor e o <select> dispara "input" e "change";
 *   - `select.value = x` + "change" (ex.: arquivo de definições) -> o br-select passa a exibir x.
 *
 * Marcação esperada no app.html (o rótulo é movido para dentro do campo do DS):
 *
 *   <div class="select-field">
 *     <label for="id">Rótulo</label>
 *     <select data-br-select id="id">...</select>
 *   </div>
 *
 * Os elementos criados aqui ficam dentro de `.br-select`, e quem varre os campos da página deve
 * ignorá-los (ver `isDsControl`). *
 * Opção com `data-rampa="#a50026,#fee08b,#006837"` (cores separadas por vírgula) mostra a faixa de cores depois do
 * texto na lista e, com a lista fechada, dentro do campo (rampas de cores de um catálogo).
 */

/** Fundo em degradê de uma lista de cores "#rrggbb,#rrggbb"; vazio se alguma não for cor */
function degrade(rampa) {
    const cores = String(rampa || '').split(',').map(c => c.trim()).filter(Boolean);
    return cores.length >= 2 && cores.every(c => /^#[0-9a-f]{3,8}$/i.test(c)) ? `linear-gradient(to right, ${cores.join(', ')})` : '';
}

/** Mostra no campo do br-select a faixa de cores da opção escolhida (ou nada, sem `data-rampa`) */
function pintarRampa(select, wrap) {
    const input = wrap.querySelector('.br-input input');
    if (!input) return;
    const fundo = degrade(select.selectedOptions[0] && select.selectedOptions[0].dataset.rampa);
    input.classList.toggle('select-com-rampa', !!fundo);
    input.style.backgroundImage = fundo;
}

/** true para os campos criados pelo br-select (texto de exibição e radios), que não são controles do app */
export function isDsControl(el) {
    return !!(el && el.closest && el.closest('.br-select'));
}

/** Cria um elemento com classes e atributos */
function make(tag, className, attrs) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    Object.entries(attrs || {}).forEach(([k, v]) => el.setAttribute(k, v));
    return el;
}

/** Monta o br-select (campo + lista de opções) a partir das opções do <select> */
function buildMarkup(select, label) {
    const fieldId = select.id + '-ds';
    const wrap = make('div', 'br-select');
    const field = make('div', 'br-input small');
    if (label) {
        label.setAttribute('for', fieldId);
        field.appendChild(label);
    }
    const campo = make('input', '', { id: fieldId, type: 'text', placeholder: 'Selecione o item', autocomplete: 'off' });
    if (!label && select.getAttribute('aria-label')) campo.setAttribute('aria-label', select.getAttribute('aria-label'));   // select sem rótulo visível
    field.appendChild(campo);
    const trigger = make('button', 'br-button', { type: 'button', 'aria-label': 'Exibir lista', tabindex: '-1', 'data-trigger': 'data-trigger' });
    trigger.appendChild(iconeEl('caret-down'));
    field.appendChild(trigger);

    const list = make('div', 'br-list', { tabindex: '0' });
    let i = -1;
    [...select.querySelectorAll('option, optgroup')].forEach((opt) => {
        if (opt.tagName === 'OPTGROUP') {   // título de grupo: aparece na lista, mas não é uma opção
            const g = make('div', 'select-group', { 'aria-hidden': 'true' });
            g.textContent = opt.label;
            list.appendChild(g);
            return;
        }
        i++;
        const radioId = fieldId + '-' + i;
        const item = make('div', 'br-item', { tabindex: '-1' });
        const radio = make('div', 'br-radio');
        const input = make('input', '', { id: radioId, type: 'radio', name: fieldId });
        input.value = opt.value;
        if (opt === select.options[select.selectedIndex]) input.setAttribute('checked', '');
        const text = make('label', '', { for: radioId });
        text.textContent = opt.textContent;
        if (opt.style.fontFamily) text.style.fontFamily = opt.style.fontFamily;   // cada fonte aparece na própria fonte
        const fundo = degrade(opt.dataset.rampa);
        if (fundo) { const faixa = make('span', 'select-rampa', { 'aria-hidden': 'true' }); faixa.style.backgroundImage = fundo; text.append(' ', faixa); }
        radio.append(input, text);
        item.appendChild(radio);
        list.appendChild(item);
    });
    wrap.append(field, list);
    return wrap;
}

/** Como desfazer a ligação <select> -> br-select de cada select (usado ao reconstruir) */
const unlink = new WeakMap();
/** Como fazer o br-select mostrar o valor atual do <select> (sem disparar eventos) */
const sync = new WeakMap();

/** Liga um <select> ao br-select correspondente; devolve false se ele não puder ser transformado */
function enhanceSelect(select, BRSelect) {
    if (!select.id || select.dataset.dsReady || select.disabled) return false;
    const holder = select.closest('.select-field') || select.parentElement;
    const label = holder.querySelector('label[for="' + select.id + '"]');
    const wrap = buildMarkup(select, label);
    select.insertAdjacentElement('afterend', wrap);
    select.hidden = true;
    select.dataset.dsReady = 'true';
    new BRSelect('br-select', wrap);

    const radios = [...wrap.querySelectorAll('.br-radio input')];
    let syncing = false;

    // br-select -> <select>
    wrap.addEventListener('onChange', () => {
        pintarRampa(select, wrap);
        if (syncing) return;
        const picked = radios.find(r => r.checked);
        if (!picked || picked.value === select.value) return;
        select.value = picked.value;
        select.dispatchEvent(new Event('input', { bubbles: true }));
        select.dispatchEvent(new Event('change', { bubbles: true }));
    });

    // <select> -> br-select (valor trocado por código: arquivo de definições, restauração do estilo)
    const onSelectChange = () => {
        const target = radios.find(r => r.value === select.value);
        pintarRampa(select, wrap);
        if (!target || (target.checked && target.hasAttribute('checked'))) return;
        syncing = true;
        try { target.click(); } finally { syncing = false; }
    };
    select.addEventListener('change', onSelectChange);
    unlink.set(select, () => select.removeEventListener('change', onSelectChange));
    sync.set(select, onSelectChange);
    pintarRampa(select, wrap);
    return true;
}

/**
 * Faz o br-select mostrar o valor que o código acabou de pôr em `select.value`, sem disparar "change"
 * (útil ao carregar valores em formulários cujo "change" tem efeito, como marcar um campo como editado).
 */
export function sincronizarSelect(select) {
    const f = sync.get(select);
    if (f) f();
}

/**
 * Reconstrói o br-select de um <select> cujas opções mudaram (por exemplo, ao salvar um tema do usuário).
 * Antes de o br-select ser criado (initSelects) não faz nada: a criação já lê as opções atuais.
 */
export function refreshSelect(select) {
    if (!select || !select.dataset.dsReady) return;
    const wrap = select.nextElementSibling;
    if (!wrap || !wrap.classList.contains('br-select')) return;
    const holder = select.closest('.select-field') || select.parentElement;
    const label = wrap.querySelector('label');
    if (unlink.has(select)) unlink.get(select)();
    wrap.remove();
    if (label) {
        label.setAttribute('for', select.id);
        holder.insertBefore(label, holder.firstChild);
    }
    select.hidden = false;
    delete select.dataset.dsReady;
    enhanceSelect(select, globalThis.core.BRSelect);
}

/** Transforma todos os <select data-br-select> em br-select */
export function initSelects(root = document) {
    const BRSelect = globalThis.core.BRSelect;
    root.querySelectorAll('select[data-br-select]').forEach(s => enhanceSelect(s, BRSelect));
}

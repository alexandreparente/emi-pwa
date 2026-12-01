/**
 * Combobox: campo de texto com lista de sugestões, no padrão visual do GovBR-DS.
 *
 * O DS não tem um componente em que o texto digitado vale como valor: o `br-select` só aceita itens da lista
 * e o autocomplete do `br-input` (input.search-autocomplete, no core.min.js) monta uma marcação que o CSS do DS
 * não estiliza. Este componente usa o campo `br-input` e a lista `br-list` / `br-item` do DS (a mesma do
 * `br-select`, copiada em combobox.css) e acrescenta o comportamento:
 *
 *   - o campo é um <input type="text"> ou um <textarea> (cargo com mais de uma linha): qualquer texto digitado é o
 *     valor (`input.value`). No <textarea> o campo cresce com o texto (até 4 linhas) e Shift+Enter quebra a linha;
 *   - cada sugestão é um texto ou um par { label, value }: a lista mostra o `label` (um nome curto, em uma linha) e
 *     escolher a sugestão grava o `value` no campo (por exemplo, o nome de um timbre e o texto dele);
 *   - a lista mostra todas as sugestões ao receber o foco ou ao clicar na seta, e filtra enquanto se digita
 *     (qualquer parte do texto, sem diferenciar maiúsculas e acentos);
 *   - escolher uma sugestão grava o texto no campo e dispara "input" e "change", como se tivesse sido digitado;
 *   - o item igual ao texto do campo aparece selecionado, com o destaque azul do `br-select` (`.br-item.selected`);
 *   - teclado: setas navegam, Enter escolhe a sugestão marcada (sem ela, o Enter segue para quem escuta o
 *     campo), Esc e Tab fecham; ARIA de combobox (role, aria-expanded, aria-controls, aria-activedescendant).
 *
 * Marcação esperada no app.html (a lista é preenchida por setComboboxOptions):
 *
 *   <div class="br-combobox">
 *     <div class="br-input small">
 *       <label for="id">Rótulo</label>
 *       <div class="input-group">
 *         <input id="id" type="text" autocomplete="off">   (ou <textarea id="id" rows="1"></textarea>)
 *         <button class="br-button" type="button" tabindex="-1" aria-label="Exibir lista" data-trigger="data-trigger">
 *           <span class="icone icone-caret-down" aria-hidden="true"></span></button>
 *       </div>
 *     </div>
 *     <div class="br-list" id="id-list"></div>
 *   </div>
 */

/** Estado de cada campo: opções, item marcado e elementos */
const combos = new WeakMap();

/** Texto sem acentos e em minúsculas, para comparar */
const plain = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Campo de várias linhas: a altura acompanha o texto, de 1 a 4 linhas (depois disso, rolagem) */
function autosize(input) {
    if (input.tagName !== 'TEXTAREA') return;
    input.style.height = 'auto';
    const maxHeight = parseFloat(getComputedStyle(input).maxHeight);
    const border = input.offsetHeight - input.clientHeight;
    const wanted = input.scrollHeight + border;
    input.style.height = (Number.isFinite(maxHeight) ? Math.min(wanted, maxHeight) : wanted) + 'px';
}

/** Ajusta a altura de um campo de várias linhas depois de mudar o `value` por código */
export function resizeCombobox(input) { autosize(input); }

function setExpanded(combo, open) {
    const { input, list, trigger } = combo;
    if (open) list.setAttribute('expanded', ''); else list.removeAttribute('expanded');
    input.setAttribute('aria-expanded', String(open));
    if (trigger) trigger.setAttribute('aria-expanded', String(open));
    if (!open) { combo.active = -1; input.removeAttribute('aria-activedescendant'); }
}

const isOpen = (combo) => combo.list.hasAttribute('expanded');

/** Marca o item `index` da lista visível (ou nenhum, com -1) como o item do teclado e o mantém à vista */
function setActive(combo, index) {
    const items = [...combo.list.querySelectorAll('.br-item')];
    items.forEach((el, i) => el.classList.toggle('is-active', i === index));
    combo.active = index;
    if (index >= 0 && items[index]) {
        combo.input.setAttribute('aria-activedescendant', items[index].id);
        items[index].scrollIntoView({ block: 'nearest' });
    } else {
        combo.input.removeAttribute('aria-activedescendant');
    }
}

/** Refaz a lista visível: todas as opções (`all`) ou só as que contêm o texto do campo */
function render(combo, all) {
    const query = plain(combo.input.value.trim());
    const shown = all || !query ? combo.options : combo.options.filter(o => plain(o.label).includes(query) || plain(o.value).includes(query));
    combo.shown = shown;
    combo.list.replaceChildren(...shown.map((option, i) => {
        const item = document.createElement('div');
        item.className = 'br-item';
        item.id = combo.list.id + '-' + i;
        item.setAttribute('role', 'option');
        // o item igual ao texto do campo é o selecionado (destaque azul do DS: .br-item.selected)
        const selected = option.value === combo.input.value;
        item.classList.toggle('selected', selected);
        item.setAttribute('aria-selected', String(selected));
        item.tabIndex = -1;
        item.textContent = option.label;
        item.title = option.label;
        // mousedown (e não click) para o campo não perder o foco antes da escolha
        item.addEventListener('mousedown', (e) => { e.preventDefault(); choose(combo, option.value); });
        return item;
    }));
    combo.active = -1;
    return shown.length;
}

/** Abre a lista (com todas as opções ou filtrada); sem opções para mostrar, fica fechada */
function open(combo, all) {
    const count = render(combo, all);
    setExpanded(combo, count > 0);
}

function close(combo) { setExpanded(combo, false); }

/** Grava a sugestão no campo, como se tivesse sido digitada */
function choose(combo, text) {
    const { input } = combo;
    input.value = text;
    autosize(input);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    close(combo);
    input.focus();
}

function onKeydown(combo, e) {
    const { input } = combo;
    const count = combo.shown.length;
    switch (e.key) {
        case 'ArrowDown':
        case 'ArrowUp': {
            e.preventDefault();
            if (!isOpen(combo)) { open(combo, true); if (!isOpen(combo)) return; }
            const next = e.key === 'ArrowDown' ? Math.min(combo.active + 1, count - 1) : Math.max(combo.active - 1, 0);
            setActive(combo, next);
            break;
        }
        case 'Enter':
            // Shift+Enter em um campo de várias linhas: quebra de linha (segue para o <textarea>)
            if (e.shiftKey && input.tagName === 'TEXTAREA') { e.stopImmediatePropagation(); break; }
            if (isOpen(combo) && combo.active >= 0) {
                e.preventDefault();
                e.stopImmediatePropagation();   // a escolha da sugestão não deve também acionar o Enter do formulário
                choose(combo, combo.shown[combo.active].value);
            }
            break;
        case 'Escape':
            if (isOpen(combo)) { e.preventDefault(); e.stopPropagation(); close(combo); }
            break;
        case 'Tab':
            close(combo);
            break;
    }
}

/**
 * Liga o comportamento ao campo `input` dentro de um `.br-combobox`. Devolve false se a marcação não existir
 * ou o campo já estiver ligado.
 */
export function initCombobox(input) {
    const root = input && input.closest('.br-combobox');
    const list = root && root.querySelector('.br-list');
    if (!root || !list || combos.has(input)) return false;
    const trigger = root.querySelector('.br-input .br-button[data-trigger]');
    const combo = { input, list, trigger, options: [], shown: [], active: -1 };
    combos.set(input, combo);

    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', 'Sugestões');
    list.removeAttribute('tabindex');
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', list.id);
    input.setAttribute('aria-expanded', 'false');
    if (trigger) {
        trigger.setAttribute('aria-controls', list.id);
        trigger.setAttribute('aria-expanded', 'false');
        trigger.addEventListener('mousedown', (e) => e.preventDefault());   // o campo mantém o foco
        trigger.addEventListener('click', () => {
            if (isOpen(combo)) { close(combo); return; }
            input.focus();
            open(combo, true);
        });
    }

    input.addEventListener('focus', () => open(combo, true));
    input.addEventListener('click', () => { if (!isOpen(combo)) open(combo, true); });
    input.addEventListener('input', () => { autosize(input); if (document.activeElement === input) open(combo, false); });   // valor mudado por código (definições) não abre a lista
    input.addEventListener('blur', () => close(combo));
    // capture: roda antes dos outros ouvintes do campo (por exemplo, o Enter que adiciona o responsável)
    input.addEventListener('keydown', (e) => onKeydown(combo, e), true);
    return true;
}

/**
 * Define as sugestões do campo, sem repetição e sem vazios: textos ou pares { label, value } (o texto simples
 * vale como os dois). A lista aberta é atualizada.
 */
export function setComboboxOptions(input, values) {
    const combo = combos.get(input);
    if (!combo) return;
    const seen = new Set();
    combo.options = values
        .map(v => v && typeof v === 'object' ? { label: String(v.label), value: String(v.value) } : { label: String(v), value: String(v) })
        .filter(o => o.value && o.label && !seen.has(o.label + '\0' + o.value) && seen.add(o.label + '\0' + o.value));
    if (isOpen(combo)) open(combo, false);
}

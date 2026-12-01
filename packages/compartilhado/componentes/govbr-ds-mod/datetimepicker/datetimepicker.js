/**
 * DateTimePicker do GovBR-DS (vendor/govbr-ds/core.min.js, objeto global "core") sobre o campo Data.
 *
 * O componente do DS mostra a data em texto no formato dd/mm/aaaa e abre o calendário (flatpickr) pelo botão.
 * O restante do aplicativo lê `input.value`; por isso este módulo só liga o componente e converte datas.
 *
 * Marcação esperada (o id fica no <input>, com data-input):
 *
 *   <div class="br-datetimepicker" data-mode="single" data-type="text">
 *     <div class="br-input has-icon small">
 *       <label for="id">Rótulo</label>
 *       <input id="id" type="text" placeholder="dd/mm/aaaa" data-input="data-input">
 *       <button class="br-button circle small" type="button" data-toggle="data-toggle">...</button>
 *     </div>
 *   </div>
 */

import { parseDate, formatDate } from '../../../js/nucleo/util/data.js';

/** Instância do DS de cada campo (para atualizar o calendário quando o valor muda por código) */
const pickers = new WeakMap();

/** Liga o DateTimePicker do DS a cada `.br-datetimepicker`; sem o JS do DS o campo continua sendo um campo de texto */
export function initDatePickers(root = document) {
    const Picker = globalThis.core && globalThis.core.BRDateTimePicker;
    root.querySelectorAll('.br-datetimepicker').forEach(wrap => {
        const input = wrap.querySelector('input[data-input]');
        if (!input || pickers.has(input)) return;
        const picker = Picker ? new Picker('br-datetimepicker', wrap) : null;
        pickers.set(input, picker);
        // texto digitado ou trocado por código: o calendário acompanha
        input.addEventListener('change', () => {
            const parsed = parseDate(input.value);
            if (!parsed) return;
            const text = formatDate(parsed);
            if (input.value !== text) input.value = text;
            if (picker && picker.calendar) picker.calendar.setDate(text, false, 'd/m/Y');
        });
    });
}

/** Define a data do campo (dd/mm/aaaa), atualizando o calendário */
export function setDateField(input, date) {
    input.value = date ? formatDate(date) : '';
    const picker = pickers.get(input);
    if (picker && picker.calendar) {
        if (date) picker.calendar.setDate(input.value, false, 'd/m/Y'); else picker.calendar.clear(false);
    }
}

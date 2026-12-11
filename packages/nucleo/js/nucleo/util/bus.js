/** Barramento mínimo de eventos (substitui o `bus` do EMIPhoto). */
const ouvintes = {};
export const bus = {
    on(nome, fn) { (ouvintes[nome] ||= []).push(fn); },
    emit(nome, ...args) { (ouvintes[nome] || []).forEach(fn => fn(...args)); }
};

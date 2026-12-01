import { prepararMalha } from '../nucleo/geo/ibge.js';

/** Malha municipal do IBGE (vendor/ibge/municipios_br.topojson), lida uma vez e só quando algum recurso precisa */
let malha = null, lendo = null;
export function obterMalha() {
    if (malha) return Promise.resolve(malha);
    if (!lendo) lendo = fetch('vendor/ibge/municipios_br.topojson').then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(t => { malha = prepararMalha(t); return malha; }).finally(() => { lendo = null; });
    return lendo;
}

import { feicoes, ufDoPonto, ufsNaExtensao } from '../nucleo/geo/ibge.js';

/**
 * Malha municipal do IBGE dividida por estado (itens/malha-ibge/), lida só quando algum recurso precisa: os estados uma vez e os
 * municípios de cada UF na primeira vez que ela aparece. Cada arquivo é lido uma só vez por sessão; o que falha é pedido de novo.
 *   malhaDoPonto(lat, lon)  → { ufs, municipios } com os municípios da UF do ponto (nenhum, fora do Brasil)
 *   malhaDaExtensao(bb)     → { ufs, municipios } com os municípios das UFs que tocam bb ([lon0, lat0, lon1, lat1])
 */
const lidos = new Map();
function ler(arquivo, objeto) {
    if (!lidos.has(arquivo)) lidos.set(arquivo, fetch(`itens/malha-ibge/${arquivo}.topojson`)
        .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(t => feicoes(t, objeto))
        .catch(e => { lidos.delete(arquivo); throw e; }));
    return lidos.get(arquivo);
}
const lerUfs = () => ler('estados', 'ufs');
/** Na ordem das UFs, que é a dos municípios na malha inteira */
const comMunicipios = async (ufs, escolhidas) => ({ ufs, municipios: (await Promise.all(escolhidas.map(u => ler('municipios-' + u.p.SIGLA_UF, 'municipios')))).flat() });

export async function malhaDoPonto(lat, lon) {
    const ufs = await lerUfs(), uf = ufDoPonto(ufs, lat, lon);
    return comMunicipios(ufs, uf ? [uf] : []);
}
export async function malhaDaExtensao(bb) {
    const ufs = await lerUfs();
    return comMunicipios(ufs, ufsNaExtensao(ufs, bb));
}

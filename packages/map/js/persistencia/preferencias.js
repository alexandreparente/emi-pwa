import { criarPreferencias } from '#plataforma/persistencia/criar-preferencias.js';
import { NOME_FEICAO, ROTULOS, sanearFontes } from '../nucleo/rotulos-opcoes.js';
import { sanearMedicao } from '#nucleo/geo/medicao.js';
import { sanearCasas } from '#nucleo/geo/casas-decimais.js';
import { sanearDesenho } from '../nucleo/desenho-opcoes.js';
import { sanearMapasBase } from '../nucleo/mapas-base.js';
import { sanearEnderecos } from '../nucleo/rota-regras.js';

/**
 * Preferências do EMIMap. Configurações > Unidades: formato das coordenadas (graus decimais ou graus, minutos e segundos) e
 * unidades da área (hectares ou metros quadrados) e do comprimento (automática, metros ou quilômetros), cada um com
 * as suas casas decimais (`casas`, nucleo/geo/casas-decimais.js). Configurações >
 * Rótulos: o que o botão Rotular medidas mostra em cada tipo de feição (`rotulos.<tipo>.<opção>`, verdadeiro ou falso) e o
 * nome da feição que o botão Rótulos mostra (`rotuloNome`: camada, linha ou nenhum; padrão, camada), e o tamanho da
 * fonte dos rótulos, em px (`rotulosFonte`, nucleo/rotulos-opcoes.js).
 * Configurações > Desenho: as opções do desenho na edição (`desenho`, nucleo/desenho-opcoes.js).
 * Configurações > Cálculos: método e projeção da área e do comprimento (`medicao`, nucleo/geo/medicao.js).
 * Configurações > Mapa base: os mapas base cadastrados (`mapasBase`, nucleo/mapas-base.js) e o id do que está em uso
 * (`mapaBase`; vazio = o padrão do aplicativo) e o cache dos ladrilhos para uso sem internet (`cacheMapaBase`: { ligado,
 * mb }, desligado e 200 MB por padrão; persistencia/ladrilhos.js). Configurações > Geral, Habilitar dicas: `dicas` (verdadeiro ou falso; o padrão,
 * inclusive no primeiro uso, é falso). Configurações > Rotas: os endereços
 * cadastrados (`enderecos`: [{ id, nome, lat, lng }], nucleo/rota-regras.js), oferecidos na origem e no destino da rota.
 * Fábrica comum em persistencia/criar-preferencias.js.
 */
export const TAMANHOS_CACHE = [50, 100, 200, 500, 1000];   // MB
const OPCOES = { coordenadas: ['decimal', 'gms'], area: ['ha', 'm2'], comprimento: ['auto', 'm', 'km'] };

function sanearRotulos(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    return Object.fromEntries(Object.entries(ROTULOS).map(([tipo, opcoes]) => {
        const t = r[tipo] && typeof r[tipo] === 'object' ? r[tipo] : {};
        return [tipo, Object.fromEntries(Object.entries(opcoes).map(([k, v]) => [k, typeof t[k] === 'boolean' ? t[k] : v]))];
    }));
}

/** Só valores conhecidos; o resto volta ao padrão (o primeiro de cada lista; nos rótulos, o de ROTULOS) */
export function sanearPreferencias(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const p = Object.fromEntries(Object.entries(OPCOES).map(([k, v]) => [k, v.includes(r[k]) ? r[k] : v[0]]));
    const mapaBase = typeof r.mapaBase === 'string' && /^[\w-]{1,40}$/.test(r.mapaBase) ? r.mapaBase : '';
    const dicas = r.dicas === true;
    const c = r.cacheMapaBase && typeof r.cacheMapaBase === 'object' ? r.cacheMapaBase : {};
    const cacheMapaBase = { ligado: c.ligado === true, mb: TAMANHOS_CACHE.includes(c.mb) ? c.mb : 200 };
    return { ...p, casas: sanearCasas(r.casas), dicas, rotulos: sanearRotulos(r.rotulos), rotuloNome: Object.hasOwn(NOME_FEICAO, r.rotuloNome) ? r.rotuloNome : 'camada', rotulosFonte: sanearFontes(r.rotulosFonte), desenho: sanearDesenho(r.desenho), medicao: sanearMedicao(r.medicao), mapasBase: sanearMapasBase(r.mapasBase), mapaBase, cacheMapaBase, enderecos: sanearEnderecos(r.enderecos) };
}

const prefs = criarPreferencias({ chave: 'emimap.preferencias', sanear: sanearPreferencias });
export const carregarPreferencias = prefs.carregar;
export const salvarPreferencias = prefs.salvar;

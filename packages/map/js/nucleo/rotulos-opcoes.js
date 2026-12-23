/**
 * Opções de Rotular medidas (Configurações > Rótulos) por tipo de feição, com o padrão de cada uma: polígono só a área,
 * linha só o comprimento de cada segmento, ponto só o número. Usado pelo estado inicial, pelas preferências e pela tela.
 * Devolve: ROTULOS ({ tipo: { opção: padrão } }), NOME_FEICAO ({ valor: rótulo }; padrão, o primeiro), rotulosPadrao()
 * (uma cópia nova do padrão) e os tamanhos da fonte (FONTE_MIN, FONTE_MAX, FONTES, fontesPadrao, fonteOk e sanearFontes).
 */
export const ROTULOS = {
    poligono: { area: true, perimetro: false, segmento: false, vertice: false },
    linha: { total: false, segmento: true, vertice: false },
    ponto: { numero: true, coordenadas: false },
};

/** Nome da feição no rótulo (Configurações > Rótulos > Nome, preferencias.rotuloNome): a coluna escolhida nas
 *  propriedades da camada, o número da linha (o Nº da tabela de atributos) ou nenhum */
export const NOME_FEICAO = { camada: 'Definido nas propriedades da camada', linha: 'Número da linha', nenhum: 'Sem rótulo' };

export const rotulosPadrao = () => Object.fromEntries(Object.entries(ROTULOS).map(([t, o]) => [t, { ...o }]));

/** Tamanho da fonte dos rótulos no mapa, em px (Configurações > Rótulos, preferencias.rotulosFonte), com o padrão */
export const FONTE_MIN = 8, FONTE_MAX = 32;
export const FONTES = {
    nome: 12,
    ...Object.fromEntries(Object.entries(ROTULOS).map(([tipo, opcoes]) => [tipo, Object.fromEntries(Object.keys(opcoes).map(k => [k, 12]))])),
};

export const fontesPadrao = () => structuredClone(FONTES);

export const fonteOk = (n) => Number.isInteger(n) && n >= FONTE_MIN && n <= FONTE_MAX;

/** Só inteiros de FONTE_MIN a FONTE_MAX; o resto volta ao padrão */
export function sanearFontes(raw, padrao = FONTES) {
    const r = raw && typeof raw === 'object' ? raw : {};
    return Object.fromEntries(Object.entries(padrao).map(([k, v]) => [k, typeof v === 'object' ? sanearFontes(r[k], v) : fonteOk(r[k]) ? r[k] : v]));
}

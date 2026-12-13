/**
 * Opções de Rotular medidas (Configurações > Rótulos) por tipo de feição, com o padrão de cada uma: polígono só a área,
 * linha só o comprimento de cada segmento, ponto só o número. Usado pelo estado inicial, pelas preferências e pela tela.
 * Devolve: ROTULOS ({ tipo: { opção: padrão } }) e rotulosPadrao() (uma cópia nova do padrão).
 */
export const ROTULOS = {
    poligono: { area: true, perimetro: false, segmento: false, vertice: false },
    linha: { total: false, segmento: true, vertice: false },
    ponto: { numero: true, coordenadas: false },
};

export const rotulosPadrao = () => Object.fromEntries(Object.entries(ROTULOS).map(([t, o]) => [t, { ...o }]));

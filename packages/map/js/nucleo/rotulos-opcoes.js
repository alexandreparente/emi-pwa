/**
 * Medidas dos rótulos (Configurações > Rótulos; botão Rótulos) por tipo de feição, com o padrão de cada uma: polígono só a área,
 * linha só o comprimento de cada segmento, ponto só o número. Usado pelo estado inicial, pelas preferências e pela tela.
 * Devolve: ROTULOS ({ tipo: { opção: padrão } }), NOME_FEICAO ({ valor: rótulo }; padrão, o primeiro) e rotulosPadrao()
 * (uma cópia nova do padrão).
 */
export const ROTULOS = {
    poligono: { area: true, perimetro: false, segmento: false, vertice: false },
    linha: { total: false, segmento: true, vertice: false },
    ponto: { numero: true, coordenadas: false },
};

/** Nome da feição no rótulo (Configurações > Rótulos > Nome da feição, preferencias.rotuloNome): a coluna escolhida nas
 *  propriedades da camada, o número da linha (o Nº da tabela de atributos) ou nenhum */
export const NOME_FEICAO = { camada: 'Definido nas propriedades da camada', linha: 'Número da linha', nenhum: 'Sem rótulo' };

export const rotulosPadrao = () => Object.fromEntries(Object.entries(ROTULOS).map(([t, o]) => [t, { ...o }]));

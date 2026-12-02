/**
 * Tipos de bloco do layout: parte declarativa (nome, tamanho inicial, propriedades editáveis). Puro, sem DOM.
 * O desenho de cada tipo fica em render-*.js; `registrarTipo` (render/registro.js) junta as duas partes.
 * Para criar um tipo novo basta acrescentar a definição aqui e o desenho em um render-*.js: o editor, a validação
 * e a lista de blocos leem este registro e não precisam mudar.
 *
 * esquema: [{ k, rotulo, tipo: 'texto'|'multi'|'num'|'sel'|'bool'|'imagem', opcoes?: [[valor, rótulo]] ou (modelo) => [[valor, rótulo]],
 *            numero? (o valor do 'sel' é número), min?, max?, passo?, dica?, ajuda? (texto sob o campo) }]
 */
export const PAGINAS = { A0: [841, 1189], A1: [594, 841], A2: [420, 594], A3: [297, 420], A4: [210, 297] };

const ALINH = [['left', 'Esquerda'], ['center', 'Centro'], ['right', 'Direita']];
const FORMATOS_DATA_HORA = [['data-hora-seg', 'dd/mm/aaaa hh:mm:ss'], ['data-hora', 'dd/mm/aaaa hh:mm'], ['data', 'dd/mm/aaaa'], ['extenso', 'dd de mmmm de aaaa'], ['extenso-hora', 'dd de mmmm de aaaa, hh:mm'], ['iso', 'aaaa-mm-dd hh:mm']];
const FORMATOS_DATA = [['extenso', 'dd de mmmm de aaaa'], ['data', 'dd/mm/aaaa'], ['iso', 'aaaa-mm-dd']];

export const TIPOS = {
    mapa: { nome: 'Mapa', padrao: { w: 150, h: 120, props: { escala: 0, rotuloMargem: 5, legendaImagem: true, georref: true } }, esquema: [
        { k: 'nome', rotulo: 'Nome (aparece na lista do card Imagens)', tipo: 'texto' },
        { k: 'ordem', rotulo: 'Ordem', tipo: 'sel', numero: true, opcoes: (modelo) => (modelo.blocos || []).filter(b => b.tipo === 'mapa').map((b, i) => [i + 1, `${i + 1}º`]),
            ajuda: 'O Mapa 1 recebe a primeira imagem da seção Imagens, e assim sucessivamente. A reordenação troca as imagens entre os mapas. Ele é o principal: define o enquadramento das novas buscas e é utilizado como referência geográfica na exportação para GeoPDF.' },
        { k: 'escala', rotulo: 'Escala (0 = escala global)', tipo: 'num', min: 0, max: 5000000, passo: 1 },
        { k: 'rotuloMargem', rotulo: 'Margem dos rótulos da grade (mm)', tipo: 'num', min: 0, max: 15, passo: 0.5 },
        { k: 'legendaImagem', rotulo: 'Legenda da imagem sob o mapa', tipo: 'bool' },
        { k: 'georref', rotulo: 'Georreferenciar no GeoPDF', tipo: 'bool' }] },
    localizacao: { nome: 'Mapa de localização', padrao: { w: 62, h: 66, props: { enquadramento: 'municipio', exibir: 'poligono', titulo: 'Localização' } }, esquema: [
        { k: 'nome', rotulo: 'Nome', tipo: 'texto' },
        { k: 'enquadramento', rotulo: 'Enquadramento', tipo: 'sel', opcoes: [['estado', 'Estado'], ['municipio', 'Município']] },
        { k: 'exibir', rotulo: 'Exibir no enquadramento', tipo: 'sel', opcoes: [['poligono', 'Polígono da área'], ['quadro', 'Quadro do mapa']] },
        { k: 'titulo', rotulo: 'Título do bloco (vazio = sem título)', tipo: 'texto' }] },
    legenda: { nome: 'Legenda', unico: true, padrao: { w: 62, h: 50, props: { titulo: 'Legenda', colunas: 1, espacamento: 2 } }, esquema: [{ k: 'titulo', rotulo: 'Título do bloco', tipo: 'texto' },
        { k: 'colunas', rotulo: 'Colunas', tipo: 'num', min: 1, max: 4, passo: 1, ajuda: 'Valor inicial; o usuário pode alterá-lo no card 1.' },
        { k: 'espacamento', rotulo: 'Espaçamento entre itens (mm)', tipo: 'num', min: 0, max: 10, passo: 0.5 }] },
    titulo: { nome: 'Título', unico: true, padrao: { w: 277, h: 14, props: { alinh: 'center' } }, esquema: [{ k: 'alinh', rotulo: 'Alinhamento do texto', tipo: 'sel', opcoes: ALINH }], ligado: 'Título e subtítulo da seção Cabeçalho' },
    timbre: { nome: 'Timbre', unico: true, padrao: { w: 170, h: 22, props: { alinh: 'center' } }, esquema: [{ k: 'alinh', rotulo: 'Alinhamento do texto', tipo: 'sel', opcoes: ALINH }], ligado: 'Timbre da seção Cabeçalho' },
    logotipo: { nome: 'Logotipo', padrao: { w: 40, h: 20, props: {} }, esquema: [], ligado: 'Logotipos da seção Logotipo Institucional, na sequência: o 1º bloco mostra o 1º logotipo da lista, o 2º bloco o 2º, e assim por diante' },
    texto: { nome: 'Texto', padrao: { w: 80, h: 20, props: { texto: 'Texto', papel: 'normal', alinh: 'left' } }, esquema: [
        { k: 'texto', rotulo: 'Texto', tipo: 'multi' },
        { k: 'papel', rotulo: 'Papel do texto', tipo: 'sel', opcoes: [['normal', 'Normal'], ['destaque', 'Destaque'], ['nota', 'Nota']], dica: 'A aparência de cada papel (tamanho, peso, cor...) é definida pelo tema' },
        { k: 'alinh', rotulo: 'Alinhamento', tipo: 'sel', opcoes: ALINH }] },
    dadosCartograficos: { nome: 'Dados cartográficos', unico: true, padrao: { w: 62, h: 24, props: { escalaNumerica: true, referencia: true } }, esquema: [
        { k: 'titulo', rotulo: 'Título do bloco', tipo: 'texto' },
        { k: 'escalaNumerica', rotulo: 'Escala numérica', tipo: 'bool' },
        { k: 'referencia', rotulo: 'Sistema de referência e projeção', tipo: 'bool' }] },
    dados: { nome: 'Dados do processo', unico: true, padrao: { w: 62, h: 40, props: {} }, esquema: [], ligado: 'Dados da seção Dados, em seções: Dados, Caracterização da área e Dados do CAR' },
    responsavel: { nome: 'Responsável técnico', unico: true, padrao: { w: 62, h: 22, props: { titulo: 'Responsável', local: true, data: true, formatoData: 'extenso', posicao: 'left', posAssinatura: 'left' } }, esquema: [
        { k: 'titulo', rotulo: 'Título do bloco', tipo: 'texto' },
        { k: 'local', rotulo: 'Local', tipo: 'bool' },
        { k: 'data', rotulo: 'Data', tipo: 'bool' },
        { k: 'formatoData', rotulo: 'Formato da data', tipo: 'sel', opcoes: FORMATOS_DATA },
        { k: 'posicao', rotulo: 'Posição do local e da data', tipo: 'sel', opcoes: ALINH },
        { k: 'posAssinatura', rotulo: 'Posição da assinatura', tipo: 'sel', opcoes: ALINH }],
        ligado: 'Responsáveis, local e data da seção Responsável' },
    fontes: { nome: 'Fonte de dados', unico: true, padrao: { w: 62, h: 30, props: { titulo: 'Fontes de dados cartográficos' } }, esquema: [{ k: 'titulo', rotulo: 'Título do bloco', tipo: 'texto' }] },
    cenas: { nome: 'Imagens utilizadas', unico: true, padrao: { w: 62, h: 12, props: { titulo: 'Imagens' } }, esquema: [{ k: 'titulo', rotulo: 'Título do bloco', tipo: 'texto' }] },
    notas: { nome: 'Notas', padrao: { w: 62, h: 30, props: { titulo: 'Notas' } }, esquema: [{ k: 'titulo', rotulo: 'Subtítulo do bloco', tipo: 'texto' }],
        ligado: 'Texto da seção Notas do Mapa: cada bloco Notas tem o seu texto' },
    norte: { nome: 'Norte', padrao: { w: 14, h: 16, props: {} }, esquema: [], ligado: 'Seta de norte escolhida no card Decorações do Mapa (a mesma em todos os blocos Norte)' },
    escala: { nome: 'Escala gráfica', unico: true, padrao: { w: 50, h: 12, props: { tamanhoMin: 30, tamanhoMax: 100 } }, esquema: [
        { k: 'tamanhoMin', rotulo: 'Tamanho mínimo da escala (mm)', tipo: 'num', min: 5, max: 400, passo: 1 },
        { k: 'tamanhoMax', rotulo: 'Tamanho máximo da escala (mm)', tipo: 'num', min: 5, max: 400, passo: 1, dica: 'Largura da barra na folha; no máximo a largura do bloco menos 12 mm dos números nas pontas' }],
        ligado: 'Seta e modelo de escala da seção Decorações do Mapa; a barra tem o maior comprimento redondo dentro do intervalo' },
    tabela: { nome: 'Tabela de dados', unico: true, padrao: { w: 277, h: 380, props: { titulo: 'Tabelas', colunas: 0 } }, pagina: true, esquema: [
        { k: 'titulo', rotulo: 'Título da tabela', tipo: 'texto' },
        { k: 'colunas', rotulo: 'Colunas por página (0 = automático)', tipo: 'num', min: 0, max: 8, passo: 1 }],
        ligado: 'Ocupa uma página própria; se houver mais vértices que cabem, são criadas novas páginas iguais até mostrar todos.' },
    imagem: { nome: 'Figura', padrao: { w: 40, h: 30, props: { src: '', ajuste: 'contain' } }, esquema: [
        { k: 'src', rotulo: 'Imagem', tipo: 'imagem' },
        { k: 'ajuste', rotulo: 'Ajuste', tipo: 'sel', opcoes: [['contain', 'Conter (inteira)'], ['cover', 'Cobrir (corta)']] }] },
    moldura: { nome: 'Moldura', padrao: { w: 100, h: 60, props: {} }, esquema: [], ligado: 'Borda e cantos definidos pelo tema (--rp-frame-border e --rp-frame-radius)' },
    rodape: { nome: 'Rodapé', unico: true, padrao: { w: 277, h: 6, props: { numeroPagina: true, totalPaginas: true, posPagina: 'right', local: true, dataHora: true, formatoDataHora: 'data-hora-seg', posData: 'left' } }, esquema: [
        { k: 'numeroPagina', rotulo: 'Número da página', tipo: 'bool' },
        { k: 'totalPaginas', rotulo: 'Número total de páginas', tipo: 'bool' },
        { k: 'posPagina', rotulo: 'Posição do número da página', tipo: 'sel', opcoes: ALINH },
        { k: 'local', rotulo: 'Local', tipo: 'bool' },
        { k: 'dataHora', rotulo: 'Data e hora', tipo: 'bool' },
        { k: 'formatoDataHora', rotulo: 'Formato da data e hora', tipo: 'sel', opcoes: FORMATOS_DATA_HORA },
        { k: 'posData', rotulo: 'Posição do local e da data', tipo: 'sel', opcoes: ALINH }],
        ligado: 'Local da seção Responsável, data e hora da impressão e numeração das páginas' }
};

/* Blocos que podem ficar sobre o mapa ganham a opção de fundo branco (legível sobre a imagem), com contorno fino */
['mapa', 'localizacao', 'legenda', 'texto', 'dadosCartograficos', 'dados', 'responsavel', 'fontes', 'cenas', 'notas', 'norte', 'escala'].forEach(t => {
    TIPOS[t].esquema.push({ k: 'fundo', rotulo: 'Fundo branco com contorno (para sobrepor ao mapa)', tipo: 'bool' });
});

/** Ordem em que a biblioteca os mostra */
export const ORDEM_BIBLIOTECA = ['mapa', 'localizacao', 'legenda', 'titulo', 'timbre', 'logotipo', 'texto', 'dadosCartograficos', 'dados', 'responsavel', 'fontes', 'cenas', 'notas', 'norte', 'escala', 'tabela', 'imagem', 'moldura', 'rodape'];

/** Bloco que ocupa uma página própria (a tabela) */
export const ehPaginaPropria = (b) => !!(TIPOS[b.tipo] && TIPOS[b.tipo].pagina);


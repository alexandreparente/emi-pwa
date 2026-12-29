import { montarConfiguracoes, fimCadastro, fimArquivos } from '#modulos/editores/configuracoes/montar.js';
import { abaCalculos, abaUnidades } from '#modulos/ui/configuracoes/medidas-abas.js';
import { MEDIDAS_PADRAO } from '../../nucleo/medidas-opcoes.js';

/**
 * Abas da janela de Configurações do EMILayout: o que cada uma tem (textos, campos e botões). O HTML sai de
 * editores/configuracoes/montar.js, e o comportamento (listas, formulários) está nos outros arquivos desta pasta.
 * Roda antes de main.js (app.html), para os elementos já existirem quando os módulos do app os procurarem.
 */
montarConfiguracoes({
    abas: [
        {
            id: 'geral', rotulo: 'Geral',
            blocos: [
                { sub: 'Impressão' },
                { selecao: { id: 'pref-reamostragem', rotulo: 'Reamostragem das imagens', opcoes: [['vizinho', 'Vizinho mais próximo — não suaviza, serrilha ao ampliar (padrão)'], ['bilinear', 'Bilinear — suave'], ['bicubica', 'Bicúbica — mais nítida, carregamento mais lento']], padrao: 'vizinho' } },
                { selecao: { id: 'pref-compressao', rotulo: 'Compressão das imagens (tamanho do PDF)', opcoes: [['original', 'Sem compressão (PNG, 300 dpi)'], ['light', 'Leve — 200 dpi, JPEG 85%'], ['medium', 'Média — 150 dpi, JPEG 75% (padrão)'], ['strong', 'Forte — 100 dpi, JPEG 60%']], padrao: 'medium' } },
                { nota: 'Definem a qualidade das imagens no mapa impresso e o tamanho do PDF.' },
                { sub: 'Dicas' },
                { marcar: { id: 'pref-dicas', rotulo: 'Habilitar dicas' } },
                { nota: 'Exibe o nome dos botões como orientação.' },
                { sub: 'Complementos' },
                { nota: 'Acrescenta catálogos extras aos que acompanham o aplicativo.' },
                { botoes: [{ id: 'pref-complementos', rotulo: 'Instalar complementos', arquivo: '.zip,application/zip', estilo: 'primario' }] },
                { msg: 'pref-complementos-msg' },
                { lista: { titulo: 'Complementos instalados', contagem: 'pref-complementos-count', lista: 'pref-complementos-list' } },
            ],
        },
        abaCalculos({ comprimento: 'Comprimento', nota: 'Definem como a área, o comprimento e o centroide são calculados. O método da área aparece no bloco Dados cartográficos.' }),
        abaUnidades({ coordenadas: MEDIDAS_PADRAO.coordenadas, nota: 'Definem como coordenadas, áreas e comprimentos aparecem no layout. As coordenadas UTM da tabela não mudam: ficam em metros, no fuso da carta.' }),
        {
            id: 'escalas', rotulo: 'Escalas',
            blocos: [
                { nota: 'Escalas disponíveis para o mapa, inclusive na escolha automática.' },
                { campo: { id: 'settings-escala-nova', rotulo: 'Escala (denominador)', dica: 'Ex.: 15000', max: 9, attrs: { inputmode: 'numeric' } } },
                { botoes: [{ id: 'settings-escala-add', rotulo: 'Adicionar' }] },
                { msg: 'settings-escala-msg' },
                { lista: { contagem: 'settings-escala-count', titulo: 'Escalas', lista: 'settings-escala-list' } },
            ],
        },
        {
            id: 'modelos', rotulo: 'Modelos',
            blocos: [
                { estrela: 'o <strong>modelo padrão</strong>, usado ao abrir o aplicativo. Só um modelo pode ser o padrão; clique de novo para desmarcar.' },
                { nota: 'Definem a disposição dos elementos na folha do mapa.' },
                ...fimArquivos('modelos', 'modelo', '.json,application/json', 'Modelos'),
            ],
        },
        {
            id: 'themes', rotulo: 'Temas',
            blocos: [
                { estrela: 'o <strong>tema padrão</strong>, aplicado ao abrir o aplicativo. Só um tema pode ser o padrão; clique de novo para desmarcar.' },
                { nota: 'Definem a aparência do mapa: cores, fontes e medidas. <a download="modelo-tema.css" href="itens/temas/_tema.css">Modelo de tema</a>.' },
                ...fimArquivos('theme', 'tema', '.css,text/css', 'Temas'),
            ],
        },
        {
            id: 'stacs', rotulo: 'STAC',
            blocos: [
                { estrela: 'a <strong>fonte STAC padrão</strong>, selecionada ao abrir o aplicativo. Só uma pode ser a padrão.' },
                { nota: 'Catálogos de imagens de satélite consultados na busca de imagens.' },
                { campo: { id: 'settings-stac-name', rotulo: 'Nome do serviço (também é o texto da fonte na legenda da imagem)', dica: 'Ex.: Satélite Sentinel 2', max: 60 } },
                { campo: { id: 'settings-stac-url', rotulo: 'Endereço do serviço STAC', dica: 'https://servidor/stac/v1/', attrs: { spellcheck: 'false' } } },
                { campo: { id: 'settings-stac-colecoes', rotulo: 'Coleções padrão (opcional, separadas por vírgula)', max: 200 } },
                { campo: { id: 'settings-stac-recursos', rotulo: 'Selecionar recursos (opcional, separados por vírgula; vazio lista todos em Imagens encontradas)', dica: 'TCI', max: 200, attrs: { spellcheck: 'false' } } },
                { campo: { id: 'settings-stac-miniatura', rotulo: 'Recurso de miniatura (opcional; sem ele, ou se o item não o tiver, tenta thumbnail e rendered_preview)', dica: 'thumbnail', max: 60, attrs: { spellcheck: 'false' } } },
                { campo: { id: 'settings-stac-assinatura', rotulo: 'Serviço de token SAS (opcional; só para imagens no Azure, como no Planetary Computer)', dica: 'https://servidor/api/sas/v1/token/{colecao}', max: 200, attrs: { spellcheck: 'false' } } },
                { botoes: [{ id: 'settings-stac-cancel', rotulo: 'Cancelar', oculto: true }, { id: 'settings-stac-test', rotulo: 'Testar', nome: 'Testar servidor STAC' }, { id: 'settings-stac-add', rotulo: 'Adicionar' }] },
                { msg: 'settings-stac-msg' },
                { lista: { titulo: 'Serviços STAC', contagem: 'settings-stac-count', lista: 'settings-stac-list' } },
            ],
        },
        {
            id: 'composicoes', rotulo: 'Composições',
            blocos: [
                { nota: 'Combinações de bandas e índices usados na exibição das imagens de satélite.' },
                { campo: { id: 'settings-composicao-name', rotulo: 'Nome da composição', dica: 'Ex.: NDVI ou Falsa cor (NIR, vermelho, verde)', max: 60 } },
                { selecao: { id: 'settings-composicao-tipo', rotulo: 'Tipo', opcoes: [['rgb', 'Composição colorida (R, G, B)'], ['indice', 'Índice (fórmula pintada numa rampa de cores)']], padrao: 'rgb' } },
                { par: { id: 'settings-composicao-rgb', campos: [
                    { id: 'settings-composicao-r', rotulo: 'Banda no vermelho (R)', dica: 'nir', max: 30, attrs: { spellcheck: 'false' } },
                    { id: 'settings-composicao-g', rotulo: 'Banda no verde (G)', dica: 'red', max: 30, attrs: { spellcheck: 'false' } },
                    { id: 'settings-composicao-b', rotulo: 'Banda no azul (B)', dica: 'green', max: 30, attrs: { spellcheck: 'false' } },
                ] } },
                { campo: { id: 'settings-composicao-formula', rotulo: 'Fórmula (bandas, números, + - * / e parênteses)', dica: '(nir - red) / (nir + red)', max: 200, idCampo: 'settings-composicao-formula-campo', oculto: true, attrs: { spellcheck: 'false' } } },
                { par: { id: 'settings-composicao-faixa', campos: [
                    { selecao: { id: 'settings-composicao-rampa', rotulo: 'Rampa de cores', opcoes: [] } },
                    { id: 'settings-composicao-min', rotulo: 'Valor mínimo', tipo: 'numero', attrs: { step: 'any', value: '-1' } },
                    { id: 'settings-composicao-max', rotulo: 'Valor máximo', tipo: 'numero', attrs: { step: 'any', value: '1' } },
                ] } },
                { marcar: { id: 'settings-composicao-dif', rotulo: 'Habilitar cálculo de índice de diferença temporal (dNDVI, dNBR…)', idCampo: 'settings-composicao-dif-campo', oculto: true } },
                { par: { id: 'settings-composicao-dif-faixa', campos: [
                    { selecao: { id: 'settings-composicao-dif-rampa', rotulo: 'Rampa da diferença', opcoes: [] } },
                    { id: 'settings-composicao-dif-min', rotulo: 'Diferença mínima', tipo: 'numero', attrs: { step: 'any', value: '-1' } },
                    { id: 'settings-composicao-dif-max', rotulo: 'Diferença máxima', tipo: 'numero', attrs: { step: 'any', value: '1' } },
                ] } },
                ...fimCadastro('composicao', 'Composições'),
            ],
        },
        {
            id: 'providers', rotulo: 'XYZ',
            blocos: [
                { estrela: 'o <strong>mapa base XYZ padrão</strong>, selecionado ao abrir o aplicativo. Só um pode ser o padrão.' },
                { nota: 'Servidores de mapas por blocos para uso como mapa base. Para pôr um deles no layout, escolha o provedor XYZ em 4. Imagens.' },
                { campo: { id: 'settings-provider-name', rotulo: 'Nome do mapa base', dica: 'Ex.: Minha instituição — Ruas', max: 60 } },
                { campo: { id: 'settings-provider-url', rotulo: 'Endereço dos blocos', dica: 'https://servidor/{z}/{x}/{y}.png', attrs: { spellcheck: 'false' } } },
                { campo: { id: 'settings-provider-credit', rotulo: 'Crédito do mapa (aparece na legenda)', dica: '© Contribuidores do mapa', max: 120 } },
                ...fimCadastro('provider', 'XYZ'),
            ],
        },
        {
            id: 'logos', rotulo: 'Logotipos',
            blocos: [
                { estrela: 'os <strong>logotipos padrão</strong>, que entram no layout ao abrir o aplicativo. Você pode marcar vários.' },
                { svg: { p: 'logo', carregarNome: 'Carregar logotipo', vazio: 'Nenhum logotipo selecionado', nome: 'Nome do logotipo' } },
                ...fimCadastro('logo', 'Logotipos'),
            ],
        },
        {
            id: 'nortes', rotulo: 'Setas de Norte',
            blocos: [
                { estrela: 'a <strong>seta de norte padrão</strong>, usada ao abrir o aplicativo. Só uma pode ser a padrão.' },
                { svg: { p: 'norte', carregarNome: 'Carregar seta de norte', vazio: 'Nenhuma seta selecionada', nome: 'Nome da seta' } },
                ...fimCadastro('norte', 'Setas de norte'),
            ],
        },
        {
            id: 'timbres', rotulo: 'Timbre',
            blocos: [
                { estrela: 'o <strong>timbre padrão</strong>, usado no cabeçalho ao abrir o aplicativo. Só um pode ser o padrão.' },
                { nota: 'Textos de timbre sugeridos para o cabeçalho do mapa.' },
                { campo: { id: 'settings-timbre-name', rotulo: 'Nome do timbre', dica: 'Ex.: Superintendência no Estado da Paraíba', max: 30 } },
                { campo: { id: 'settings-timbre-text', rotulo: 'Texto do timbre (Shift+Enter para outra linha, até 4)', tipo: 'multilinha', max: 400, linhas: 3 } },
                ...fimCadastro('timbres', 'Timbre'),
            ],
        },
        {
            id: 'legendas', rotulo: 'Legenda',
            blocos: [
                { nota: 'Símbolos sugeridos para as camadas vetoriais do mapa.' },
                { campo: { id: 'settings-legenda-texto', rotulo: 'Nome da camada', dica: 'Ex.: Área embargada', max: 60 } },
                { selecao: { id: 'settings-legenda-tipo', rotulo: 'Tipo', opcoes: [] } },
                { selecao: { id: 'settings-legenda-padrao', rotulo: 'Padrão do traço', idRotulo: 'settings-legenda-padrao-rotulo', opcoes: [] } },
                { campo: { id: 'settings-legenda-tamanho', rotulo: 'Tamanho (raio do ponto, mm)', tipo: 'numero', attrs: { max: '3', min: '0.2', step: '0.05', value: '1.1' }, idCampo: 'settings-legenda-tamanho-campo', oculto: true } },
                { par: { campos: [{ id: 'settings-legenda-cor', rotulo: 'Cor do traço', tipo: 'cor', attrs: { value: '#2e9e3e' }, classe: 'camada-cor-campo' }, { id: 'settings-legenda-largura', rotulo: 'Largura do traço (mm)', tipo: 'numero', attrs: { max: '5', min: '0.05', step: '0.05', value: '0.4' }, classe: 'camada-transp-campo', idCampo: 'settings-legenda-largura-campo' }] } },
                { par: { id: 'settings-legenda-fill-bloco', campos: [{ id: 'settings-legenda-fill', rotulo: 'Cor do preenchimento', tipo: 'cor', attrs: { value: '#2e9e3e' }, classe: 'camada-cor-campo' }, { id: 'settings-legenda-transp', rotulo: 'Transparência do preenchimento (%)', tipo: 'numero', attrs: { max: '100', min: '0', step: '1', value: '84' }, classe: 'camada-transp-campo', idCampo: 'settings-legenda-transp-campo' }] } },
                ...fimCadastro('legenda', 'Modelos de camada'),
            ],
        },
        {
            id: 'dados', rotulo: 'Dados',
            blocos: [
                { estrela: 'os <strong>dados padrão</strong>, que entram em branco na lista da seção Dados ao abrir o aplicativo. Você pode marcar vários.' },
                { nota: 'Tipos de dado oferecidos ao descrever o mapa.' },
                { campo: { id: 'settings-dado-nome', rotulo: 'Nome do dado', dica: 'Ex.: Auto de infração nº', max: 60 } },
                { campo: { id: 'settings-dado-opcoes', rotulo: 'Opções de valor (opcional, separadas por vírgula)', max: 200 } },
                ...fimCadastro('dados', 'Dados'),
            ],
        },
        {
            id: 'fontes', rotulo: 'Fontes',
            blocos: [
                { estrela: 'as <strong>fontes de dados padrão</strong>, que entram na lista da seção Fontes ao abrir o aplicativo. Você pode marcar várias.' },
                { nota: 'Fontes de dados cartográficos sugeridas para o mapa.' },
                { campo: { id: 'settings-fonte-texto', rotulo: 'Fonte', dica: 'Ex.: Instituto Brasileiro de Geografia e Estatística (IBGE)', max: 200 } },
                ...fimCadastro('fonte', 'Fontes'),
            ],
        },
        {
            id: 'people', rotulo: 'Equipe',
            blocos: [
                { nota: 'Responsáveis sugeridos para o mapa.' },
                { campo: { id: 'settings-person-name', rotulo: 'Nome do responsável', max: 60 } },
                ...fimCadastro('people', 'Responsáveis'),
            ],
        },
        {
            id: 'roles', rotulo: 'Cargos',
            blocos: [
                { nota: 'Cargos sugeridos para o responsável pelo mapa.' },
                { campo: { id: 'settings-role-name', rotulo: 'Cargo (Shift+Enter para outra linha, até 3)', tipo: 'multilinha', max: 120, linhas: 2 } },
                ...fimCadastro('roles', 'Cargos'),
            ],
        },
    ],
});

import { montarConfiguracoes, fimCadastro, fimArquivos } from '#modulos/editores/configuracoes/montar.js';

/**
 * Abas da janela de Configurações do EMIPhoto: o que cada uma tem (textos, campos e botões). O HTML sai de
 * editores/configuracoes/montar.js, e o comportamento (listas, formulários) está nos outros arquivos desta pasta.
 * Roda antes de main.js (app.html), para os elementos já existirem quando os módulos do app os procurarem.
 */
montarConfiguracoes({
    abas: [
        {
            id: 'geral', rotulo: 'Geral',
            blocos: [
                { sub: 'Impressão' },
                { selecao: { id: 'pref-compressao', rotulo: 'Compressão das imagens (tamanho do PDF)', opcoes: [['original', 'Sem compressão (qualidade máxima)'], ['light', 'Leve — 200 dpi, JPEG 85%'], ['medium', 'Média — 150 dpi, JPEG 75% (padrão)'], ['strong', 'Forte — 100 dpi, JPEG 60%']], padrao: 'medium' } },
                { nota: 'Define o equilíbrio entre a qualidade das imagens e o tamanho do relatório em PDF.' },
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
        {
            id: 'themes', rotulo: 'Temas',
            blocos: [
                { estrela: 'o <strong>tema padrão</strong>, aplicado ao abrir o aplicativo. Só um tema pode ser o padrão; clique de novo para desmarcar.' },
                { nota: 'Definem a aparência do relatório: cores, fontes e medidas. <a download="modelo-tema.css" href="itens/temas/_modelo.css">Modelo de tema</a>.' },
                ...fimArquivos('theme', 'tema', '.css,text/css', 'Temas'),
            ],
        },
        {
            id: 'logos', rotulo: 'Logotipos',
            blocos: [
                { estrela: 'os <strong>logotipos padrão</strong>, que entram na lista de logotipos ao abrir o aplicativo. Você pode marcar vários.' },
                { svg: { p: 'logo', carregarNome: 'Carregar logotipo', vazio: 'Nenhum logotipo selecionado', nome: 'Nome do logotipo' } },
                ...fimCadastro('logo', 'Logotipos'),
            ],
        },
        {
            id: 'providers', rotulo: 'Mapas base',
            blocos: [
                { nota: 'Servidores de mapas que podem ser usados como fundo no relatório.' },
                { campo: { id: 'settings-provider-name', rotulo: 'Nome do mapa base', dica: 'Ex.: Minha instituição — Ruas', max: 60 } },
                { campo: { id: 'settings-provider-url', rotulo: 'Endereço dos blocos', dica: 'https://servidor/{z}/{x}/{y}.png', attrs: { spellcheck: 'false' } } },
                { campo: { id: 'settings-provider-credit', rotulo: 'Crédito do mapa (aparece na legenda)', dica: '© Contribuidores do mapa', max: 120 } },
                ...fimCadastro('provider', 'Mapas base'),
            ],
        },
        {
            id: 'people', rotulo: 'Equipe',
            blocos: [
                { nota: 'Responsáveis sugeridos ao preencher o relatório.' },
                { campo: { id: 'settings-person-name', rotulo: 'Nome do responsável', max: 60 } },
                ...fimCadastro('people', 'Responsáveis'),
            ],
        },
        {
            id: 'roles', rotulo: 'Cargos',
            blocos: [
                { nota: 'Cargos sugeridos para o responsável pelo relatório.' },
                { campo: { id: 'settings-role-name', rotulo: 'Cargo (Shift+Enter para outra linha, até 3)', tipo: 'multilinha', max: 120, linhas: 2 } },
                ...fimCadastro('roles', 'Cargos'),
            ],
        },
        {
            id: 'timbres', rotulo: 'Timbres',
            blocos: [
                { nota: 'Textos de timbre sugeridos para o cabeçalho do relatório.' },
                { campo: { id: 'settings-timbre-name', rotulo: 'Nome do timbre', dica: 'Ex.: Superintendência no Estado da Paraíba', max: 30 } },
                { campo: { id: 'settings-timbre-text', rotulo: 'Texto do timbre (Shift+Enter para outra linha, até 4)', tipo: 'multilinha', max: 400, linhas: 4 } },
                ...fimCadastro('timbres', 'Timbres'),
            ],
        },
    ],
});

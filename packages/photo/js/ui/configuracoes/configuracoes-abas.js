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
                { nota: 'Vale para todos os relatórios e fica guardada neste navegador.' },
                { sub: 'Dicas' },
                { marcar: { id: 'pref-dicas', rotulo: 'Habilitar dicas' } },
                { nota: 'Com a opção marcada, aparece o nome de cada botão ao parar o mouse sobre ele (ou ao chegar nele pelo teclado). Vem desmarcada. Em tela pequena (celular) as dicas não aparecem.' },
                { sub: 'Complementos' },
                { nota: 'Instala catálogos extras de logotipos, timbres, cargos, temas e outros itens, que se somam aos do aplicativo.' },
                { botoes: [{ id: 'pref-complementos', rotulo: 'Instalar complementos', arquivo: '.zip,application/zip', estilo: 'primario' }] },
                { msg: 'pref-complementos-msg' },
                { lista: { titulo: 'Complementos instalados', contagem: 'pref-complementos-count', lista: 'pref-complementos-list' } },
            ],
        },
        {
            id: 'themes', rotulo: 'Temas',
            blocos: [
                { estrela: 'o <strong>tema padrão</strong>, aplicado ao abrir o aplicativo. Só um tema pode ser o padrão; clique de novo para desmarcar.' },
                { nota: '<strong>Criar</strong> abre o editor, com as cores, fontes e medidas do relatório e uma prévia; <strong>Importar</strong> lê um arquivo CSS (baixe o <a download="modelo-tema.css" href="itens/temas/_modelo.css">modelo</a>); <strong>Exportar</strong> grava o selecionado. Os temas salvos entram em 2. Estilo Visual e Cores (*).' },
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
                { nota: 'Cadastre um servidor de blocos de mapa no modelo XYZ. Ele aparece em <strong>Mapa base</strong>, marcado com *. Use só servidores cujos termos de uso permitam baixar blocos e imprimi-los em relatório.' },
                { campo: { id: 'settings-provider-name', rotulo: 'Nome do mapa base', dica: 'Ex.: Minha instituição — Ruas', max: 60 } },
                { campo: { id: 'settings-provider-url', rotulo: 'Endereço dos blocos', dica: 'https://servidor/{z}/{x}/{y}.png', attrs: { spellcheck: 'false' } } },
                { campo: { id: 'settings-provider-credit', rotulo: 'Crédito do mapa (aparece na legenda)', dica: '© Contribuidores do mapa', max: 120 } },
                ...fimCadastro('provider', 'Mapas base'),
            ],
        },
        {
            id: 'people', rotulo: 'Equipe',
            blocos: [
                { nota: 'Os responsáveis salvos aqui aparecem como sugestões no campo <strong>Nome do Responsável</strong> de <strong>8. Responsável</strong>. Nesse campo também é possível digitar qualquer nome.' },
                { campo: { id: 'settings-person-name', rotulo: 'Nome do responsável', max: 60 } },
                ...fimCadastro('people', 'Responsáveis'),
            ],
        },
        {
            id: 'roles', rotulo: 'Cargos',
            blocos: [
                { nota: 'Os cargos salvos aqui aparecem como sugestões no campo <strong>Cargo</strong> de <strong>8. Responsável</strong>. Os cargos que já vêm com o aplicativo aparecem na lista, sem opção de remover. Nesse campo também é possível digitar qualquer cargo.' },
                { campo: { id: 'settings-role-name', rotulo: 'Cargo (Shift+Enter para outra linha, até 3)', tipo: 'multilinha', max: 120, linhas: 2 } },
                ...fimCadastro('roles', 'Cargos'),
            ],
        },
        {
            id: 'timbres', rotulo: 'Timbres',
            blocos: [
                { nota: 'Cada timbre tem um <strong>nome</strong> (uma linha só, até 30 caracteres), que aparece na lista abaixo e na lista de sugestões do campo <strong>Texto do timbre</strong> de <strong>5. Cabeçalho</strong>, e o <strong>texto</strong>, que vai para o relatório quando o timbre é escolhido. Os que já vêm com o aplicativo aparecem na lista, sem opção de remover. Nesse campo também é possível digitar qualquer texto.' },
                { campo: { id: 'settings-timbre-name', rotulo: 'Nome do timbre', dica: 'Ex.: Superintendência no Estado da Paraíba', max: 30 } },
                { campo: { id: 'settings-timbre-text', rotulo: 'Texto do timbre (Shift+Enter para outra linha, até 4)', tipo: 'multilinha', max: 400, linhas: 4 } },
                ...fimCadastro('timbres', 'Timbres'),
            ],
        },
    ],
});

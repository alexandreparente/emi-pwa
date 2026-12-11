import { iconeHtml } from '#interface/componentes/govbr-ds-mod/icone/icone.js';

/** HTML do estado vazio da pré-visualização (nenhuma foto na fila) */
export function emptyStateHTML() {
    return '<div class="placeholder-view">'
        + iconeHtml('image').replace('class="icone', 'class="placeholder-icon icone')
        + '<span class="placeholder-title">Nenhuma Imagem Selecionada</span>'
        + '<p class="placeholder-desc">Carregue arquivos JPEG ou uma pasta inteira no painel à esquerda para gerar automaticamente o relatório fotográfico.</p>'
        + '</div>';
}

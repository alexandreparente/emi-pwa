/** Marcação da janela do editor de temas. `previa` é a marcação da página de exemplo do aplicativo (editores/temas/previa.js dele). */

export const htmlDialogo = (previa) => `<div class="br-modal auto">
<div class="br-modal-header">
<h2 class="modal-title" id="tema-titulo-janela">Criar tema</h2>
<button aria-label="Fechar o editor de temas" class="br-button close circle" id="tema-fechar" type="button"><span aria-hidden="true" class="icone icone-xmark"></span></button>
</div>
<div class="br-modal-body settings-body">
<div class="tema-topo">
<div class="br-input small"><label for="tema-nome">Nome do tema</label><input autocomplete="off" id="tema-nome" maxlength="60" type="text"/></div>
<div class="select-field tema-base" id="tema-base-campo"><label for="tema-base">Partir de</label><select data-br-select="" id="tema-base"></select></div>
</div>
<p class="report-info">Escolha as cores, fontes e medidas de cada variável; a prévia mostra o resultado.</p>
<div class="tema-corpo">
<div class="tema-esq">
<div aria-label="Grupos de variáveis" class="settings-tabs" id="tema-abas" role="tablist"></div>
<div class="tema-linhas" id="tema-linhas"></div>
</div>
<div class="tema-dir">
<span class="tema-previa-rot">Prévia</span>
<style id="tema-previa-css"></style>
${previa}
</div>
</div>
<p class="report-info" id="tema-msg" role="status"></p>
<div class="settings-buttons">
<button class="br-button secondary small" id="tema-cancelar" type="button">Cancelar</button>
<button class="br-button primary small" id="tema-salvar" type="button">Salvar tema</button>
</div>
</div>
</div>`;

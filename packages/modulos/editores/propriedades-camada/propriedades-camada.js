import { PADROES, padraoValido, preenche, simboloSvg, transpValida } from '#nucleo/vector/estilo-camada.js';
import { byId, fecharPeloFundo } from '#interface/componentes/dom.js';
import { definirFeedback } from '#interface/componentes/govbr-ds-mod/mensagem/mensagem.js';
import { initSelects, refreshSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';

/**
 * Janela "Propriedades da camada", comum aos três apps: nome, padrão do traço e do ponto, tamanho, cor e largura do traço, cor e
 * transparência do preenchimento e a prévia. Os campos que só um app tem ficam no app.html dele e entram antes ou depois dos comuns.
 * Não conhece o estado do app: recebe os valores ao abrir e os devolve ao salvar.
 *
 *   const janela = criarPropriedadesCamada({
 *     medidas: { unidade: 'mm', largura: [min, max, passo], tamanho: [min, max, passo] },
 *     resolver: (estilo, tipo) => estilo resolvido (nucleo/vector/estilo-camada.js) com as medidas na unidade do símbolo, para a prévia
 *     rotuloNome, semNome    rótulo do campo Nome e o aviso quando ele fica vazio
 *     maxNome
 *     antes, depois          elementos do app com os campos só dele (opcionais)
 *     aoEditar(campo)        o usuário mexeu num campo comum (opcional)
 *     aoFechar()             (opcional)
 *   });
 *   janela.abrir({ nome, tipo, estilo, padroes: { cor, largura, tamanho }, resumo, salvar })
 *     tipo     'poligono' | 'linha' | 'ponto' | 'misto' | 'imagem' (só nome e transparência)
 *     estilo   { padrao, ponto, cor, preenchimento, transparencia, largura, tamanho }; vazio em cor, largura e tamanho = o de `padroes`; em preenchimento = a cor do traço
 *     salvar   ({ nome, ...estilo }) => texto do erro, ou nada para fechar
 *   janela.preencher(valores)      troca valores com a janela aberta, sem chamar aoEditar
 *   janela.coresAtivas(sim)        liga ou desliga os campos de cor (as cores podem vir do tema)
 *   janela.valores()
 */
const ESTILO = ['padrao', 'ponto', 'cor', 'preenchimento', 'transparencia', 'largura', 'tamanho'];

function marcacao({ unidade, largura, tamanho }, maxNome, rotuloNome) {
    const numero = ([min, max, passo]) => `min="${min}" max="${max}" step="${passo}" type="number"`;
    return `<div class="br-modal auto">
<div class="br-modal-header">
<h2 class="modal-title" id="camada-titulo">Propriedades da camada</h2>
<button aria-label="Fechar" class="br-button close circle" id="camada-close" type="button"><span aria-hidden="true" class="icone icone-xmark"></span></button>
</div>
<div class="br-modal-body">
<p class="report-info" id="camada-resumo"></p>
<div class="br-input small"><label for="camada-nome">${rotuloNome}</label><input autocomplete="off" id="camada-nome" maxlength="${maxNome}" type="text"></div>
<div class="prop-camada-estilo" id="camada-estilo">
<div class="select-field" id="camada-padrao-bloco"><label for="camada-padrao">Padrão do traço</label><select data-br-select id="camada-padrao"></select></div>
<div class="select-field" id="camada-ponto-bloco"><label for="camada-ponto">Padrão do ponto</label><select data-br-select id="camada-ponto"></select></div>
<div class="br-input small" id="camada-tamanho-bloco"><label for="camada-tamanho">Tamanho (raio do ponto, ${unidade})</label><input id="camada-tamanho" ${numero(tamanho)}></div>
<div class="prop-camada-par" id="camada-traco-bloco">
<div class="br-input small"><label for="camada-cor">Cor do traço</label><input class="br-cor" id="camada-cor" type="color"></div>
<div class="br-input small"><label for="camada-largura">Largura do traço (${unidade})</label><input id="camada-largura" ${numero(largura)}></div>
</div>
<div class="prop-camada-par" id="camada-fill-bloco">
<div class="br-input small" id="camada-fill-campo"><label for="camada-fill">Cor do preenchimento</label><input class="br-cor" id="camada-fill" type="color"></div>
<div class="br-input small" id="camada-transp-campo"><label for="camada-transp" id="camada-transp-rotulo">Transparência do preenchimento (%)</label><input id="camada-transp" max="100" min="0" step="1" type="number"></div>
</div>
</div>
<div aria-label="Prévia" class="prop-camada-previa" id="camada-previa" role="img"></div>
<p class="feedback danger" hidden id="camada-erro" role="alert"></p>
</div>
<div class="br-modal-footer justify-content-end">
<button class="br-button secondary small" id="camada-cancelar" type="button">Cancelar</button>
<button class="br-button primary small" id="camada-salvar" type="button">Salvar</button>
</div>
</div>`;
}

export function criarPropriedadesCamada({ medidas, resolver, rotuloNome = 'Nome', semNome = 'Informe o nome da camada.', maxNome = 80, antes, depois, aoEditar = () => {}, aoFechar = () => {} }) {
    const dlg = document.createElement('dialog');
    dlg.className = 'help-dialog propriedades-camada';
    dlg.id = 'camada-dialog';
    dlg.setAttribute('aria-labelledby', 'camada-titulo');
    dlg.innerHTML = marcacao(medidas, maxNome, rotuloNome);
    document.body.append(dlg);
    const $ = (n) => byId('camada-' + n);
    if (antes) { antes.hidden = false; $('resumo').after(antes); }
    if (depois) { depois.hidden = false; $('estilo').after(depois); }

    initSelects(dlg);

    let aberta = null;   // o que abrir() recebeu
    let atual = null;    // { nome, ...estilo }: só sai daqui ao salvar

    const temTraco = () => ['poligono', 'linha', 'misto'].includes(aberta.tipo), temPonto = () => ['ponto', 'misto'].includes(aberta.tipo);
    const tipoTraco = () => (aberta.tipo === 'linha' ? 'linha' : 'poligono');
    /** Número digitado, dentro dos limites; vazio ou inválido = o padrão */
    const medida = (campo, [min, max]) => { const v = campo.value.trim(); return v !== '' && Number(v) > 0 ? Math.min(max, Math.max(min, Number(v))) : ''; };

    function opcoes(select, tipo, valor) {
        select.replaceChildren(...PADROES[tipo].map(([v, r]) => new Option(r, v)));
        select.value = padraoValido(tipo, valor) ? valor : PADROES[tipo][0][0];
        refreshSelect(select);
        return select.value;
    }

    function mostrarBlocos() {
        const imagem = aberta.tipo === 'imagem', area = ['poligono', 'misto'].includes(aberta.tipo) && preenche(atual.padrao);
        $('padrao-bloco').hidden = !temTraco();
        $('ponto-bloco').hidden = $('tamanho-bloco').hidden = !temPonto();
        $('traco-bloco').hidden = $('previa').hidden = imagem;
        $('fill-bloco').hidden = !(imagem || area || temPonto());
        $('fill-campo').hidden = imagem;
        $('transp-campo').hidden = !(imagem || area);
        $('transp-rotulo').textContent = imagem ? 'Transparência (%)' : 'Transparência do preenchimento (%)';
    }

    function previa() {
        if (aberta.tipo === 'imagem') return;
        const formas = aberta.tipo === 'misto' ? ['poligono', 'linha', 'ponto'] : [aberta.tipo];
        const nome = document.createElement('span');
        nome.textContent = atual.nome || 'Sem nome';
        $('previa').innerHTML = formas.map(t => simboloSvg(resolver(atual, t), t, { largura: '48px', altura: '24px' })).join('');
        $('previa').append(nome);
    }

    function preencher(valores) {
        Object.assign(atual, valores);
        $('nome').value = atual.nome;
        if (temTraco()) atual.padrao = opcoes($('padrao'), tipoTraco(), atual.padrao);
        if (temPonto()) atual.ponto = opcoes($('ponto'), 'ponto', atual.ponto);
        const cor = atual.cor || aberta.padroes?.cor || '#000000';
        $('cor').value = cor;
        $('fill').value = atual.preenchimento || cor;
        $('transp').value = atual.transparencia = transpValida(atual.transparencia);
        $('largura').value = atual.largura || aberta.padroes?.largura || '';
        $('tamanho').value = atual.tamanho || aberta.padroes?.tamanho || '';
        mostrarBlocos();
        previa();
    }

    function editar(campo, valor) {
        if (!aberta) return;
        atual[campo] = valor;
        if (campo === 'cor' && !atual.preenchimento) $('fill').value = valor;   // sem cor própria, o preenchimento acompanha o traço
        if (campo === 'padrao') mostrarBlocos();
        previa();
        aoEditar(campo);
    }
    $('nome').addEventListener('input', () => editar('nome', $('nome').value));
    $('padrao').addEventListener('change', () => editar('padrao', $('padrao').value));
    $('ponto').addEventListener('change', () => editar('ponto', $('ponto').value));
    $('cor').addEventListener('input', () => editar('cor', $('cor').value));
    $('fill').addEventListener('input', () => editar('preenchimento', $('fill').value));
    $('transp').addEventListener('input', () => editar('transparencia', transpValida($('transp').value)));
    $('largura').addEventListener('input', () => editar('largura', medida($('largura'), medidas.largura)));
    $('tamanho').addEventListener('input', () => editar('tamanho', medida($('tamanho'), medidas.tamanho)));

    const coresAtivas = (sim) => { $('cor').disabled = $('fill').disabled = !sim; };
    const valores = () => ({ ...atual, nome: atual.nome.replace(/\s+/g, ' ').trim().slice(0, maxNome) });
    function salvar() {
        const v = valores(), erro = v.nome ? aberta.salvar(v) : semNome;
        if (erro) { definirFeedback($('erro'), erro); $('nome').focus(); return; }
        dlg.close();
    }
    $('salvar').addEventListener('click', salvar);
    ['cancelar', 'close'].forEach(n => $(n).addEventListener('click', () => dlg.close()));
    fecharPeloFundo(dlg);
    dlg.addEventListener('close', () => { aberta = atual = null; aoFechar(); });
    dlg.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input[type="text"]') && !e.target.closest('.br-select, .br-combobox')) { e.preventDefault(); salvar(); } });

    return {
        abrir({ nome, tipo, estilo, padroes, resumo = '', salvar: aoSalvar }) {
            aberta = { tipo, padroes, salvar: aoSalvar };
            atual = { nome, ...Object.fromEntries(ESTILO.map(k => [k, estilo[k] ?? ''])) };
            $('resumo').textContent = resumo;
            $('resumo').hidden = !resumo;
            $('erro').hidden = true;
            coresAtivas(true);
            preencher({});
            if (!dlg.open) dlg.showModal();
            $('nome').focus();
        },
        preencher, valores,
        coresAtivas
    };
}

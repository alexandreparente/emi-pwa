import { validateThemeCss } from '#nucleo/tema/theme-css.js';
import { idDoNome, lerTemaCss } from '#nucleo/tema/tema-vars.js';
import { initSelects, refreshSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { definirFeedback } from '#interface/componentes/govbr-ds-mod/mensagem/mensagem.js';
import { criar, fecharPeloFundo } from '#interface/componentes/dom.js';
import { faixaRolavel } from '#interface/componentes/faixa-abas.js';
import { htmlDialogo } from './editor-temas-marcacao.js';
import { TIPOS } from './editor-temas-campos.js';

/**
 * Editor de temas: uma janela com o nome, as abas de variáveis --rp-* (cada uma com descrição e um campo do tipo certo:
 * seletor de cor, de fonte, medida...) e uma prévia que reflete as escolhas na hora. O resultado é o mesmo CSS que o
 * teste de temas (theme-css.js) aceita e que o usuário também pode importar e exportar como arquivo .css.
 *
 * A prévia é a última aba, "Pré-visualização" (o CSS dela é refeito a cada alteração, então está sempre em dia).
 * Em tela pequena (abaixo de 992 px) a janela rola inteira (nome, "A partir do modelo", abas e variáveis) e as abas
 * ficam numa linha que rola de lado (componentes/faixa-abas.js).
 *
 * Não conhece o catálogo do usuário: quem o usa informa os ids em uso, os temas-base e como gravar (como o editor de modelos).
 *
 * @param {object} o
 * @param {object} o.modelo modelo de tema do aplicativo (`modeloDeTema` em nucleo/tema/tema-vars.js): grupos, campos e obrigatórias
 * @param {string} o.previa marcação da página de exemplo da prévia (cada aplicativo tem a sua)
 * @param {() => string[]} o.ids ids de tema já usados (oficiais e do usuário), para gerar um id livre a partir do nome
 * @param {() => {id:string, name:string}[]} o.bases temas que podem servir de ponto de partida
 * @param {(tema:{id:string, name:string, css:string}, idAtual:string|null) => Promise<object>} o.salvar grava o tema
 *        (atualiza `idAtual` ou cria um novo); se lançar erro, a mensagem aparece na janela
 * @returns {{ abrir: (item: {id:string, name:string, css:string}|null) => void }} `abrir(null)` cria; com um tema, edita
 */
export function initEditorTemas(o) {
    const { GRUPOS, TODAS, obrigatorias, valoresIniciais, gerarTemaCss } = o.modelo;
    const ID_PREVIA = 'previa-editor';
    const dlg = document.createElement('dialog');
    dlg.className = 'help-dialog settings-dialog tema-dialog'; dlg.id = 'tema-dialog'; dlg.setAttribute('aria-labelledby', 'tema-titulo-janela');
    dlg.innerHTML = htmlDialogo(o.previa);
    document.body.appendChild(dlg);
    const $ = (id) => dlg.querySelector('#' + id);

    const ABA_PREVIA = 'previa';   // última aba: a prévia, que acompanha as escolhas das outras abas
    const faixa = faixaRolavel($('tema-abas'));

    let atual = null;          // item do usuário em edição ({ id, name, css }) ou null (tema novo)
    let extras = '';           // regras do tema aberto que não são a de variáveis (preservadas ao salvar)
    const campos = new Map();  // variável → { ler(): string, gravar(string) }

    /** Linha do editor: descrição, nome da variável e campo. Variável opcional só entra no CSS depois que o usuário mexe nela */
    function linha(x) {
        const ctl = TIPOS[x.tipo](x);
        const row = criar('div', 'tema-linha'), txt = criar('div', 'tema-rot'), campo = criar('div', 'tema-campo');
        txt.append(criar('span', 'tema-desc', x.rot), criar('code', 'tema-var', x.v));
        campo.append(ctl.el);
        row.append(txt, campo);
        let vazio = !x.obrig, carregando = false;
        const tocou = () => { if (carregando) return; vazio = false; previa(); };
        row.addEventListener('input', tocou);
        row.addEventListener('change', tocou);
        campos.set(x.v, {
            ler: () => (vazio ? '' : ctl.ler()),
            gravar: (v) => {
                carregando = true;
                try { vazio = x.obrig ? false : !v; ctl.gravar(v || (x.padrao != null && x.tipo !== 'tamanho' ? String(x.padrao) : '')); } finally { carregando = false; }
            }
        });
        return row;
    }

    const valores = () => Object.fromEntries(TODAS.map(x => [x.v, campos.get(x.v).ler()]));
    function idLivre() {
        const base = idDoNome($('tema-nome').value), usados = new Set(o.ids());
        let id = base, i = 2;
        while (usados.has(id)) id = base + '-' + i++;
        return id;
    }
    const cssCom = (id) => gerarTemaCss(id, valores(), extras);

    function previa() {
        const css = gerarTemaCss(ID_PREVIA, valores(), atual ? extras.split(`data-theme="${atual.id}"`).join(`data-theme="${ID_PREVIA}"`) : '');
        $('tema-previa-css').textContent = validateThemeCss(css, obrigatorias).ok ? css : '';
    }

    function carregarValores(v) {
        TODAS.forEach(x => campos.get(x.v).gravar(v[x.v] || ''));
        previa();
    }

    /** Valores de um tema que já existe (oficial ou do usuário), lidos do estilo calculado de uma página dele */
    function valoresDoTema(id) {
        const tmp = criar('div', 'rpage'); tmp.dataset.theme = id; tmp.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none';
        document.body.append(tmp);
        const cs = getComputedStyle(tmp), v = {};
        TODAS.forEach(x => { v[x.v] = cs.getPropertyValue(x.v).trim(); });
        tmp.remove();
        return v;
    }

    function montarAbas() {
        const abas = $('tema-abas'), corpo = $('tema-linhas');
        abas.replaceChildren(); corpo.replaceChildren(); campos.clear();
        GRUPOS.forEach((g, i) => {
            const b = criar('button', 'settings-tab' + (i ? '' : ' is-active'), g.nome);
            b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(!i)); b.tabIndex = i ? -1 : 0; b.dataset.aba = g.id;
            b.addEventListener('click', () => mostrarAba(g.id));
            abas.append(b);
            const p = criar('div', 'tema-painel'); p.dataset.painel = g.id; p.hidden = !!i; p.setAttribute('role', 'tabpanel');
            g.vars.forEach(x => p.append(linha(x)));
            corpo.append(p);
        });
        const b = criar('button', 'settings-tab', 'Pré-visualização');
        b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', 'false'); b.tabIndex = -1; b.dataset.aba = ABA_PREVIA;
        b.addEventListener('click', () => mostrarAba(ABA_PREVIA));
        abas.append(b);
    }
    function mostrarAba(id) {
        dlg.querySelectorAll('#tema-abas .settings-tab').forEach(b => { const on = b.dataset.aba === id; b.classList.toggle('is-active', on); b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
        dlg.querySelectorAll('#tema-linhas .tema-painel').forEach(p => { p.hidden = p.dataset.painel !== id; });
        $('tema-linhas').hidden = id === ABA_PREVIA;
        $('tema-previa-painel').hidden = id !== ABA_PREVIA;
        if (dlg.open) faixa.revelar(dlg.querySelector(`#tema-abas [data-aba="${id}"]`));
    }

    function msg(t, erro) { definirFeedback($('tema-msg'), t, erro ? 'erro' : 'sucesso'); }

    function opcoesBase() {
        const s = $('tema-base');
        s.replaceChildren(new Option('Padrão do editor', ''));
        o.bases().forEach(t => s.append(new Option(t.name, t.id)));
        s.value = '';
    }

    async function salvar() {
        const nome = $('tema-nome').value.replace(/\s+/g, ' ').trim();
        if (!nome) { msg('Informe o nome do tema.', true); $('tema-nome').focus(); return; }
        const id = atual ? atual.id : idLivre(), css = cssCom(id), t = validateThemeCss(css, obrigatorias);
        if (!t.ok) { msg('O CSS gerado não passou no teste:\n- ' + t.problems.join('\n- '), true); return; }
        try {
            await o.salvar({ id, name: nome, css }, atual ? atual.id : null);
            dlg.close();
        } catch (err) { msg('Não foi possível salvar: ' + err.message, true); }
    }

    // ligações da janela (feitas uma vez)
    $('tema-fechar').addEventListener('click', () => dlg.close());
    $('tema-cancelar').addEventListener('click', () => dlg.close());
    $('tema-salvar').addEventListener('click', salvar);
    $('tema-base').addEventListener('change', () => { const id = $('tema-base').value; if (id) { carregarValores(valoresDoTema(id)); msg(''); } else carregarValores(valoresIniciais()); });
    $('tema-nome').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); salvar(); } });
    fecharPeloFundo(dlg);
    $('tema-abas').addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        const ids = [...GRUPOS.map(g => g.id), ABA_PREVIA], i = ids.indexOf(dlg.querySelector('#tema-abas .is-active').dataset.aba), j = (i + (e.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length;
        mostrarAba(ids[j]); dlg.querySelector(`#tema-abas [data-aba="${ids[j]}"]`).focus();
    });

    return {
        abrir(item) {
            atual = item || null; extras = '';
            montarAbas(); opcoesBase(); msg('');
            initSelects(dlg);                                   // campos novos (as linhas são refeitas a cada abertura)
            if ($('tema-base').dataset.dsReady) refreshSelect($('tema-base'));
            $('tema-titulo-janela').textContent = item ? 'Editar tema' : 'Criar tema';
            $('tema-nome').value = item ? item.name : '';
            $('tema-base-campo').hidden = !!item;
            if (item) { const l = lerTemaCss(item.css, item.id); extras = l.extras; carregarValores(l.valores); }
            else carregarValores(valoresIniciais());
            if (!dlg.open) dlg.showModal();
            mostrarAba(GRUPOS[0].id);   // com a janela aberta, para a faixa das abas ter tamanho
            dlg.querySelector('.br-modal-body').scrollTop = 0;
            $('tema-nome').focus();
        }
    };
}

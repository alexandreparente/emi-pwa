import { refreshSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { showToast } from '#interface/componentes/govbr-ds-mod/toast/toast.js';
import { validateThemeCss } from '#nucleo/tema/theme-css.js';

/**
 * Temas oficiais, iguais para os dois apps. O que muda de um app para o outro entra por parâmetro:
 * as variáveis que um tema precisa definir (`obrigatorias`, vindas do `campos-tema.js` do app) e o CSS dos
 * temas oficiais, que fica em itens/temas/ do app (cada app tem o seu conjunto de variáveis --rp-*).
 *
 * Para acrescentar um tema oficial: coloque o CSS em itens/temas/ (regras sob `.rpage[data-theme="id"]`) e
 * uma linha em temas.json. O combobox e o <link> do CSS são criados aqui; o app.html não precisa ser editado.
 *
 *   { "padrao": "id do tema inicial", "temas": [{ "id": "...", "nome": "...", "arquivo": "x.css" }] }
 *
 * Os temas do usuário (Configurações) entram depois, marcados com *.
 *
 *   criarTemasOficiais({
 *     select: 'id do <select> de temas',
 *     obrigatorias: MODELO.obrigatorias,
 *     doUsuario: () => userCatalog().themes,      // [{ id, name, css }]
 *     inicial: (padrao) => id,                    // tema que já vem selecionado (padrão: o do temas.json)
 *     arranjar: (itens, chave) => itens,          // ordem e ocultos de Configurações (porta padroes: arranjar('themes', ...))
 *   })
 */
const DIR = 'itens/temas/';

/** Aceita só nomes simples de arquivo .css (sem caminhos), para a lista não apontar para fora da pasta */
const isCssName = (v) => typeof v === 'string' && /^[\w.-]+\.css$/i.test(v) && !v.includes('..');

export function criarTemasOficiais({ select, obrigatorias, doUsuario, inicial = (padrao) => padrao, arranjar = (itens) => itens }) {
    const sel = () => document.getElementById(select);
    const tem = (el, id) => [...el.options].some(o => o.value === id);
    const oficiais = [], opcoesOficiais = [];
    let padrao = '', primeiraVez = true;

    const api = {
        /** Temas que vêm com o aplicativo: { id, name } */
        oficiais: () => oficiais.slice(),
        /** Id do tema padrão do aplicativo (o "padrao" do temas.json) */
        padrao: () => padrao,

        /** CSS de um tema oficial (para exportar ou para servir de base no editor) */
        async css(id) {
            const t = oficiais.find(x => x.id === id);
            if (!t) throw new Error('tema oficial não encontrado');
            const r = await fetch(DIR + t.arquivo);
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.text();
        },

        /** Lê o temas.json, cria os <link> dos CSS e as opções do combobox e escolhe o tema inicial */
        async carregar() {
            const el = sel();
            if (!el) return;
            let cfg;
            try {
                const r = await fetch(DIR + 'temas.json');
                if (!r.ok) throw new Error('HTTP ' + r.status);
                cfg = await r.json();
            } catch (err) {
                showToast('Não foi possível carregar a lista de temas (' + err.message + '). Só os temas de Configurações estarão disponíveis.', 6000, 'erro');
                return;
            }
            const carregando = [];
            (Array.isArray(cfg && cfg.temas) ? cfg.temas : []).forEach(t => {
                if (!t || typeof t.id !== 'string' || !/^[\w-]+$/.test(t.id) || t.id === 'custom' || !isCssName(t.arquivo)) return;
                if (tem(el, t.id)) return;
                if (!document.querySelector('link[href$="' + DIR + t.arquivo + '"]')) {
                    const link = document.createElement('link');
                    link.rel = 'stylesheet';
                    link.href = DIR + t.arquivo;
                    // o desenho do relatório e a leitura das cores dos temas esperam os CSS carregarem
                    carregando.push(new Promise(ok => { link.onload = ok; link.onerror = ok; }));
                    document.head.appendChild(link);
                }
                const opt = document.createElement('option');
                opt.value = t.id;
                opt.textContent = String(t.nome || t.id);
                el.appendChild(opt);
                opcoesOficiais.push(opt);
                oficiais.push({ id: t.id, name: opt.textContent, arquivo: t.arquivo });
            });
            await Promise.all(carregando);
            if (cfg.padrao && tem(el, cfg.padrao)) padrao = cfg.padrao;
            const ini = inicial(padrao);
            if (tem(el, ini)) el.value = ini;
            refreshSelect(el);
        },

        /**
         * Acrescenta ao combobox os temas do usuário (marcados com *) e injeta o CSS de cada um em um
         * <style data-user-theme>. O CSS é testado de novo (validateThemeCss): tema inválido ou com o id de um
         * tema oficial é ignorado, com aviso. As opções ficam na ordem de Configurações, sem os temas ocultos lá.
         * @returns {boolean} true se o tema selecionado deixou de existir (voltou ao inicial)
         */
        sincronizarUsuario() {
            const el = sel();
            if (!el) return false;
            const anterior = el.value, abrindo = primeiraVez;
            primeiraVez = false;
            el.querySelectorAll('option[data-user]').forEach(o => o.remove());
            document.querySelectorAll('style[data-user-theme]').forEach(s => s.remove());
            opcoesOficiais.forEach(o => { if (!o.parentNode) el.appendChild(o); });
            const doUsuarioOk = [];
            doUsuario().forEach(t => {
                const teste = validateThemeCss(t.css, obrigatorias);
                if (!teste.ok || teste.id !== t.id) { showToast('Tema "' + t.name + '" ignorado: o CSS salvo não passou no teste.', 6000, 'aviso'); return; }
                if (tem(el, t.id)) { showToast('Tema "' + t.name + '" ignorado: já existe um tema com o identificador "' + t.id + '".', 6000, 'aviso'); return; }
                const style = document.createElement('style');
                style.dataset.userTheme = t.id;
                style.textContent = t.css;
                document.head.appendChild(style);
                const opt = document.createElement('option');
                opt.value = t.id;
                opt.textContent = t.name + ' *';
                opt.dataset.user = 'true';
                el.appendChild(opt);
                doUsuarioOk.push(opt);
            });
            const fixas = [...el.options].filter(o => !opcoesOficiais.includes(o) && !doUsuarioOk.includes(o));
            const ordem = arranjar([...opcoesOficiais, ...doUsuarioOk], o => o.value);
            [...el.options].forEach(o => o.remove());
            [...fixas, ...ordem].forEach(o => el.appendChild(o));
            if (!el.options.length && opcoesOficiais.length) el.appendChild(opcoesOficiais[0]);
            const mantem = tem(el, anterior);
            el.value = mantem ? anterior : inicial(padrao);
            // ao abrir, o tema marcado com a estrela pode ser um do usuário, que só agora entrou na lista
            if (abrindo && tem(el, inicial(padrao))) el.value = inicial(padrao);
            refreshSelect(el);
            return !mantem;
        },
    };
    return api;
}

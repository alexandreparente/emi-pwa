import { limitesDeItem } from '../../nucleo/util/portas.js';
import { svgToDataUrl, svgProblem } from '../../nucleo/util/svg.js';
import { $, editingId, editingItem, finish, message, persist, readChosen } from './base.js';

/**
 * Formulário de uma aba de imagens SVG que entram numa galeria (logotipos, setas de norte): escolher o arquivo, ver a miniatura,
 * dar um nome, adicionar ou atualizar. Os campos são os do bloco `{ svg: { p } }` da descrição das abas (editores/configuracoes/montar.js).
 *
 *   const f = criarFormularioSvg({ kind: 'logos', p: 'logo', textos: { carregado: 'Logotipo carregado',
 *       adicionado: (nome) => 'Logotipo "' + nome + '" adicionado. …', atualizado: (nome) => 'Logotipo "' + nome + '" atualizado.' } });
 *   f.fill(item); f.clear(); f.iniciar();   // fill e clear vão para o registro de formulários (base.js)
 *
 * O item gravado é { name, svg }; o limite de tamanho é `svgBytes` (porta itensUsuario).
 */
export function criarFormularioSvg({ kind, p, textos }) {
    const id = (s) => `settings-${p}-${s}`;
    let pendente = null;   // SVG carregado, ainda não gravado: { name, text }

    function mostrar() {
        const img = $(id('preview'));
        $(id('preview-empty')).hidden = !!pendente;
        img.hidden = !pendente;
        if (pendente) img.src = svgToDataUrl(pendente.text); else img.removeAttribute('src');
        $(id('file-name')).textContent = pendente ? pendente.name : ' ';
        $(id('add')).disabled = !pendente;
    }

    async function escolher(input) {
        const chosen = await readChosen(input);
        if (!chosen) return;
        const problema = svgProblem(chosen.text, limitesDeItem().svgBytes);
        if (problema) {
            pendente = null;
            message(id('msg'), 'Não foi possível usar o arquivo: ' + problema, true);
        } else {
            pendente = chosen;
            message(id('msg'), textos.carregado + '. Clique em ' + (editingId[kind] ? 'Atualizar para gravar a alteração.' : 'Adicionar para incluir na lista.'));
        }
        mostrar();
    }

    function clear() { pendente = null; $(id('name')).value = ''; mostrar(); }

    /** Abre um item do usuário no formulário: o SVG dele fica como o arquivo carregado */
    function fill(item) { pendente = { name: item.name + '.svg', text: item.svg }; $(id('name')).value = item.name; mostrar(); }

    async function adicionar() {
        if (!pendente) return;
        const name = $(id('name')).value.trim() || pendente.name.replace(/\.svg$/i, '');
        const current = editingItem(kind);
        try {
            await persist(kind, current, { name, svg: pendente.text });
            if (current) { finish(kind, current); message(id('msg'), textos.atualizado(name)); }
            else { clear(); message(id('msg'), textos.adicionado(name)); }
        } catch (err) { message(id('msg'), 'Não foi possível ' + (current ? 'atualizar' : 'adicionar') + ': ' + err.message, true); }
    }

    function iniciar() {
        $(id('file')).addEventListener('change', (e) => escolher(e.target));
        $(id('add')).addEventListener('click', adicionar);
    }

    return { fill, clear, iniciar };
}

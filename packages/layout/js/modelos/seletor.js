import { resolveModelo, validateModelo } from '../nucleo/layout/model.js';
import { computeDocumento } from '../nucleo/layout/compute.js';
import { buildPages } from '../nucleo/render/page-dom.js';
import { parseKml } from '#nucleo/vector/readers.js';
import { KML_AMOSTRA } from '../ui/amostra.js';
import { userCatalog, addItem, updateItem } from '../persistencia/itens-usuario.js';
import { arranjar } from '../persistencia/padroes.js';
import { refreshSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { getJson } from '../catalogos/json.js';
import { byId as $ } from '#interface/componentes/dom.js';
import { esc } from '../nucleo/util/texto.js';
import { state } from '../nucleo/aplicativo-estado.js';

/**
 * Seletor de modelos de layout (os do aplicativo e, no fim, os do usuário, marcados com *) e o que o editor de modelos precisa do estado:
 * modelo em branco, base de partida, importação, gravação e a prévia das páginas.
 * @param {object} o { agendar, imagens, notas } — `imagens` e `notas` são funções que devolvem os cards (criados depois deste módulo)
 */
export function initModelos({ agendar, imagens, notas }) {
    const atualizarMapas = () => { const i = imagens(); if (i) i.atualizarMapas(); };

    /** Modelo novo: página A4 em branco, com os textos, campos, legenda e tabela do modelo em uso */
    function modeloEmBranco() {
        const { blocos, pagina, id, nome, ...dados } = structuredClone(state.modelo);
        return { ...dados, versao: 2, id: 'novo-modelo', nome: '', pagina: { tamanho: 'A4', orientacao: 'retrato', margens: { s: 10, i: 10, e: 10, d: 10 }, grade: { dx: 2, dy: 2, visivel: true, snap: true } }, blocos: [] };
    }

    /** Resolve o `extends` de um modelo: aponta para a base (abstrata) ou para um modelo do aplicativo */
    const resolver = (raw) => resolveModelo(raw, async (id) => {
        const o = state.modelosOficiais.find(x => x.id === id); if (o) return o;
        if (id === 'base') return getJson('itens/modelos/')('_modelo.json');
        throw new Error('modelo base inexistente: ' + id);
    });

    /** Importa um arquivo JSON de modelo (pode usar `extends`) */
    async function importar(texto) {
        let raw; try { raw = JSON.parse(texto); } catch { throw new Error('o arquivo não é um JSON válido'); }
        const m = await resolver(raw);
        const nome = String(m.nome || '').trim();
        if (!nome) throw new Error('o arquivo não tem o campo "nome" (nome do modelo)');
        const prob = validateModelo(m); if (prob.length) throw new Error(prob.slice(0, 3).join('; '));
        return addItem('modelos', { name: nome, modelo: m });
    }

    /** Modelo de partida do editor: '' = página em branco */
    async function base(id) {
        if (!id) return modeloEmBranco();
        const m = state.modelos.find(x => x.id === id); if (!m) throw new Error('modelo não encontrado');
        return structuredClone(m.extends ? await resolver(m) : m);
    }

    /** O nome vem do editor; salvar insere (ou atualiza) o modelo na lista */
    async function salvar(modelo, id) {
        const name = (modelo.nome || '').trim();
        if (!name) throw new Error('Informe o nome do modelo.');
        if (id) return updateItem('modelos', id, { name, modelo });
        return addItem('modelos', { name, modelo });
    }

    /** Opções do seletor, agrupadas por categoria (na ordem em que aparecem); sem categoria vão sem grupo */
    function opcoes(lista) {
        const opt = (m) => `<option value="${esc(m.id)}">${esc(m.nome)}</option>`;
        const grupos = new Map();
        lista.forEach(m => { const c = m.categoria || ''; if (!grupos.has(c)) grupos.set(c, []); grupos.get(c).push(m); });
        return [...grupos].map(([c, ms]) => (c ? `<optgroup label="${esc(c)}">${ms.map(opt).join('')}</optgroup>` : ms.map(opt).join(''))).join('');
    }

    /** Descrição do modelo escolhido sob o seletor */
    function mostrarInfo() {
        const m = state.modelo, el = $('modelo-info');
        el.textContent = m ? (m.descricao || '') : '';
    }

    function montar() {
        const doUsuario = userCatalog().modelos.map(i => ({ chave: i.id, m: { ...i.modelo, nome: i.name + ' *', categoria: 'Meus modelos' } }));
        state.modelos = [...state.modelosOficiais, ...doUsuario.map(e => e.m)];
        const sel = $('modelo');
        // no seletor, a ordem de Configurações e sem os ocultos; state.modelos guarda todos (definições salvas ainda abrem)
        sel.innerHTML = opcoes(arranjar('modelos', [...state.modelosOficiais.map(m => ({ chave: m.id, m })), ...doUsuario], e => e.chave).map(e => e.m));
        if (state.modelo) {
            const atual = state.modelos.find(m => m.id === state.modeloId);
            if (atual) { state.modelo = atual; sel.value = state.modeloId; } else if (state.modelos[0]) { state.modeloId = state.modelos[0].id; state.modelo = state.modelos[0]; sel.value = state.modeloId; }
            agendar(); atualizarMapas();
        }
        refreshSelect(sel); mostrarInfo();
    }

    /** Páginas do layout para o modelo em edição: dados carregados ou, se não houver, uma área de exemplo */
    function previa(mod) {
        let camadas = state.arquivos;
        if (!camadas.length || !computeDocumento({ camadas, modelo: mod, escalas: state.escalas })) {
            camadas = [{ id: 'amostra', file: 'Exemplo.kml', features: parseKml(KML_AMOSTRA, 'Exemplo'), nome: 'Área desmatada', modeloId: '', padrao: 'poligono', ponto: 'circulo', cor: '#e01b1b', tabelaVertices: true }];
        }
        const doc = computeDocumento({ camadas, modelo: mod, escala: state.escala, escalas: state.escalas, medicao: state.medidas.medicao });
        return buildPages({ modelo: mod, doc, st: { ...state, arquivos: camadas, localizacoes: {} }, tema: state.tema });
    }

    function aplicar(id) {
        state.modeloId = id;
        state.modelo = state.modelos.find(m => m.id === id) || state.modelos[0];
        state.localizacoes = {};
        $('titulo').placeholder = (state.modelo && state.modelo.textos.titulo) || '';
        atualizarMapas();
        const n = notas(); if (n) n.atualizar();
        mostrarInfo();
        agendar();
    }

    /** Opções para o editor de modelos (initEditor) */
    const opcoesEditor = () => ({
        paginas: previa,
        bases: () => state.modelos.map(m => ({ id: m.id, nome: m.nome })),
        base, resolver, salvar
    });

    return { montar, aplicar, opcoes, modeloEmBranco, importar, opcoesEditor };
}

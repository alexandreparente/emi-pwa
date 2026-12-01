import { criarBloco, margensDe, gradeDe, pageDims, areaUtil, validateModelo, mapasEmOrdem, MAX_BLOCOS, MAX_PAGINAS, MAX_MAPAS } from '../../nucleo/layout/model.js';
import { TIPOS, ehPaginaPropria } from '../../nucleo/blocos/tipos.js';
import { criarHistorico, alinharRetangulo } from './grade.js';

/**
 * Estado do editor: o modelo em edição, o bloco selecionado, a página em exibição e o histórico.
 * Toda alteração passa por aqui (adicionar, remover, mover na lista, mudar propriedades); a tela só escuta `aoMudar`.
 * A página é o "bloco" fixo do topo da lista (id PAGINA): não se remove nem se reordena.
 * A ordem dos mapas (props.ordem, de 1 a n) fica sempre completa: trocar a ordem de um mapa troca com o que a tinha,
 * e remover um mapa renumera os demais.
 */
export const PAGINA = '__pagina__';

export function criarEstado(modelo, aoMudar = () => {}) {
    let m = structuredClone(modelo), sel = PAGINA, vista = 'principal';
    const hist = criarHistorico(JSON.stringify(m));
    const emitir = (grupo, quieto) => { hist.registrar(JSON.stringify(m), grupo); if (!quieto) aoMudar(); };
    const bloco = (id) => m.blocos.find(b => b.id === id);
    const ehTabela = (id) => { const b = bloco(id); return !!b && ehPaginaPropria(b); };
    const paginaExiste = (id) => id === 'principal' || (m.paginas || []).some(p => p.id === id) || ehTabela(id);
    /** Id da página em que o bloco aparece: a da tabela, uma inserida ou a principal */
    const paginaDe = (b) => (ehPaginaPropria(b) ? b.id : (b.pagina && (m.paginas || []).some(p => p.id === b.pagina) ? b.pagina : 'principal'));
    /** Renumera os mapas de 1 a n, mantendo a ordem relativa */
    const renumerarMapas = () => mapasEmOrdem(m).forEach((b, i) => { b.props = { ...(b.props || {}), ordem: i + 1 }; });
    /** Põe o mapa `id` na ordem `k` (1 a n); o mapa que tinha `k` fica com a ordem antiga deste */
    function trocarOrdem(id, k) {
        const mapas = mapasEmOrdem(m), b = bloco(id), alvo = Math.min(Math.max(1, Math.round(k)), mapas.length);
        const antiga = b.props.ordem, outro = mapas.find(x => x.props.ordem === alvo && x !== b);
        if (outro) outro.props = { ...outro.props, ordem: antiga };
        b.props = { ...b.props, ordem: alvo };
    }
    const e = {
        get modelo() { return m; }, get selecionado() { return sel; }, get vista() { return vista; },
        bloco, hist,
        ehSelecionadoBloco: () => sel !== PAGINA && !!bloco(sel),
        /** Páginas do modelo, na ordem de saída: a principal, as inseridas e a da tabela (que só tem a tabela) */
        paginasVista() { return [{ id: 'principal', nome: 'Página 1', fixa: true }, ...(m.paginas || []).map(p => ({ id: p.id, nome: p.nome })),
            ...m.blocos.filter(ehPaginaPropria).map(b => ({ id: b.id, nome: (b.props && b.props.titulo) || TIPOS[b.tipo].nome, tabela: true }))]; },
        blocosDaVista() { return m.blocos.filter(b => paginaDe(b) === vista); },
        selecionar(id) { sel = id; if (id !== PAGINA) { const b = bloco(id); if (b) vista = paginaDe(b); } aoMudar(); },
        irParaVista(v) { vista = v; if (sel !== PAGINA) { const b = bloco(sel); if (b && paginaDe(b) !== v) sel = PAGINA; } aoMudar(); },
        /** Os blocos entram só na página selecionada; a página da tabela só recebe a tabela */
        podeAdicionar(tipo) { return m.blocos.length < MAX_BLOCOS && !(TIPOS[tipo].unico && m.blocos.some(b => b.tipo === tipo)) && !(tipo === 'mapa' && m.blocos.filter(b => b.tipo === 'mapa').length >= MAX_MAPAS) && (tipo === 'tabela' || !ehTabela(vista)); },
        adicionarPagina(nome) {
            if ((m.paginas || []).length >= MAX_PAGINAS - 1) return null;
            let n = 2; const ids = new Set((m.paginas || []).map(p => p.id));
            while (ids.has('pag-' + n)) n++;
            const pg = { id: 'pag-' + n, nome: (nome || '').replace(/\s+/g, ' ').trim().slice(0, 40) || `Página ${(m.paginas || []).length + 2}` };
            m.paginas = [...(m.paginas || []), pg]; vista = pg.id; sel = PAGINA;
            emitir(); return pg;
        },
        removerPagina(id) {
            if (!(m.paginas || []).some(p => p.id === id)) return;
            m.paginas = m.paginas.filter(p => p.id !== id); if (!m.paginas.length) delete m.paginas;
            m.blocos = m.blocos.filter(b => b.pagina !== id);
            renumerarMapas();
            if (vista === id) vista = 'principal';
            if (sel !== PAGINA && !bloco(sel)) sel = PAGINA;
            emitir();
        },
        adicionar(tipo, pos) {
            if (!e.podeAdicionar(tipo)) return null;
            const b = criarBloco(m.blocos, tipo, m.pagina, pos);
            Object.assign(b, alinharRetangulo(b, gradeDe(m.pagina), pageDims(m.pagina)));
            if (ehPaginaPropria(b)) vista = b.id; else if (vista !== 'principal') b.pagina = vista;
            m.blocos.push(b); sel = b.id;
            emitir(); return b;
        },
        remover(id) {
            const i = m.blocos.findIndex(b => b.id === id); if (i < 0) return;
            const b = m.blocos[i]; m.blocos.splice(i, 1);
            if (b.tipo === 'mapa') renumerarMapas();
            if (sel === id) sel = PAGINA;
            if (vista === id) vista = 'principal';
            emitir();
        },
        /** Move o bloco na lista (a ordem é a sobreposição): `para` é o novo índice */
        reordenar(id, para) {
            const i = m.blocos.findIndex(b => b.id === id); if (i < 0) return;
            const [b] = m.blocos.splice(i, 1); m.blocos.splice(Math.min(Math.max(0, para), m.blocos.length), 0, b); emitir();
        },
        /** Durante o arrastar: altera sem registrar no histórico (`confirmar` registra uma vez ao soltar) */
        nome(v, grupo) { m.nome = v; emitir(grupo, true); },
        geometriaSilenciosa(id, r) { const b = bloco(id); if (b) Object.assign(b, r); },
        confirmar() { emitir(); },
        geometria(id, r, grupo) { const b = bloco(id); if (!b) return; Object.assign(b, r); emitir(grupo); },
        propriedade(id, k, v, grupo) {
            const b = bloco(id); if (!b) return;
            if (b.tipo === 'mapa' && k === 'ordem') trocarOrdem(id, v); else b.props = { ...(b.props || {}), [k]: v };
            emitir(grupo);
        },
        pagina(patch, grupo) {
            const p = m.pagina;
            Object.keys(patch).forEach(k => { p[k] = (k === 'margens' || k === 'grade') ? { ...(k === 'margens' ? margensDe(p) : gradeDe(p)), ...patch[k] } : patch[k]; });
            const d = pageDims(p);
            m.blocos.forEach(b => { b.w = Math.min(b.w, d.w); b.h = Math.min(b.h, d.h); b.x = Math.max(0, Math.min(b.x, d.w - b.w)); b.y = Math.max(0, Math.min(b.y, d.h - b.h)); });
            emitir(grupo);
        },
        substituir(novo) { m = structuredClone(novo); sel = PAGINA; vista = 'principal'; emitir(); },
        desfazer() { const s = hist.desfazer(); if (s) { m = JSON.parse(s); if (sel !== PAGINA && !bloco(sel)) sel = PAGINA; if (!paginaExiste(vista)) vista = 'principal'; aoMudar(); } },
        refazer() { const s = hist.refazer(); if (s) { m = JSON.parse(s); if (sel !== PAGINA && !bloco(sel)) sel = PAGINA; if (!paginaExiste(vista)) vista = 'principal'; aoMudar(); } },
        problemas: () => validateModelo(m),
        modificado: (original) => JSON.stringify(m) !== JSON.stringify(original),
        area: () => areaUtil(m.pagina)
    };
    return e;
}

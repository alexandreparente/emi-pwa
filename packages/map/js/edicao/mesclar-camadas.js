import { propriedadesDe, sanearCampos } from '../nucleo/camadas-regras.js';
import { byId, fecharPeloFundo } from '#interface/componentes/dom.js';
import { refreshSelect, sincronizarSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { bus, camadaPorId, state } from '../nucleo/aplicativo-estado.js';
import { feicoesDaCamada } from './buffer-ferramenta.js';

/**
 * Mesclar camadas (botão do grupo Ferramentas): a camada selecionada na lista e outra do mesmo tipo (polígono, linha ou
 * ponto; a mista não entra), escolhida na janela, viram uma camada nova, "<selecionada> (mesclada com <outra>)" (bus
 * 'criar-camada-derivada'), com as feições das duas (as da selecionada primeiro; na camada em edição, as do desenho) e
 * a união das colunas criadas (a que falta numa feição fica vazia). As originais não mudam. As camadas de consulta
 * (FlatGeobuf) e de imagem não entram. O botão fica inativo sem outra camada do mesmo tipo.
 * Devolve: nada (o aviso de sucesso é o do 'criar-camada-derivada').
 */
const TIPOS = ['poligono', 'linha', 'ponto'];
const mesclavel = (c) => c && TIPOS.includes(c.tipo) && !c.consulta;

/** Camadas que se mesclam com c: as outras do mesmo tipo */
const parceiras = (c) => state.camadas.filter(x => x.id !== c.id && mesclavel(x) && x.tipo === c.tipo);

/** União das colunas criadas das duas, sem repetir o nome (vale o tipo da primeira) */
export function unirCampos(a = [], b = []) {
    const nomes = new Set(a.map(k => k.nome));
    return sanearCampos([...a, ...b.filter(k => !nomes.has(k.nome))]);
}

export function iniciarMesclarCamadas() {
    const botao = byId('ferr-mesclar-camadas'), dlg = byId('mesclar-dialog'), sel = byId('mesclar-camada');
    let origem = null;
    const escolhida = () => { const c = camadaPorId(state.selecionada); return mesclavel(c) && parceiras(c).length ? c : null; };
    const estado = () => { botao.disabled = !escolhida(); };
    ['selecionada', 'camadas', 'edicao'].forEach(ev => bus.on(ev, estado));
    estado();
    dlg.querySelectorAll('[data-fechar]').forEach(b => b.addEventListener('click', () => dlg.close()));
    fecharPeloFundo(dlg);
    botao.addEventListener('click', () => {
        origem = escolhida();
        if (!origem) return;
        byId('mesclar-origem').textContent = origem.nome;
        sel.replaceChildren(...parceiras(origem).map(c => new Option(c.nome, c.id)));
        sel.value = sel.options[0].value;
        refreshSelect(sel);
        sincronizarSelect(sel);
        dlg.showModal();
    });
    byId('mesclar-ok').addEventListener('click', () => {
        const outra = camadaPorId(sel.value);
        dlg.close();
        if (!origem || !outra) return;
        const copia = (f) => ({ type: 'Feature', geometry: JSON.parse(JSON.stringify(f.geometry)), properties: propriedadesDe(f) });
        const feicoes = [...feicoesDaCamada(origem), ...feicoesDaCamada(outra)].map(copia);
        bus.emit('criar-camada-derivada', { origem, sufixo: `mesclada com ${outra.nome}`, tipo: origem.tipo, campos: unirCampos(origem.campos, outra.campos), feicoes });
        origem = null;
    });
}

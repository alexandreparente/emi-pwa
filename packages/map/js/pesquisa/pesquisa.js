import { COR_TRILHA, colunasDe, estiloDe } from '../nucleo/camadas.js';
import { pesquisar } from '../nucleo/pesquisa.js';
import { byId, criar } from '../../componentes/dom.js';
import { marcaCamada } from '../ui/marca-camada.js';
import { bus, camadaPorId, camadaVetorial, state } from '../nucleo/estado.js';

/**
 * Barra de pesquisa no topo do mapa (entre o ☰ e a barra de zoom; na tela pequena, até a caixa de ferramentas): a lupa e o
 * nome da camada selecionada na lista, depois da marca dela (o quadrado da cor, ou o ícone da imagem, como na lista de
 * camadas: ui/marca-camada.js). Tocar na lupa (ou no nome) troca o nome pelo campo de pesquisa; a pesquisa vale só
 * na camada selecionada, em todas as colunas (nucleo/pesquisa.js: o texto contido, sem diferenciar maiúsculas nem acentos;
 * na camada em edição, como está no desenho), e os resultados aparecem numa lista abaixo da barra. Escolher um resultado
 * seleciona a feição (state.feicaoAtual, bus 'feicao-atual'), centra o mapa nela e liga o Identificar feição. Esc ou o ×
 * limpam e voltam a mostrar o nome. Sem camada vetorial selecionada, a lupa fica inativa ("Nenhuma camada selecionada";
 * com uma imagem ou a trilha, o nome dela).
 * Escuta: 'selecionada', 'camadas', 'edicao'. Recebe: o mapa Leaflet. Devolve: nada.
 */
const LIMITE = 50;

export function iniciarPesquisa(mapa) {
    const barra = byId('pesquisa'), lupa = byId('pesquisa-lupa'), nome = byId('pesquisa-nome');
    const campo = byId('pesquisa-campo'), limpar = byId('pesquisa-limpar'), lista = byId('pesquisa-resultados');
    let aberta = false, achadas = [], foco = -1, espera = 0;

    const camada = () => camadaVetorial(state.selecionada);
    const feicoesDe = (c) => (state.editando === c.id ? state.rascunho : c.feicoes);

    /** Nome da camada selecionada e lupa ativa só com camada vetorial */
    function mostrarNome() {
        const c = camada(), outra = !c && (state.selecionada === 'trilha' ? 'Trilha do GPS' : camadaPorId(state.selecionada)?.nome);
        const texto = c ? c.nome : outra || 'Nenhuma camada selecionada';
        const cor = c ? estiloDe(c).cor : state.selecionada === 'trilha' ? COR_TRILHA : null;
        if (c || outra) nome.replaceChildren(marcaCamada(cor), texto); else nome.textContent = texto;
        nome.title = c ? `Pesquisar em "${c.nome}"` : outra ? 'Só as camadas de polígonos, linhas ou pontos têm pesquisa' : 'Selecione uma camada na lista';
        nome.classList.toggle('pesquisa-vazia', !c);
        lupa.disabled = !c;
        lupa.title = c ? `Pesquisar em "${c.nome}" (todas as colunas)` : nome.title;
        barra.classList.toggle('pesquisa-inativa', !c);
    }

    function abrir() {
        if (!camada()) return;
        aberta = true;
        barra.classList.add('pesquisa-aberta');
        nome.hidden = true;
        campo.hidden = limpar.hidden = false;
        campo.placeholder = `Pesquisar em ${camada().nome}`;
        campo.focus();
        if (campo.value) procurar();
    }

    function fechar() {
        aberta = false;
        barra.classList.remove('pesquisa-aberta');
        campo.value = '';
        campo.hidden = limpar.hidden = true;
        nome.hidden = false;
        esconderLista();
        mostrarNome();
    }

    const esconderLista = () => { lista.hidden = true; lista.replaceChildren(); achadas = []; foco = -1; campo.setAttribute('aria-expanded', 'false'); };

    function procurar() {
        const c = camada();
        if (!c || !campo.value.trim()) { esconderLista(); return; }
        const feicoes = feicoesDe(c), cols = colunasDe(c);
        const r = pesquisar(feicoes, cols, campo.value, LIMITE);
        achadas = r.achadas.map(a => ({ ...a, f: feicoes[a.indice], c }));
        foco = -1;
        const itens = achadas.map((a, k) => {
            const b = criar('button', 'pesquisa-item');
            b.type = 'button';
            b.id = 'pesquisa-item-' + k;
            b.setAttribute('role', 'option');
            const titulo = a.f.properties.nome || `Feição ${a.indice + 1}`;
            b.append(criar('span', 'pesquisa-item-nome', titulo));
            const rotulo = cols.find(x => x.nome === a.coluna)?.rotulo || a.coluna;
            if (!(a.coluna === 'nome')) b.append(criar('span', 'pesquisa-item-valor', `${rotulo}: ${a.valor}`));
            b.addEventListener('mousedown', (e) => e.preventDefault());   // o campo não perde o foco
            b.addEventListener('click', () => escolher(a));
            return b;
        });
        const resumo = criar('p', 'pesquisa-resumo', !r.total ? 'Nada encontrado.' : r.total > achadas.length ? `${achadas.length} de ${r.total} (refine a pesquisa)` : `${r.total} ${r.total === 1 ? 'feição' : 'feições'}`);
        lista.replaceChildren(resumo, ...itens);
        lista.hidden = false;
        campo.setAttribute('aria-expanded', 'true');
    }

    /** Seleciona a feição, centra o mapa nela e liga o Identificar feição */
    function escolher(a) {
        const chave = state.editando === a.c.id ? a.f.id : a.indice;
        state.feicaoAtual = { camada: a.c.id, chave };
        bus.emit('feicao-atual', state.feicaoAtual);
        const b = L.geoJSON(a.f).getBounds();
        if (b.isValid()) {
            const z = Math.max(mapa.getZoom(), 16);
            if (a.f.geometry.type === 'Point') mapa.setView(b.getCenter(), z);
            else mapa.fitBounds(b, { padding: [48, 48], maxZoom: z });
        }
        const bIdentificar = byId('identificar-abrir');
        if (!bIdentificar.disabled && bIdentificar.getAttribute('aria-pressed') !== 'true') bIdentificar.click();
        esconderLista();
    }

    function marcarFoco(k) {
        const itens = lista.querySelectorAll('.pesquisa-item');
        if (!itens.length) return;
        foco = (k + itens.length) % itens.length;
        itens.forEach((el, i) => el.classList.toggle('foco', i === foco));
        itens[foco].scrollIntoView({ block: 'nearest' });
        campo.setAttribute('aria-activedescendant', itens[foco].id);
    }

    lupa.addEventListener('click', () => (aberta ? campo.focus() : abrir()));
    nome.addEventListener('click', abrir);
    limpar.addEventListener('click', fechar);
    campo.addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(procurar, 150); });
    campo.addEventListener('focus', () => { if (campo.value.trim() && lista.hidden) procurar(); });
    campo.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); marcarFoco(foco + 1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); marcarFoco(foco - 1); }
        else if (e.key === 'Enter') {
            e.preventDefault();
            clearTimeout(espera);
            if (lista.hidden) procurar();
            else if (achadas.length) escolher(achadas[Math.max(0, foco)]);
        }
    });
    // tocar fora da barra fecha a lista de resultados (o campo continua com o texto)
    document.addEventListener('pointerdown', (e) => { if (!barra.contains(e.target)) esconderLista(); }, true);

    const mudouCamada = () => { if (aberta && !camada()) fechar(); else if (aberta) { campo.placeholder = `Pesquisar em ${camada().nome}`; esconderLista(); } mostrarNome(); };
    bus.on('selecionada', () => { if (aberta) fechar(); mostrarNome(); });
    ['camadas', 'edicao'].forEach(ev => bus.on(ev, mudouCamada));
    mostrarNome();
}

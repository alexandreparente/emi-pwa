import { COR_TRILHA, colunasDe, estiloDe } from '../nucleo/camadas-regras.js';
import { pesquisar } from '../nucleo/pesquisa-regras.js';
import { criterioDe } from '../nucleo/filtro-regras.js';
import { pesquisarArquivo } from '../nucleo/flatgeobuf-ler.js';
import { carregarFlatgeobuf } from '../catalogos/flatgeobuf.js';
import { lerArquivo } from '../persistencia/arquivos.js';
import { byId } from '#interface/componentes/dom.js';
import { marcaCamada } from '../ui/marca-camada.js';
import { criarLista } from './pesquisa-resultados.js';
import { criarMotor } from './redes.js';
import { criarModoRota } from './rota-modo.js';
import { criarModoCoordenada } from './coordenada-modo.js';
import { bus, camadaPorId, camadaVetorial, state } from '../nucleo/aplicativo-estado.js';

/**
 * Barra de pesquisa no topo do mapa (entre o ☰ e a barra de zoom; na tela pequena, até a caixa de ferramentas), em quatro
 * estados (data-modo em #pesquisa):
 *  - inicio: [🔍▾] [nome da camada selecionada] (com a marca dela: ui/marca-camada.js). O seletor 🔍▾ abre o menu dos
 *    modos (Buscar na camada, o padrão; Lat, lon; Traçar rota). Tocar no nome entra em Buscar na camada.
 *  - busca: [🔍▾] [campo "Pesquisar em <camada>"] [↵] [×]. A pesquisa vale só na camada selecionada, em todas as colunas
 *    (nucleo/pesquisa-regras.js; na camada em edição, como está no desenho); os resultados aparecem ao digitar, na lista abaixo da
 *    barra (pesquisa/pesquisa-resultados.js). ↵ e Enter pesquisam (Enter, com a lista aberta, escolhe o resultado marcado ou o primeiro).
 *    Escolher um resultado seleciona a feição (state.feicaoAtual, bus 'feicao-atual'), centra o mapa nela e liga o
 *    Identificar feição. × limpa o texto; vazio, volta ao início, como Esc.
 *    Com o filtro da camada ligado (nucleo/filtro-regras.js), só as feições que passam nele.
 *    Na camada de consulta (FlatGeobuf), a pesquisa é sempre no arquivo inteiro, lido do começo ao fim (nucleo/flatgeobuf-ler.js):
 *    só com ↵ ou Enter (ao digitar, a lista diz isso), com "Pesquisando no arquivo…" enquanto lê; o resultado escolhido entra
 *    na camada (bus 'mostrar-feicao-consulta'), que o lê de novo ao mover o mapa até ele.
 *  - rota: [↱▾] Origem e Destino (pesquisa/rota-modo.js); × volta ao início. Trocar de Buscar para Traçar rota leva o texto
 *    digitado para o Destino, com a Origem em Meu local.
 *  - xy: [marca▾] [campo da coordenada] [↵] [×]. A lista mostra a coordenada identificada ao digitar; Enter ou ↵ vão a ela
 *    (pesquisa/coordenada-modo.js).
 * Sem camada vetorial selecionada, Buscar na camada fica inativo no menu (o nome diz "Nenhuma camada selecionada" ou o nome
 * da imagem ou da trilha); Lat, lon e Traçar rota valem sempre. O motor de rotas e as redes de ruas ficam em pesquisa/redes.js.
 * Esc volta ao início (no modo rota, com a lista de sugestões aberta, primeiro fecha a lista).
 * Escuta: 'selecionada', 'camadas', 'edicao'. Recebe: o mapa (mapa/mapa-ol.js), a posição do GPS (gps/posicao.js) e notify.
 * Devolve: nada.
 */
const LIMITE = 50;

export function iniciarPesquisa(mapa, posicao, notify) {
    const barra = byId('pesquisa'), bModo = byId('pesquisa-modo'), iconeModo = byId('pesquisa-modo-icone'), menu = byId('pesquisa-menu');
    const nome = byId('pesquisa-nome'), campo = byId('pesquisa-campo'), bIr = byId('pesquisa-ir'), limpar = byId('pesquisa-limpar');
    const inOrigem = byId('rota-origem'), linhaDestino = byId('rota-linha-destino'), bInverter = byId('rota-inverter');
    const itemBusca = byId('pesquisa-menu-busca'), itemXy = byId('pesquisa-menu-xy'), itemRota = byId('pesquisa-menu-rota');
    let modo = 'inicio', espera = 0;

    const lista = criarLista(byId('pesquisa-resultados'), (it) => (it.qual ? rota.escolher(it) : modo === 'xy' ? coordenada.escolher(it) : escolher(it)));
    const motor = criarMotor(mapa, notify);
    const rota = criarModoRota({ mapa, posicao, motor, lista });
    const coordenada = criarModoCoordenada({ mapa, lista });

    const camada = () => camadaVetorial(state.selecionada);
    const feicoesDe = (c) => (state.editando === c.id ? state.rascunho : c.feicoes);

    /** Nome da camada selecionada; Buscar na camada só com camada vetorial */
    function mostrarNome() {
        const c = camada(), outra = !c && (state.selecionada === 'trilha' ? 'Trilha do GPS' : camadaPorId(state.selecionada)?.nome);
        const texto = c ? c.nome : outra || 'Nenhuma camada selecionada';
        const cor = c ? estiloDe(c).cor : state.selecionada === 'trilha' ? COR_TRILHA : null;
        if (c || outra) nome.replaceChildren(marcaCamada(cor), texto); else nome.textContent = texto;
        nome.title = 'Pesquisar na camada';
        nome.classList.toggle('pesquisa-vazia', !c);
        itemBusca.disabled = !c;
        itemBusca.title = 'Pesquisar na camada';
        barra.classList.toggle('pesquisa-inativa', !c);
    }

    // --- modos
    function definirModo(novo, { destino = '' } = {}) {
        if (novo === 'busca' && !camada()) novo = 'inicio';
        const antes = modo;
        modo = novo;
        barra.dataset.modo = novo;
        clearTimeout(espera);   // a busca que esperava o fim da digitação esconderia a lista do modo novo
        fecharMenu();
        lista.esconder();
        if (antes === 'rota' && novo !== 'rota') rota.fechar();
        coordenada.limpar();
        if (antes !== novo) campo.value = '';
        const busca = novo === 'busca', emXy = novo === 'xy', emRota = novo === 'rota';
        nome.hidden = novo !== 'inicio';
        campo.hidden = bIr.hidden = !busca && !emXy;
        inOrigem.hidden = bInverter.hidden = linhaDestino.hidden = !emRota;
        limpar.hidden = novo === 'inicio';
        limpar.setAttribute('aria-label', emRota ? 'Fechar a rota' : 'Limpar a pesquisa');
        limpar.title = emRota ? 'Fechar a rota' : 'Limpar';
        iconeModo.className = 'icone ' + (emRota ? 'icone-virar' : emXy ? 'icone-location-dot' : 'icone-magnifying-glass');
        itemBusca.setAttribute('aria-checked', String(!emRota && !emXy));
        itemXy.setAttribute('aria-checked', String(emXy));
        itemRota.setAttribute('aria-checked', String(emRota));
        barra.classList.toggle('pesquisa-aberta', novo !== 'inicio');
        campo.setAttribute('aria-label', emXy ? 'Coordenada geográfica' : 'Texto a pesquisar');
        if (busca) {
            campo.placeholder = `Pesquisar em ${camada().nome}…`;
            bIr.disabled = !campo.value.trim();
            campo.focus();
            if (campo.value.trim()) procurar({ arquivo: false });
        } else if (emXy) {
            campo.placeholder = 'Ex.: -7,123456 -34,567890';
            bIr.disabled = !campo.value.trim();
            campo.focus();
        }
        if (emRota && antes !== 'rota') rota.abrir(destino);
        if (novo === 'inicio') mostrarNome();
    }

    function abrirMenu() {
        menu.hidden = false;
        bModo.setAttribute('aria-expanded', 'true');
        lista.esconder();
        const marcado = [itemXy, itemRota].find(b => b.getAttribute('aria-checked') === 'true');
        (marcado || (itemBusca.disabled ? itemXy : itemBusca)).focus();
    }
    function fecharMenu() {
        menu.hidden = true;
        bModo.setAttribute('aria-expanded', 'false');
    }
    bModo.addEventListener('click', () => (menu.hidden ? abrirMenu() : fecharMenu()));
    itemBusca.addEventListener('click', () => definirModo('busca'));
    itemXy.addEventListener('click', () => { if (modo === 'xy') { fecharMenu(); campo.focus(); } else definirModo('xy'); });
    itemRota.addEventListener('click', () => {
        const texto = modo === 'busca' ? campo.value.trim() : '';
        if (modo === 'rota') { fecharMenu(); return; }
        definirModo('rota', { destino: texto });
    });
    menu.addEventListener('keydown', (e) => {
        const itens = [itemBusca, itemXy, itemRota].filter(b => !b.disabled);
        const i = itens.indexOf(document.activeElement);
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); itens[(i + (e.key === 'ArrowDown' ? 1 : -1) + itens.length) % itens.length].focus(); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fecharMenu(); bModo.focus(); }
    });
    nome.addEventListener('click', () => definirModo('busca'));

    limpar.addEventListener('click', () => {
        if ((modo === 'busca' || modo === 'xy') && campo.value) { campo.value = ''; coordenada.limpar(); bIr.disabled = true; lista.esconder(); campo.focus(); return; }
        definirModo('inicio');
    });

    // --- Buscar na camada
    let vez = 0;
    /** Camada de consulta: pesquisa no arquivo inteiro (a última pedida vale) */
    async function procurarArquivo(c) {
        const minha = ++vez, texto = campo.value, cols = colunasDe(c);
        lista.mostrar(campo, [], 'Pesquisando no arquivo…');
        try {
            const [lib, blob] = await Promise.all([carregarFlatgeobuf(), lerArquivo(c.consulta.arquivo)]);
            if (!blob) throw new Error('o arquivo da camada não está mais guardado neste navegador');
            const r = await pesquisarArquivo(lib, blob.stream(), c.consulta, cols, texto, LIMITE, criterioDe(c));
            if (minha !== vez || camada() !== c || modo !== 'busca') return;
            const itens = r.achadas.map((a, i) => {
                const rotulo = cols.find(x => x.nome === a.coluna)?.rotulo || a.coluna;
                return { ...a, indice: i, f: a.feicao, c, nome: a.feicao.properties.nome || `Feição ${a.feicao.id + 1}`, detalhe: a.coluna === 'nome' ? '' : `${rotulo}: ${a.valor}` };
            });
            lista.mostrar(campo, itens, !r.total ? 'Nada encontrado.' : r.total > itens.length ? `${itens.length} de ${r.total} (refine a pesquisa)` : `${r.total} ${r.total === 1 ? 'feição' : 'feições'}`);
        } catch (e) { if (minha === vez) lista.mostrar(campo, [], 'Não foi possível pesquisar: ' + e.message); }
    }

    function procurar({ arquivo = true } = {}) {
        if (modo === 'xy') { coordenada.procurar(campo); return; }
        const c = camada();
        if (!c || !campo.value.trim()) { lista.esconder(); return; }
        if (c.consulta) {
            if (arquivo) procurarArquivo(c);
            else { vez++; lista.mostrar(campo, [], 'Toque em ↵ ou tecle Enter para pesquisar no arquivo inteiro.'); }
            return;
        }
        const feicoes = feicoesDe(c), cols = colunasDe(c);
        const r = pesquisar(feicoes, cols, campo.value, LIMITE, state.editando === c.id ? undefined : criterioDe(c));   // fora da edição, só as que passam no filtro (as que estão no mapa)
        const itens = r.achadas.map(a => {
            const rotulo = cols.find(x => x.nome === a.coluna)?.rotulo || a.coluna;
            return { ...a, f: feicoes[a.indice], c, nome: feicoes[a.indice].properties.nome || `Feição ${a.indice + 1}`, detalhe: a.coluna === 'nome' ? '' : `${rotulo}: ${a.valor}` };
        });
        lista.mostrar(campo, itens, !r.total ? 'Nada encontrado.' : r.total > itens.length ? `${itens.length} de ${r.total} (refine a pesquisa)` : `${r.total} ${r.total === 1 ? 'feição' : 'feições'}`);
    }

    /** Seleciona a feição, centra o mapa nela e liga o Identificar feição */
    function escolher(a) {
        if (a.c.consulta) bus.emit('mostrar-feicao-consulta', a.c.id, a.f);   // a camada de consulta põe a feição na lista dela e a escolhe
        else {
            const chave = state.editando === a.c.id ? a.f.id : a.indice;
            state.feicaoAtual = { camada: a.c.id, chave };
            bus.emit('feicao-atual', state.feicaoAtual);
        }
        const z = Math.max(mapa.zoom(), 16), g = a.f.geometry;
        if (g.type === 'Point') mapa.centrar([g.coordinates[1], g.coordinates[0]], z);
        else mapa.enquadrar(mapa.limitesDe([a.f]), { padding: 48, maxZoom: z });
        const bIdentificar = byId('identificar-abrir');
        if (!bIdentificar.disabled && bIdentificar.getAttribute('aria-pressed') !== 'true') bIdentificar.click();
        lista.esconder();
    }

    /** ↵ e Enter no modo Lat, lon: a leitura marcada na lista ou a primeira */
    function irACoordenada() {
        const it = lista.escolhido() || lista.itens()[0];
        if (it) coordenada.escolher(it);
    }

    bIr.addEventListener('click', () => { clearTimeout(espera); procurar(); if (modo === 'xy') irACoordenada(); campo.focus(); });
    campo.addEventListener('input', () => { coordenada.limpar(); bIr.disabled = !campo.value.trim(); clearTimeout(espera); espera = setTimeout(() => procurar({ arquivo: false }), 150); });
    campo.addEventListener('focus', () => { if (campo.value.trim() && !lista.visivel()) procurar({ arquivo: false }); });

    // --- teclado (os dois modos)
    barra.addEventListener('keydown', (e) => {
        if (e.target === campo) {
            if (e.key === 'ArrowDown') { e.preventDefault(); lista.mover(1); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); lista.mover(-1); }
            else if (e.key === 'Enter') {
                e.preventDefault();
                clearTimeout(espera);
                if (modo === 'xy') { if (!lista.escolhido()) procurar(); irACoordenada(); }   // relê o texto: a lista espera o fim da digitação
                else if (lista.visivel() && lista.itens().length) escolher(lista.escolhido() || lista.itens()[0]);
                else procurar();
            }
        } else rota.teclado(e, e.target);
        if (e.key === 'Escape' && !e.defaultPrevented && modo !== 'inicio') {
            e.preventDefault();
            if (modo === 'rota' && lista.visivel()) lista.esconder(); else definirModo('inicio');
        }
    });
    // tocar fora da barra fecha o menu e a lista (o texto fica)
    document.addEventListener('pointerdown', (e) => { if (!barra.contains(e.target)) { lista.esconder(); fecharMenu(); } }, true);

    const mudouCamada = () => {
        if (modo === 'busca' && !camada()) definirModo('inicio');
        else if (modo === 'busca') { campo.placeholder = `Pesquisar em ${camada().nome}…`; lista.esconder(); }
        mostrarNome();
    };
    bus.on('selecionada', () => { if (modo === 'busca') definirModo('inicio'); mostrarNome(); });
    ['camadas', 'edicao'].forEach(ev => bus.on(ev, mudouCamada));
    mostrarNome();
}

import { criarMensagem } from '#interface/componentes/govbr-ds-mod/mensagem/mensagem.js';
import { byId, criar } from '#interface/componentes/dom.js';
import { textoCoordenada } from '#nucleo/geo/textos.js';
import { CAMPOS_ROTA, feicaoDaRota, mensagemErro, mensagemSemRede, nomePerfil, perfisDasRedes, redesDaRota, sugestoesDeRota, textoDistancia, textoDuracao } from '../nucleo/rota-regras.js';
import { criarCamadaDestino } from './camada-destino.js';
import { itensDeCoordenada } from './coordenada-modo.js';
import { bus, definirFerramenta, state } from '../nucleo/aplicativo-estado.js';

/**
 * Modo Traçar rota da barra de pesquisa (pesquisa/pesquisa-barra.js liga e desliga): a barra cresce para duas linhas,
 *   [↱▾] [Origem ] [⇅] [×]
 *        [Destino] [↵]
 * e, abaixo, os perfis das redes de ruas (A pé, Carro...), o aviso do momento e o resultado (distância, tempo, Criar camada).
 *  - Origem começa em "Meu local" (a posição do GPS, lida na hora de calcular; sem leitura boa, liga o GPS e espera), e o
 *    foco vai ao Destino. Ao tocar num campo, a lista mostra as opções dele (nucleo/rota-regras.js: sugestoesDeRota): na Origem,
 *    Meu local, os endereços cadastrados (Configurações > Rotas) e Marcar no mapa; no Destino, os endereços e Marcar no
 *    mapa. Digitar filtra os endereços pelo nome; sem endereços, a lista oferece cadastrar.
 *  - Coordenada digitada na Origem ou no Destino, nos formatos do modo Lat, lon (pesquisa/coordenada-modo.js): aparece identificada no
 *    começo da lista e vale como ponto.
 *  - Marcar no mapa: o próximo toque no mapa vira o ponto (a ferramenta passa a 'pan', com Selecionar desligado, para as de desenho não pegarem o toque).
 *  - ↵ (e Enter no Destino) fica inativo até o Destino ter texto; sem um ponto escolhido, vale a coordenada identificada ou o primeiro endereço da lista.
 *    Calcula no motor (pesquisa/redes.js) nas redes que têm o perfil escolhido e cobrem a origem e o destino
 *    (nucleo/rota-regras.js: redesDaRota), uma por vez até uma dar certo; desenha a rota, as marcas A e B e o tracejado até a via
 *    mais próxima.
 *  - ⇅ troca Origem e Destino (e recalcula, se já havia rota); trocar o perfil recalcula.
 *  - Criar camada: a rota vai para a camada de linhas "Rotas" (bus 'criar-camada'); as próximas, para a camada escolhida no botão
 *    (pesquisa/camada-destino.js). Depois de gravar, o botão some e a rota, a distância e o tempo ficam;
 *    calcular de novo (↵ no Destino) o traz de volta.
 * Recebe: { mapa, posicao (gps/posicao.js), motor (pesquisa/redes.js), lista (pesquisa/pesquisa-resultados.js) }.
 * Devolve: { abrir(textoDestino), fechar(), escolher(item), teclado(evento, campo) → true se tratou }.
 */
const COR_ROTA = '#1351b4';
/** Erros do motor que dependem da rede: com eles, vale tentar a próxima rede que cobre os dois pontos */
const TENTA_OUTRA = new Set(['ORIGIN_NOT_ON_GRAPH', 'DESTINATION_NOT_ON_GRAPH', 'NO_ROUTE', 'ROUTE_OUTSIDE_COVERAGE', 'ROUTE_ACROSS_TILES']);
const ICONES = { local: 'location-crosshairs', coordenada: 'location-dot', endereco: 'location-dot', mapa: 'map-pin', cadastrar: 'gear' };

export function criarModoRota({ mapa, posicao, motor, lista }) {
    const inOrigem = byId('rota-origem'), inDestino = byId('rota-destino');
    const bIr = byId('rota-ir'), bInverter = byId('rota-inverter');
    const detalhe = byId('rota-detalhe'), perfisEl = byId('rota-perfis'), status = byId('rota-status');
    const resultado = byId('rota-resultado'), resumo = byId('rota-resumo');

    const desenho = mapa.camada({ nome: 'rota', z: 630 }).getSource();
    const ESTILOS = { fundo: mapa.estilo({ color: '#ffffff', weight: 8, opacity: 0.9, fillOpacity: null }), rota: mapa.estilo({ color: COR_ROTA, weight: 5, opacity: 0.95, fillOpacity: null }),
        ligacao: mapa.estilo({ color: COR_ROTA, weight: 2, dashArray: '4 6', fillOpacity: null }) };
    let marcas = [];
    /** Linha [[lon, lat], …] no desenho da rota */
    function linha(coordinates, estilo) { const f = mapa.ler({ type: 'LineString', coordinates }); f.setStyle(estilo); desenho.addFeature(f); }

    const novoLocal = () => ({ texto: 'Meu local', tipo: 'local', ponto: null });
    const vazio = () => ({ texto: '', tipo: null, ponto: null });
    let campos = { origem: novoLocal(), destino: vazio() };
    let aberto = false, perfil = null, rota = null, marcando = null, esperandoGps = false, calculo = 0;
    const entrada = (qual) => (qual === 'origem' ? inOrigem : inDestino);
    const qualDe = (el) => (el === inOrigem ? 'origem' : 'destino');

    // --- textos e botões
    // br-message do DS (azul; vermelho e anunciado na hora quando é erro), com o botão da ação, se houver, no texto
    function mostrarStatus(texto, { erro = false, acao = null } = {}) {
        const conteudo = [texto || ''];
        if (acao) {
            const b = criar('button', 'rota-botao', acao.rotulo);
            b.type = 'button';
            b.addEventListener('click', acao.fn);
            conteudo.push(' ', b);
        }
        const m = criarMensagem(conteudo, erro ? 'erro' : 'info');
        status.className = m.className + ' rota-status';
        status.setAttribute('role', m.getAttribute('role'));
        status.replaceChildren(...m.childNodes);
        status.hidden = !texto;
    }

    function atualizar() {
        inOrigem.value = campos.origem.texto;
        inDestino.value = campos.destino.texto;
        bIr.disabled = !campos.destino.texto.trim() && !campos.destino.ponto;
        resultado.hidden = !rota;
        desenhar();
    }

    function desenharPerfis() {
        const opcoes = perfisDasRedes(motor.redes().filter(r => !r.erro));
        if (!opcoes.some(o => o.perfil === perfil)) perfil = opcoes.length ? (opcoes.find(o => o.perfil === 'car') || opcoes[0]).perfil : null;
        perfisEl.replaceChildren(...opcoes.map(o => {
            const b = criar('button', 'rota-perfil' + (o.perfil === perfil ? ' ativa' : ''), o.nome);
            b.type = 'button';
            b.dataset.perfil = o.perfil;
            b.setAttribute('aria-pressed', String(o.perfil === perfil));
            b.addEventListener('click', () => {
                if (perfil === o.perfil) return;
                perfil = o.perfil;
                desenharPerfis();
                if (rota || (campos.destino.ponto && aberto)) calcular();
            });
            return b;
        }));
        perfisEl.hidden = !opcoes.length;
        if (!opcoes.length && aberto && !rota) semRede();
    }
    const semRede = () => mostrarStatus('Nenhuma rede de ruas neste navegador.', { erro: true, acao: { rotulo: 'Carregar em Configurações', fn: () => bus.emit('abrir-configuracoes', 'rotas') } });
    motor.aoMudar(() => { desenharPerfis(); if (aberto && motor.redes().length && /Nenhuma rede/.test(status.textContent)) mostrarStatus(''); });

    // --- mapa
    function desenhar() {
        desenho.clear();
        marcas.forEach(mapa.tirarMarca);
        marcas = [];
        if (!aberto) return;
        if (rota) {
            linha(rota.geometry.coordinates, ESTILOS.fundo);
            linha(rota.geometry.coordinates, ESTILOS.rota);
            [[rota.de, rota.originSnap], [rota.para, rota.destinationSnap]].forEach(([p, s]) => {
                if (p && s && s.distanceMeters > 1) linha([[p.lng, p.lat], [s.point.lng, s.point.lat]], ESTILOS.ligacao);
            });
        }
        const pontos = { origem: rota ? rota.de : campos.origem.ponto, destino: rota ? rota.para : campos.destino.ponto };
        [['origem', 'A'], ['destino', 'B']].forEach(([qual, letra]) => {
            const p = pontos[qual];
            if (p) marcas.push(mapa.marca([p.lng, p.lat], `<span>${letra}</span>`, 'rota-marca rota-marca-' + qual));
        });
    }

    function marcar(qual) {
        marcando = qual;
        mapa.elemento.classList.toggle('rota-marcando', !!qual);
        if (qual) {
            if (state.ferramenta !== 'pan') definirFerramenta('pan');
            lista.esconder();
            entrada(qual).blur();
            mostrarStatus(qual === 'origem' ? 'Toque no mapa para marcar a origem.' : 'Toque no mapa para marcar o destino.');
        }
    }
    bus.on('ferramenta', (nome) => { if (nome !== 'pan' && marcando) { marcar(null); mostrarStatus(''); } });
    mapa.ao('toque', ({ lonlat }) => {
        if (!aberto || !marcando) return;
        const qual = marcando, p = { lat: lonlat[1], lng: lonlat[0] };
        marcar(null);
        mostrarStatus('');
        definir(qual, { texto: 'Ponto no mapa: ' + textoCoordenada(p.lat, p.lng, state.preferencias.coordenadas, state.preferencias.casas[state.preferencias.coordenadas]), tipo: 'mapa', ponto: p });
    });

    // --- sugestões
    const enderecos = () => state.preferencias.enderecos || [];
    const opcoes = (qual, texto) => {
        const l = [...itensDeCoordenada(texto).map(c => ({ tipo: 'coordenada', rotulo: c.nome, detalhe: c.detalhe, ponto: { lat: c.lat, lng: c.lon } })), ...sugestoesDeRota(qual, texto, enderecos())];
        if (!enderecos().length) l.push({ tipo: 'cadastrar', rotulo: 'Cadastrar endereços', detalhe: 'Em Configurações > Rotas' });
        return l;
    };

    function sugerir(el) {
        const qual = qualDe(el), c = campos[qual];
        const itens = opcoes(qual, c.tipo ? '' : el.value).map(s => ({ ...s, nome: s.rotulo, icone: ICONES[s.tipo], qual }));   // campo já escolhido: a lista inteira
        lista.mostrar(el, itens);
    }

    /** Item da lista escolhido para a Origem ou o Destino */
    function escolher(it) {
        lista.esconder();
        if (it.tipo === 'cadastrar') { bus.emit('abrir-configuracoes', 'rotas'); return; }
        if (it.tipo === 'mapa') { marcar(it.qual); return; }
        definir(it.qual, it.tipo === 'local' ? novoLocal() : { texto: it.rotulo, tipo: it.tipo, ponto: it.ponto });
    }

    function definir(qual, valor) {
        campos[qual] = valor;
        rota = null;
        calculo++;
        atualizar();
        if (qual === 'origem' && !campos.destino.ponto) { inDestino.focus(); return; }
        if (campos.destino.ponto) calcular();
    }

    /** O primeiro item que se escolhe direto pelo texto: uma coordenada, um endereço (ou, na Origem, Meu local) */
    function primeira(el) {
        const qual = qualDe(el);
        return opcoes(qual, el.value).find(s => s.tipo === 'coordenada' || s.tipo === 'endereco' || (s.tipo === 'local' && /meu local/i.test(el.value))) || null;
    }

    function ir() {
        const it = lista.visivel() && lista.dono() === inDestino ? lista.escolhido() : null;
        if (it) { escolher(it); return; }
        if (!campos.destino.ponto && campos.destino.tipo !== 'local') {
            const s = primeira(inDestino);
            if (!s) { lista.esconder(); mostrarStatus('Destino não encontrado: digite uma coordenada, escolha um endereço cadastrado ou marque o ponto no mapa.', { erro: true }); return; }
            escolher({ ...s, nome: s.rotulo, qual: 'destino' });
            return;
        }
        lista.esconder();
        calcular();
    }
    bIr.addEventListener('click', ir);

    [inOrigem, inDestino].forEach(el => {
        el.addEventListener('focus', () => sugerir(el));
        el.addEventListener('click', () => { if (!lista.visivel()) sugerir(el); });
        el.addEventListener('input', () => {
            const qual = qualDe(el);
            campos[qual] = { texto: el.value, tipo: null, ponto: null };
            rota = null;
            calculo++;
            bIr.disabled = !campos.destino.texto.trim();
            resultado.hidden = true;
            desenhar();
            sugerir(el);
        });
    });

    function teclado(e, el) {
        if (el !== inOrigem && el !== inDestino) return false;
        if (e.key === 'ArrowDown') { e.preventDefault(); if (!lista.visivel()) sugerir(el); lista.mover(1); return true; }
        if (e.key === 'ArrowUp') { e.preventDefault(); lista.mover(-1); return true; }
        if (e.key === 'Enter') {
            e.preventDefault();
            if (el === inDestino) { ir(); return true; }
            const it = lista.visivel() ? (lista.escolhido() || null) : null;
            if (it) escolher(it);
            else if (!campos.origem.ponto && campos.origem.tipo !== 'local') { const s = primeira(inOrigem); if (s) escolher({ ...s, nome: s.rotulo, qual: 'origem' }); }
            else inDestino.focus();
            return true;
        }
        return false;
    }

    bInverter.addEventListener('click', () => {
        campos = { origem: campos.destino, destino: campos.origem };
        const tinha = !!rota;
        rota = null;
        calculo++;
        atualizar();
        if (tinha || ((campos.origem.ponto || campos.origem.tipo === 'local') && (campos.destino.ponto || campos.destino.tipo === 'local'))) calcular();
    });

    // --- cálculo
    function pontoDe(qual) {
        const c = campos[qual];
        if (c.tipo !== 'local') return c.ponto;
        return state.gps ? { lat: state.gps.lat, lng: state.gps.lon } : null;
    }

    async function calcular() {
        const n = ++calculo;
        rota = null;
        resultado.hidden = true;
        if (!motor.redes().some(r => !r.erro)) { semRede(); desenhar(); return; }
        const usaGps = campos.origem.tipo === 'local' || campos.destino.tipo === 'local';
        const de = pontoDe('origem'), para = pontoDe('destino');
        if (usaGps && (!de || !para)) {
            esperandoGps = true;
            posicao.ligar();
            mostrarStatus('Esperando a posição do GPS (precisão de até 15 m)…');
            desenhar();
            return;
        }
        if (!de || !para) { mostrarStatus(''); desenhar(); return; }
        esperandoGps = false;
        const candidatas = redesDaRota(motor.redes(), perfil, de, para);
        if (!candidatas.length) { mostrarStatus(mensagemSemRede(motor.redes(), perfil, de, para), { erro: true }); desenhar(); return; }
        mostrarStatus('Calculando a rota…');
        let falha = null;
        for (const rede of candidatas) {
            try {
                const r = await motor.rota({ rede: rede.id, perfil, de, para });
                if (n !== calculo) return;
                rota = { ...r, de, para, perfil };
                break;
            } catch (e) {
                if (n !== calculo) return;
                falha = falha || e;   // o aviso é o da primeira rede, a mais provável
                if (!TENTA_OUTRA.has(e.codigo)) { falha = e; break; }
            }
        }
        if (rota) {
            resumo.textContent = `${textoDistancia(rota.distanceMeters)} · ${textoDuracao(rota.durationSeconds)} (${nomePerfil(perfil).toLowerCase()})`;
            mostrarStatus('');
            destino.mostrar();
            enquadrar();
        } else mostrarStatus(mensagemErro(falha && falha.codigo, falha && falha.message), { erro: true });
        resultado.hidden = !rota;
        desenhar();
    }
    bus.on('gps', () => { if (aberto && esperandoGps && state.gps) calcular(); });

    function enquadrar() {
        const b = mapa.caixaDe([...rota.geometry.coordinates, [rota.de.lng, rota.de.lat], [rota.para.lng, rota.para.lat]]);
        // a barra de pesquisa e a caixa de ferramentas cobrem o mapa: a rota fica no espaço que sobra
        const m = mapa.elemento.getBoundingClientRect(), barra = byId('pesquisa').getBoundingClientRect(), caixa = byId('caixa-ferramentas').getBoundingClientRect();
        mapa.enquadrar(b, { padding: [Math.max(24, barra.bottom - m.top + 16), Math.max(24, m.right - caixa.left + 16), 72, 24], maxZoom: 17 });
    }

    const destino = criarCamadaDestino('rota-camada', 'Rotas', (para) => {
        if (rota) bus.emit('criar-camada', { para, nome: 'Rotas', tipo: 'linha', campos: CAMPOS_ROTA, feicao: feicaoDaRota(rota, rota.perfil) });
    });

    return {
        abrir(textoDestino = '') {
            aberto = true;
            campos = { origem: novoLocal(), destino: textoDestino ? { texto: textoDestino, tipo: null, ponto: null } : vazio() };
            rota = null;
            mostrarStatus('');
            detalhe.hidden = false;
            desenharPerfis();
            atualizar();
            inDestino.focus();
        },
        fechar() {
            aberto = false;
            calculo++;
            rota = null; esperandoGps = false;
            marcar(null);
            detalhe.hidden = true;
            desenhar();
        },
        escolher,
        teclado,
        campos: [inOrigem, inDestino],
    };
}

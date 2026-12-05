import { byId, criar } from '../../componentes/dom.js';
import { iconeEl } from '../../componentes/govbr-ds-mod/icone/icone.js';
import { formatNumberPt } from '../nucleo/geo/format.js';
import { textoCoordenada } from '../nucleo/geo/textos.js';
import { CAMPOS_ROTA, coberturaDe, dentro, feicaoDaRota, mensagemErro, nomePerfil, perfisDasRedes, textoDistancia, textoDuracao } from '../nucleo/rota.js';
import { apagarRede, guardarRede, lerRede, listarRedes } from '../persistencia/redes.js';
import { bus, definirFerramenta, state } from '../nucleo/estado.js';

/**
 * Rotas sem internet (protótipo): o botão Rota (#ferr-rota, na caixa de ferramentas) abre o painel #rota, sobre o mapa.
 *  - Rede de ruas: um ou mais arquivos .efrb (roadgraph-router, gerados de um recorte do OpenStreetMap; vendor/roadgraph-router/LEIAME.md),
 *    carregados uma vez e guardados no navegador (persistencia/redes.js). Cada rede mostra os perfis que tem (carro, a pé...).
 *    Com o painel aberto, a área de cada rede aparece tracejada no mapa.
 *  - Perfil: um dos perfis das redes carregadas; o cálculo vai à rede que o tem.
 *  - Origem: Minha posição (a última leitura boa do GPS; liga o GPS e espera, se preciso) ou Marcar no mapa; Destino: Marcar no
 *    mapa. Marcar troca a ferramenta para Pan (as de desenho não pegam o toque) e o próximo toque no mapa vira o ponto.
 *  - Com origem e destino, a rota é calculada no Web Worker (rota/trabalhador.js), lendo a rede guardada aos pedaços, sem rede:
 *    a linha no mapa, a distância e o tempo; os trechos tracejados ligam o ponto marcado à via mais próxima.
 *  - Criar camada: a rota vira uma camada de linha (nome, observação, distancia_m, tempo_min), que se exporta como as outras.
 * O worker é criado ao iniciar o aplicativo, e não só ao abrir o painel: assim o service worker guarda os arquivos do motor
 * em qualquer visita com internet, e a rota funciona depois sem ela, mesmo que o painel nunca tenha sido aberto.
 * Recebe: o mapa Leaflet, a posição do GPS (gps/posicao.js: ligar) e notify. Devolve: nada.
 */
const COR_ROTA = '#1351b4', COR_AREA = '#636363';

export function iniciarRota(mapa, posicao, notify) {
    const botao = byId('ferr-rota'), painel = byId('rota');
    const listaRedes = byId('rota-redes'), perfisEl = byId('rota-perfis'), status = byId('rota-status');
    const resultado = byId('rota-resultado'), resumo = byId('rota-resumo');
    const txtOrigem = byId('rota-origem-texto'), txtDestino = byId('rota-destino-texto');

    mapa.createPane('rota').style.zIndex = '630';
    const camadaRota = L.layerGroup().addTo(mapa), camadaArea = L.layerGroup();

    let redes = [];          // [{ id, nome, tamanho, perfis, perfil, cobertura }]
    let perfil = null, origem = null, destino = null, marcando = null, rota = null, esperandoGps = false, calculo = 0;

    // --- worker
    let trabalhador = null, seq = 0;
    const pendentes = new Map();
    try {
        trabalhador = new Worker(new URL('./trabalhador.js', import.meta.url), { type: 'module' });
        trabalhador.onmessage = ({ data }) => {
            const p = pendentes.get(data.id);
            if (!p) return;
            pendentes.delete(data.id);
            if (data.ok) p.ok(data); else p.erro(Object.assign(new Error(data.erro), { codigo: data.codigo }));
        };
        trabalhador.onerror = (e) => {
            e.preventDefault?.();
            pendentes.forEach(p => p.erro(new Error('o motor de rotas não carregou')));
            pendentes.clear();
            trabalhador = null;
            mostrarStatus('O motor de rotas não carregou. Abra o aplicativo uma vez com internet.', true);
        };
    } catch (e) {
        trabalhador = null;
    }
    const pedir = (msg) => new Promise((ok, erro) => {
        if (!trabalhador) { erro(new Error('motor de rotas indisponível')); return; }
        const id = ++seq;
        pendentes.set(id, { ok, erro });
        trabalhador.postMessage({ ...msg, id });
    });

    // --- painel
    function mostrarStatus(texto, erro = false) {
        status.textContent = texto || '';
        status.hidden = !texto;
        status.classList.toggle('rota-status-erro', !!erro);
    }

    function abrirPainel(aberto) {
        painel.hidden = !aberto;
        botao.classList.toggle('ativa', aberto);
        botao.setAttribute('aria-pressed', String(aberto));
        if (aberto) camadaArea.addTo(mapa); else { camadaArea.remove(); marcar(null); }
    }
    botao.addEventListener('click', () => abrirPainel(painel.hidden));
    byId('rota-fechar').addEventListener('click', () => abrirPainel(false));

    // --- redes de ruas
    const textoTamanho = (b) => b < 1048576 ? `${formatNumberPt(Math.max(1, Math.round(b / 1024)))} kB` : `${formatNumberPt(b / 1048576, 1)} MB`;

    function desenharRedes() {
        listaRedes.replaceChildren(...redes.map(r => {
            const li = criar('li', 'rota-rede');
            const info = criar('div', 'rota-rede-info');
            info.append(criar('span', 'rota-rede-nome', r.nome), criar('span', 'rota-rede-detalhe',
                r.erro ? 'não abriu: ' + r.erro : `${textoTamanho(r.tamanho)} · ${r.perfis.map(nomePerfil).join(', ')}`));
            const ver = criar('button', 'ferramenta');
            ver.type = 'button'; ver.title = 'Enquadrar a área da rede'; ver.setAttribute('aria-label', 'Enquadrar a área da rede ' + r.nome);
            ver.append(iconeEl('expand'));
            ver.disabled = !r.cobertura;
            ver.addEventListener('click', () => enquadrar(r));
            const lixo = criar('button', 'ferramenta');
            lixo.type = 'button'; lixo.title = 'Remover a rede deste navegador'; lixo.setAttribute('aria-label', 'Remover a rede ' + r.nome);
            lixo.append(iconeEl('trash-can'));
            lixo.addEventListener('click', () => remover(r));
            li.append(info, ver, lixo);
            return li;
        }));
        byId('rota-redes-vazio').hidden = redes.length > 0;
        camadaArea.clearLayers();
        redes.filter(r => r.cobertura).forEach(r => {
            const c = r.cobertura;
            L.rectangle([[c.minLat, c.minLng], [c.maxLat, c.maxLng]], { pane: 'rota', color: COR_AREA, weight: 1.5, dashArray: '6 6', fill: false, interactive: false }).addTo(camadaArea);
        });
        desenharPerfis();
    }

    function desenharPerfis() {
        const opcoes = perfisDasRedes(redes.filter(r => !r.erro));
        if (!opcoes.some(o => o.perfil === perfil)) perfil = opcoes.length ? (opcoes.find(o => o.perfil === 'car') || opcoes[0]).perfil : null;
        perfisEl.replaceChildren(...opcoes.map(o => {
            const b = criar('button', 'rota-perfil', o.nome);
            b.type = 'button';
            b.dataset.perfil = o.perfil;
            b.setAttribute('aria-pressed', String(o.perfil === perfil));
            b.classList.toggle('ativa', o.perfil === perfil);
            b.addEventListener('click', () => { perfil = o.perfil; desenharPerfis(); calcular(); });
            return b;
        }));
        byId('rota-perfis-linha').hidden = !opcoes.length;
        atualizarBotoes();
    }

    function enquadrar(r) {
        const c = r.cobertura;
        if (c) mapa.fitBounds([[c.minLat, c.minLng], [c.maxLat, c.maxLng]], { padding: [24, 24] });
    }

    async function abrirRede(entrada, arquivo) {
        const r = { ...entrada, perfis: [], cobertura: null, erro: '' };
        try {
            const resp = await pedir({ tipo: 'abrir', rede: r.id, arquivo });
            r.perfis = resp.perfis;
            r.cobertura = coberturaDe(resp.tiles);
        } catch (e) {
            r.erro = e.message;
        }
        return r;
    }

    async function carregar(arquivos) {
        for (const arquivo of arquivos) {
            if (!/\.efrb$/i.test(arquivo.name)) { notify(`"${arquivo.name}" não é uma rede de ruas (.efrb).`, 'erro'); continue; }
            mostrarStatus(`Abrindo "${arquivo.name}"…`);
            const entrada = await guardarRede(arquivo).catch((e) => { notify('Não foi possível guardar a rede: ' + e.message, 'erro'); return null; });
            if (!entrada) continue;
            const r = await abrirRede(entrada, arquivo);
            redes = [...redes.filter(x => x.id !== r.id), r];
            if (r.erro) notify(`A rede "${r.nome}" não abriu: ${r.erro}`, 'erro');
            else {
                notify(`Rede "${r.nome}" guardada neste navegador: ${r.perfis.map(nomePerfil).join(', ')}.`);
                if (!origem && !destino) enquadrar(r);
            }
        }
        mostrarStatus('');
        desenharRedes();
        calcular();
    }
    byId('rota-arquivo').addEventListener('change', (e) => {
        const arquivos = [...e.target.files];
        e.target.value = '';
        carregar(arquivos);
    });

    async function remover(r) {
        await apagarRede(r.id).catch(() => {});
        pedir({ tipo: 'fechar', rede: r.id }).catch(() => {});
        redes = redes.filter(x => x.id !== r.id);
        desenharRedes();
        if (!redes.length) limparRota();
        else calcular();
    }

    // --- origem e destino
    function marcar(qual) {
        marcando = qual;
        mapa.getContainer().classList.toggle('rota-marcando', !!qual);
        painel.classList.toggle('rota-marcando', !!qual);   // tela pequena: o painel encolhe enquanto se marca (app.css)
        byId('rota-origem-mapa').classList.toggle('ativa', qual === 'origem');
        byId('rota-destino-mapa').classList.toggle('ativa', qual === 'destino');
        byId('rota-origem-mapa').setAttribute('aria-pressed', String(qual === 'origem'));
        byId('rota-destino-mapa').setAttribute('aria-pressed', String(qual === 'destino'));
        if (qual) {
            if (state.ferramenta !== 'pan') definirFerramenta('pan');
            mostrarStatus(qual === 'origem' ? 'Toque no mapa para marcar a origem.' : 'Toque no mapa para marcar o destino.');
        }
    }
    byId('rota-origem-mapa').addEventListener('click', () => marcar(marcando === 'origem' ? null : 'origem'));
    byId('rota-destino-mapa').addEventListener('click', () => marcar(marcando === 'destino' ? null : 'destino'));
    // outra ferramenta escolhida na caixa: para de marcar
    bus.on('ferramenta', (nome) => { if (nome !== 'pan' && marcando) marcar(null); });

    mapa.on('click', (e) => {
        if (!marcando || painel.hidden) return;
        const p = { lat: e.latlng.lat, lng: e.latlng.lng };
        const qual = marcando;
        if (qual === 'origem') { origem = p; esperandoGps = false; } else destino = p;
        marcar(qual === 'origem' && !destino ? 'destino' : null);
        if (!marcando) mostrarStatus('');
        desenharPontos();
        calcular();
    });

    function usarGps() {
        if (state.gps) {
            origem = { lat: state.gps.lat, lng: state.gps.lon, gps: true };
            esperandoGps = false;
            if (marcando === 'origem') marcar(null);
            desenharPontos();
            if (!destino) marcar('destino');
            calcular();
            return;
        }
        esperandoGps = true;
        posicao.ligar();
        mostrarStatus('Esperando a posição do GPS (precisão de até 15 m)…');
    }
    byId('rota-origem-gps').addEventListener('click', usarGps);
    bus.on('gps', () => { if (esperandoGps && state.gps) usarGps(); });

    function descrever(p) {
        if (!p) return 'não marcado';
        return (p.gps ? 'Minha posição: ' : '') + textoCoordenada(p.lat, p.lng, state.preferencias.coordenadas);
    }

    function desenharPontos() {
        txtOrigem.textContent = descrever(origem);
        txtDestino.textContent = descrever(destino);
        camadaRota.clearLayers();
        if (rota) {
            const g = rota.geometry.coordinates.map(([x, y]) => [y, x]);
            L.polyline(g, { pane: 'rota', color: '#ffffff', weight: 8, opacity: 0.9, interactive: false }).addTo(camadaRota);
            L.polyline(g, { pane: 'rota', color: COR_ROTA, weight: 5, opacity: 0.95, interactive: false, className: 'rota-linha' }).addTo(camadaRota);
            [[origem, rota.originSnap], [destino, rota.destinationSnap]].forEach(([p, s]) => {
                if (p && s && s.distanceMeters > 1) L.polyline([[p.lat, p.lng], [s.point.lat, s.point.lng]], { pane: 'rota', color: COR_ROTA, weight: 2, dashArray: '4 6', interactive: false }).addTo(camadaRota);
            });
        }
        [[origem, 'origem', 'A'], [destino, 'destino', 'B']].forEach(([p, qual, letra]) => {
            if (!p) return;
            L.marker([p.lat, p.lng], { pane: 'rota', interactive: false, keyboard: false,
                icon: L.divIcon({ className: 'rota-marca rota-marca-' + qual, html: `<span>${letra}</span>`, iconSize: [26, 26], iconAnchor: [13, 13] }) }).addTo(camadaRota);
        });
        atualizarBotoes();
    }

    function atualizarBotoes() {
        const temRede = redes.some(r => !r.erro);
        byId('rota-origem-gps').disabled = !temRede;
        byId('rota-origem-mapa').disabled = !temRede;
        byId('rota-destino-mapa').disabled = !temRede;
        byId('rota-inverter').disabled = !origem || !destino;
        byId('rota-limpar').disabled = !origem && !destino;
        byId('rota-camada').disabled = !rota;
        resultado.hidden = !rota;
    }

    // --- cálculo
    async function calcular() {
        const n = ++calculo;
        rota = null;
        resumo.textContent = '';
        if (!origem || !destino || !perfil) { desenharPontos(); return; }
        const opcao = perfisDasRedes(redes.filter(r => !r.erro)).find(o => o.perfil === perfil);
        const rede = opcao && redes.find(r => r.id === opcao.rede);
        if (!rede) { desenharPontos(); return; }
        if (!dentro(rede.cobertura, origem) || !dentro(rede.cobertura, destino)) {
            desenharPontos();
            mostrarStatus(mensagemErro('ROUTE_OUTSIDE_COVERAGE'), true);
            return;
        }
        mostrarStatus('Calculando a rota…');
        try {
            const resp = await pedir({ tipo: 'rota', rede: rede.id, perfil, de: { lat: origem.lat, lng: origem.lng }, para: { lat: destino.lat, lng: destino.lng } });
            if (n !== calculo) return;
            rota = resp.rota;
            resumo.textContent = `${textoDistancia(rota.distanceMeters)} · ${textoDuracao(rota.durationSeconds)} (${nomePerfil(perfil).toLowerCase()})`;
            mostrarStatus('');
        } catch (e) {
            if (n !== calculo) return;
            mostrarStatus(mensagemErro(e.codigo, e.message), true);
        }
        desenharPontos();
    }

    function limparRota() {
        origem = destino = rota = null;
        esperandoGps = false;
        calculo++;
        marcar(null);
        mostrarStatus('');
        desenharPontos();
    }
    byId('rota-limpar').addEventListener('click', limparRota);
    byId('rota-inverter').addEventListener('click', () => {
        [origem, destino] = [destino, origem];
        calcular();
    });
    byId('rota-camada').addEventListener('click', () => {
        if (!rota) return;
        bus.emit('criar-camada', { nome: 'Rotas', tipo: 'linha', campos: CAMPOS_ROTA, feicao: feicaoDaRota(rota, perfil) });
    });
    bus.on('preferencias', () => { txtOrigem.textContent = descrever(origem); txtDestino.textContent = descrever(destino); });

    // --- redes guardadas: abrem ao iniciar, sem internet
    (async () => {
        const guardadas = await listarRedes().catch(() => []);
        for (const g of guardadas) {
            const arquivo = await lerRede(g.id).catch(() => null);
            if (!arquivo) continue;
            redes.push(await abrirRede(g, arquivo));
        }
        desenharRedes();
        desenharPontos();
        // o worker responde: os arquivos do motor já vieram (e o service worker os guardou)
        pedir({ tipo: 'pronto' }).catch(() => {});
    })();
}

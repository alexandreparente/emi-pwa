import { byId } from '#interface/componentes/dom.js';
import { desenharLista } from '#modulos/editores/configuracoes/item-lista.js';
import { mensagem } from '#modulos/editores/configuracoes/apoio.js';
import { formatNumberPt } from '#nucleo/geo/coordenadas-formato.js';
import { coberturaDe, nomePerfil } from '../nucleo/rota-regras.js';
import { apagarRede, guardarRede, lerRede, listarRedes } from '../persistencia/rotas.js';

/**
 * Redes de ruas das rotas sem internet e o motor que calcula sobre elas (Web Worker, pesquisa/trabalhador.js).
 * A aba Rotas de Configurações (ui/configuracoes/configuracoes-abas.js) mostra a lista das redes guardadas e carrega novas (.efrb): cada
 * rede fica no IndexedDB (persistencia/rotas.js) e abre de novo ao iniciar o aplicativo, sem internet. Tocar numa rede da
 * lista fecha a janela e enquadra a área dela no mapa (tracejada por alguns segundos).
 * O worker é criado ao iniciar o aplicativo, e não só ao traçar a primeira rota: assim o service worker guarda os arquivos
 * do motor em qualquer visita com internet.
 *   const motor = criarMotor(mapa, notify)
 *   motor.redes() → [{ id, nome, tamanho, perfis, cobertura, erro }];  motor.aoMudar(fn) (a lista mudou)
 *   await motor.rota({ rede, perfil, de, para }) → { distanceMeters, durationSeconds, geometry, originSnap, destinationSnap }
 *     (erro com .codigo, o do motor: NO_ROUTE, ORIGIN_NOT_ON_GRAPH...)
 */
const COR_AREA = '#636363';

export function criarMotor(mapa, notify) {
    let redes = [];
    const ouvintes = [];
    const avisar = () => ouvintes.forEach(fn => fn(redes));

    // --- worker
    let trabalhador = null, seq = 0, falhou = false;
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
            falhou = true;
            pendentes.forEach(p => p.erro(new Error('o motor de rotas não carregou: abra o aplicativo uma vez com internet')));
            pendentes.clear();
            trabalhador = null;
        };
    } catch { trabalhador = null; }
    const pedir = (msg) => new Promise((ok, erro) => {
        if (!trabalhador) { erro(new Error(falhou ? 'o motor de rotas não carregou: abra o aplicativo uma vez com internet' : 'este navegador não roda o motor de rotas')); return; }
        const id = ++seq;
        pendentes.set(id, { ok, erro });
        trabalhador.postMessage({ ...msg, id });
    });

    async function abrir(entrada, arquivo) {
        const r = { ...entrada, perfis: [], cobertura: null, erro: '' };
        try {
            const resp = await pedir({ tipo: 'abrir', rede: r.id, arquivo });
            r.perfis = resp.perfis;
            r.cobertura = coberturaDe(resp.tiles);
        } catch (e) { r.erro = e.message; }
        return r;
    }

    // --- aba Rotas de Configurações
    const msg = (texto, erro) => mensagem('rotas-msg', texto, erro);
    const tamanho = (b) => b < 1048576 ? `${formatNumberPt(Math.max(1, Math.round(b / 1024)))} kB` : `${formatNumberPt(b / 1048576, 1)} MB`;
    const area = mapa.camada({ nome: 'area-rede', z: 580, estilo: mapa.estilo({ color: COR_AREA, weight: 1.5, dashArray: '6 6', fillOpacity: null }) }).getSource();
    let apagarArea = 0;

    function mostrarArea(r) {
        const c = r.cobertura;
        if (!c) return;
        const dlg = byId('settings-dialog');
        if (dlg && dlg.open) dlg.close();
        area.clear();
        const { minLng: o, minLat: sul, maxLng: l, maxLat: n } = c;
        area.addFeature(mapa.ler({ type: 'Polygon', coordinates: [[[o, sul], [l, sul], [l, n], [o, n], [o, sul]]] }));
        mapa.enquadrar([o, sul, l, n], { padding: 24 });
        clearTimeout(apagarArea);
        apagarArea = setTimeout(() => area.clear(), 8000);
    }

    function desenharAba() {
        const item = (r) => ({
            texto: `${r.nome} · ${tamanho(r.tamanho)} · ${r.erro ? 'não abriu' : r.perfis.map(nomePerfil).join(', ')}`,
            dica: r.erro ? `${r.nome}: ${r.erro}` : r.nome,
            ...(r.cobertura ? { enquadrar: { titulo: 'Enquadrar', fn: () => mostrarArea(r) } } : {}),
            tituloRemover: 'Remover ' + r.nome + ' deste navegador', aoRemover: () => remover(r),
        });
        desenharLista({ lista: 'rotas-redes-list', contador: 'rotas-redes-count', rotulo: 'Redes guardadas', vazio: 'Nenhuma rede. Carregue um arquivo .efrb.', itens: redes.map(item) });
    }

    async function carregar(arquivos) {
        for (const arquivo of arquivos) {
            if (!/\.efrb$/i.test(arquivo.name)) { msg(`"${arquivo.name}" não é uma rede de ruas (.efrb).`, true); continue; }
            msg(`Abrindo "${arquivo.name}"…`, 'info');
            let entrada;
            try { entrada = await guardarRede(arquivo); }
            catch (e) { msg('Não foi possível guardar a rede: ' + e.message, true); continue; }
            const r = await abrir(entrada, arquivo);
            redes = [...redes.filter(x => x.id !== r.id), r];
            if (r.erro) msg(`A rede "${r.nome}" não abriu: ${r.erro}`, true);
            else msg(`Rede "${r.nome}" guardada neste navegador: ${r.perfis.map(nomePerfil).join(', ')}.`);
            desenharAba();
            avisar();
        }
    }
    byId('rotas-carregar').addEventListener('change', (e) => {
        const arquivos = [...e.target.files];
        e.target.value = '';
        carregar(arquivos);
    });

    async function remover(r) {
        await apagarRede(r.id).catch(() => {});
        pedir({ tipo: 'fechar', rede: r.id }).catch(() => {});
        redes = redes.filter(x => x.id !== r.id);
        msg(`Rede "${r.nome}" removida.`);
        desenharAba();
        avisar();
    }

    // redes guardadas: abrem ao iniciar, sem internet
    (async () => {
        const guardadas = await listarRedes().catch(() => []);
        for (const g of guardadas) {
            const arquivo = await lerRede(g.id).catch(() => null);
            if (arquivo) redes.push(await abrir(g, arquivo));
        }
        desenharAba();
        avisar();
        if (!guardadas.length) pedir({ tipo: 'pronto' }).catch(() => {});   // carrega o motor mesmo sem rede (cache do service worker)
    })();

    return {
        redes: () => redes,
        aoMudar: (fn) => ouvintes.push(fn),
        rota: async ({ rede, perfil, de, para }) => (await pedir({ tipo: 'rota', rede, perfil, de, para })).rota,
    };
}

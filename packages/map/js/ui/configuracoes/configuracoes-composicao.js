import { iniciarJanela } from '#modulos/editores/configuracoes/janela.js';
import { byId } from '#interface/componentes/dom.js';
import { carregarPreferencias, salvarPreferencias } from '../../persistencia/preferencias.js';
import { fonteOk, ROTULOS } from '../../nucleo/rotulos-opcoes.js';
import { casasOk } from '../../nucleo/casas-decimais.js';
import { DESENHO_PADRAO } from '../../nucleo/desenho-opcoes.js';
import { MEDICAO_PADRAO, definicaoProjecao } from '../../nucleo/geo/medicao.js';
import { sincronizarSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { iconeHtml } from '#interface/componentes/govbr-ds-mod/icone/icone.js';
import { perguntar } from '#interface/componentes/govbr-ds-mod/pergunta/pergunta.js';
import { desenharLista } from '#modulos/editores/configuracoes/item-lista.js';
import { mensagem } from '#modulos/editores/configuracoes/apoio.js';
import { cadastrado, cadastradoPmtiles, listaMapasBase, mapaBaseEmUso } from '../../nucleo/mapas-base.js';
import { apagarArquivo, guardarArquivo } from '../../persistencia/arquivos.js';
import { abrirPmtilesDeBlob, chaveArquivo } from '../../mapa/pmtiles-camada.js';
import { novoEndereco } from '../../nucleo/rota-regras.js';
import { limparCache, usoCache } from '../../persistencia/ladrilhos.js';
import { formatNumberPt } from '#nucleo/geo/coordenadas-formato.js';
import { bus, state } from '../../nucleo/aplicativo-estado.js';

/**
 * Configurações do EMIMap: a janela (editores/configuracoes/janela.js), as preferências da aba Unidades (formato das
 * coordenadas e unidades da área e do comprimento), a aba Cálculos (método, sistema geodésico e projeção da área e do comprimento, e a projeção do buffer, em
 * preferencias.medicao; o sistema geodésico só aparece no método geodésico, a projeção só no planimétrico e a definição só em "Outra", conferida pelo proj4) e as
 * caixas da aba Rótulos (rot-<tipo>-<opção>, em preferencias.rotulos) e a aba Mapa base (a lista dos do aplicativo e dos
 * cadastrados, em preferencias.mapasBase; tocar num o põe em uso, preferencias.mapaBase; cadastrar um novo o põe em uso;
 * excluir um cadastrado pergunta antes) e os endereços cadastrados da aba Rotas (preferencias.enderecos: nome e coordenada,
 * digitada ou da posição do GPS; a lixeira tira; as redes de ruas da mesma aba ficam em pesquisa/redes.js), lidas ao abrir e gravadas a cada mudança; avisa pelo bus ('preferencias'), e o
 * mapa (mapa/mapa.js) troca o mapa base. O bus 'abrir-configuracoes' (aba) abre a janela numa aba (a barra de pesquisa
 * abre a aba Rotas quando não há rede de ruas). Habilitar dicas (pref-dicas, preferencias.dicas):
 * desligada por padrão, inclusive na primeira abertura; marcá-la ou desmarcá-la vale na hora e nas aberturas seguintes.
 * Recebe: notify(texto) para avisos de leitura e a lista dos mapas base do aplicativo ({ providers, defaultId },
 * catalogos/provedores.js). Devolve: nada.
 */
const CAMPOS = { coordenadas: 'pref-coordenadas', area: 'pref-area', comprimento: 'pref-comprimento', rotuloNome: 'rot-nome' };

export async function iniciarConfiguracoes(notify, provedores = { providers: [], defaultId: '' }) {
    const janela = iniciarJanela({ dialogo: 'settings-dialog', abrir: 'settings-btn', fechar: 'settings-close', abas: ['geral', 'medicoes', 'unidades', 'rotulos', 'desenho', 'mapabase', 'rotas'] });
    bus.on('abrir-configuracoes', (aba) => janela.abrir(aba));
    state.preferencias = await carregarPreferencias(notify);
    const mudar = (p) => {
        state.preferencias = p;
        salvarPreferencias(p).catch(e => notify('Não foi possível guardar a preferência (' + e.message + ').', 'erro'));
        bus.emit('preferencias', p);
    };
    for (const [chave, id] of Object.entries(CAMPOS)) {
        const campo = byId(id);
        campo.value = state.preferencias[chave];
        campo.dispatchEvent(new Event('change'));   // o br-select mostra o valor lido
        campo.addEventListener('change', () => {
            if (state.preferencias[chave] === campo.value) return;
            mudar({ ...state.preferencias, [chave]: campo.value });
        });
    }
    iniciarCasas(mudar);
    iniciarDesenho(mudar);
    const dicas = byId('pref-dicas');
    dicas.checked = state.preferencias.dicas;
    dicas.addEventListener('change', () => {
        mudar({ ...state.preferencias, dicas: dicas.checked });
    });
    iniciarMedicoes(mudar);
    iniciarMapaBase(mudar, provedores);
    iniciarCacheMapaBase(mudar);
    iniciarEnderecos(mudar);
    iniciarFonte('nome', (f) => f.nome, (f, n) => ({ ...f, nome: n }), mudar);
    for (const [tipo, opcoes] of Object.entries(ROTULOS)) {
        for (const opcao of Object.keys(opcoes)) {
            const caixa = byId(`rot-${tipo}-${opcao}`);
            caixa.checked = state.preferencias.rotulos[tipo][opcao];
            caixa.addEventListener('change', () => {
                const r = state.preferencias.rotulos;
                mudar({ ...state.preferencias, rotulos: { ...r, [tipo]: { ...r[tipo], [opcao]: caixa.checked } } });
            });
            iniciarFonte(`${tipo}-${opcao}`, (f) => f[tipo][opcao], (f, n) => ({ ...f, [tipo]: { ...f[tipo], [opcao]: n } }), mudar);
        }
    }
}

/** Campo Tamanho da fonte da aba Rótulos (rot-fonte-<qual>, preferencias.rotulosFonte): `ler` tira o valor dos tamanhos e
 *  `por` devolve os tamanhos com o novo; valor inválido volta ao guardado */
function iniciarFonte(qual, ler, por, mudar) {
    const campo = byId('rot-fonte-' + qual);
    const mostrar = () => { campo.value = String(ler(state.preferencias.rotulosFonte)); };
    campo.addEventListener('change', () => {
        const n = Number(campo.value), fontes = state.preferencias.rotulosFonte;
        if (fonteOk(n) && n !== ler(fontes)) mudar({ ...state.preferencias, rotulosFonte: por(fontes, n) });
        mostrar();
    });
    mostrar();
}

/** Casas decimais da aba Unidades (preferencias.casas, nucleo/casas-decimais.js): grava a cada mudança válida; valor
 *  inválido volta ao guardado. As das coordenadas são as do formato escolhido: trocar o formato mostra as dele */
function iniciarCasas(mudar) {
    const chaves = { coordenadas: () => state.preferencias.coordenadas, area: () => 'area', comprimento: () => 'comprimento' };
    for (const [qual, chave] of Object.entries(chaves)) {
        const campo = byId('pref-casas-' + qual);
        const mostrar = () => { campo.value = String(state.preferencias.casas[chave()]); };
        campo.addEventListener('change', () => {
            const n = campo.value.trim() === '' ? NaN : Number(campo.value), casas = state.preferencias.casas;
            if (casasOk(n) && n !== casas[chave()]) mudar({ ...state.preferencias, casas: { ...casas, [chave()]: n } });
            mostrar();
        });
        if (qual === 'coordenadas') byId('pref-coordenadas').addEventListener('change', mostrar);   // depois do que grava o formato
        mostrar();
    }
}

/** Aba Desenho (preferencias.desenho, nucleo/desenho-opcoes.js): Habilitar aderência (às feições e à posição do GPS), as cores (valem na hora, enquanto
 *  se escolhe), a distância de toque e Restaurar padrões */
function iniciarDesenho(mudar) {
    const aderencia = byId('des-aderencia'), gps = byId('des-aderencia-gps'), cor = byId('des-cor'), corSelecao = byId('des-cor-selecao'), distancia = byId('des-distancia');
    const gravar = (parte) => {
        const d = { ...state.preferencias.desenho, ...parte };
        if (JSON.stringify(d) !== JSON.stringify(state.preferencias.desenho)) mudar({ ...state.preferencias, desenho: d });
    };
    function mostrar() {
        const d = state.preferencias.desenho;
        aderencia.checked = d.aderencia;
        gps.checked = d.aderenciaGps;
        cor.value = d.cor;
        corSelecao.value = d.corSelecao;
        distancia.value = String(d.distancia);
        sincronizarSelect(distancia);   // o br-select mostra o valor
    }
    aderencia.addEventListener('change', () => gravar({ aderencia: aderencia.checked }));
    gps.addEventListener('change', () => gravar({ aderenciaGps: gps.checked }));
    cor.addEventListener('input', () => gravar({ cor: cor.value.toLowerCase() }));
    corSelecao.addEventListener('input', () => gravar({ corSelecao: corSelecao.value.toLowerCase() }));
    distancia.addEventListener('change', () => gravar({ distancia: Number(distancia.value) }));
    byId('des-restaurar').addEventListener('click', () => {
        mudar({ ...state.preferencias, desenho: { ...DESENHO_PADRAO } });
        mostrar();
    });
    mostrar();
}

/** Aba Cálculos: lê a escolha guardada, mostra a projeção só no método plano e a definição só em "Outra"; grava a cada
 * mudança válida (a definição, ao sair do campo, se o proj4 a aceita; senão, o motivo fica abaixo do campo) */
function iniciarMedicoes(mudar) {
    const QUAIS = ['area', 'comprimento', 'buffer'];   // o buffer não tem método: é sempre plano
    const el = (qual, parte) => byId(`med-${qual}-${parte}`);
    function mostrar(qual) {
        const e = state.preferencias.medicao[qual];
        if (el(qual, 'metodo')) { el(qual, 'metodo').value = e.metodo; sincronizarSelect(el(qual, 'metodo')); }
        if (el(qual, 'sistema')) { el(qual, 'sistema').value = e.sistema; sincronizarSelect(el(qual, 'sistema')); }
        el(qual, 'projecao').value = e.projecao;
        el(qual, 'def').value = e.def;
        sincronizarSelect(el(qual, 'projecao'));
        visibilidade(qual);
    }
    function visibilidade(qual) {
        const plano = !el(qual, 'metodo') || el(qual, 'metodo').value === 'plano';
        el(qual, 'projecao-campo').hidden = !plano;
        if (el(qual, 'sistema-campo')) el(qual, 'sistema-campo').hidden = plano;
        el(qual, 'def-campo').hidden = !plano || el(qual, 'projecao').value !== 'outra';
        if (el(qual, 'def-campo').hidden) el(qual, 'msg').textContent = '';
    }
    function gravar(qual) {
        visibilidade(qual);
        const e = { ...(el(qual, 'metodo') ? { metodo: el(qual, 'metodo').value, sistema: el(qual, 'sistema').value } : {}), projecao: el(qual, 'projecao').value, def: el(qual, 'def').value.trim() };
        if (e.metodo !== 'elipsoidal' && e.projecao === 'outra') {
            if (!e.def) { el(qual, 'msg').textContent = 'Informe o código EPSG ou a definição proj4.'; return; }
            try { definicaoProjecao(e.def); el(qual, 'msg').textContent = ''; }
            catch (erro) { el(qual, 'msg').textContent = erro.message; return; }
        }
        const atual = state.preferencias.medicao;
        if (JSON.stringify(atual[qual]) === JSON.stringify(e)) return;
        mudar({ ...state.preferencias, medicao: { ...atual, [qual]: e } });
    }
    // centroide: só a função (ponto na superfície ou centroide)
    const funcao = byId('med-centroide-funcao');
    const mostrarCentroide = () => { funcao.value = state.preferencias.medicao.centroide.funcao; sincronizarSelect(funcao); };
    funcao.addEventListener('change', () => {
        const atual = state.preferencias.medicao;
        if (atual.centroide.funcao !== funcao.value) mudar({ ...state.preferencias, medicao: { ...atual, centroide: { funcao: funcao.value } } });
    });
    mostrarCentroide();
    QUAIS.forEach(qual => {
        mostrar(qual);
        ['metodo', 'sistema', 'projecao'].forEach(p => el(qual, p)?.addEventListener('change', () => gravar(qual)));
        el(qual, 'def').addEventListener('change', () => gravar(qual));
    });
    byId('med-restaurar').addEventListener('click', () => {
        mudar({ ...state.preferencias, medicao: { area: { ...MEDICAO_PADRAO.area }, comprimento: { ...MEDICAO_PADRAO.comprimento }, buffer: { ...MEDICAO_PADRAO.buffer }, centroide: { ...MEDICAO_PADRAO.centroide } } });
        QUAIS.forEach(mostrar);
        mostrarCentroide();
    });
}

/** Aba Mapa base: a lista (do aplicativo, com cadeado, e cadastrados, com lixeira; o em uso, destacado e com ✓), tocar num
 * o põe em uso; o cadastro confere nome e endereço (nucleo/mapas-base.js), grava e põe o novo em uso */
function iniciarMapaBase(mudar, { providers, defaultId }) {
    const campo = (n) => byId('settings-mapabase-' + n);
    const msg = (texto, erro) => mensagem('settings-mapabase-msg', texto, erro);
    const usar = (id) => { if (id !== state.preferencias.mapaBase) mudar({ ...state.preferencias, mapaBase: id }); mostrar(); };

    function mostrar() {
        const lista = listaMapasBase(providers, state.preferencias.mapasBase);
        const ativo = mapaBaseEmUso(lista, state.preferencias.mapaBase, defaultId);
        const item = (p) => ({
            texto: p.name, dica: `${p.name}\n${p.pmtiles ? 'Arquivo PMTiles: ' + p.pmtiles : p.template}${p.creditText ? '\n' + p.creditText : ''}`,
            selecao: { selecionado: ativo && p.id === ativo.id, aoSelecionar: () => { usar(p.id); msg(`Em uso: ${p.name}.`, 'info'); } },
            icone: ativo && p.id === ativo.id ? iconeHtml('check') : undefined,
            ...(p.usuario ? { tituloRemover: 'Excluir ' + p.name, aoRemover: () => excluir(p) } : {}),
        });
        desenharLista({ lista: 'settings-mapabase-list', contador: 'settings-mapabase-count', rotulo: 'Mapas base', vazio: 'Nenhum mapa base.',
            fixos: lista.filter(p => !p.usuario).map(item), itens: lista.filter(p => p.usuario).map(item) });
    }

    async function excluir(p) {
        const r = await perguntar({
            titulo: 'Excluir mapa base', texto: `Excluir "${p.name}" da lista? Para usá-lo de novo, cadastre outra vez.`,
            botoes: [{ valor: 'nao', rotulo: 'Cancelar' }, { valor: 'sim', rotulo: 'Excluir', primario: true }],
        });
        if (r !== 'sim') return;
        const emUso = state.preferencias.mapaBase === p.id;
        mudar({ ...state.preferencias, mapasBase: state.preferencias.mapasBase.filter(x => x.id !== p.id), mapaBase: emUso ? '' : state.preferencias.mapaBase });
        if (p.pmtiles) apagarArquivo(chaveArquivo(p.id)).catch(() => {});
        msg(`"${p.name}" excluído.` + (emUso ? ' Voltou o mapa base padrão.' : ''));
        mostrar();
    }

    // tipo: Servidor XYZ (endereço) ou Arquivo PMTiles (o arquivo escolhido, conferido ao adicionar e guardado no aparelho)
    let arquivo = null, sugerido = '';
    const pmtiles = () => campo('tipo').value === 'pmtiles';
    function mostrarTipo() {
        campo('url-campo').hidden = pmtiles();
        campo('arquivo-campo').hidden = !pmtiles();
        campo('arquivo').closest('.settings-buttons').hidden = !pmtiles();
        msg('');
    }
    campo('tipo').addEventListener('change', mostrarTipo);
    campo('arquivo').addEventListener('change', (e) => {
        arquivo = e.target.files[0] || null;
        e.target.value = '';
        campo('arquivo-nome').value = arquivo ? arquivo.name : '';
        // o nome sugerido é o do arquivo (troca com o arquivo, se ninguém o mudou)
        if (arquivo && (!campo('nome').value.trim() || campo('nome').value === sugerido)) campo('nome').value = sugerido = arquivo.name.replace(/\.pmtiles$/i, '').slice(0, 60);
    });
    mostrarTipo();

    async function adicionarPmtiles() {
        const id = 'u-' + Date.now().toString(36);
        let novo = cadastradoPmtiles(campo('nome').value, arquivo && arquivo.name, campo('credito').value, state.preferencias.mapasBase, id);
        const pm = await abrirPmtilesDeBlob(arquivo, 'novo-' + id);   // só o cabeçalho e os metadados: recusa o vetorial
        if (!novo.credito && typeof pm.metadados.attribution === 'string') novo = { ...novo, credito: pm.metadados.attribution.replace(/<[^>]*>/g, '').trim().slice(0, 120) };
        msg('Guardando o arquivo neste aparelho…', 'info');
        await guardarArquivo(chaveArquivo(id), arquivo);
        return novo;
    }

    campo('add').addEventListener('click', async () => {
        let novo;
        try {
            novo = pmtiles() ? await adicionarPmtiles()
                : cadastrado(campo('nome').value, campo('url').value, campo('credito').value, state.preferencias.mapasBase);
        } catch (e) { msg(e.message, true); return; }
        mudar({ ...state.preferencias, mapasBase: [...state.preferencias.mapasBase, novo], mapaBase: novo.id });
        ['nome', 'url', 'credito', 'arquivo-nome'].forEach(n => { campo(n).value = ''; });
        arquivo = null;
        msg(`"${novo.nome}" cadastrado e em uso.`);
        mostrar();
    });
    mostrar();
}

/** Aba Mapa base, Uso sem internet: ligar o cache dos ladrilhos vistos (persistencia/ladrilhos.js), o tamanho máximo
 * (aparece só ligado), Limpar e o espaço em uso, atualizado ao abrir a aba e depois de cada mudança */
function iniciarCacheMapaBase(mudar) {
    const ligar = byId('settings-mapabase-cache'), mb = byId('settings-mapabase-cache-mb');
    const megas = (b) => formatNumberPt(b / 1048576, 1);
    async function mostrar() {
        const c = state.preferencias.cacheMapaBase;
        ligar.checked = c.ligado;
        mb.value = String(c.mb);
        sincronizarSelect(mb);
        byId('settings-mapabase-cache-mb-campo').hidden = !c.ligado;
        const uso = await usoCache().catch(() => 0);
        mensagem('settings-mapabase-cache-msg', c.ligado ? `Em uso: ${megas(uso)} MB de ${c.mb} MB.` : (uso ? `Guardados: ${megas(uso)} MB.` : ''), 'info');
    }
    const gravar = (c) => { mudar({ ...state.preferencias, cacheMapaBase: { ...state.preferencias.cacheMapaBase, ...c } }); mostrar(); };   // o mapa já reconfigurou o cache (bus)
    ligar.addEventListener('change', () => gravar({ ligado: ligar.checked }));
    mb.addEventListener('change', () => gravar({ mb: Number(mb.value) }));
    byId('settings-mapabase-cache-limpar').addEventListener('click', async () => { await limparCache(); mostrar(); });
    byId('settings-tab-mapabase').addEventListener('click', mostrar);
    mostrar();
}

/** Aba Rotas, Endereços cadastrados: nome e coordenada ("lat, lon", graus decimais); Usar minha posição preenche a coordenada
 * com a última leitura boa do GPS; Adicionar confere (nucleo/rota-regras.js: novoEndereco) e grava; a lixeira da lista tira */
function iniciarEnderecos(mudar) {
    const msg = (texto, erro) => mensagem('rotas-enderecos-msg', texto, erro);
    const nome = byId('rotas-endereco-nome'), coord = byId('rotas-endereco-coord');
    function mostrar() {
        desenharLista({ lista: 'rotas-enderecos-list', contador: 'rotas-enderecos-count', rotulo: 'Endereços', vazio: 'Nenhum endereço cadastrado.',
            itens: state.preferencias.enderecos.map(e => ({
                texto: `${e.nome} · ${formatNumberPt(e.lat, 6)}, ${formatNumberPt(e.lng, 6)}`,
                tituloRemover: 'Excluir ' + e.nome,
                aoRemover: () => {
                    mudar({ ...state.preferencias, enderecos: state.preferencias.enderecos.filter(x => x.id !== e.id) });
                    msg(`"${e.nome}" excluído.`);
                    mostrar();
                },
            })) });
    }
    byId('rotas-endereco-gps').addEventListener('click', () => {
        if (!state.gps) { msg('Ligue o GPS (rodapé) e espere a posição, com precisão de até 15 m.', true); return; }
        coord.value = `${formatNumberPt(state.gps.lat, 6)}, ${formatNumberPt(state.gps.lon, 6)}`;
        msg('Coordenada da posição do GPS. Dê um nome e toque em Adicionar.', 'info');
    });
    byId('rotas-endereco-add').addEventListener('click', () => {
        let novo;
        try { novo = novoEndereco(nome.value, coord.value, state.preferencias.enderecos); }
        catch (e) { msg(e.message, true); return; }
        mudar({ ...state.preferencias, enderecos: [...state.preferencias.enderecos, novo] });
        nome.value = coord.value = '';
        msg(`"${novo.nome}" cadastrado.`);
        mostrar();
    });
    mostrar();
}

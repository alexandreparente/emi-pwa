import { byId } from '#interface/componentes/dom.js';
import { sincronizarSelect } from '#interface/componentes/govbr-ds-mod/select/select.js';
import { CASAS_MAX, CASAS_PADRAO, casasOk } from '#nucleo/geo/casas-decimais.js';
import { FUNCOES_CENTROIDE, METODOS, MEDICAO_PADRAO, PROJECOES_BUFFER, PROJECOES_DE, SISTEMAS, definicaoProjecao, definicaoSistema } from '#nucleo/geo/medicao.js';
import { UNIDADES, unidadesPadrao } from '#nucleo/geo/unidades.js';

/**
 * Abas Cálculos e Unidades da janela de Configurações, as mesmas no EMIMap e no EMILayout: a descrição (para
 * editores/configuracoes/montar.js) e o comportamento. O cálculo está em nucleo/geo/medicao.js e os textos, em nucleo/geo/textos.js.
 *
 *   abaCalculos({ nota, comprimento, buffer })   (`comprimento`: o subtítulo dessa medida) método e projeção da área e do comprimento, projeção do buffer (só com `buffer`) e função do
 *                                     centroide; ids med-<area|comprimento|buffer>-<metodo|sistema|defSistema|projecao|def|msg>, med-centroide-funcao, med-restaurar
 *   abaUnidades({ nota, coordenadas })   formato das coordenadas (`coordenadas`: o padrão do aplicativo), unidades e casas decimais;
 *                                     ids pref-<coordenadas|area|comprimento> e pref-casas-<coordenadas|area|comprimento>
 *   iniciarCalculos({ ler, mudar, buffer }), iniciarUnidades({ ler, mudar })   ligam os campos; devolvem { mostrar }, que os
 *                                     põe de novo com os valores de ler()
 * ler() devolve as preferências do aplicativo ({ medicao, coordenadas, area, comprimento, casas, ... }); mudar(parte) guarda as que mudaram.
 */

/** Blocos de uma medida: método, sistema geodésico (só no geodésico), projeção (só no planimétrico; o Albers só na área) e, em
 *  "Outro" e "Outra", o código EPSG ou a definição proj4 */
const escolha = (qual, titulo) => [
    { sub: titulo },
    { selecao: { id: `med-${qual}-metodo`, rotulo: 'Método', opcoes: Object.entries(METODOS), padrao: MEDICAO_PADRAO[qual].metodo } },
    { selecao: { id: `med-${qual}-sistema`, rotulo: 'Sistema geodésico', opcoes: Object.entries(SISTEMAS), padrao: MEDICAO_PADRAO[qual].sistema, idCampo: `med-${qual}-sistema-campo` } },
    { campo: { id: `med-${qual}-defSistema`, rotulo: 'Código EPSG ou definição proj4', dica: 'EPSG:4618 ou +proj=longlat …', max: 500, idCampo: `med-${qual}-defSistema-campo`, oculto: true } },
    { selecao: { id: `med-${qual}-projecao`, rotulo: 'Sistema de projeção', opcoes: Object.entries(PROJECOES_DE[qual]), padrao: MEDICAO_PADRAO[qual].projecao, idCampo: `med-${qual}-projecao-campo` } },
    { campo: { id: `med-${qual}-def`, rotulo: 'Código EPSG ou definição proj4', dica: 'EPSG:31984 ou +proj=…', max: 500, idCampo: `med-${qual}-def-campo`, oculto: true } },
    { msg: `med-${qual}-msg` },
];
/** Bloco do buffer: só a projeção (o buffer é sempre plano) e, em "Outra", o código EPSG ou a definição proj4 */
const escolhaBuffer = () => [
    { sub: 'Buffer' },
    { selecao: { id: 'med-buffer-projecao', rotulo: 'Sistema de projeção', opcoes: Object.entries(PROJECOES_BUFFER), padrao: MEDICAO_PADRAO.buffer.projecao, idCampo: 'med-buffer-projecao-campo' } },
    { campo: { id: 'med-buffer-def', rotulo: 'Código EPSG ou definição proj4', dica: 'EPSG:31984 ou +proj=…', max: 500, idCampo: 'med-buffer-def-campo', oculto: true } },
    { msg: 'med-buffer-msg' },
];

export const abaCalculos = ({ nota, comprimento = 'Comprimento e perímetro', buffer = false }) => ({
    id: 'medicoes', rotulo: 'Cálculos',
    blocos: [
        { nota },
        ...escolha('area', 'Área'),
        ...escolha('comprimento', comprimento),
        ...(buffer ? escolhaBuffer() : []),
        { sub: 'Centroide' },
        { selecao: { id: 'med-centroide-funcao', rotulo: 'Função', opcoes: Object.entries(FUNCOES_CENTROIDE), padrao: MEDICAO_PADRAO.centroide.funcao } },
        { botoes: [{ id: 'med-restaurar', rotulo: 'Restaurar padrões', nome: 'Restaurar os padrões dos cálculos' }] },
    ],
});

/** Campo Casas decimais, ao lado do formato ou da unidade a que se refere */
const casas = (qual, nome, padrao) => ({ id: `pref-casas-${qual}`, rotulo: 'Casas decimais', tipo: 'numero', attrs: { min: '0', max: String(CASAS_MAX), step: '1', value: String(padrao), inputmode: 'numeric', 'aria-label': 'Casas decimais ' + nome } });

export function abaUnidades({ nota, coordenadas = 'decimal' }) {
    const padrao = unidadesPadrao(coordenadas);
    const par = (qual, rotulo, nome, n) => ({ par: { campos: [{ selecao: { id: 'pref-' + qual, rotulo, opcoes: Object.entries(UNIDADES[qual]), padrao: padrao[qual] } }, casas(qual, nome, n)] } });
    return {
        id: 'unidades', rotulo: 'Unidades',
        blocos: [
            { nota },
            par('coordenadas', 'Coordenadas geográficas', 'das coordenadas', CASAS_PADRAO[coordenadas]),
            par('area', 'Unidade da área', 'da área', CASAS_PADRAO.area),
            par('comprimento', 'Unidade de comprimento', 'do comprimento', CASAS_PADRAO.comprimento),
        ],
    };
}

/** Aba Unidades: o formato e as unidades valem a cada troca; as casas decimais, a cada valor válido (o inválido volta ao guardado).
 *  As das coordenadas são as do formato escolhido: trocar o formato mostra as dele */
export function iniciarUnidades({ ler, mudar }) {
    const QUAIS = Object.keys(UNIDADES), campo = (q) => byId('pref-' + q), campoCasas = (q) => byId('pref-casas-' + q);
    const chave = (q) => (q === 'coordenadas' ? ler().coordenadas : q);
    const mostrarCasas = (q) => { campoCasas(q).value = String(ler().casas[chave(q)]); };
    const mostrar = () => QUAIS.forEach(q => { campo(q).value = ler()[q]; sincronizarSelect(campo(q)); mostrarCasas(q); });
    QUAIS.forEach(q => {
        campo(q).addEventListener('change', () => {
            if (ler()[q] !== campo(q).value) mudar({ [q]: campo(q).value });
            mostrarCasas(q);
        });
        campoCasas(q).addEventListener('change', () => {
            const texto = campoCasas(q).value.trim(), n = texto === '' ? NaN : Number(texto), atuais = ler().casas;
            if (casasOk(n) && n !== atuais[chave(q)]) mudar({ casas: { ...atuais, [chave(q)]: n } });
            mostrarCasas(q);
        });
    });
    mostrar();
    return { mostrar };
}

/** Aba Cálculos: mostra a projeção só no método plano e a definição só em "Outro" e "Outra"; guarda a cada mudança válida (a definição, ao sair
 *  do campo, se o proj4 a aceita; senão, o motivo fica abaixo do campo) */
export function iniciarCalculos({ ler, mudar, buffer = false }) {
    const QUAIS = ['area', 'comprimento', ...(buffer ? ['buffer'] : [])];   // o buffer não tem método: é sempre plano
    const el = (qual, parte) => byId(`med-${qual}-${parte}`);
    function mostrarMedida(qual) {
        const e = ler().medicao[qual];
        if (el(qual, 'metodo')) { el(qual, 'metodo').value = e.metodo; sincronizarSelect(el(qual, 'metodo')); }
        if (el(qual, 'sistema')) { el(qual, 'sistema').value = e.sistema; sincronizarSelect(el(qual, 'sistema')); el(qual, 'defSistema').value = e.defSistema; }
        el(qual, 'projecao').value = e.projecao;
        el(qual, 'def').value = e.def;
        sincronizarSelect(el(qual, 'projecao'));
        visibilidade(qual);
    }
    function visibilidade(qual) {
        const plano = !el(qual, 'metodo') || el(qual, 'metodo').value === 'plano';
        el(qual, 'projecao-campo').hidden = !plano;
        if (el(qual, 'sistema-campo')) { el(qual, 'sistema-campo').hidden = plano; el(qual, 'defSistema-campo').hidden = plano || el(qual, 'sistema').value !== 'outro'; }
        el(qual, 'def-campo').hidden = !plano || el(qual, 'projecao').value !== 'outra';
        if (el(qual, 'def-campo').hidden && (!el(qual, 'defSistema-campo') || el(qual, 'defSistema-campo').hidden)) el(qual, 'msg').textContent = '';
    }
    function gravar(qual) {
        visibilidade(qual);
        const e = { ...(el(qual, 'metodo') ? { metodo: el(qual, 'metodo').value, sistema: el(qual, 'sistema').value, defSistema: el(qual, 'defSistema').value.trim() } : {}), projecao: el(qual, 'projecao').value, def: el(qual, 'def').value.trim() };
        const digitada = e.metodo === 'elipsoidal' ? e.sistema === 'outro' && [definicaoSistema, e.defSistema] : e.projecao === 'outra' && [definicaoProjecao, e.def];
        if (digitada) {
            try { digitada[0](digitada[1]); el(qual, 'msg').textContent = ''; }
            catch (erro) { el(qual, 'msg').textContent = erro.message; return; }
        }
        const atual = ler().medicao;
        if (JSON.stringify(atual[qual]) === JSON.stringify(e)) return;
        mudar({ medicao: { ...atual, [qual]: e } });
    }
    // centroide: só a função (ponto na superfície ou centroide)
    const funcao = byId('med-centroide-funcao');
    funcao.addEventListener('change', () => {
        const atual = ler().medicao;
        if (atual.centroide.funcao !== funcao.value) mudar({ medicao: { ...atual, centroide: { funcao: funcao.value } } });
    });
    const mostrar = () => { QUAIS.forEach(mostrarMedida); funcao.value = ler().medicao.centroide.funcao; sincronizarSelect(funcao); };
    mostrar();
    QUAIS.forEach(qual => {
        ['metodo', 'sistema', 'projecao'].forEach(p => el(qual, p)?.addEventListener('change', () => gravar(qual)));
        ['defSistema', 'def'].forEach(p => el(qual, p)?.addEventListener('change', () => gravar(qual)));
    });
    byId('med-restaurar').addEventListener('click', () => {
        mudar({ medicao: Object.fromEntries(Object.entries(MEDICAO_PADRAO).map(([k, v]) => [k, { ...v }])) });
        mostrar();
    });
    return { mostrar };
}

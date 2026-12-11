import { zipEntries, zipRead } from './zip-leitor.js';
import { svgProblem } from './svg.js';

/**
 * Pacote de complementos: um .zip com a pasta itens_addons/ e, dentro dela, uma pasta por complemento, cada uma com a estrutura
 * de itens/ (itens_addons/EMI-PB/logotipos/logotipos.json, itens_addons/EMI-PB/logotipos/x.svg, itens_addons/EMI-PB/timbres/...).
 * Os itens de um complemento se somam aos do aplicativo (nucleo/util/somar-json.js, no service worker); nada é substituído.
 *
 * Aceita só .json (válido), .svg (regras de svg.js) e .css, dentro de uma pasta de catálogo (sem `..`); o resto (LEIAME, imagens
 * de outro tipo, arquivos fora de itens_addons/<nome>/<pasta>/) é ignorado, e pastas ocultas (__MACOSX, .git) nem contam.
 * Uma pasta em volta de itens_addons/ (X/itens_addons/..., como sai ao compactar uma pasta no gerenciador de arquivos) é tirada.
 * Recebe: o ArrayBuffer do .zip. Devolve: { complementos: [{ nome, arquivos: [{ caminho, tipo, bytes }] }], ignorados: [nome] };
 * lança erro se nenhum complemento servir.
 */
export const PASTA_COMPLEMENTOS = 'itens_addons';
export const COMPLEMENTOS_MAX_ARQUIVOS = 1000;
export const COMPLEMENTOS_MAX_BYTES = 30 * 1024 * 1024;
const ARQUIVO_MAX_BYTES = 5 * 1024 * 1024;

export const TIPOS_COMPLEMENTO = { json: 'application/json', svg: 'image/svg+xml', css: 'text/css' };

const NOME = /^[\w-][\w.-]*$/;
const CAMINHO = /^[\w-]+(\/[\w.-]+)+$/;
const normalizar = (nome) => String(nome).replace(/\\/g, '/').replace(/^\/+/, '');
const oculto = (nome) => /(^|\/)(\.|__MACOSX\/)/.test(nome);

/** Pasta em volta de itens_addons/ a tirar ('' se não houver): a mesma em todos os arquivos, com itens_addons/ logo abaixo */
export function envoltorio(nomes) {
    const partes = nomes.map(n => normalizar(n).split('/'));
    if (!partes.length || partes.some(p => p[0] === PASTA_COMPLEMENTOS)) return '';
    return partes.every(p => p[0] === partes[0][0] && p[1] === PASTA_COMPLEMENTOS) ? partes[0][0] + '/' : '';
}

/** { complemento, caminho } de um arquivo do pacote (caminho relativo à pasta do complemento, como em itens/), ou null */
export function caminhoComplemento(nome, fora = '') {
    let n = normalizar(nome);
    if (fora && n.startsWith(fora)) n = n.slice(fora.length);
    const [raiz, complemento, ...resto] = n.split('/');
    const caminho = resto.join('/');
    if (raiz !== PASTA_COMPLEMENTOS || !NOME.test(complemento || '') || !CAMINHO.test(caminho) || resto.some(p => p.startsWith('.') || p === '..')) return null;
    const ext = caminho.slice(caminho.lastIndexOf('.') + 1).toLowerCase();
    return TIPOS_COMPLEMENTO[ext] ? { complemento, caminho } : null;
}

/** Problema do conteúdo de um arquivo do pacote ('' se servir) */
function problemaDe(caminho, bytes) {
    if (bytes.byteLength > ARQUIVO_MAX_BYTES) return 'maior que 5 MB';
    const texto = new TextDecoder('utf-8').decode(bytes);
    if (caminho.endsWith('.json')) { try { JSON.parse(texto); return ''; } catch { return 'JSON inválido'; } }
    if (caminho.endsWith('.svg')) return svgProblem(texto, ARQUIVO_MAX_BYTES);
    return '';
}

export async function lerComplementos(buf) {
    const entradas = zipEntries(buf).filter(e => !e.name.endsWith('/') && !oculto(e.name));
    if (entradas.length > COMPLEMENTOS_MAX_ARQUIVOS) throw new Error('o pacote tem mais de ' + COMPLEMENTOS_MAX_ARQUIVOS + ' arquivos');
    if (entradas.reduce((s, e) => s + e.size, 0) > COMPLEMENTOS_MAX_BYTES) throw new Error('o pacote passa de 30 MB descompactado');
    const porNome = new Map(), ignorados = [];
    const fora = envoltorio(entradas.map(e => e.name));
    for (const e of entradas) {
        const lugar = caminhoComplemento(e.name, fora);
        if (!lugar) { ignorados.push(e.name); continue; }
        const bytes = await zipRead(buf, e);
        const problema = problemaDe(lugar.caminho, bytes);
        if (problema) { ignorados.push(e.name + ' (' + problema.replace(/\.$/, '') + ')'); continue; }
        if (!porNome.has(lugar.complemento)) porNome.set(lugar.complemento, []);
        porNome.get(lugar.complemento).push({ caminho: lugar.caminho, tipo: TIPOS_COMPLEMENTO[lugar.caminho.slice(lugar.caminho.lastIndexOf('.') + 1).toLowerCase()], bytes });
    }
    if (!porNome.size) throw new Error('o pacote precisa da pasta ' + PASTA_COMPLEMENTOS + '/ com uma pasta por complemento (' + PASTA_COMPLEMENTOS + '/NOME/logotipos/...)');
    return { complementos: [...porNome].map(([nome, arquivos]) => ({ nome, arquivos })), ignorados };
}

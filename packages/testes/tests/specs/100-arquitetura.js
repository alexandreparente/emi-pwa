/* Arquitetura (CLAUDE.md, seções 3 e 5): verificação estática da árvore montada (compartilhado + app), igual nos dois apps.
 *   nucleo/                 só importa de nucleo/ e não usa DOM, fetch nem armazenamento do navegador;
 *   catalogos/, persistencia/  só importam de nucleo/ e da própria pasta;
 *   editores/<x>/           só importam de nucleo/, de componentes/ e da própria pasta; o resto do app entra só pelos arquivos de ENTRADA;
 *   componentes/            só importam de componentes/ e de nucleo/ (funções puras);
 *   seções                  (toda pasta de js/ que não é camada: camadas/, fotos/, report/, equipe/...) não importam outra seção:
 *                           o que uma precisa da outra chega pelo bus, pelo estado ou por parâmetro dado pela raiz de composição;
 *   main.js e inicio/       raiz de composição: importam tudo.
 * Os pacotes compartilhados ficam em pastas próprias no app montado (nucleo/, plataforma/, interface/, modulos/, docs/adr/0009);
 * as regras valem pelo caminho lógico de cada arquivo (logico(): nucleo/util/x.js conta como js/nucleo/util/x.js,
 * interface/componentes/ como componentes/), o mesmo de antes da divisão em pacotes.
 * Qualquer violação falha o teste. Os desvios conhecidos (docs/ARQUITETURA.md, seção 12) ficam em DESVIOS; um desvio que deixou
 * de existir vira aviso, para sair da lista. */
const fs = require('fs'), path = require('path');
const { afirmar } = require('../lib');

const RAIZ = path.resolve(__dirname, '../..');
const CAMADAS = ['nucleo', 'catalogos', 'persistencia', 'ui', 'editores', 'inicio', 'main.js'];
const COMPOSICAO = ['inicio', 'main.js'];
/** Arquivos pelos quais o resto do app usa os editores (o interior de cada editor é dele) */
const ENTRADA = /^js\/editores\/(temas\/(editor-temas|previa)|galeria\/galeria|configuracoes\/(janela|montar|item-lista|configuracoes-edicao|apoio)|modelos\/editor-modelos|imagens\/imagens-encontradas-janela|propriedades-camada\/propriedades-camada)\.js$/;
/** Dívida conhecida (docs/ARQUITETURA.md, seção 12): [origem, destino, sinal], prefixos de caminho na árvore montada; o desvio só vale
 *  no app que tem o `sinal` (por padrão, o destino) */
const DESVIOS = [
    ['js/report/', 'js/mapas/'],                 // photo: o relatório desenha o mapa com o código da seção Mapas
    ['js/catalogos/', 'js/persistencia/', 'js/catalogos/temas.js'],   // temas e mapas base: a lista junta os oficiais e os do usuário
    ['js/catalogos/', 'componentes/'],           // temas e mapas base: a carga preenche o <select> e avisa por toast
];
/** O núcleo não fala com o navegador (o DOMParser é só um leitor de XML e fica liberado) */
const NAVEGADOR = /\b(document|window|localStorage|sessionStorage|indexedDB|navigator)\s*\.|\b(fetch|createImageBitmap)\s*\(|\bnew\s+XMLHttpRequest\b/;

function listar(dir) {
    const d = path.join(RAIZ, dir);
    if (!fs.existsSync(d)) return [];
    return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name === 'vendor' ? [] : e.isDirectory() ? listar(dir + '/' + e.name) : e.name.endsWith('.js') ? [dir + '/' + e.name] : []);
}
/** Caminho lógico (o de antes dos pacotes) de um arquivo do app montado */
function logico(rel) {
    if (rel.startsWith('base/')) rel = rel.slice('base/'.length);   // os pacotes compartilhados ficam em base/ no app montado
    if (rel.startsWith('nucleo/')) return 'js/' + rel;
    if (rel.startsWith('interface/componentes/')) return rel.slice('interface/'.length);
    for (const p of ['plataforma/', 'interface/', 'modulos/']) if (rel.startsWith(p)) return 'js/' + rel.slice(p.length);
    return rel;
}
/** Código sem comentários (os comentários citam document., fetch( etc. ao explicar) */
const semComentarios = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
/** Imports locais do arquivo (relativos e #pacote/), resolvidos na árvore montada (ex.: nucleo/util/bus.js) */
function importsDe(arq) {
    const texto = semComentarios(fs.readFileSync(path.join(RAIZ, arq), 'utf8'));
    return [...texto.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]((?:\.{1,2}|#[a-z]+)\/[^'"]+)['"]/g)]
        .map(m => m[1].startsWith('#') ? 'base/' + m[1].slice(1) : path.posix.normalize(path.posix.join(path.posix.dirname(arq), m[1])));
}
/** Pasta de topo dentro de js/ ('main.js' para o próprio main), ou null fora de js/ */
const topo = (rel) => rel.startsWith('js/') ? rel.split('/')[1] : null;
const ehSecao = (t) => t !== null && !CAMADAS.includes(t);

module.exports = {
    nome: 'Arquitetura: camadas, seções independentes, editores isolados e núcleo sem navegador',
    async run() {
        const achadas = [], desviosVistos = new Set();
        const reais = ['js', 'base/nucleo', 'base/plataforma', 'base/interface', 'base/modulos'].flatMap(listar);
        const logicos = reais.map(logico);
        for (const real of reais) {
            const arq = logico(real), de = topo(arq), comp = arq.startsWith('componentes/');
            if (de === 'nucleo' && NAVEGADOR.test(semComentarios(fs.readFileSync(path.join(RAIZ, real), 'utf8'))))
                achadas.push(`${real} usa o navegador (DOM, fetch ou armazenamento): leve para catalogos/, persistencia/ ou ui/`);
            if (COMPOSICAO.includes(de)) continue;
            for (const alvoReal of importsDe(real)) {
                const alvo = logico(alvoReal);
                const para = topo(alvo), alvoComp = alvo.startsWith('componentes/');
                const falha = (motivo) => {
                    const d = DESVIOS.find(([o, p]) => arq.startsWith(o) && alvo.startsWith(p));
                    if (d) desviosVistos.add(d); else achadas.push(`${real} → ${alvoReal}: ${motivo}`);
                };
                if (comp) { if (!alvoComp && para !== 'nucleo') falha('componentes/ só importa de componentes/ e nucleo/'); continue; }
                if (de === 'nucleo' && para !== 'nucleo') falha('nucleo/ só importa de nucleo/');
                else if ((de === 'catalogos' || de === 'persistencia') && para !== 'nucleo' && para !== de) falha(`${de}/ só importa de nucleo/ e de ${de}/`);
                else if (de === 'editores') {
                    const mesma = para === 'editores' && alvo.split('/')[2] === arq.split('/')[2];
                    if (!alvoComp && para !== 'nucleo' && !mesma) falha('editores/ só importa de nucleo/, componentes/ e da própria pasta');
                } else if (para === 'editores' && !ENTRADA.test(alvo)) falha('fora de editores/, use só os arquivos de entrada do editor');
                else if (COMPOSICAO.includes(para)) falha('ninguém importa da raiz de composição');
                else if (ehSecao(de) && ehSecao(para) && para !== de) falha(`uma seção não importa a seção ${para}/ (use o bus, o estado ou um parâmetro dado pelo main.js)`);
            }
        }
        afirmar.ok(!achadas.length, `${achadas.length} dependência(s) proibida(s):\n  ` + achadas.join('\n  '));
        // DESVIOS vale para todos os apps: um par cujo sinal existe neste app, mas que ninguém usa, vira aviso
        const avisos = DESVIOS.filter(d => !desviosVistos.has(d) && logicos.some(l => l.startsWith(d[2] || d[1])))
            .map(([o, p]) => `desvio "${o} → ${p}" não existe mais: tire-o de DESVIOS e do CLAUDE.md (seção 12)`);
        return { avisos };
    }
};

/* Aplicativo web (PWA), não extensão (docs/ARQUITETURA.md, seção 3, regra 7):
 *   - manifest.webmanifest com nome, versão, start_url app.html, modo standalone e ícones que existem;
 *   - sw.js na raiz e app.html com o manifesto e a política de segurança (CSP: só scripts do próprio site, sem eval);
 *   - nenhum código usa APIs de extensão (chrome.*) nem arquivos de extensão (manifest.json, background.js). */
const fs = require('fs'), path = require('path');
const { afirmar } = require('../lib');

const RAIZ = path.resolve(__dirname, '../..');
const ler = (a) => fs.readFileSync(path.join(RAIZ, a), 'utf8');

function listar(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
        const p = path.join(dir, e.name);
        return e.isDirectory() ? (['vendor', 'tests'].includes(e.name) && dir === RAIZ ? [] : listar(p)) : [p];
    });
}
/** Código sem comentários */
const semComentarios = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

module.exports = {
    nome: 'PWA: manifesto, service worker, CSP e nenhuma API de extensão',
    async run() {
        const m = JSON.parse(ler('manifest.webmanifest'));
        afirmar.ok(m.name && m.short_name && /^\d+\.\d+\.\d+$/.test(m.version), 'manifesto com nome e versão');
        afirmar.igual([m.start_url, m.display], ['app.html', 'standalone'], 'abre app.html como aplicativo');
        // o id identifica o app instalado e é resolvido a partir da raiz do domínio, não da pasta do app: "./" daria o mesmo id
        // aos dois apps (instalar um substituía o outro, com um só ícone). Cada app usa o nome da própria pasta (emilayout, emiphoto).
        afirmar.igual(m.id, path.basename(RAIZ), 'id do manifesto = nome da pasta do app');
        const tamanhos = m.icons.map(i => i.sizes);
        afirmar.ok(tamanhos.includes('192x192') && tamanhos.includes('512x512'), 'ícones 192 e 512 (exigidos para instalar)');
        m.icons.forEach(i => afirmar.ok(fs.existsSync(path.join(RAIZ, i.src)), 'ícone existe: ' + i.src));

        afirmar.ok(fs.existsSync(path.join(RAIZ, 'sw.js')), 'service worker na raiz');
        const html = ler('app.html');
        afirmar.ok(/<link rel="manifest" href="manifest.webmanifest">/.test(html), 'app.html aponta o manifesto');
        const csp = (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || '';
        // único script escrito no HTML: o import map (docs/adr/0013), liberado na CSP pelo hash do conteúdo, e nenhum outro
        const mapas = [...html.matchAll(/<script type="importmap">([\s\S]*?)<\/script>/g)].map(m => m[1]);
        afirmar.igual(mapas.length, 1, 'app.html com um import map');
        const hash = 'sha256-' + require('crypto').createHash('sha256').update(mapas[0]).digest('base64');
        afirmar.ok(new RegExp(`script-src 'self' '${hash.replace(/[+/=]/g, '\\$&')}'(;|$)`).test(csp) && /object-src 'none'/.test(csp),
            `CSP só com scripts do próprio site e o hash do import map (${hash}): ` + csp);
        const imports = JSON.parse(mapas[0]).imports;
        afirmar.igual(imports, { '#nucleo/': './base/nucleo/', '#plataforma/': './base/plataforma/', '#interface/': './base/interface/', '#modulos/': './base/modulos/' }, 'import map: um #pacote/ por pacote compartilhado');
        afirmar.igual(JSON.parse(ler('package.json')).imports, Object.fromEntries(Object.entries(imports).map(([k, v]) => [k + '*', v + '*'])), 'package.json do app (Node) igual ao import map');
        afirmar.ok(html.indexOf('type="importmap"') < html.indexOf('type="module"'), 'import map antes do primeiro módulo');
        const semMapa = html.replace(/<script type="importmap">[\s\S]*?<\/script>/, '');
        afirmar.ok(!/<script(?![^>]*\bsrc=)[^>]*>/.test(semMapa) && !/\son[a-z]+="/.test(html), 'app.html sem outro script embutido nem on*= (a CSP os bloqueia)');

        for (const f of ['manifest.json', 'background.js', 'rules.json'])
            afirmar.ok(!fs.existsSync(path.join(RAIZ, f)), 'arquivo de extensão: ' + f);
        const usam = listar(RAIZ).filter(p => p.endsWith('.js') && /\bchrome\s*\.|\b(eval|Function)\s*\(/.test(semComentarios(fs.readFileSync(p, 'utf8'))))
            .map(p => path.relative(RAIZ, p));
        afirmar.igual(usam, [], 'código sem chrome.*, eval nem new Function');
        // funções da extensão que pediam acesso ao servidor (chrome.permissions): uma chamada esquecida só quebra quando roda
        const ANTIGAS = /\b(garantirAcesso|authorizeOrigin|autorizar|fetchMapTile|MAP_IS_EXT)\b/;
        const restos = listar(RAIZ).filter(p => p.endsWith('.js') && ANTIGAS.test(semComentarios(fs.readFileSync(p, 'utf8'))))
            .map(p => path.relative(RAIZ, p));
        afirmar.igual(restos, [], 'código sem as funções de permissão da extensão');
    }
};

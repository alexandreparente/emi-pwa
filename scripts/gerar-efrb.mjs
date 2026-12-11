#!/usr/bin/env node
/**
 * Gera arquivos .efrb (roadgraph-router) usando a bbox de cada UF em ibge_brasil_ufe_bbox.geojson
 * (coloque este script em scripts/efrb/, ao lado do GeoJSON). Tudo se controla com --rede:
 *   --rede PB                 rede de uma UF (PB.efrb)
 *   --rede PB,PE,CE           uma rede por UF listada (PB.efrb, PE.efrb, CE.efrb)
 *   --rede Nordeste           rede da região (Nordeste.efrb); aceita várias: --rede Norte,Nordeste
 *   --rede PB,PE,CE,RN --uniao   UMA rede só abrangendo as UFs listadas (PB-PE-CE-RN.efrb)
 * Sem --rede, gera todas as UFs, uma por arquivo. Rede de região ou de --uniao é a bbox que envolve as UFs.
 *
 * Etapas (todas idempotentes; o que já existe é reaproveitado):
 *   1. baixa brazil-latest.osm.pbf da Geofabrik (só se --entrada não for informada), com retomada;
 *   2. osmium tags-filter: mantém só vias, restrições de conversão e balsas (arquivo bem menor);
 *   3. para cada alvo (uma UF, ou a rede/região inteira), em sequência (nunca em paralelo):
 *        osmium extract -b (PBF do alvo a partir do filtrado) -> [--offroad: reetiqueta track] -> roadgraph-compile
 *        -> apaga o PBF do alvo, medindo tempo e pico de RAM da compilação.
 *   Uma rede de várias UFs é compilada de uma vez, então o pico de RAM é o da rede inteira (aumente --max-memory-mb).
 *
 * --offroad: o perfil car do roadgraph-compile ignora highway=track (e path, footway...) e vias route=ferry. Com --offroad,
 * cada PBF passa por um passo que troca highway=track e route=ferry (sem highway) por highway=unclassified (35 km/h no perfil
 * car; as regras de acesso, mão única e restrições continuam valendo) e o arquivo sai como <nome>-offroad.efrb (ex.:
 * PB-offroad.efrb). Só balsas de carro entram (motorcar=yes ou motor_vehicle=yes); as demais ficam de fora. Só track e
 * balsas mudam: path, footway etc. seguem fora do grafo. O passo usa pyosmium (pip install osmium, ou apt install python3-pyosmium).
 *
 * Exemplos:
 *   node gerar-efrb.mjs --entrada ~/Downloads/nordeste-261204.osm.pbf --saida ~/efrb
 *   node gerar-efrb.mjs --rede PB,PE --max-memory-mb 3072          # baixa o Brasil e faz PB.efrb e PE.efrb
 *   node gerar-efrb.mjs --entrada nordeste.osm.pbf --simular  # só mostra o que faria
 *   node gerar-efrb.mjs --entrada nordeste.osm.pbf --rede Nordeste --offroad --tracktype-maximo 4
 *   node gerar-efrb.mjs --entrada nordeste.osm.pbf --rede PB,PE,CE,RN --uniao --max-memory-mb 8192
 *   node gerar-efrb.mjs --entrada ./OSM/norte-261204.osm.pbf --saida ../dist/efrb/ --rede Norte --offroad
 *
 * Requer: node 18+, npx, osmium-tool e, para o download, curl; para --offroad, python3 com pyosmium. Para medir o pico de memória usa /usr/bin/time (GNU time).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const URL_BRASIL = 'https://download.geofabrik.de/south-america/brazil/brazil-latest.osm.pbf';
const PACOTE = 'roadgraph-router-v2';
// Margem para considerar que a bbox da UF está dentro da área coberta pelo PBF de entrada (graus).
const TOLERANCIA_GRAUS = 0.25;
const FILTROS_OSM = ['w/highway', 'w/route=ferry', 'r/type=restriction'];

const AJUDA = `Uso: node gerar-efrb.mjs [opções]

  --entrada <arq.osm.pbf>   PBF de entrada (padrão: baixa o Brasil inteiro da Geofabrik)
  --saida <pasta>           Pasta dos .efrb (padrão: ./efrb-saida)
  --rede <itens>            Gera a rede de cada item da lista, um .efrb por item. Item = UF (PB) ou região
                            (Norte, Nordeste, Sudeste, Sul, Centro-oeste). Ex.: --rede PB | --rede PB,PE,CE | --rede Nordeste
                            (padrão sem --rede: todas as UFs, uma por arquivo; com --entrada, só as que cabem no PBF)
  --uniao                   Com --rede, junta tudo numa rede só, cobrindo a união das bboxes (PB,PE,CE,RN -> PB-PE-CE-RN.efrb)
  --nome <nome>             Nome do arquivo (sem extensão) quando a saída é um .efrb só
  --geojson <arq>           GeoJSON das bboxes (padrão: ao lado deste script)
  --perfil <car|...>        Perfil do roadgraph-compile (padrão: car)
  --compressao <gzip|...>   Compressão do roadgraph-compile (padrão: gzip)
  --max-memory-mb <MB>      Limite de memória (heap) do Node no roadgraph-compile (--max-old-space-size) (padrão: 4096)
                            --heap-mb é o mesmo que --max-memory-mb
  --estrategia <nome>       Estratégia do osmium extract: complete_ways, smart ou simple (padrão: complete_ways)
  --sem-filtro              Não roda o osmium tags-filter
  --offroad                 Gera <nome>-offroad.efrb: highway=track e route=ferry com motorcar/motor_vehicle=yes viram unclassified (35 km/h)
  --tracktype-maximo <1-5>  Com --offroad, só aceita track até esse grau (grade5 = pior estado) (padrão: 5)
  --manter-pbf              Não apaga os PBFs intermediários
  --forcar                  Refaz mesmo o que já existe
  --simular                 Só imprime os comandos
  --ajuda                   Esta mensagem`;

function erro(msg) { console.error(`Erro: ${msg}`); process.exit(1); }

// ---------- argumentos ----------
const COM_VALOR = new Set(['entrada', 'saida', 'rede', 'nome', 'geojson', 'perfil', 'compressao', 'heap-mb', 'estrategia', 'tracktype-maximo']);
const ALIAS = { 'max-memory-mb': 'heap-mb' }; // nome da opção na linha de comando -> chave em o
const BOOLEANAS = new Set(['forcar', 'manter-pbf', 'sem-filtro', 'offroad', 'uniao', 'simular', 'ajuda']);

function lerArgs(argv) {
    const o = { saida: 'efrb-saida', geojson: path.join(aqui, 'ibge_brasil_ufe_bbox.geojson'),
        perfil: 'car', compressao: 'gzip', 'heap-mb': '4096', estrategia: 'complete_ways', 'tracktype-maximo': '5' };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (!a.startsWith('--')) erro(`argumento inesperado: ${a}\n\n${AJUDA}`);
        const eq = a.indexOf('=');
        const nomeOpcao = eq < 0 ? a.slice(2) : a.slice(2, eq);
        const k = ALIAS[nomeOpcao] ?? nomeOpcao;
        let v = eq < 0 ? undefined : a.slice(eq + 1);
        if (BOOLEANAS.has(k)) o[k] = true;
        else if (COM_VALOR.has(k)) {
            v ??= argv[++i];
            if (v === undefined) erro(`--${nomeOpcao} precisa de um valor`);
            o[k] = v;
        } else erro(`opção desconhecida: --${k}\n\n${AJUDA}`);
    }
    return o;
}

// ---------- utilidades ----------
const dur = (ms) => { const s = Math.round(ms / 1000); return s >= 60 ? `${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}s` : `${s}s`; };
const mb = (bytes) => `${(bytes / 1048576).toFixed(1)} MB`;
const gb = (kb) => `${(kb / 1048576).toFixed(2)} GB`;
const existe = (p) => fs.existsSync(p);

function temComando(nome) {
    const r = spawnSync(nome, ['--version'], { stdio: 'ignore' });
    return !(r.error && r.error.code === 'ENOENT');
}

function executar(cmd, args, { env, simular } = {}) {
    console.log(`\n$ ${[cmd, ...args].map(a => /[\s,]/.test(a) ? JSON.stringify(a) : a).join(' ')}`);
    if (simular) return 0;
    const r = spawnSync(cmd, args, { stdio: 'inherit', env: env ? { ...process.env, ...env } : process.env });
    if (r.error) erro(`falha ao executar ${cmd}: ${r.error.message}`);
    if (r.signal) {
        console.error(`\n${cmd} foi encerrado pelo sistema (${r.signal})${r.signal === 'SIGKILL' ? ': provavelmente faltou memória' : ''}.`);
        return 128 + (os.constants.signals[r.signal] || 0);
    }
    return r.status ?? 1;
}

function percorrerCoordenadas(c, fn) {
    if (typeof c[0] === 'number') fn(c); else for (const x of c) percorrerCoordenadas(x, fn);
}

// ---------- UFs ----------
function lerUfs(arquivo) {
    if (!existe(arquivo)) erro(`GeoJSON não encontrado: ${arquivo}`);
    const dados = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
    return dados.features.map(f => {
        let minLon = Infinity, minLat = Infinity, maxLon = -Infinity, maxLat = -Infinity;
        percorrerCoordenadas(f.geometry.coordinates, ([lon, lat]) => {
            minLon = Math.min(minLon, lon); maxLon = Math.max(maxLon, lon);
            minLat = Math.min(minLat, lat); maxLat = Math.max(maxLat, lat);
        });
        const r = (n) => Number(n.toFixed(6));
        return { sigla: String(f.properties.sigla_uf).toUpperCase(), nome: f.properties.nm_estado,
            regiao: f.properties.nm_regiao, bbox: [r(minLon), r(minLat), r(maxLon), r(maxLat)],
            area: (maxLon - minLon) * (maxLat - minLat) };
    }).sort((a, b) => a.area - b.area); // menores primeiro: valida rápido e deixa SP/MG/BA/AM/PA por último
}

// bbox do cabeçalho do PBF (a Geofabrik preenche); null se não houver.
function bboxDoArquivo(pbf) {
    const r = spawnSync('osmium', ['fileinfo', '-g', 'header.boxes', pbf], { encoding: 'utf8' });
    if (r.status !== 0) return null;
    const n = (r.stdout.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
    return n.length >= 4 ? n.slice(0, 4) : null;
}

function coberta(bboxUf, bboxArq) {
    const t = TOLERANCIA_GRAUS;
    return bboxUf[0] >= bboxArq[0] - t && bboxUf[1] >= bboxArq[1] - t && bboxUf[2] <= bboxArq[2] + t && bboxUf[3] <= bboxArq[3] + t;
}

// Une retângulos [minLon,minLat,maxLon,maxLat] (podem se sobrepor) em retângulos disjuntos que cobrem exatamente a mesma
// área: varre faixas verticais entre as longitudes dos retângulos e junta faixas vizinhas iguais.
function unirRetangulos(bboxes) {
    const xs = [...new Set(bboxes.flatMap(b => [b[0], b[2]]))].sort((a, b) => a - b);
    const abertos = new Map(), prontos = [];
    for (let i = 0; i < xs.length - 1; i++) {
        const x0 = xs[i], x1 = xs[i + 1];
        const faixas = bboxes.filter(b => b[0] <= x0 && b[2] >= x1).map(b => [b[1], b[3]]).sort((a, b) => a[0] - b[0]);
        const unidas = [];
        for (const f of faixas) {
            const u = unidas[unidas.length - 1];
            if (u && f[0] <= u[1]) u[1] = Math.max(u[1], f[1]); else unidas.push([...f]);
        }
        const chaves = new Set(unidas.map(u => u.join()));
        for (const [k, r] of abertos) if (!chaves.has(k)) { prontos.push(r); abertos.delete(k); }
        for (const u of unidas) {
            const k = u.join();
            if (abertos.has(k)) abertos.get(k)[2] = x1; else abertos.set(k, [x0, u[0], x1, u[1]]);
        }
    }
    return [...prontos, ...abertos.values()];
}

// MultiPolygon GeoJSON (anéis anti-horários) para o osmium extract -p.
function poligonoGeoJSON(retangulos) {
    return { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon',
        coordinates: retangulos.map(([x0, y0, x1, y1]) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]]) } };
}

// ---------- reetiquetar track (--offroad) ----------
const SCRIPT_RETAGUEAR = `import re
import sys
import osmium

entrada, saida, max_grade = sys.argv[1], sys.argv[2], int(sys.argv[3])
contagem = {'reetiquetadas': 0, 'ignoradas': 0, 'balsas': 0, 'balsas_ignoradas': 0}


def aceita(tags):
    m = re.fullmatch(r'grade([1-5])', tags.get('tracktype', ''))
    return not m or int(m.group(1)) <= max_grade


def balsa_de_carro(tags):
    # Só entra balsa marcada como transportadora de carro (wiki OSM Pt:Tag:route=ferry): motorcar=yes ou motor_vehicle=yes.
    # motorcar, mais específica, tem precedência sobre motor_vehicle. Sem tag de veículo, ou com 'no', a balsa fica de fora.
    return (tags.get('motorcar') or tags.get('motor_vehicle')) == 'yes'


class Reetiquetar(osmium.SimpleHandler):
    def __init__(self, escritor):
        super().__init__()
        self.e = escritor

    def node(self, n):
        self.e.add_node(n)

    def way(self, w):
        if w.tags.get('highway') == 'track':
            if aceita(w.tags):
                tags = {t.k: t.v for t in w.tags}
                tags['highway'] = 'unclassified'
                tags['original_highway'] = 'track'
                self.e.add_way(w.replace(tags=tags))
                contagem['reetiquetadas'] += 1
                return
            contagem['ignoradas'] += 1
        elif w.tags.get('route') == 'ferry' and 'highway' not in w.tags:
            if balsa_de_carro(w.tags):
                tags = {t.k: t.v for t in w.tags if t.k != 'route'}
                tags['highway'] = 'unclassified'
                tags['original_route'] = 'ferry'
                self.e.add_way(w.replace(tags=tags))
                contagem['balsas'] += 1
                return
            contagem['balsas_ignoradas'] += 1
        self.e.add_way(w)

    def relation(self, r):
        self.e.add_relation(r)


escritor = osmium.SimpleWriter(saida)
Reetiquetar(escritor).apply_file(entrada)
escritor.close()
print(f"{contagem['reetiquetadas']} vias track viraram unclassified; {contagem['ignoradas']} mantidas como track (tracktype acima de grade{max_grade}).")
print(f"{contagem['balsas']} balsas de carro (route=ferry com motorcar/motor_vehicle=yes) viraram unclassified; {contagem['balsas_ignoradas']} balsas sem permissão a carro foram mantidas como balsa.")
`;

// ---------- principal ----------
const o = lerArgs(process.argv.slice(2));
if (o.ajuda) { console.log(AJUDA); process.exit(0); }

const heap = Number(o['heap-mb']);
if (!Number.isFinite(heap) || heap < 512) erro('--max-memory-mb inválido (mínimo 512)');

const todas = lerUfs(o.geojson);
const saida = path.resolve(o.saida);
const trabalho = path.join(saida, '_trabalho');
const arqEfrb = (alvo) => path.join(saida, `${alvo.sigla}${o.offroad ? '-offroad' : ''}.efrb`);
const arqPbf = (alvo) => path.join(trabalho, `${alvo.sigla}.osm.pbf`);

if (!temComando('osmium')) erro('osmium-tool não encontrado (sudo apt install osmium-tool)');
if (!temComando('npx')) erro('npx não encontrado (instale o Node.js)');
const maxGrade = Number(o['tracktype-maximo']);
if (!Number.isInteger(maxGrade) || maxGrade < 1 || maxGrade > 5) erro('--tracktype-maximo deve ser de 1 a 5');
if (o.offroad && spawnSync('python3', ['-c', 'import osmium'], { stdio: 'ignore' }).status !== 0) {
    erro('--offroad precisa de python3 com pyosmium (pip install osmium, ou sudo apt install python3-pyosmium)');
}
fs.mkdirSync(trabalho, { recursive: true });

// 1. entrada
let entrada;
if (o.entrada) {
    entrada = path.resolve(o.entrada);
    if (!existe(entrada)) erro(`arquivo de entrada não encontrado: ${entrada}`);
} else {
    entrada = path.join(trabalho, 'brazil-latest.osm.pbf');
    if (existe(entrada) && !o.forcar) console.log(`Reaproveitando ${entrada} (${mb(fs.statSync(entrada).size)})`);
    else {
        if (!temComando('curl')) erro('curl não encontrado (necessário para baixar)');
        const parcial = `${entrada}.parte`;
        const st = executar('curl', ['-L', '--fail', '--retry', '5', '-C', '-', '-o', parcial, URL_BRASIL], { simular: o.simular });
        if (st !== 0) erro('download falhou; rode de novo para retomar');
        if (!o.simular) fs.renameSync(parcial, entrada);
    }
}

// 2. quais alvos: cada alvo vira um .efrb ({ sigla: nome do arquivo, nome, bbox }).
//    --rede aceita UFs e regiões (UF vira um alvo; região vira um alvo com a união das bboxes de suas UFs).
//    Com --uniao, tudo que foi listado vira um alvo só. Sem --rede: um alvo por UF.
const resolver = (txt) => {
    const t = txt.toLowerCase();
    const uf = todas.find(u => u.sigla.toLowerCase() === t);
    if (uf) return { rotulo: uf.sigla, ufs: [uf] };
    const daRegiao = todas.filter(u => u.regiao.toLowerCase() === t);
    if (daRegiao.length) return { rotulo: daRegiao[0].regiao, ufs: daRegiao };
    return null;
};
const limparNome = (s) => s.trim().replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^-+|-+$/g, '');
const uniaoBbox = (lote) => lote.reduce((b, u) => [Math.min(b[0], u.bbox[0]), Math.min(b[1], u.bbox[1]),
    Math.max(b[2], u.bbox[2]), Math.max(b[3], u.bbox[3])], [Infinity, Infinity, -Infinity, -Infinity]);
// alvo = um .efrb: sigla (nome do arquivo), nome (para o log), bbox que envolve as UFs e os retângulos exatos delas
const alvoDe = (rotulo, ufsDoAlvo) => ({ sigla: rotulo, bbox: uniaoBbox(ufsDoAlvo), retangulos: unirRetangulos(ufsDoAlvo.map(u => u.bbox)),
    nome: ufsDoAlvo.length === 1 ? ufsDoAlvo[0].nome : `${rotulo} (${ufsDoAlvo.map(u => u.sigla).join('+')})` });

if (o.uniao && !o.rede) erro('--uniao só vale junto com --rede');
const bboxArq = o.entrada ? bboxDoArquivo(entrada) : null; // bbox do cabeçalho do PBF de entrada (ou null)
let alvos;
if (o.rede) {
    const itens = [];
    for (const txt of o.rede.split(',').map(s => s.trim()).filter(Boolean)) {
        const r = resolver(txt);
        if (!r) erro(`"${txt}" não é UF nem região (regiões: ${[...new Set(todas.map(u => u.regiao))].join(', ')})`);
        if (!itens.some(i => i.rotulo === r.rotulo)) itens.push(r);
    }
    if (!itens.length) erro('--rede está vazio');
    if (o.uniao) {
        const ufsUniao = [...new Map(itens.flatMap(i => i.ufs).map(u => [u.sigla, u])).values()];
        alvos = [alvoDe(itens.map(i => i.rotulo).join('-'), ufsUniao)];
    } else {
        alvos = itens.map(i => alvoDe(i.rotulo, i.ufs));
    }
    if (o.nome) {
        if (alvos.length !== 1) erro('--nome só vale quando a saída é um arquivo só (uma UF, uma região ou --uniao)');
        const nome = limparNome(o.nome);
        if (!nome) erro('--nome inválido');
        alvos[0] = { ...alvos[0], sigla: nome };
    }
    for (const a of alvos) {
        console.log(`Rede "${a.sigla}": ${a.nome}, bbox ${a.bbox.join(',')}`);
        if (bboxArq && !coberta(a.bbox, bboxArq)) console.log(`Aviso: a bbox de "${a.sigla}" sai da área do PBF (${bboxArq.join(',')}); o que estiver fora ficará sem dados.`);
    }
} else {
    if (o.nome) erro('--nome só vale junto com --rede');
    alvos = todas;
    if (o.entrada) {
        if (bboxArq) {
            const fora = alvos.filter(u => !coberta(u.bbox, bboxArq));
            alvos = alvos.filter(u => coberta(u.bbox, bboxArq));
            console.log(`Área do PBF: ${bboxArq.join(',')}`);
            if (fora.length) console.log(`Puladas (bbox fora da área do PBF; use --rede para forçar): ${fora.map(u => u.sigla).join(' ')}`);
        } else console.log('Aviso: o PBF não informa sua bbox; usando todas as UFs (use --rede para limitar).');
    }
}
if (!alvos.length) erro('nada selecionado');

const pendentes = alvos.filter(u => o.forcar || !existe(arqEfrb(u)));
const prontas = alvos.filter(u => !pendentes.includes(u));
if (prontas.length) console.log(`Já existem (use --forcar para refazer): ${prontas.map(u => u.sigla).join(' ')}`);
if (!pendentes.length) { console.log('Nada a fazer.'); process.exit(0); }
console.log(`A gerar, nesta ordem: ${pendentes.map(u => u.sigla).join(' ')}`);

// 3. filtro
let base = entrada;
if (!o['sem-filtro']) {
    const filtrado = path.join(trabalho, 'filtrado.osm.pbf');
    const atual = existe(filtrado) && fs.statSync(filtrado).mtimeMs >= fs.statSync(entrada).mtimeMs;
    if (atual && !o.forcar) console.log(`Reaproveitando ${filtrado} (${mb(fs.statSync(filtrado).size)})`);
    else {
        const st = executar('osmium', ['tags-filter', entrada, ...FILTROS_OSM, '-o', filtrado, '--overwrite'], { simular: o.simular });
        if (st !== 0) erro('osmium tags-filter falhou');
    }
    base = filtrado;
}

// 4. por alvo (UF, região ou união), em sequência: extrai o PBF do alvo, compila e apaga o PBF.
//    UF cuja bbox cai dentro da área do PBF mas sem dados nele (ex.: DF num PBF do Nordeste) gera um PBF só com cabeçalho.
const usaTime = existe('/usr/bin/time');
if (!usaTime) console.log('Aviso: /usr/bin/time não encontrado; o pico de memória não será medido.');
const env = { NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --max-old-space-size=${heap}`.trim() };
const resumo = [];

for (const alvo of pendentes) {
    console.log(`\n===== ${alvo.sigla} - ${alvo.nome} =====`);
    const pbf = arqPbf(alvo);
    const linha = { alvo: alvo.sigla, status: 'ok', tempo: '-', pico: '-', tamanho: '-' };
    const fechar = (status) => { linha.status = status; resumo.push(linha); console.log(`${alvo.sigla}: ${status}`); };
    const ini = Date.now();

    // 4a. extração (grava em .parte e só então vira o PBF da UF: uma interrupção não deixa arquivo truncado)
    if (o.forcar || !existe(pbf)) {
        const parte = path.join(trabalho, `${alvo.sigla}.parte.osm.pbf`);
        // várias UFs: recorta pela união dos retângulos de cada UF (não pela bbox que as envolve, que traria as UFs do meio)
        const geo = alvo.retangulos?.length > 1 ? path.join(trabalho, `${alvo.sigla}.area.geojson`) : null;
        if (geo) {
            fs.writeFileSync(geo, JSON.stringify(poligonoGeoJSON(alvo.retangulos)));
            console.log(`Área de extração: união de ${alvo.retangulos.length} retângulos (${geo})`);
        }
        const st = executar('osmium', ['extract', ...(geo ? ['-p', geo] : ['-b', alvo.bbox.join(',')]), '-s', o.estrategia, '--overwrite', '-o', parte, base], { simular: o.simular });
        if (geo && !o['manter-pbf']) fs.rmSync(geo, { force: true });
        if (st !== 0) { fs.rmSync(parte, { force: true }); fechar(`FALHA na extração (código ${st})`); continue; }
        if (!o.simular) fs.renameSync(parte, pbf);
    }
    if (!o.simular && fs.statSync(pbf).size < 4096) { fs.rmSync(pbf, { force: true }); fechar('sem dados no PBF de entrada'); continue; }

    // 4b. --offroad: troca track e balsas por unclassified num PBF novo (o PBF original do alvo é apagado depois)
    let pbfCompilar = pbf;
    if (o.offroad) {
        const script = path.join(trabalho, 'reetiquetar-offroad.py');
        fs.writeFileSync(script, SCRIPT_RETAGUEAR);
        pbfCompilar = path.join(trabalho, `${alvo.sigla}.offroad.osm.pbf`);
        fs.rmSync(pbfCompilar, { force: true });
        const st = executar('python3', [script, pbf, pbfCompilar, String(maxGrade)], { simular: o.simular });
        if (st !== 0) { fs.rmSync(pbfCompilar, { force: true }); fechar(`FALHA ao reetiquetar track/balsas (código ${st})`); continue; }
    }

    // 4c. compilação
    const parcial = path.join(trabalho, `${alvo.sigla}.efrb`);
    const medidas = path.join(trabalho, `${alvo.sigla}.time`);
    const compilar = ['npx', '-p', PACOTE, 'roadgraph-compile', pbfCompilar, '--output', parcial,
        '--profile', o.perfil, '--compression', o.compressao, '--bbox', alvo.bbox.join(',')];
    const [cmd, ...args] = usaTime ? ['/usr/bin/time', '-v', '-o', medidas, ...compilar] : compilar;
    const iniCompilar = Date.now();
    const st = executar(cmd, args, { env, simular: o.simular });
    linha.tempo = dur(Date.now() - iniCompilar);
    if (usaTime && existe(medidas)) {
        const m = fs.readFileSync(medidas, 'utf8').match(/Maximum resident set size \(kbytes\): (\d+)/);
        if (m) linha.pico = gb(Number(m[1]));
        fs.rmSync(medidas, { force: true });
    }
    if (pbfCompilar !== pbf && !o['manter-pbf']) fs.rmSync(pbfCompilar, { force: true });
    if (st !== 0) { fs.rmSync(parcial, { force: true }); fechar(`FALHA na compilação (código ${st})`); continue; }
    if (!o.simular) {
        fs.renameSync(parcial, arqEfrb(alvo));
        linha.tamanho = mb(fs.statSync(arqEfrb(alvo)).size);
        if (!o['manter-pbf']) fs.rmSync(pbf, { force: true });
    }
    resumo.push(linha);
    console.log(`${alvo.sigla}: ok, extração + compilação em ${dur(Date.now() - ini)}, compilação ${linha.tempo}, pico ${linha.pico}, ${linha.tamanho}`);
}

const bom = (r) => r.status === 'ok' || r.status.startsWith('sem dados');
console.log('\n===== Resumo =====');
const larg = Math.max(4, ...resumo.map(r => r.alvo.length));
console.log(`${'Rede'.padEnd(larg)} tempo     pico RAM   tamanho    status`);
for (const r of resumo) console.log(`${r.alvo.padEnd(larg)} ${r.tempo.padEnd(9)} ${r.pico.padEnd(10)} ${r.tamanho.padEnd(10)} ${r.status}`);
if (!o['manter-pbf'] && !o.simular && resumo.every(bom)) console.log(`\nArquivos finais em ${saida}`);
process.exit(resumo.every(bom) ? 0 : 1);

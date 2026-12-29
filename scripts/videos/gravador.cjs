/* Gravador dos vídeos do guia do usuário (site/guia/videos). Abre o app montado (dist/) no Chrome, move um cursor
 * ampliado, destaca os cliques, mostra as legendas e grava a tela. O padrão está em PADRAO.md; quem o usa é gravar.cjs. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const RAIZ = path.resolve(__dirname, '../..');
const { chromium } = require('playwright');
const servidor = require(path.join(RAIZ, 'packages/testes/tests/servidor.cjs'));

/** Telas do padrão: a pequena é a do EMIMap; a grande, a do EMILayout e do EMIPhoto */
const TELAS = {
    pequena: { largura: 400, altura: 760, escala: 2 },
    grande: { largura: 1152, altura: 648, escala: 1.5 }
};

/** Roda na página: cria o cursor, o destaque do clique e a legenda, sempre por cima das janelas do app */
function injetar(toque) {
    const css = document.createElement('style');
    css.textContent = `.gv{position:fixed;inset:auto;margin:0;border:0;padding:0;background:none;overflow:visible;pointer-events:none}
    .gv::backdrop{display:none}
    #gv-cur{left:0;top:0;width:34px;height:34px}
    #gv-cur svg{position:absolute;left:0;top:0;width:34px;height:34px;filter:drop-shadow(0 1px 2px rgba(0,0,0,.45))}
    #gv-cur i,#gv-cur b{position:absolute;left:-24px;top:-24px;width:56px;height:56px;border-radius:50%;box-sizing:border-box}
    #gv-cur i{background:rgba(255,205,7,.28);border:2px solid rgba(255,190,0,.9)}
    #gv-cur b{border:4px solid #1351b4;opacity:0}
    #gv-leg{left:50%;bottom:9px;transform:translateX(-50%);background:#0c326f;color:#fff;font:600 18px/1.35 Rawline,system-ui,sans-serif;padding:8px 22px;border-radius:8px;box-shadow:0 3px 12px rgba(0,0,0,.35);white-space:nowrap}
    .gv-toque#gv-cur svg{display:none}
    .gv-toque#gv-cur i,.gv-toque#gv-cur b{left:-23px;top:-23px;width:46px;height:46px}
    .gv-toque#gv-cur i{background:rgba(255,205,7,.45);border-width:3px}
    .gv-toque#gv-leg{font-size:14px;padding:7px 14px;top:8px;bottom:auto;white-space:normal;width:max-content;max-width:96vw;text-align:center;box-sizing:border-box}`;
    document.head.append(css);
    const cursor = document.createElement('div');
    cursor.id = 'gv-cur';
    cursor.innerHTML = '<i></i><b></b><svg viewBox="0 0 24 24"><path d="M3 1.5v18.2l4.9-4.6 3.1 7 3.3-1.5-3.1-6.8h6.9z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    const legenda = document.createElement('div');
    legenda.id = 'gv-leg';
    for (const e of [legenda, cursor]) { e.className = 'gv' + (toque ? ' gv-toque' : ''); e.popover = 'manual'; document.body.append(e); }
    cursor.showPopover();
    let x = innerWidth * .5, y = innerHeight * .55;
    const por = () => { cursor.style.transform = `translate(${x}px,${y}px)`; };
    por();
    // uma janela <dialog> aberta fica por cima: reabrir os popovers os devolve ao topo
    const topo = () => { for (const e of [legenda, cursor]) if (e.matches(':popover-open')) { e.hidePopover(); e.showPopover(); } };
    new MutationObserver(topo).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
    window.__gv = {
        ir: (x1, y1, ms) => new Promise(ok => {
            const x0 = x, y0 = y, t0 = performance.now();
            const quadro = t => {
                const k = Math.min(1, Math.max(0, (t - t0) / ms)), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
                x = x0 + (x1 - x0) * e; y = y0 + (y1 - y0) * e; por();
                if (k < 1) requestAnimationFrame(quadro); else ok();
            };
            requestAnimationFrame(quadro);
        }),
        clique: (ms = 480) => { cursor.querySelector('b').animate([{ opacity: 1, transform: 'scale(.35)' }, { opacity: 0, transform: 'scale(1.5)' }], { duration: ms }); },
        legenda: t => { legenda.textContent = t; if (!legenda.matches(':popover-open')) legenda.showPopover(); topo(); }
    };
}

/**
 * Abre o app e devolve as ações de um roteiro.
 * `instalado`: com o service worker, que serve os complementos. `mostra` (iniciar): sem o cursor e com a capa no primeiro quadro.
 * @param {{app:'map'|'layout'|'photo', tela?:'pequena'|'grande', gps?:{latitude:number,longitude:number,accuracy:number}, instalado?:boolean}} o
 */
async function abrir({ app, tela = 'grande', gps, instalado = false }) {
    const { largura, altura, escala } = TELAS[tela], pequena = tela === 'pequena';
    const srv = await servidor.servir({ raiz: path.join(RAIZ, 'dist', 'emi' + app), indice: 'app.html' });
    const navegador = await chromium.launch({ channel: 'chrome', args: ['--force-device-scale-factor=' + escala, `--window-size=${largura},${altura + 87}`] });
    const contexto = await navegador.newContext({
        ...(pequena ? { viewport: { width: largura, height: altura }, deviceScaleFactor: escala, isMobile: true, hasTouch: true } : { viewport: null }),
        ...(gps ? { permissions: ['geolocation'], geolocation: gps } : {}),
        serviceWorkers: instalado ? 'allow' : 'block', locale: 'pt-BR', timezoneId: 'America/Recife'
    });
    const page = await contexto.newPage(), erros = [];
    page.on('pageerror', e => erros.push(e.message));
    // guarda o mapa do EMIMap: dá a posição na tela de uma coordenada
    const pronto = async () => {
        await page.waitForFunction(() => document.querySelectorAll('.br-select').length > 0);
        await page.waitForTimeout(1200);   // os campos do painel são ligados depois dos catálogos; antes disso, um arquivo posto no campo se perde
        if (app === 'map') await page.evaluate(async () => { window.__mapa = (await import('./js/mapa/mapa.js')).mapaAberto; });
    };
    await page.goto(srv.url + '/app.html');
    await pronto();

    const espera = ms => page.waitForTimeout(ms);
    let pos = [largura * .5, altura * .55], cdp, quadros = [], cortes = [], inicioCorte = null, capaInicial = false;
    const agora = () => Date.now() / 1000;

    const G = {
        page, espera, pequena, erros,
        gps: p => contexto.setGeolocation(p),
        /** Clique direto, sem cursor: para a preparação, fora do vídeo */
        js: sel => page.evaluate(s => document.querySelector(s).click(), sel),
        /** Valor direto num campo, sem cursor: para a preparação */
        valor: (id, v) => page.evaluate(([i, v]) => {
            const e = document.getElementById(i); e.value = v;
            for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true }));
        }, [id, v]),
        legenda: t => page.evaluate(t => __gv.legenda(t), t),
        /** Leva o cursor a um seletor ou a um ponto [x, y] da tela */
        async ir(alvo, ms = 550) {
            let p = alvo;
            if (typeof alvo === 'string') {
                const e = page.locator(alvo).first();
                await e.waitFor({ state: 'visible', timeout: 8000 });
                await e.evaluate(el => el.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
                const b = await e.boundingBox();
                p = [b.x + Math.min(b.width / 2, 120), b.y + b.height / 2];
            }
            const anda = page.evaluate(([x, y, m]) => __gv.ir(x, y, m), [...p, ms]);
            const o = pos, t0 = Date.now();
            for (;;) {
                const k = Math.min(1, (Date.now() - t0) / ms), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
                await page.mouse.move(o[0] + (p[0] - o[0]) * e, o[1] + (p[1] - o[1]) * e);
                if (k >= 1) break;
                await new Promise(r => setTimeout(r, 45));
            }
            pos = p;
            await anda;
            return p;
        },
        async clicar(alvo, ms) {
            const p = await G.ir(alvo, ms);
            await espera(100);
            await page.evaluate(() => __gv.clique());
            await page.mouse.click(...p);
            await espera(350);
        },
        /** Menu de contexto: botão direito na tela grande, toque longo na pequena (o navegador gera o mesmo evento) */
        async segurar(alvo, ms) {
            const p = await G.ir(alvo, ms);
            await page.evaluate(m => __gv.clique(m), pequena ? 900 : 480);
            await espera(pequena ? 700 : 100);
            await page.mouse.click(...p, { button: 'right' });
            await espera(400);
        },
        /** Arrasta de um ponto da tela a outro, com o botão (ou o dedo) apertado */
        async arrastar(de, para, ms = 800) {
            await G.ir(de, 550);
            await page.evaluate(() => __gv.clique(700));
            await page.mouse.down(); await espera(250);
            await G.ir(para, ms); await espera(150);
            await page.mouse.up(); await espera(350);
        },
        async digitar(sel, texto) { await page.fill(sel, ''); await page.locator(sel).pressSequentially(texto, { delay: 110 }); },
        /** Escolhe um item de uma lista suspensa do app pelo valor */
        async escolher(id, valor) {
            await G.clicar(`#${id}-ds`);
            await espera(150);
            await G.clicar(`.br-item:has(input[name="${id}-ds"][value="${valor}"])`, 450);
            await espera(350);
        },
        async arquivo(sel, arquivos) {
            const janela = page.waitForEvent('filechooser');
            await G.clicar(sel, 700);
            await (await janela).setFiles(arquivos);
        },
        async rolar(sel) {
            await page.evaluate(s => { const e = document.querySelector(s); (e.closest('.select-field') || e).scrollIntoView({ behavior: 'smooth', block: 'center' }); }, sel);
            await espera(750);
        },
        /** Rola a prévia da folha, devagar, até a página `n` (de 0), mais `dy` pixels; termina quando chega */
        folha: (n, ms, dy = 0) => page.evaluate(([n, ms, dy]) => new Promise(fim => {
            const v = document.querySelector('.report-viewport'), f = [...document.querySelectorAll('.rpage')].filter(e => e.offsetParent)[n];
            const de = v.scrollTop, ate = Math.min(v.scrollHeight - v.clientHeight, de + f.getBoundingClientRect().top - v.getBoundingClientRect().top - 12 + dy), t0 = performance.now();
            (function passo(t) {
                const k = Math.max(0, Math.min(1, (t - t0) / ms)), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
                v.scrollTop = de + (ate - de) * e;
                if (k < 1) requestAnimationFrame(passo); else fim();
            })(t0);
        }), [n, ms, dy]),
        /** Abre ou fecha o painel lateral (só na tela pequena; na grande ele está sempre aberto) */
        async painel() { if (pequena) { await G.clicar('.painel-alternar'); await espera(350); } },
        /** Posição na tela de uma coordenada do mapa do EMIMap */
        ponto: ([lon, lat]) => page.evaluate(([x, y]) => {
            const p = __mapa.tela([x, y]), r = __mapa.elemento.getBoundingClientRect();
            return [r.x + p.x, r.y + p.y];
        }, [lon, lat]),
        /** Recarrega o aplicativo, vazio, como quem o abre de novo; a espera sai do vídeo, com o que `durante` fizer */
        async reabrir(legenda, durante) {
            if (inicioCorte === null) G.cortar();
            await page.reload();
            await pronto();
            await espera(1200);
            if (durante) await durante();
            await page.evaluate(injetar, pequena);
            await page.evaluate(([x, y]) => __gv.ir(x, y, 1), pos);
            await G.legenda(legenda);
            await espera(300);
            G.voltar();
        },
        /** Tira do vídeo o que passar entre cortar() e voltar(): só para espera da internet, e a legenda da figura avisa */
        cortar() { inicioCorte = agora(); },
        voltar() { cortes.push([inicioCorte, agora()]); inicioCorte = null; },

        async iniciar(titulo, mostra = false) {
            capaInicial = mostra;
            await page.evaluate(injetar, pequena);
            if (mostra) await page.addStyleTag({ content: '#gv-cur { display: none !important }' });
            await G.legenda(titulo);
            cdp = await contexto.newCDPSession(page);
            cdp.on('Page.screencastFrame', f => {
                quadros.push([f.metadata.timestamp, f.data]);
                cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
            });
            await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: largura * escala, maxHeight: altura * escala, everyNthFrame: 1 });
            await espera(1100);
        },
        /** Grava o MP4 e a capa (.webp, o último quadro; em `mostra`, um do começo); devolve a duração em segundos */
        async terminar(saida, versao) {
            const fim = agora();
            await cdp.send('Page.stopScreencast');
            const fora = (a, b) => cortes.reduce((s, [i, f]) => s + Math.max(0, Math.min(b, f) - Math.max(a, i)), 0);
            const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'video-'));
            let lista = '';
            quadros.forEach(([t, b], i) => {
                const seg = i + 1 < quadros.length ? quadros[i + 1][0] : Math.max(fim, t + .05), dur = seg - t - fora(t, seg);
                if (dur <= 0) return;
                fs.writeFileSync(`${tmp}/${i}.jpg`, Buffer.from(b, 'base64'));
                lista += `file '${tmp}/${i}.jpg'\nduration ${Math.max(.001, dur).toFixed(4)}\n`;
            });
            const ultimo = `${tmp}/${quadros.length - 1}.jpg`;
            fs.writeFileSync(tmp + '/lista.txt', lista + `file '${ultimo}'\n`);
            const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a]);
            ff('-f', 'concat', '-safe', '0', '-i', tmp + '/lista.txt', '-vf', 'fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p',
                '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-movflags', '+faststart', '-metadata', 'comment=' + versao, '-an', saida);
            ff(...(capaInicial ? ['-ss', '1', '-i', saida, '-frames:v', '1'] : ['-i', ultimo]), '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-quality', '80', saida.replace(/\.mp4$/, '.webp'));
            fs.rmSync(tmp, { recursive: true });
            return duracao(saida);
        },
        async fechar() { await navegador.close(); srv.fechar(); }
    };
    return G;
}

const sonda = (arq, campo) => execFileSync('ffprobe', ['-v', 'error', '-show_entries', campo, '-of', 'csv=p=0', arq]).toString().trim();
const duracao = arq => +sonda(arq, 'format=duration');
const versaoGravada = arq => sonda(arq, 'format_tags=comment');

module.exports = { abrir, duracao, versaoGravada, RAIZ };

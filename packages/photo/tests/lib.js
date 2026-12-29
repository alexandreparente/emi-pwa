/* Infraestrutura dos testes: servidor estático, abertura do app e asserções mínimas. */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const servidor = require('./servidor.cjs');

const RAIZ = path.resolve(__dirname, '..');

/** Serve a pasta do aplicativo numa porta livre de 127.0.0.1 (servidor único do projeto: tests/servidor.cjs). */
const servir = () => servidor.servir({ raiz: RAIZ, indice: 'app.html' });

const espera = (ms) => new Promise(r => setTimeout(r, ms));

/** Erros de página e de console (ignora falhas de rede externas, que não existem no ambiente de teste). */
function coletarErros(page) {
    const erros = [];
    page.on('pageerror', e => erros.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/ERR_TUNNEL|ERR_NAME|ERR_INTERNET|Failed to load resource/.test(m.text())) erros.push(m.text()); });
    return erros;
}

/** Abre o app e devolve a página e a lista de erros. */
async function abrir(ctx, { largura = 1600, altura = 1000 } = {}) {
    const page = await ctx.browser.newPage({ viewport: { width: largura, height: altura } });
    const erros = coletarErros(page);
    await page.goto(ctx.url + '/app.html');
    await page.waitForFunction(() => document.querySelectorAll('.br-select').length > 0, null, { timeout: 15000 });
    return { page, erros };
}

/** Define o valor de um <select> (inclusive o br-select) como o app espera: value + "change". */
async function escolher(page, id, valor) {
    await page.evaluate(([i, v]) => { const s = document.getElementById(i); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, [id, valor]);
}

class Falha extends Error {}
const afirmar = {
    ok(cond, msg) { if (!cond) throw new Falha(msg); },
    igual(real, esperado, msg) { if (JSON.stringify(real) !== JSON.stringify(esperado)) throw new Falha(`${msg}: esperado ${JSON.stringify(esperado)}, obtido ${JSON.stringify(real)}`); },
    perto(real, esperado, tol, msg) { if (!(Math.abs(real - esperado) <= tol)) throw new Falha(`${msg}: esperado ≈${esperado} (±${tol}), obtido ${real}`); },
    semErros(erros) { if (erros.length) throw new Falha('erros no console/página: ' + erros.slice(0, 3).join(' | ')); }
};

/** .zip mínimo: [{ nome, dados, deflate }] (data fixa: 03/12/2026 14:30:12) */
function montarZip(itens) {
    const locais = [], centrais = [];
    let offset = 0;
    const hora = (14 << 11) | (30 << 5) | 6, data = ((2026 - 1980) << 9) | (12 << 5) | 3;
    for (const it of itens) {
        const nome = Buffer.from(it.nome, 'utf8'), bruto = Buffer.from(it.dados || '');
        const comp = it.deflate ? zlib.deflateRawSync(bruto) : bruto;
        const loc = Buffer.alloc(30);
        loc.writeUInt32LE(0x04034b50, 0); loc.writeUInt16LE(20, 4); loc.writeUInt16LE(0x800, 6); loc.writeUInt16LE(it.deflate ? 8 : 0, 8);
        loc.writeUInt16LE(hora, 10); loc.writeUInt16LE(data, 12); loc.writeUInt32LE(comp.length, 18); loc.writeUInt32LE(bruto.length, 22); loc.writeUInt16LE(nome.length, 26);
        const cen = Buffer.alloc(46);
        cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x800, 8); cen.writeUInt16LE(it.deflate ? 8 : 0, 10);
        cen.writeUInt16LE(hora, 12); cen.writeUInt16LE(data, 14); cen.writeUInt32LE(comp.length, 20); cen.writeUInt32LE(bruto.length, 24); cen.writeUInt16LE(nome.length, 28); cen.writeUInt32LE(offset, 42);
        locais.push(loc, nome, comp); centrais.push(cen, nome);
        offset += 30 + nome.length + comp.length;
    }
    const dir = Buffer.concat(centrais), fim = Buffer.alloc(22);
    fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(itens.length, 8); fim.writeUInt16LE(itens.length, 10); fim.writeUInt32LE(dir.length, 12); fim.writeUInt32LE(offset, 16);
    return Buffer.concat([...locais, dir, fim]);
}

module.exports = { RAIZ, servir, espera, abrir, escolher, montarZip, afirmar, Falha };

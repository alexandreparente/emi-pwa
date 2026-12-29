/*
 * Ponte do app Android com a página (posto pelo MainActivity.kt no início do <head> do app.html, antes dos scripts do app).
 * Liga ao Android o que o WebView não faz sozinho, sem mudar o código do app:
 * - downloads: <a download> com blob: ou data: (dom.js baixarArquivo, definições, imagens) → EMINativo, que pergunta
 *   onde salvar. Os bytes vão em partes de base64 (PARTE bytes), para arquivos grandes como o GeoPDF;
 * - escolha de pasta (showDirectoryPicker): o MainActivity não a atende; desligada, o app salva por downloads;
 * - window.print() → impressão do Android (EMINativo.imprimir), no papel do @page da página (o layout tem A3, A4...);
 * Recebe: window.EMINativo (inicio, parte, fim, imprimir). Devolve: nada.
 */
(() => {
    'use strict';
    const nativo = window.EMINativo;
    if (!nativo) return;
    const PARTE = 3 * 256 * 1024;       // múltiplo de 3: cada parte vira base64 sem preenchimento no meio

    /** Bytes → base64, em fatias (String.fromCharCode não aceita arrays enormes) */
    function base64(bytes) {
        let s = '';
        for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        return btoa(s);
    }

    /** Entrega um Blob ao Android, em partes */
    async function salvarBlob(blob, nome) {
        const id = nativo.inicio(nome || 'arquivo', blob.type || 'application/octet-stream');
        for (let i = 0; i < blob.size; i += PARTE) nativo.parte(id, base64(new Uint8Array(await blob.slice(i, i + PARTE).arrayBuffer())));
        nativo.fim(id);
    }

    /** Baixa o que o link aponta (blob:, data: ou do próprio app); erros vão ao console */
    function baixar(a) {
        const nome = a.getAttribute('download') || decodeURIComponent((a.pathname || '').split('/').pop() || '');
        // O fetch começa já, antes que o app revogue o blob: (dom.js revoga depois de alguns segundos)
        fetch(a.href).then(r => r.blob()).then(b => salvarBlob(b, nome)).catch(e => console.error('Não foi possível salvar ' + nome, e));
    }

    const ehDownload = (a) => a instanceof HTMLAnchorElement && a.hasAttribute('download') && a.href;

    // a.click() feito pelo código (o link nem precisa estar na página)
    const clicar = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { return ehDownload(this) ? baixar(this) : clicar.call(this); };

    // clique do usuário num link de download
    document.addEventListener('click', (ev) => {
        const a = ev.target instanceof Element ? ev.target.closest('a[download]') : null;
        if (!a || !ehDownload(a)) return;
        ev.preventDefault();
        baixar(a);
    }, true);

    /** Papel em mm do último @page{size} da página, o que vale (ex.: "297mm 420mm" ou "A4 landscape"); [0, 0] se não houver */
    const ISO = { a0: [841, 1189], a1: [594, 841], a2: [420, 594], a3: [297, 420], a4: [210, 297], a5: [148, 210], letter: [215.9, 279.4] };
    function papelMm() {
        let papel = [0, 0];
        for (const folha of document.styleSheets) {
            let regras;
            try { regras = folha.cssRules; } catch { continue; }
            for (const r of regras) {
                const tam = r instanceof CSSPageRule ? r.style.getPropertyValue('size').trim().toLowerCase() : '';
                if (!tam) continue;
                const mm = tam.match(/^([\d.]+)mm\s+([\d.]+)mm$/);
                if (mm) { papel = [+mm[1], +mm[2]]; continue; }
                const nome = tam.split(/\s+/).find(t => ISO[t]);
                if (nome) { const [l, a] = ISO[nome]; papel = /landscape/.test(tam) ? [a, l] : [l, a]; }
            }
        }
        return papel;
    }

    window.showDirectoryPicker = undefined;

    window.print = () => nativo.imprimir(...papelMm());
})();

/**
 * Versão do aplicativo (comum aos aplicativos que mostram a versão por data-version): lida uma vez do manifesto (manifest.webmanifest, campo `version`, fonte única da versão) por
 * `carregarVersao`, chamada no início do main.js; `appVersion` devolve a versão já lida ('dev' se não deu para ler).
 */
let versao = 'dev';

export async function carregarVersao() {
    try { versao = (await (await fetch('manifest.webmanifest')).json()).version || 'dev'; } catch { versao = 'dev'; }
}

export const appVersion = () => versao;

/** Preenche os textos marcados com data-version="… {v} …" */
export function showVersion() {
    const v = appVersion();
    document.querySelectorAll('[data-version]').forEach(el => {
        el.textContent = el.dataset.version.replace('{v}', v);
    });
}

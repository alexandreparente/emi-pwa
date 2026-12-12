/**
 * Biblioteca pmtiles.js (vendor/pmtiles, script clássico que define `pmtiles`), que vem com o app: carregada na primeira vez
 * que um mapa base PMTiles é usado ou cadastrado.
 *   carregarPmtiles() → promessa com o objeto `pmtiles`
 */
let promessa = null;

export function carregarPmtiles() {
    if (globalThis.pmtiles) return Promise.resolve(globalThis.pmtiles);
    promessa = promessa || new Promise((ok, erro) => {
        const s = document.createElement('script');
        s.src = new URL('../../vendor/pmtiles/pmtiles.js', import.meta.url).href;
        s.onload = () => ok(globalThis.pmtiles);
        s.onerror = () => { promessa = null; erro(new Error('não foi possível carregar a biblioteca de PMTiles')); };
        document.head.appendChild(s);
    });
    return promessa;
}

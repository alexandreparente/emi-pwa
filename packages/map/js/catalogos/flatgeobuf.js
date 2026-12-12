/**
 * Biblioteca flatgeobuf (vendor/flatgeobuf, script clássico que define `flatgeobuf`), que vem com o app: carregada na
 * primeira vez que uma camada FlatGeobuf é carregada, desenhada ou pesquisada.
 *   carregarFlatgeobuf() → promessa com o objeto `flatgeobuf`
 */
let promessa = null;

export function carregarFlatgeobuf() {
    if (globalThis.flatgeobuf) return Promise.resolve(globalThis.flatgeobuf);
    promessa = promessa || new Promise((ok, erro) => {
        const s = document.createElement('script');
        s.src = new URL('../../vendor/flatgeobuf/flatgeobuf-geojson.min.js', import.meta.url).href;
        s.onload = () => ok(globalThis.flatgeobuf);
        s.onerror = () => { promessa = null; erro(new Error('não foi possível carregar a biblioteca de FlatGeobuf')); };
        document.head.appendChild(s);
    });
    return promessa;
}

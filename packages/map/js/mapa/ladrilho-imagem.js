/** Blob de um ladrilho → <img> carregada (lança se não for uma imagem). Usado pelo mapa base com cópia guardada e pelo PMTiles */
export function imagemDoBlob(blob) {
    return new Promise((ok, erro) => {
        const u = URL.createObjectURL(blob), img = new Image();
        img.onload = () => { URL.revokeObjectURL(u); ok(img); };
        img.onerror = () => { URL.revokeObjectURL(u); erro(new Error('ladrilho inválido')); };
        img.src = u;
    });
}

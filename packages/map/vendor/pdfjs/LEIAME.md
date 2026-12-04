# PDF.js 6.5.438 (Mozilla)

Leitura e desenho de PDF no navegador (a mesma biblioteca do Firefox): https://mozilla.github.io/pdf.js/

Arquivos do pacote npm `pdfjs-dist@6.5.438`, sem alterações:
- `pdf.min.mjs` e `pdf.worker.min.mjs`: `build/` (módulos ES; o worker é servido pelo próprio site, compatível com a CSP
  `script-src 'self'`);
- `wasm/`: os decodificadores de imagem JPEG 2000 (OpenJPEG) e JBIG2, cada um com a versão WebAssembly e a de reserva em
  JavaScript (`*_nowasm_fallback.js`, usada quando o navegador não compila WebAssembly, como sob a CSP do app), com as licenças.

Licença Apache 2.0, em `LICENSE` (do mesmo pacote); as licenças dos decodificadores estão em `wasm/LICENSE_*`.

Uso: desenhar as folhas GeoPDF carregadas como camada de imagem no EMIMap (`js/imagens/`). A georreferência do PDF
(ISO 32000: /VP, /Measure /GEO) é lida pela pdf-lib (`vendor/pdf-lib`, do compartilhado).

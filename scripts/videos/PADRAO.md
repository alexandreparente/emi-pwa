# Padrão dos vídeos do guia do usuário

Cada vídeo do guia tem um roteiro em `roteiros/`. O gravador abre o aplicativo de verdade no Chrome e repete os passos.
Assim, os vídeos podem ser refeitos em uma versão nova sem mudar o jeito de mostrar.

## Regravar

```bash
npm run videos -- --lista            # página, duração e versão em que cada vídeo foi gravado
npm run videos -- emimap-dividir     # um ou mais vídeos
npm run videos -- emimap             # todos os de um aplicativo
npm run videos -- --todos
```

O comando monta o aplicativo, grava e confere o resultado. O vídeo novo só substitui o anterior em `site/guia/videos/` se o
resultado for o esperado, se o aplicativo não der erro e se a duração couber no limite. Se falhar, o comando diz o motivo e
salva a tela do momento da falha.

Precisa de: Google Chrome, `ffmpeg` e `ffprobe` instalados, e internet (mapa de fundo; catálogo de imagens no
`emilayout-imagens` e no `emilayout-diferenca`). O `emimap-rota` usa a rede da Paraíba, `dist/efrb/PB-offroad-*.efrb`, que não está no Git.

## Regras

| Item | Regra |
| --- | --- |
| Assunto | Uma tarefa por vídeo, do começo ao resultado. |
| Duração | Até 20 s. Exceção só com aprovação da responsável, no campo `limite` do roteiro. |
| Exceção atual | `emimap-sobrepostas`, até 30 s, por ser uma operação mais complexa (24/12/2026). |
| Tela | EMIMap: pequena, 400 × 760. EMILayout e EMIPhoto: grande, 1152 × 648. |
| Arquivo | MP4 (H.264), 30 quadros por segundo, sem som. Capa `.webp` com o último quadro. |
| Nome | `<aplicativo>-<tarefa>`, igual no roteiro, no vídeo e na capa. |
| Cursor | Círculo amarelo e, na tela grande, a seta. Um anel azul marca o clique; o toque longo tem anel mais demorado. |
| Legendas | A primeira é o título. Depois, uma por passo, numerada, com o nome exato do botão. A última começa com "Pronto:". |
| Texto | "Toque em" no EMIMap, "Clique em" nos outros. Uma linha só, sem cobrir o botão do passo. |
| Dados | Sempre os mesmos: as camadas de `site/Dados/Camadas` (lidas por `dados/mapa.cjs` e `dados/layout.cjs`) e as fotos de `dados/fotos`, cópias reduzidas com posição fictícia. O `carta-imagem.pdf` é uma folha do EMILayout, com imagem Sentinel-2 (Copernicus). Lotes e áreas fictícios; nenhum dado de pessoa ou de processo real; sem marca de órgão público. |
| Exemplo completo | `dados/completo.cjs` preenche um relatório e uma carta inteiros, com pessoas e processo fictícios. Os vídeos de abertura (`mostra`) não têm passos nem cursor, e a capa é do começo. |
| Logotipos | Na galeria e nas folhas, só os ícones do EMILayout, do EMIPhoto e do EMIMap (`dados/logotipos.cjs`). |
| Espera | Só se corta a espera da internet (`cortar` e `voltar`) ou de abrir o aplicativo de novo (`reabrir`). No primeiro caso, a legenda do vídeo na página avisa. |

## Roteiro

```js
module.exports = {
    app: 'map',                                // map, layout ou photo; decide a tela
    titulo: 'Dividir uma área',                // primeira legenda
    pagina: 'emimap/edicao.html#dividir',      // onde aparece no guia
    resultado: 'a camada passa de 3 para 4 feições',
    preparar: G => ...,                        // fora do vídeo: carrega os dados e a vista
    async gravar(G) { ... },                   // os passos: G.legenda, G.clicar, G.digitar, G.escolher, G.segurar, G.arrastar, G.reabrir
    conferir: G => ...                         // null se o resultado está certo; senão, o que foi encontrado
};
```

Os botões são achados pelo `id`, não pela posição: se um botão mudar de lugar, o vídeo se ajusta. Se o `id` mudar ou sumir,
a gravação para, e o roteiro precisa ser corrigido.

## Vídeo novo

1. Escreva o roteiro, com `conferir`.
2. Grave e assista ao vídeo inteiro.
3. Ponha o vídeo na página do guia, na seção indicada em `pagina`, com o passo a passo escrito igual às legendas.

## Revisão antes de publicar

- O resultado no mapa ou na folha está certo.
- Dá tempo de ler cada legenda, e ela não cobre o botão do passo.
- Não aparece aviso de erro nem dado real de pessoa.
- O passo a passo da página tem os mesmos passos e nomes do vídeo.
- `--lista` mostra a versão atual do aplicativo.

## Quando regravar

Quando a versão nova mudar a tela ou os passos que o vídeo mostra. Mudança em outra parte do aplicativo não exige regravar.
O mapa de fundo e as imagens de satélite vêm da internet e podem variar entre gravações.

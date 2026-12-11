# Pendências

Itens decididos para depois. Ao fazer um, apague a linha e cite o commit no relatório da fase.

- **Traduzir para o português os nomes de arquivo em inglês** (cerca de 28 depois da F1b, ex.: `team.js`, `readers.js`,
  `version.js`, `settings-file.js`), cada um **quando o arquivo for mexido** por outro motivo, seguindo a regra de nomes
  da F1b (assunto e papel, minúsculas, hífen: `docs/plano/F1b.md`). Decidido em 11/12/2026 (decisão em aberto 3 do plano).
- **D7: service worker com limite de 2,5 s na rede**, depois da F1, junto com uma trava que só usa o cache quando a versão
  bate (risco de misturar versões numa abertura; medida em `docs/relatorios/F0-medida-sw.md`).
- **Specs que já falhavam na `main`** (relatório da F0): layout 01 (estouro no modelo `a3-paisagem-1-imagem-lateral`),
  04 (timbre em negrito no tema SEI), 12 e 93 (logotipos oficiais vazios), photo 05 (editor de temas). Decidir se são
  defeito do app ou spec desatualizado.
- **`defer` nos outros scripts clássicos do `vendor`** (geotiff, proj4, jsts, leaflet, terra-draw...), com medida M antes e depois.

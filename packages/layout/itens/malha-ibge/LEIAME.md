# Malha municipal do IBGE, dividida por estado

Usada para achar o município e a UF de um ponto, desenhar o mapa de localização e as divisas municipais. Lida sob demanda por
`js/report/malha-ibge.js`: `estados.topojson` (as 27 UFs) e só os `municipios-<UF>.topojson` dos estados que aparecem no mapa.

- **Fonte:** IBGE, Malha Municipal, SIRGAS 2000 (origem, data e tratamento em `packages/layout/vendor/ibge/LEIAME.md`, no repositório).
- **Gerados por** `node scripts/dividir-malha.mjs`, que só reparte a fonte: mesmas coordenadas, propriedades e ordem. Não edite à mão.

Os dados do IBGE são públicos e de uso livre, desde que citada a fonte: "Fonte: IBGE, Malha Municipal".

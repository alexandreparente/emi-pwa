# Malha municipal do IBGE

`municipios_br.topojson`: municípios e UFs do Brasil, usados para achar o município e a UF de um ponto e para desenhar o mapa de
localização (`js/nucleo/geo/ibge.js`, lido sob demanda por `js/report/malha-ibge.js`).

- **Fonte:** IBGE, Instituto Brasileiro de Geografia e Estatística, API de Malhas v3:
  https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR?intrarregiao=municipio&qualidade=intermediaria&formato=application/vnd.geo+json
- **Baixada em:** 18/11/2026, qualidade intermediária, 5570 municípios.
- **Sistema de referência:** SIRGAS 2000 (EPSG:4674).
- **Tratamento:** convertida para TopoJSON com quantização de 1 000 000 (cerca de 5 m), sem simplificação; os objetos
  `municipios` (`CD_MUN`, `NM_MUN`, `SIGLA_UF`) e `ufs` (`CD_UF`, `SIGLA_UF`) saem da mesma topologia. Os dados acima também estão no campo
  `metadata` do próprio arquivo.

Os dados do IBGE são públicos e de uso livre, desde que citada a fonte: "Fonte: IBGE, Malha Municipal".

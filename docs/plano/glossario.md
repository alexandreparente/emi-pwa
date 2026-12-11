# Glossário

*Anexo D do plano de reestruturação. Índice: [indice.md](indice.md).*


| Termo | Significado neste plano |
| --- | --- |
| Layout | Propriedades de posicionamento e dimensionamento (seção 5) |
| Tema visual | Propriedades de pintura, tipografia e espaçamento, com valores vindos de tokens |
| Token | Custom property CSS (`--ui-*`, `--spacing-scale-*`) que guarda um valor de design |
| Geometria | `border-radius` e dimensões de componentes e botões |
| FCP | First Contentful Paint: primeiro render com conteúdo |
| Round-trip (RTT) | Uma ida e volta de rede; requisições encadeadas somam RTTs |
| Cadeia crítica | Sequência de requisições que precisam terminar, uma após a outra, antes do FCP |
| Render-blocking | Recurso que impede o FCP até ser baixado (CSS em `<head>`, script síncrono) |
| Layout shift | Deslocamento de elementos já renderizados (métrica CLS) |
| Raio de impacto | Quantos apps uma mudança afeta (compartilhado: 3) |
| Baseline | Conjunto de capturas de referência do V2 |
| Catraca (ratchet) | Lista de exceções que só pode diminuir |
| Network-first | Service worker tenta a rede antes do cache |
| Lazy loading | Carregar um módulo só quando a tela for aberta, via `import()` |
| App montado | `dist/emi<app>`, gerado pelo `montar.mjs` por cópia |

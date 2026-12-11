# Medida intermediária: service worker em rede ruim (D7)

*11/12/2026 · branch `reestruturacao` em `1be2bb2` · experimento único, sem mudança no código.*

## Como foi medido

- Segunda visita: o app foi aberto uma vez com rede boa, o service worker se registrou e guardou todos os arquivos; depois, numa aba nova, a rede foi limitada e o app aberto de novo.
- A rede foi limitada no próprio servidor (latência por resposta e banda total compartilhada), para valer também para os pedidos do service worker. O servidor imita o GitHub Pages: `ETag` e `max-age=600`, então arquivos sem mudança voltam como 304.
- Variantes: o `sw.js` atual (rede primeiro, sem limite de tempo) e o D7 (rede primeiro com limite de 2,5 s; passado o limite, a cópia guardada, e a rede continua em segundo plano e atualiza o cache).
- Celular 390×844, Chrome 151, mediana de 3 cargas. "Evento load" é quando todos os módulos e folhas da página carregaram.

## Resultado

| App | Perfil | FCP e botão: atual → D7 (ms) | Evento load: atual → D7 (ms) |
| --- | --- | --- | --- |
| EMILayout | (b) RTT 400 ms, 400 kbit/s | 4.180 → 3.108 | 19.250 → 18.797 |
| EMIPhoto | (b) | 3.760 → 3.060 | 12.265 → 11.459 |
| EMIMap | (b) | 2.940 → 2.952 | 12.783 → 12.785 |
| EMILayout | (c) RTT 2 s, 64 kbit/s | 20.448 → 4.728 | 95.459 → 30.012 |
| EMIPhoto | (c) | 18.400 → 4.668 | 62.907 → 17.340 |
| EMIMap | (c) | 14.396 → 4.656 | 63.032 → 32.417 |

Na rede ruim (b), o ganho é pequeno (0 a 1 s): cada arquivo responde em menos de 2,5 s, então o limite quase nunca age.
Na rede muito ruim (c), o app abre de 3 a 4 vezes mais rápido: a tela aparece em ~4,7 s em vez de 14 a 20 s, e termina de carregar em 17 a 32 s em vez de 63 a 95 s.

## Riscos do D7

1. **Mistura de versões numa abertura.** Depois de uma publicação, com rede muito ruim, parte dos arquivos pode vir nova (respondeu antes de 2,5 s) e parte do cache (antiga). Se um módulo novo depender de algo que só existe na versão nova de outro, o app pode quebrar nessa abertura e voltar ao normal na seguinte. Hoje isso não acontece, porque tudo vem da rede. Mitigação possível: guardar a versão do `manifest.webmanifest` com a cópia e só usar o cache se a versão bater; isso é mais código no `sw.js` e fica para depois, se o D7 entrar.
2. **Uma correção pode demorar uma abertura a mais** para chegar a quem tem rede muito ruim (o plano já aceitava isso).
3. Os pedidos à rede continuam depois do limite e disputam a banda; por isso o ganho no evento load é menor que no primeiro desenho.

Não medido: rede que cai no meio da carga, celular real, GitHub Pages real.

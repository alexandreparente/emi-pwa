# ADR-0014. Service worker: cópia guardada em rede muito lenta, com trava de versão (D7)

*Aceita em 11/12/2026, por decisão da responsável (F3). Aplica o ADR-0010: entra com a medida
[F0-medida-sw.md](../relatorios/F0-medida-sw.md). D8b e D5 não entram (decisão da mesma data).*

## Contexto

O `sw.js` pede cada arquivo à rede e só usa a cópia guardada quando a rede falha. Em rede que existe mas é muito lenta
(sinal fraco), o app instalado espera cada arquivo: na medida da F0, perfil (c) RTT 2 s e 64 kbit/s, a tela aparecia em
14 a 20 s; com a cópia depois de 2,5 s, em ~4,7 s. Usar a cópia arquivo por arquivo pode misturar a versão nova com a
guardada numa mesma abertura e quebrar o app.

## Decisão

- Se a página (`app.html`) não chega em 2,5 s e há cópia dela, a abertura inteira usa a cópia: os demais arquivos dessa
  abertura vêm da cópia, nenhum da rede (trava de versão). A rede continua em segundo plano e atualiza a cópia.
- Se a página chega a tempo, os demais arquivos esperam a rede, como antes. Sem rede, a cópia, como antes.
- Na primeira visita não há cópia: nada muda.

## Consequências

- Logo depois de uma publicação, quem tem rede muito lenta pode abrir a versão anterior uma vez; a correção chega na
  abertura seguinte.
- A trava é guardada na memória do service worker; se o navegador o encerrar no meio de uma abertura (raro), os
  pedidos que faltam voltam à rede primeiro.
- Um arquivo que nunca foi usado com internet não está na cópia: nessa abertura ele vem da rede.
- O spec 115 confere, nos 3 apps, a abertura com a cópia em rede lenta, a trava e a versão publicada em rede boa.

## Condição de revisão

Uma abertura quebrada por versões misturadas, ou a medida em celular real mostrar que o limite de 2,5 s é curto ou longo.

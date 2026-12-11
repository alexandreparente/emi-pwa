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
- A trava fica num cache próprio (`emi-trava-*`): vale mesmo se o navegador reiniciar o service worker no meio da
  abertura. A versão que chega em segundo plano numa abertura travada fica à parte (`emi-*-novo`) e só entra na cópia
  no começo da abertura seguinte: a cópia não muda no meio de uma abertura.
- A cópia não é uma versão inteira: tem os arquivos que o app usou com internet, como antes do D7. Um arquivo que não
  está nela vem da rede, e um arquivo pouco usado pode ser de uma versão mais antiga que os outros (já era assim sem
  internet). Uma cópia por versão exigiria a lista dos arquivos de cada versão, gerada na montagem: peça nova, fora do
  D7.
- Um arquivo que nunca foi usado com internet não está na cópia: nessa abertura ele vem da rede.
- O spec 115 confere, nos 3 apps: abertura com a cópia em rede lenta; a trava (também num pedido tardio e depois de
  reiniciar o service worker); a abertura lenta seguinte com a versão nova; a versão publicada em rede boa.

## Condição de revisão

Uma abertura quebrada por versões misturadas, ou a medida em celular real mostrar que o limite de 2,5 s é curto ou longo.

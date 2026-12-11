# modulos (compartilhado)

- Telas comuns com regra de uso: Configurações (`ui/configuracoes/`, `editores/configuracoes/`), editores (temas, galeria), equipe, logotipos, ajuda, complementos. Importa de `nucleo`, `plataforma` e `interface`.
- `editores/` recebe tudo por parâmetro: não importa `catalogos/`, `persistencia/`, `ui/` nem seções (spec 100).
- O que varia por app chega por opção, descrição (`configuracoes-abas.js` do app) ou porta (`nucleo/util/portas.js`); nunca `if (app === ...)`.
- A janela de Configurações é gerada (`editores/configuracoes/montar.js`); ids `settings-<p>-restaurar|cancel|add|msg|count|list`.
- Mudança aqui afeta os 3 apps: `npm test`.

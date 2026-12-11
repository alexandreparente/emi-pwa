# F2c. Mensagens e dicas

*Parte do plano de reestruturação (v2, 11/12/2026). Índice: [indice.md](indice.md). Verificações V1–V7 e medida M: [verificacoes.md](verificacoes.md).*


Estes itens mudam comportamento, não só visual, e por isso são aprovados como mudança de funcionalidade, um por vez, com spec de navegador para o comportamento novo.

| ID | Mudança | Efeito |
| --- | --- | --- |
| C11 | `tooltip`: manter o componente próprio. (1) Com `TELA_PEQUENA` (até 991,98 px) nunca aparece, nem com `data-dica-sempre`; a regra fica no componente. (2) Em tela grande só aparece com a preferência de dicas ligada, desligada por padrão nos 3 apps (hoje só o EMIMap tem: Configurações > Geral > "Habilitar dicas", `preferencias.dicas`, padrão falso, que também liga as orientações de ferramenta). (3) Spec: em celular nenhuma dica; em tela grande, dica só com a preferência ligada. (4) Texto preto sobre branco vira a exceção E5. **Pendente:** manter o rótulo "Habilitar dicas" desmarcado (recomendado, sem migração) ou "Desabilitar dicas" marcado (inverte o valor salvo no EMIMap) | Sem dicas em tela pequena; em tela grande, dicas desligadas até o usuário ligar. Os 2 elementos com `data-dica-sempre` continuam em tela grande |
| C13 | `toast` (já é `br-message`): (a) usar as 4 variantes do DS, `success` para confirmações e `warning` para cautelas (hoje 71 de 72 chamadas são `info`); (b) conferir o ícone de cada variante no guia do DS; (c) `role="alert"` nas mensagens de erro (hoje todas `role="status"`); (d) registrar como exceção E4 posição fixa, tempo de exibição de 2,8 s e `pointer-events: none`; decidir se erro persiste até ser fechado, com `.close`; (e) conferir se o texto corrido vai em `.message-body` em vez de `.message-title` | Confirmações em verde, cautelas em amarelo, erros anunciados por leitor de tela |
| C18 | Mensagens inline próprias (`.aviso`, `.report-info.is-error`, `.geopdf-msg`, `.ed-barra-msg`, `.im-status`, `.rota-status`): migrar para `br-message` (`success`, `danger`, `info`, `warning`) ou, quando a mensagem é de um campo, para `feedback`, com ícone e `role` do DS. Um padrão por vez, começando pelos de erro (`role="alert"`) | Mensagens com ícone e visual do DS; some a borda lateral de 4 px |

**Critério de aceite:** C11, C13 e C18 com decisão e spec de comportamento passando.

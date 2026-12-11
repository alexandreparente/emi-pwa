/**
 * Menu "mais opções" (3 pontinhos na vertical) do cabeçalho das tabelas e listas, no modelo do br-table do GovBR-DS:
 * `.tabela-menu` > botão + `.br-list.tabela-menu-lista[role=menu]` com os itens. Um só tratador de eventos, no documento.
 * A lista é posicionada com `position: fixed` (para não ser cortada pela rolagem da tabela) e fecha ao clicar fora,
 * em um item, com Esc ou ao redimensionar a janela.
 */
export function initMenusTabela() {
    const fechar = (menu) => { menu.hidden = true; const b = menu.parentElement.querySelector('button'); if (b) b.setAttribute('aria-expanded', 'false'); };
    const fecharTodos = (exceto) => document.querySelectorAll('.tabela-menu-lista:not([hidden])').forEach(m => { if (m !== exceto) fechar(m); });
    document.addEventListener('click', (e) => {
        const btn = e.target.closest('.tabela-menu > button');
        if (btn) {
            const menu = btn.parentElement.querySelector('.tabela-menu-lista');
            fecharTodos(menu);
            if (!menu.hidden) { fechar(menu); return; }
            const r = btn.getBoundingClientRect();
            menu.hidden = false; btn.setAttribute('aria-expanded', 'true');
            // abre para baixo e, sem espaço, para cima (o botão de impressão fica no pé da barra lateral)
            menu.style.top = Math.round(r.bottom + 2 + menu.offsetHeight > innerHeight ? Math.max(8, r.top - menu.offsetHeight - 2) : r.bottom + 2) + 'px';
            menu.style.left = Math.max(8, Math.round(r.right - menu.offsetWidth)) + 'px';
            const it = menu.querySelector('.br-item:not(:disabled)'); if (it) it.focus();
            return;
        }
        if (e.target.closest('.tabela-menu-lista .br-item')) { fecharTodos(); return; }
        fecharTodos();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const aberto = document.querySelector('.tabela-menu-lista:not([hidden])');
        if (aberto) { const b = aberto.parentElement.querySelector('button'); fechar(aberto); if (b) b.focus(); }
    });
    window.addEventListener('resize', () => fecharTodos());
}

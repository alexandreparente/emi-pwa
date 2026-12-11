import { byId, fecharPeloFundo } from '#interface/componentes/dom.js';

/** Janela de ajuda: botão, F1, fundo e Esc (nativo do <dialog>). */
export function initHelp() {
    const dlg = byId('help-dialog');
    const open = () => { if (!dlg.open) dlg.showModal(); };
    byId('help-btn').addEventListener('click', open);
    byId('help-close').addEventListener('click', () => dlg.close());
    fecharPeloFundo(dlg);
    window.addEventListener('keydown', (e) => { if (e.key === 'F1') { e.preventDefault(); open(); } });
}

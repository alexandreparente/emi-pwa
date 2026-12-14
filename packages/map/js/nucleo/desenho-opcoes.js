/**
 * Opções do desenho na edição (Configurações > Desenho, preferencias.desenho), com o padrão de cada uma. Usado pelo estado
 * inicial, pelas preferências e pela edição (edicao/edicao-camada.js).
 *   aderencia: ao traçar ou marcar, o ponto adere ao vértice ou à borda mais próxima das feições da camada (Terra Draw,
 *              snapping) e ao vértice já traçado da própria feição; padrão, ligada
 * Devolve: DESENHO_PADRAO, desenhoPadrao() (uma cópia nova) e sanearDesenho(raw).
 */
export const DESENHO_PADRAO = { aderencia: true };

export const desenhoPadrao = () => ({ ...DESENHO_PADRAO });

/** Só valores válidos; o resto volta ao padrão */
export function sanearDesenho(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    return { aderencia: typeof r.aderencia === 'boolean' ? r.aderencia : DESENHO_PADRAO.aderencia };
}

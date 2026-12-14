/**
 * Opções do desenho na edição (Configurações > Desenho, preferencias.desenho), com o padrão de cada uma. Usado pelo estado
 * inicial, pelas preferências e pela edição (edicao/edicao-camada.js).
 *   aderencia: ao traçar ou marcar, o ponto adere ao vértice ou à borda mais próxima das feições da camada (Terra Draw,
 *              snapping) e ao vértice já traçado da própria feição; padrão, ligada
 *   distancia: a distância de toque, em pixels (Terra Draw, pointerDistance): até onde o toque alcança um vértice, uma
 *              feição, o ponto de fechamento ou o ponto de aderência; uma de DISTANCIAS; padrão, 40 (o do Terra Draw)
 *   cor:       a cor das feições da camada em edição (#rrggbb); padrão, laranja (a selecionada fica em vermelho)
 * Devolve: DESENHO_PADRAO, DISTANCIAS, desenhoPadrao() (uma cópia nova) e sanearDesenho(raw).
 */
export const DISTANCIAS = [10, 20, 30, 40, 50, 60];
export const DESENHO_PADRAO = { aderencia: true, distancia: 40, cor: '#ff7a00' };

export const desenhoPadrao = () => ({ ...DESENHO_PADRAO });

/** Só valores válidos; o resto volta ao padrão */
export function sanearDesenho(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    return {
        aderencia: typeof r.aderencia === 'boolean' ? r.aderencia : DESENHO_PADRAO.aderencia,
        distancia: DISTANCIAS.includes(r.distancia) ? r.distancia : DESENHO_PADRAO.distancia,
        cor: /^#[0-9a-f]{6}$/i.test(r.cor || '') ? r.cor.toLowerCase() : DESENHO_PADRAO.cor,
    };
}

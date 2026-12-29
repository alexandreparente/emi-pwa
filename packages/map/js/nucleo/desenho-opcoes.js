/**
 * Opções do desenho na edição (Configurações > Desenho, preferencias.desenho), com o padrão de cada uma. Usado pelo estado
 * inicial, pelas preferências e pela edição (edicao/edicao-camada.js).
 *   aderencia: ao traçar ou marcar, o ponto adere ao vértice ou à borda mais próxima das feições da camada (OpenLayers,
 *              snapping) e ao vértice já traçado da própria feição; padrão, ligada
 *   distancia: a distância de toque, em pixels (OpenLayers, Snap e Draw): até onde o toque alcança um vértice, uma
 *              feição, o ponto de fechamento ou o ponto de aderência; uma de DISTANCIAS; padrão, 40
 *   cor:       a cor das feições da camada em edição (#rrggbb); padrão, laranja
 *   corSelecao: a cor da feição selecionada, na edição e fora dela (e da escolhida em Dividir e Mesclar); padrão, amarelo (o do QGIS)
 *   aderenciaGps: o ponto adere também à posição do GPS (edicao/aderencia-gps.js); padrão, desligada
 * Devolve: DESENHO_PADRAO, DISTANCIAS, desenhoPadrao() (uma cópia nova) e sanearDesenho(raw).
 */
export const DISTANCIAS = [10, 20, 30, 40, 50, 60];
export const DESENHO_PADRAO = { aderencia: true, distancia: 40, cor: '#ff7a00', corSelecao: '#ffff00', aderenciaGps: false };

export const desenhoPadrao = () => ({ ...DESENHO_PADRAO });

const corOk = (c) => /^#[0-9a-f]{6}$/i.test(c || '');

/** Só valores válidos; o resto volta ao padrão */
export function sanearDesenho(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    return {
        aderencia: typeof r.aderencia === 'boolean' ? r.aderencia : DESENHO_PADRAO.aderencia,
        distancia: DISTANCIAS.includes(r.distancia) ? r.distancia : DESENHO_PADRAO.distancia,
        cor: corOk(r.cor) ? r.cor.toLowerCase() : DESENHO_PADRAO.cor,
        corSelecao: corOk(r.corSelecao) ? r.corSelecao.toLowerCase() : DESENHO_PADRAO.corSelecao,
        aderenciaGps: typeof r.aderenciaGps === 'boolean' ? r.aderenciaGps : DESENHO_PADRAO.aderenciaGps,
    };
}

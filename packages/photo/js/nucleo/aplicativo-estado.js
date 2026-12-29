import { bus } from '#nucleo/util/bus.js';
/**
 * Estado compartilhado do aplicativo e barramento de eventos.
 *
 * Os módulos não reatribuem variáveis uns dos outros: o que muda ao longo do uso fica aqui,
 * em um único objeto, e a comunicação entre módulos que não devem depender um do outro
 * passa pelo barramento (`bus`).
 */
export const state = {
    /** Fotos JPEG na fila, na ordem em que entram no relatório */
    batchFiles: [],
    /** Fotos ocultas (fileKey): ficam na lista, mas não entram no relatório */
    ocultas: new Set(),
    /** Seção e número de cada foto no relatório (fileKey -> { secao, num }), do último desenho; ver report/render.js */
    rotulosFotos: new Map(),
    /** Índice da foto selecionada na fila */
    activeIndex: 0,
    activeFile: null,
    activeExif: null,
    /** Logotipos do relatório (ver logo/logo.js); lista vazia = sem logotipo */
    logos: [],
    /** Logotipo escolhido (galeria ou arquivo) e ainda não adicionado à lista; ver logo/logo.js */
    logoPending: null,
    /** true depois que o usuário reordena a fila à mão */
    queueManualOrder: false,
    /** Índice do item arrastado na fila (null quando não há arrasto) */
    queueDragIdx: null,
    /** Ordem de fotos vinda do arquivo de definições (chaves), aplicada quando as fotos chegam */
    pendingOrder: null,
    /** true enquanto um arquivo de definições está sendo aplicado */
    settingsLoading: false,
    /** Camadas de sobreposição visíveis, prontas para o desenho (ver mapas/kml.js), ou null */
    kmlData: null,
    /** Responsáveis: [{ name, role }] */
    respList: [],
    /** Identifica a leitura de metadados mais recente (descarta respostas obsoletas) */
    loadSequence: 0,
    /** Identifica o desenho do relatório mais recente */
    reportSeq: 0,
    reportTimer: 0,
    /** Dimensões da página em mm */
    reportDims: { w: 210, h: 297 }
};

export { bus };

/** Pede o redesenho do relatório (agrupado e com atraso curto, ver report/render.js) */
export function requestRefresh() {
    bus.emit('refresh');
}

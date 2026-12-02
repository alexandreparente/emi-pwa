/**
 * Portas: o que o código comum precisa de cada aplicativo, entregue por ele em um só lugar (`registrarPortas`, chamado no `main.js`,
 * a raiz de composição). O compartilhado não importa arquivos do app: fala com as portas, e o app escolhe a implementação.
 *
 *   registrarPortas({
 *     itensUsuario,   // persistencia/itens-usuario.js do app (namespace do módulo)
 *     padroes,        // persistencia/padroes.js do app (padrões, ordem e itens ocultos das listas)
 *     temas,          // catalogos/temas.js do app
 *     modeloTema,     // MODELO de nucleo/tema/campos-tema.js (variáveis do tema)
 *     previaTema,     // PREVIA de editores/temas/previa.js (página de exemplo do editor)
 *   })
 *
 * As portas só são lidas na hora do uso (nunca ao importar o módulo); por isso basta registrá-las antes de iniciar a interface.
 * `registrarPortas` confere se cada porta tem tudo o que o compartilhado usa e falha, com a lista do que falta, se não tiver.
 */

const EXIGIDO = {
    itensUsuario: ['userCatalog', 'addItem', 'updateItem', 'removeItem', 'isPersistent', 'cleanRole', 'cleanTimbre', 'cleanTimbreName', 'timbreNameFromText', 'findUserLogo', 'KINDS', 'LIMITS'],
    padroes: ['padroesDe', 'ehPadrao', 'alternarPadrao', 'arranjar', 'ehOculto', 'alternarOculto', 'moverItem'],
    temas: ['officialThemes', 'temaPadraoOficial', 'cssTemaOficial'],
};
const VALORES = ['modeloTema', 'previaTema'];

const portas = {};

/** Registra as portas do aplicativo; falha se faltar alguma coisa que o compartilhado usa */
export function registrarPortas(p) {
    const faltas = [];
    for (const [porta, nomes] of Object.entries(EXIGIDO)) {
        if (!p[porta]) { faltas.push(porta); continue; }
        nomes.filter(n => p[porta][n] === undefined).forEach(n => faltas.push(porta + '.' + n));
    }
    VALORES.filter(v => !p[v]).forEach(v => faltas.push(v));
    if (faltas.length) throw new Error('Portas incompletas: faltam ' + faltas.join(', '));
    Object.assign(portas, p);
}

const porta = (nome) => { if (!portas[nome]) throw new Error('Porta "' + nome + '" não registrada (registrarPortas no main.js)'); return portas[nome]; };

// itens do usuário (persistencia/itens-usuario.js do app)
export const userCatalog = (...a) => porta('itensUsuario').userCatalog(...a);
export const addItem = (...a) => porta('itensUsuario').addItem(...a);
export const updateItem = (...a) => porta('itensUsuario').updateItem(...a);
export const removeItem = (...a) => porta('itensUsuario').removeItem(...a);
export const isPersistent = (...a) => porta('itensUsuario').isPersistent(...a);
export const cleanRole = (...a) => porta('itensUsuario').cleanRole(...a);
export const cleanTimbre = (...a) => porta('itensUsuario').cleanTimbre(...a);
export const cleanTimbreName = (...a) => porta('itensUsuario').cleanTimbreName(...a);
export const timbreNameFromText = (...a) => porta('itensUsuario').timbreNameFromText(...a);
export const findUserLogo = (...a) => porta('itensUsuario').findUserLogo(...a);
/** Tipos de item do usuário e limites (valores, não funções) */
export const tiposDeItem = () => porta('itensUsuario').KINDS;
export const limitesDeItem = () => porta('itensUsuario').LIMITS;

// itens padrão (estrela em Configurações)
export const padroesDe = (...a) => porta('padroes').padroesDe(...a);
export const ehPadrao = (...a) => porta('padroes').ehPadrao(...a);
export const alternarPadrao = (...a) => porta('padroes').alternarPadrao(...a);
// ordem e itens ocultos das listas (subir, descer e olho em Configurações)
export const arranjar = (...a) => porta('padroes').arranjar(...a);
export const ehOculto = (...a) => porta('padroes').ehOculto(...a);
export const alternarOculto = (...a) => porta('padroes').alternarOculto(...a);
export const moverItem = (...a) => porta('padroes').moverItem(...a);

// temas (oficiais do app e do usuário)
export const officialThemes = (...a) => porta('temas').officialThemes(...a);
export const temaPadraoOficial = (...a) => porta('temas').temaPadraoOficial(...a);
export const cssTemaOficial = (...a) => porta('temas').cssTemaOficial(...a);

// modelo de variáveis do tema e página de exemplo do editor
export const modeloTema = () => porta('modeloTema');
export const previaTema = () => porta('previaTema');

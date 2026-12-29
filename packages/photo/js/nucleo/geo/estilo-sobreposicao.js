import { COR_RE, estiloResolvido, padraoInicial, padraoValido, transpValida } from '#nucleo/vector/estilo-camada.js';

/**
 * Estilo das camadas de sobreposição (puro). Uma camada nova usa as cores do tema; o usuário pode trocar as cores, o padrão e as medidas
 * em Propriedades da camada.
 *
 * Estilo = { tema, padrao, ponto, cor, preenchimento, transparencia, transpTraco, transpPonto, largura, tamanho }:
 *   tema               true = as cores são as do tema; cor e preenchimento ficam guardadas para quando o usuário a desligar
 *   largura, tamanho   mm no mapa da página do relatório; vazio = o padrão. Na miniatura sobre a foto, na proporção do tamanho dela
 */
export const TIPO_DA_FEICAO = { poly: 'poligono', line: 'linha', point: 'ponto' };
export const LIMITES_MM = { largura: [.05, 5, .05], tamanho: [.2, 5, .05] };
const TRANSPARENCIA = 75;

export const estiloNovo = (tipo) => ({ tema: true, padrao: padraoInicial(tipo === 'ponto' ? 'poligono' : tipo), ponto: 'losango', cor: '', preenchimento: '', transparencia: TRANSPARENCIA, transpTraco: 0, transpPonto: 0, largura: '', tamanho: '' });

const medida = (v, [min, max]) => (v !== '' && v != null && Number(v) > 0 ? Math.min(max, Math.max(min, Number(v))) : '');
const corOuVazio = (v) => (COR_RE.test(v || '') ? v.toLowerCase() : '');

/** Estilo vindo da janela ou do arquivo de definições: o que falta ou é inválido fica com o valor de uma camada nova */
export function validarEstilo(bruto, tipo) {
    const novo = estiloNovo(tipo), e = bruto && typeof bruto === 'object' ? bruto : {};
    return {
        tema: e.tema !== false,
        padrao: padraoValido(tipo, e.padrao) ? e.padrao : novo.padrao, ponto: padraoValido('ponto', e.ponto) ? e.ponto : novo.ponto,
        cor: corOuVazio(e.cor), preenchimento: corOuVazio(e.preenchimento), transparencia: transpValida(e.transparencia ?? TRANSPARENCIA), transpTraco: transpValida(e.transpTraco, 0), transpPonto: transpValida(e.transpPonto, 0),
        largura: medida(e.largura, LIMITES_MM.largura), tamanho: medida(e.tamanho, LIMITES_MM.tamanho)
    };
}

/** Cor de contraste com o traço das camadas: rótulos e contornos */
export const corDeContraste = ({ marker, overlay }) => (overlay.line.toLowerCase() === marker.stroke.toLowerCase() ? marker.fill : marker.stroke);

/** Cores do tema numa camada: traço e preenchimento (o ponto é cheio, com o contorno na cor de contraste) */
export const coresDoTema = (colors, tipo) => (tipo === 'ponto'
    ? { cor: corDeContraste(colors), preenchimento: colors.overlay.line } : { cor: colors.overlay.line, preenchimento: colors.marker.fill });

/** Medidas de quando nada foi escolhido, a partir da largura do traço (na unidade dela); com elas, o losango tem raio de 2,4 traços */
export const medidasPadrao = (traco) => ({ largura: traco, larguraPonto: traco * .7, tamanho: traco * 2.4 / 1.3 });
/** Largura do traço padrão, em relação à do mapa */
export const TRACO_PADRAO = .0035;

/** Estilo resolvido (nucleo/vector/estilo-camada.js) com as cores do tema `colors` e o traço padrão de `traco` mm */
export function resolverEstilo(estilo, tipo, colors, traco) {
    const pad = medidasPadrao(traco);
    return estiloResolvido({ ...estilo, ...(estilo.tema || !estilo.cor ? coresDoTema(colors, tipo) : {}),
        largura: estilo.largura || pad.largura, larguraPonto: estilo.largura || pad.larguraPonto, tamanho: estilo.tamanho || pad.tamanho });
}

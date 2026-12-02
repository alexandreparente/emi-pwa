import { limpar, limparLinhas, idUsuarioValido } from '../nucleo/util/limpar.js';
import { svgProblem } from '../nucleo/util/svg.js';
import { validateThemeCss } from '../nucleo/tema/theme-css.js';

/**
 * Validação dos tipos de item que os dois aplicativos guardam do usuário (tema, logotipo, mapa base, responsável,
 * cargo e timbre). Cada `sanitize*` recebe o item "cru" (do armazenamento, de um arquivo ou de um formulário) e
 * devolve o item limpo, ou `null` se for inválido. Os limites e o que depende do aplicativo entram por parâmetro:
 *
 *   criarSaneadores({
 *     limites,                // LIMITS do app: nameLength, creditLength, roleLength, roleLines, timbre*, svgBytes
 *     parseTileTemplate,      // valida o endereço XYZ de um mapa base
 *     obrigatorias,           // variáveis que um tema precisa definir (MODELO.obrigatorias do app)
 *   })
 *
 * Os tipos só de um aplicativo (STAC, legenda, dados, modelos...) ficam no `itens-usuario.js` dele e usam
 * `limpar`, `limparLinhas` e `idUsuarioValido` de nucleo/util/limpar.js.
 */
export function criarSaneadores({ limites, parseTileTemplate, obrigatorias }) {
    const L = limites;

    /** Texto de cargo: até `roleLines` linhas (as quebras são mantidas), no máximo `roleLength` caracteres. Ex.: "Analista Ambiental\nMatrícula: 123456" */
    const cleanRole = (v) => limparLinhas(v, L.roleLines, L.roleLength);
    /** Texto de timbre: até `timbreLines` linhas (ex.: órgão, superintendência, divisão e núcleo) */
    const cleanTimbre = (v) => limparLinhas(v, L.timbreLines, L.timbreLength);
    /** Nome de timbre: uma só linha, no máximo `timbreNameLength` caracteres (cabe na lista de sugestões da barra lateral) */
    const cleanTimbreName = (v) => limpar(v).slice(0, L.timbreNameLength).trim();
    /** Nome que um timbre recebe quando não tem um: a primeira linha do texto */
    const timbreNameFromText = (text) => cleanTimbreName(String(text || '').split('\n')[0]);

    const nome = (raw) => raw && limpar(raw.name).slice(0, L.nameLength).trim();

    return {
        cleanRole, cleanTimbre, cleanTimbreName, timbreNameFromText,

        /** Tema: nome e o CSS (já testado por validateThemeCss); o id é o do próprio CSS, não um "u-" */
        sanitizeTheme(raw) {
            const name = nome(raw);
            if (!raw || typeof raw.id !== 'string' || !name || typeof raw.css !== 'string') return null;
            const tested = validateThemeCss(raw.css, obrigatorias);
            return tested.ok && tested.id === raw.id ? { id: raw.id, name, css: raw.css } : null;
        },

        /** Imagem SVG (logotipo, seta de norte): nome e o texto do SVG (regras de nucleo/util/svg.js) */
        sanitizeSvg(raw) {
            const name = nome(raw);
            if (!raw || !idUsuarioValido(raw.id) || !name || svgProblem(raw.svg, L.svgBytes)) return null;
            return { id: raw.id, name, svg: raw.svg };
        },

        /** Mapa base: nome, modelo do endereço XYZ e crédito */
        sanitizeProvider(raw) {
            const name = nome(raw);
            if (!raw || !idUsuarioValido(raw.id) || !name) return null;
            const parsed = parseTileTemplate(raw.url);
            if (!parsed.ok) return null;
            return { id: raw.id, name, url: parsed.template, credit: limpar(raw.credit).slice(0, L.creditLength) };
        },

        /** Responsável: só o nome */
        sanitizeName(raw) {
            const name = nome(raw);
            return raw && idUsuarioValido(raw.id) && name ? { id: raw.id, name } : null;
        },

        /** Cargo: o nome pode ter mais de uma linha (ver cleanRole) */
        sanitizeRole(raw) {
            const name = raw && cleanRole(raw.name);
            return raw && idUsuarioValido(raw.id) && name ? { id: raw.id, name } : null;
        },

        /**
         * Timbre: texto (até 4 linhas) e nome (uma linha; sem nome, vale a 1ª linha do texto).
         */
        sanitizeTimbre(raw) {
            if (!raw || !idUsuarioValido(raw.id)) return null;
            const text = cleanTimbre(raw.text);
            const name = cleanTimbreName(raw.name) || timbreNameFromText(text);
            return text && name ? { id: raw.id, name, text } : null;
        },
    };
}

import { altitudeSourceSelect, dateTimeFormatSelect, droneModelInput, fileNameFormatSelect, headingFormatSelect, rpNumber, showAltCheck, showDateTimeCheck, showDroneCheck, showFileNameCheck, showGpsCheck, showHeadingCheck, coordFormatSelect } from '../ui/elementos.js';
import { extractCleanDroneModel } from '../nucleo/fotos/exif-reader.js';
import { formatDateTime, formatFileName, formatGpsPair, formatHeading } from '../nucleo/util/cor-formato.js';

/**
 * Define o texto do equipamento exibido na descrição de uma foto.
 * Em modo automático (campo preenchido pelo app ou vazio), usa o modelo extraído
 * do EXIF de cada foto, o que mantém o equipamento correto em lotes com drones
 * diferentes. Se o usuário digitou um texto, ele é usado em todas as fotos.
 *
 * @param {Object|null} exif Metadados extraídos
 * @returns {string}
 */
function resolveDroneText(exif) {
    if (droneModelInput.dataset.autofilled === 'true' || !droneModelInput.value.trim()) {
        return exif ? extractCleanDroneModel(exif.make, exif.model) : '';
    }
    return droneModelInput.value.trim();
}

/**
 * Seleciona a altitude a ser exibida conforme a preferência do usuário.
 * Se a altitude relativa for escolhida mas não existir na foto, recorre à absoluta
 * (o rótulo indica qual das duas foi usada).
 *
 * @param {Object|null} exif Metadados extraídos
 * @returns {{label: string, value: number}|null}
 */
function pickAltitude(exif) {
    if (!exif) return null;
    const hasAbs = exif.altitude !== null && exif.altitude !== undefined && !isNaN(exif.altitude);
    const hasRel = exif.relativeAltitude !== null && exif.relativeAltitude !== undefined && !isNaN(exif.relativeAltitude);
    if (altitudeSourceSelect.value === 'relative' && hasRel) {
        return { label: 'ALT REL', value: exif.relativeAltitude };
    }
    if (hasAbs) return { label: 'ALT', value: exif.altitude };
    return null;
}

/**
 * Itens da descrição de cada foto (título, GPS, altitude, azimute, nome do arquivo, equipamento, data e hora)
 * @param {Object|null} exif Metadados extraídos
 * @param {number} num Número da foto no relatório
 * @param {string} [fileName] Nome do arquivo da foto
 */
export function reportLines(exif, num, fileName = '') {
    const L = [];
    if (rpNumber.checked) L.push({ t: 'Foto ' + String(num).padStart(2, '0'), b: true, s: 1 });
    const tech = [];
    const alt = showAltCheck.checked ? pickAltitude(exif) : null;
    const altTxt = alt ? alt.label + ': ' + alt.value.toFixed(1) + 'm' : '';
    if (showGpsCheck.checked && exif && exif.latitude !== null && exif.longitude !== null) tech.push(formatGpsPair(exif, coordFormatSelect.value || undefined));
    if (altTxt) tech.push(altTxt);
    if (showHeadingCheck.checked && exif && exif.heading !== null && !isNaN(exif.heading)) {
        tech.push('DIR: ' + formatHeading(exif.heading, headingFormatSelect.value || undefined));
    }
    if (tech.length) L.push({ t: tech.join('  •  '), b: false, s: 1 });
    const info = [];
    if (showFileNameCheck.checked && fileName) info.push(formatFileName(fileName, fileNameFormatSelect.value || undefined));
    const drone = resolveDroneText(exif);
    if (showDroneCheck.checked && drone) info.push(drone);
    if (showDateTimeCheck.checked && exif && exif.dateTime) {
        const dt = formatDateTime(exif.dateTime, dateTimeFormatSelect.value || undefined);
        if (dt) info.push(dt);
    }
    if (info.length) L.push({ t: info.join('  •  '), b: false, s: 0.9 });
    return L;
}

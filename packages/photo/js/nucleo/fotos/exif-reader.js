import { normAngle } from '../util/cor-formato.js';

/**
 * Converte coordenadas geográficas sexagesimais (Graus, Minutos, Segundos - DMS)
 * para Graus Decimais (Decimal Degrees - DD) de alta precisão.
 *
 * Fórmula Matemática:
 * DD = Graus + (Minutos / 60) + (Segundos / 3600)
 * Se a direção cardinal for Sul ('S') ou Oeste ('W'), inverte-se o sinal (* -1).
 *
 * @param {number} degrees Componente de Graus
 * @param {number} minutes Componente de Minutos
 * @param {number} seconds Componente de Segundos
 * @param {string} direction Rumo cardinal ('N', 'S', 'E', 'W')
 * @returns {number} Valor em graus decimais com sinal
 */
function convertDMSToDD(degrees, minutes, seconds, direction) {
    let dd = Number(degrees) + Number(minutes) / 60 + Number(seconds) / (60 * 60);
    if (direction === "S" || direction === "W") dd *= -1;
    return dd;
}

/**
 * Parser Regex nativo e ultra-leve para extrair valores numéricos de tags XML/XMP
 * presentes em metadados de drones DJI (sem necessidade de biblioteca externa).
 * Trata tanto atributos XML (tag="valor") quanto nós filhos (<tag>valor</tag>).
 *
 * @param {string} text Fragmento XML/XMP em formato texto
 * @param {Array<string>} names Lista de nomes possíveis da tag (ex: ['GimbalYawDegree', 'FlightYawDegree'])
 * @returns {number|null} Valor numérico float extraído ou null se ausente
 */
function extractXmpNumber(text, names) {
    if (!text) return null;
    // Número decimal com sinal opcional e expoente opcional (ex: +12.30, -0.5, 1.2e-5)
    const num = '([+-]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?)';
    for (let i = 0; i < names.length; i++) {
        // Escapa o nome para uso literal e exige fronteira de palavra antes dele
        const n = names[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const patterns = [
            // Padrão 1: Atributo XML drone-dji:Nome="123.45" ou Nome = "123.45"
            new RegExp('(?:^|[\\s:<])' + n + '\\s*=\\s*["\']\\s*' + num + '\\s*["\']', 'i'),
            // Padrão 2: Elemento XML <drone-dji:Nome>123.45</drone-dji:Nome>
            new RegExp('<(?:[\\w-]+:)?' + n + '>\\s*' + num + '\\s*</', 'i')
        ];
        for (let p = 0; p < patterns.length; p++) {
            const m = text.match(patterns[p]);
            if (m) {
                const val = parseFloat(m[1]);
                if (!isNaN(val)) return val;
            }
        }
    }
    return null;
}

/**
 * Normalizador para nomes de câmeras e drones.
 * Combina fabricante e modelo sem repetições (ex: Make "DJI" + Model "FC3582" vira
 * "DJI FC3582"; Make "NIKON CORPORATION" + Model "NIKON D850" vira "NIKON D850").
 * Fabricantes com razão social composta são reduzidos à primeira palavra
 * (ex: "Autel Robotics" + "XT705" vira "Autel XT705").
 *
 * @param {string} make Fabricante extraído do EXIF
 * @param {string} model Modelo extraído do EXIF
 * @returns {string} String limpa e profissional
 */
export function extractCleanDroneModel(make, model) {
    const mk = String(make || '').replace(/\s+/g, ' ').trim();
    const md = String(model || '').replace(/\s+/g, ' ').trim();
    if (!mk) return md;
    if (!md) return mk;

    const brand = mk.split(' ')[0];
    const mdUpper = md.toUpperCase();
    if (mdUpper.startsWith(mk.toUpperCase()) || mdUpper.startsWith(brand.toUpperCase())) {
        return md;
    }
    return brand + ' ' + md;
}

/**
 * ====================================================================
 * MÓDULO 4: INGESTÃO, MANIPULAÇÃO E GERENCIAMENTO DA FILA DE IMAGENS
 * ====================================================================
 */

/** Tamanho do trecho inicial do JPEG lido para localizar os blocos EXIF e XMP */
const METADATA_SLICE_BYTES = 262144;

/**
 * Tags EXIF (e GPS) de um trecho do JPEG já lido, com o leitor binário da biblioteca EXIF-js (síncrono).
 * Trecho que corta o bloco EXIF no meio ou arquivo sem EXIF dão objeto vazio.
 * @param {ArrayBuffer} buf
 * @returns {Object}
 */
function readExifTags(buf) {
    try {
        return EXIF.readFromBinaryFile(buf) || {};
    } catch (e) {
        return {};
    }
}

/** Metadados já lidos, por arquivo: cada foto é lida uma vez só (a fila e o relatório pedem os mesmos) */
const lidos = new WeakMap();

/**
 * Metadados da foto, lidos uma vez só por arquivo (ver extractExifAndXmp).
 * @param {File} file
 * @returns {Promise<Object>}
 */
export function lerMetadados(file) {
    if (!lidos.has(file)) lidos.set(file, extractExifAndXmp(file));
    return lidos.get(file);
}

/**
 * Realiza a leitura e extração completa de metadados de uma imagem JPEG.
 * Processa:
 * - Tags EXIF padrão (GPS, Data/Hora, Câmera, Fabricante).
 * - Blocos XMP estendidos proprietários DJI (GimbalYawDegree, FlightYawDegree,
 *   AbsoluteAltitude, RelativeAltitude).
 *
 * Os blocos EXIF e XMP ficam no início do JPEG, por isso apenas os primeiros 256 KB são
 * lidos, uma vez, para os dois; o arquivo completo só é lido se nenhuma tag EXIF for encontrada nesse trecho.
 *
 * @param {File} file Objeto File da imagem
 * @returns {Promise<Object>} Estrutura contendo todas as variáveis de telemetria
 */
export async function extractExifAndXmp(file) {
    // um só trecho lido do disco serve ao EXIF e ao XMP; arquivo ilegível (apagado ou movido) fica sem metadados
    const lerBytes = (blob) => blob.arrayBuffer().catch(() => new ArrayBuffer(0));
    const buf = await lerBytes(file.slice(0, METADATA_SLICE_BYTES));
    let tags = readExifTags(buf);
    if (Object.keys(tags).length === 0 && file.size > METADATA_SLICE_BYTES) {
        tags = readExifTags(await lerBytes(file));
    }

    // 1. Extração de Coordenadas Geográficas (GPS)
    let lat = null, lon = null;
    if (tags.GPSLatitude && tags.GPSLatitudeRef && tags.GPSLongitude && tags.GPSLongitudeRef) {
        lat = convertDMSToDD(tags.GPSLatitude[0], tags.GPSLatitude[1], tags.GPSLatitude[2], tags.GPSLatitudeRef);
        lon = convertDMSToDD(tags.GPSLongitude[0], tags.GPSLongitude[1], tags.GPSLongitude[2], tags.GPSLongitudeRef);
    }
    // GPS zerado: o Android (Chrome no celular) entrega a foto ao navegador com os bytes da localização zerados; as frações
    // 0/0 viram NaN (ou 0, 0). Conta como foto sem GPS, marcada em gpsZerado para o aviso
    const gpsZerado = lat !== null && (!Number.isFinite(lat) || !Number.isFinite(lon) || (lat === 0 && lon === 0));
    if (gpsZerado) { lat = null; lon = null; }

    // 2. Extração de Altitude (EXIF padrão)
    let alt = null;
    if (tags.GPSAltitude !== undefined && tags.GPSAltitude !== null) {
        alt = Number(tags.GPSAltitude);
        // GPSAltitudeRef = 1 indica altitude abaixo do nível do mar
        if (Number(tags.GPSAltitudeRef) === 1) alt = -alt;
    }

    // 3. Extração de Data e Hora
    let dateStr = tags.DateTimeOriginal || tags.DateTime || tags.GPSDateStamp || '';

    // 4. Extração de Câmera e Modelo
    let make = tags.Make || '';
    let model = tags.Model || '';

    // 5. Extração Avançada de Azimute / Orientação da Imagem
    let heading = null;
    let headingSource = 'Nenhum';

    // Prioridade 1: EXIF Padrão GPSImgDirection (direção apontada pela lente)
    if (tags.GPSImgDirection !== undefined && tags.GPSImgDirection !== null) {
        heading = normAngle(Number(tags.GPSImgDirection));
        headingSource = 'EXIF (GPSImgDirection)';
    }

    // Prioridade 2 e 3: Inspeção dos Blocos XMP Embutidos (Drones DJI)
    let xmpAlt = null;
    let relAlt = null;
    let gimbalPitch = null;
    try {
        // O pacote XML de XMP fica no mesmo trecho inicial já lido
        const text = new TextDecoder().decode(buf);

        if (text && text.includes('drone-dji:')) {
            // GimbalYawDegree é a orientação azimutal exata da câmera acoplada ao gimbal
            const gimbalYaw = extractXmpNumber(text, ['GimbalYawDegree']);
            // FlightYawDegree é o azimute da fuselagem/nariz do drone
            const flightYaw = extractXmpNumber(text, ['FlightYawDegree']);
            const absAlt = extractXmpNumber(text, ['AbsoluteAltitude']);
            // RelativeAltitude é a altura de voo em relação ao ponto de decolagem
            relAlt = extractXmpNumber(text, ['RelativeAltitude']);
            // GimbalPitchDegree próximo de -90° indica câmera apontada para baixo (foto vertical)
            gimbalPitch = extractXmpNumber(text, ['GimbalPitchDegree']);

            if (gimbalYaw !== null) {
                heading = normAngle(gimbalYaw);
                headingSource = 'DJI XMP (GimbalYawDegree)';
            } else if (flightYaw !== null && heading === null) {
                heading = normAngle(flightYaw);
                headingSource = 'DJI XMP (FlightYawDegree)';
            }

            if (absAlt !== null) {
                xmpAlt = absAlt;
            }
        }
    } catch (e) {
        console.warn("Falha ao efetuar parse do bloco XMP:", e);
    }

    // Prioridade 4: Fallbacks adicionais de rumo EXIF (GPSTrack, GPSDestBearing)
    if (heading === null && tags.GPSTrack !== undefined) {
        heading = normAngle(Number(tags.GPSTrack));
        headingSource = 'EXIF (GPSTrack)';
    }
    if (heading === null && tags.GPSDestBearing !== undefined) {
        heading = normAngle(Number(tags.GPSDestBearing));
        headingSource = 'EXIF (GPSDestBearing)';
    }

    // Se altitude EXIF não estiver presente, utiliza a altitude absoluta do pacote XMP
    if ((alt === null || isNaN(alt)) && xmpAlt !== null) {
        alt = xmpAlt;
    }

    return {
        latitude: lat,
        longitude: lon,
        gpsZerado,
        altitude: alt,
        relativeAltitude: relAlt,
        dateTime: dateStr,
        make: make,
        model: model,
        heading: heading,
        headingSource: headingSource,
        gimbalPitch: gimbalPitch
    };
}

/**
 * ====================================================================
 * MÓDULO 6: CARREGAMENTO DA IMAGEM ATIVA E LOGOTIPO PADRÃO
 * ====================================================================
 */

/** Inclinação do gimbal a partir da qual a foto é considerada vertical (vista de cima) */
const NADIR_PITCH_THRESHOLD = -80;

/**
 * Indica se a foto foi tirada com a câmera apontada para baixo (GimbalPitchDegree DJI).
 * @param {Object|null} exif Metadados extraídos
 * @returns {boolean}
 */
export function isNadir(exif) {
    return !!exif && exif.gimbalPitch !== null && exif.gimbalPitch !== undefined &&
        !isNaN(exif.gimbalPitch) && exif.gimbalPitch <= NADIR_PITCH_THRESHOLD;
}

/**
 * Decodifica uma imagem a partir de um endereço (Object URL).
 * @param {string} url Endereço da imagem
 * @returns {Promise<HTMLImageElement>} Imagem carregada
 */
export function loadImage(url) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Falha ao decodificar a imagem'));
        img.src = url;
    });
}

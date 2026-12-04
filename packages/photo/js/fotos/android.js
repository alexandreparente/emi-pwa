import { filesUpload, folderUpload } from '../ui/elementos.js';
import { byId as $ } from '../../componentes/dom.js';

/**
 * Card 1 no Android. O Android entrega ao navegador as fotos sem a localização (GPS zerado) e com o nome trocado por um
 * número; dentro de um .zip, elas chegam inteiras (nucleo/fotos/zip.js). Por isso, no Android, "Selecionar Arquivos"
 * aceita só .zip, "Selecionar Pasta" (que o Chrome do celular não tem) fica inativo e o card mostra o aviso #aviso-android,
 * que o X fecha até a próxima abertura do aplicativo.
 * Recebe: nada (lê o navegador e a URL). Para testar no computador: ?android=1 (e ?android=0 desliga).
 */

/** O aplicativo está no Android? (?android=1|0 na URL força) */
export function ehAndroid() {
    const forcado = new URLSearchParams(location.search).get('android');
    if (forcado === '1' || forcado === '0') return forcado === '1';
    return (navigator.userAgentData && navigator.userAgentData.platform === 'Android') || /Android/i.test(navigator.userAgent);
}

/** Ajusta o card 1 ao Android (nada muda nos outros sistemas) */
export function prepararAndroid() {
    if (!ehAndroid()) return;
    filesUpload.accept = '.zip,application/zip';
    filesUpload.multiple = false;
    $('files-upload-sub').textContent = 'Arquivo .zip com as fotos';
    folderUpload.disabled = true;
    $('folder-upload-btn').title = 'O navegador do celular não seleciona pastas: compacte a pasta num .zip e use Selecionar Arquivos.';
    $('aviso-android').hidden = false;
    $('aviso-android-fechar').addEventListener('click', () => { $('aviso-android').hidden = true; });   // volta ao abrir o app de novo
}

/**
 * Versão de desenvolvimento publicada na pasta dev/ do mesmo site (scripts/montar.mjs --dev). O navegador guarda os dados por site, não
 * por pasta: com este sufixo no nome do banco e dos caches, ela não lê nem altera o que a versão publicada guardou.
 */
export const SUFIXO_DEV = /\/dev\/emi[a-z]+\//.test(globalThis.location?.pathname || '') ? '-dev' : '';

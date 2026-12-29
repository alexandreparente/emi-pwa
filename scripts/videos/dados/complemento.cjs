/* Complemento de exemplo (EXEMPLO.zip), montado na hora: os ícones dos três aplicativos como logotipos e dois timbres fictícios */
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const APPS = { layout: 'EMILayout', photo: 'EMIPhoto', map: 'EMIMap' };
const TIMBRES = [{ name: 'Minha Divisão', text: 'Minha Instituição\nMinha Diretoria\nMinha Divisão' }, { name: 'Minha Diretoria', text: 'Minha Instituição\nMinha Diretoria' }];
module.exports = function complemento() {
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'complemento-')), base = path.join(raiz, 'itens_addons/EXEMPLO');
    for (const d of ['logotipos', 'timbres']) fs.mkdirSync(path.join(base, d), { recursive: true });
    for (const app of Object.keys(APPS)) fs.copyFileSync(path.join(__dirname, '../../../packages', app, 'assets/icons/icon.svg'), path.join(base, 'logotipos', app + '.svg'));
    fs.writeFileSync(path.join(base, 'logotipos/logotipos.json'), JSON.stringify({ logotipos: Object.entries(APPS).map(([id, nome]) => ({ id, nome, arquivo: id + '.svg' })) }));
    fs.writeFileSync(path.join(base, 'timbres/timbres.json'), JSON.stringify({ timbres: TIMBRES }));
    execFileSync('zip', ['-qr', 'EXEMPLO.zip', 'itens_addons'], { cwd: raiz });
    return path.join(raiz, 'EXEMPLO.zip');
};

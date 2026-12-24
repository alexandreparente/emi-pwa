/* Fotos de exemplo do EMIPhoto: recortes das capturas antigas do site, sem pessoas, com GPS e data gravados no EXIF */
const fs = require('fs'), path = require('path');
const pasta = path.join(__dirname, 'fotos');
module.exports = fs.readdirSync(pasta).sort().map(f => path.join(pasta, f));

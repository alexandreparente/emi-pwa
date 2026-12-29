/* Fotos de exemplo do EMIPhoto: cópias reduzidas das fotos de drone de site/Dados/Relatorio, sem os metadados do equipamento e com
 * posições fictícias. Uma pasta por área; as camadas correspondentes são areas-vistoriadas e trajeto, de site/Dados/Camadas. */
const fs = require('fs'), path = require('path');
const pasta = path.join(__dirname, 'fotos');
const areas = fs.readdirSync(pasta).sort();
module.exports = areas.flatMap(a => fs.readdirSync(path.join(pasta, a)).sort().map(f => path.join(pasta, a, f)));
module.exports.pasta = pasta;
module.exports.areas = areas;

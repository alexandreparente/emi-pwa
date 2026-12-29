/* Dados de exemplo do EMILayout, de site/Dados/Camadas: área fictícia, em zona rural de Cristalina/GO, com o acesso e os pontos de amostra */
const { arquivo, camada } = require('./mapa.cjs');
const area = () => arquivo('Área de estudo', camada('area-estudo'));
/** A área (a principal, por ser a primeira), o acesso e os pontos */
const conjunto = () => [area(), arquivo('Acesso', camada('acesso')), arquivo('Pontos de amostra', camada('pontos-amostra'))];
module.exports = { area, conjunto };

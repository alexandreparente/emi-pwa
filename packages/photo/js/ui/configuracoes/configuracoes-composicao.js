import { officialProviders } from '../../catalogos/provedores.js';
import { initUserSettings as iniciarJanelaComum } from '#modulos/ui/configuracoes/configuracoes-janela.js';

/**
 * Configurações do EMIPhoto: a janela, as listas e os formulários vêm de js/ui/configuracoes/ (compartilhado); aqui ficam só a ordem das
 * abas e os textos e padrões deste aplicativo. As abas e seus campos estão em ./configuracoes-abas.js.
 */
export function initUserSettings() {
    iniciarJanelaComum({
        abas: ['geral', 'themes', 'logos', 'providers', 'people', 'roles', 'timbres'],
        textos: { secaoTemas: '2. Estilo Visual e Cores', secaoResponsavel: '8. Responsável', secaoCabecalho: '5. Cabeçalho (Texto do timbre)', destinoMapaBase: 'Ele já está em Mapa base, marcado com *.' },
        padroes: { logos: true, themes: true },   // o mapa base e o timbre não têm padrão escolhido pelo usuário
        provedores: { oficiais: () => officialProviders().map(p => ({ id: p.id, name: p.name, url: p.template, credit: p.creditText })), padrao: () => null },
    });
}

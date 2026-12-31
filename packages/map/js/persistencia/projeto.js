import { armazenamento } from '#plataforma/persistencia/armazenamento.js';
import { colunasDe, padraoDoTraco, sanearCampos, separarMista } from '../nucleo/camadas-regras.js';
import { sanearFiltro } from '../nucleo/filtro-regras.js';

/**
 * Trabalho de campo guardado no navegador (IndexedDB, persistencia/armazenamento.js): as camadas (criadas e carregadas de
 * arquivo, com o estilo, as colunas criadas na tabela e as feições salvas; as de imagem, com a descrição da imagem, e o
 * arquivo dela em persistencia/arquivos.js) e a trilha do GPS, cada uma na sua chave, lidas ao abrir o aplicativo. Sem armazenamento
 * (testes no Node), não guarda nada.
 *   await lerProjeto()   → { camadas: [], trilha: [] }
 *   await gravarCamadas(lista), await gravarTrilha(pontos)
 */
const CAMADAS = 'emimap.camadas', TRILHA = 'emimap.trilha';
const TIPOS = ['poligono', 'linha', 'ponto', 'misto', 'imagem'];
const imagemOk = (im) => im && ['pdf', 'tif'].includes(im.formato) && typeof im.arquivo === 'string';
/** Camada de consulta (FlatGeobuf): o arquivo guardado e como ler as colunas dele (nucleo/flatgeobuf-ler.js) */
const consultaOk = (q) => q && typeof q.arquivo === 'string' && q.leitura && Array.isArray(q.leitura.mapa);

async function ler(chave) {
    const s = armazenamento();
    if (!s) return [];
    const got = await s.get(chave);
    return Array.isArray(got && got[chave]) ? got[chave] : [];
}

async function gravar(chave, valor) {
    const s = armazenamento();
    if (s) await s.set({ [chave]: valor });
}

const feicaoOk = (f) => f && f.type === 'Feature' && f.geometry && /^(Polygon|LineString|Point|MultiPolygon|MultiLineString)$/.test(f.geometry.type);

export async function lerProjeto() {
    const [camadas, trilha] = await Promise.all([ler(CAMADAS), ler(TRILHA)]);
    return {
        camadas: camadas.filter(c => c && typeof c.id === 'string' && typeof c.nome === 'string' && TIPOS.includes(c.tipo) && Array.isArray(c.feicoes) && (c.tipo !== 'imagem' || imagemOk(c.imagem)) && (!c.consulta || consultaOk(c.consulta)))
            // sem a marca (guardada por versão anterior), não se sabe se foi mudada: conta como não salva em arquivo
            .map(c => ({ id: c.id, nome: c.nome, tipo: c.tipo, origem: c.origem === 'arquivo' ? 'arquivo' : 'criada', semArquivo: c.semArquivo !== false, visivel: c.visivel !== false, cor: String(c.cor || ''),
                padrao: c.padrao, traco: c.traco, ponto: c.ponto, preenchimento: c.preenchimento, espessura: c.espessura, transparencia: c.transparencia, transpTraco: c.transpTraco, transpPonto: c.transpPonto, raio: c.raio, campos: sanearCampos(c.campos), rotulos: c.rotulos === true, rotulo: typeof c.rotulo === 'string' ? c.rotulo : '', medidas: c.medidas === true, feicoes: c.consulta ? [] : c.feicoes.filter(feicaoOk), ...(c.tipo === 'imagem' ? { imagem: c.imagem } : {}), ...(c.consulta ? { consulta: c.consulta } : {}), ...(typeof c.recebe === 'string' ? { recebe: c.recebe, recebeuEm: Number(c.recebeuEm) || 0 } : {}), filtro: c.filtro }))
            .map(c => ({ ...c, filtro: sanearFiltro(c.filtro, colunasDe(c)) }))
            .flatMap(separarMista)
            .map(({ traco, ...c }) => ({ ...c, padrao: c.padrao || padraoDoTraco(c.tipo, traco) })),
        trilha: trilha.filter(p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon)),
    };
}

/** Grava as camadas (só os dados: id, nome, tipo, origem, o que recebe da pesquisa, se falta salvar em arquivo, visibilidade, estilo, colunas criadas, rótulos e medidas ligados, coluna dos rótulos, feições e, na de imagem, a descrição;
 * na de consulta, a descrição do arquivo, sem as feições, que são as da área visível; o filtro, se tem regras: nucleo/filtro-regras.js) */
export const gravarCamadas = (lista) => gravar(CAMADAS, lista.map(({ id, nome, tipo, origem, semArquivo, visivel, cor, padrao, ponto, preenchimento, espessura, transparencia, transpTraco, transpPonto, raio, campos, rotulos, rotulo, medidas, feicoes, imagem, consulta, recebe, recebeuEm, filtro }) =>
    ({ id, nome, tipo, origem, semArquivo: !!semArquivo, visivel, cor, padrao, ponto, preenchimento, espessura, transparencia, transpTraco, transpPonto, raio, campos: campos || [], rotulos: !!rotulos, rotulo: rotulo || '', medidas: !!medidas, feicoes: consulta ? [] : feicoes, ...(imagem ? { imagem } : {}), ...(consulta ? { consulta } : {}), ...(recebe ? { recebe, recebeuEm } : {}), ...(filtro && filtro.regras && filtro.regras.length ? { filtro } : {}) })));
export const gravarTrilha = (pontos) => gravar(TRILHA, pontos);

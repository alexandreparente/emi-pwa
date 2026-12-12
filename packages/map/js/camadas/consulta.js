import { carregarFlatgeobuf } from '../catalogos/flatgeobuf.js';
import { cabecalhoFgb, consultaDoCabecalho, lerArea } from '../nucleo/flatgeobuf-ler.js';
import { lerArquivo } from '../persistencia/arquivos.js';
import { state } from '../nucleo/aplicativo-estado.js';

/**
 * Camada de consulta (FlatGeobuf, apenas consulta): o arquivo fica guardado no aparelho (persistencia/arquivos.js) e só as
 * feições da área visível do mapa são lidas, pelo índice espacial do arquivo (nucleo/flatgeobuf-ler.js); a cada vez que o
 * mapa para de mover, a lista de feições da camada (c.feicoes) é trocada pela da área nova. A feição escolhida
 * (state.feicaoAtual) continua na lista mesmo fora da área, e a chave dela (a posição na lista) é corrigida.
 *   await abrirConsulta(arquivo, chave) → { tipo, campos, consulta } da camada nova (lança com o motivo, para a tela)
 *   criarLeitor(mapa, c, aoMudar(c), aoErro(texto)) → { atualizar() } (atualizar: lê a área visível, se a camada está visível)
 */
export async function abrirConsulta(arquivo, chave) {
    const lib = await carregarFlatgeobuf();
    return consultaDoCabecalho(await cabecalhoFgb(lib, arquivo.stream()), chave);
}

export function criarLeitor(mapa, c, aoMudar, aoErro) {
    let aberto = null, vez = 0;

    function abrir() {
        aberto = aberto || Promise.all([carregarFlatgeobuf(), lerArquivo(c.consulta.arquivo)]).then(([lib, blob]) => {
            if (!blob) throw new Error('o arquivo da camada não está mais guardado neste navegador; carregue-o de novo');
            return { lib, url: URL.createObjectURL(blob) };
        });
        return aberto;
    }

    async function atualizar() {
        if (!c.visivel) return;
        const minha = ++vez;
        try {
            const { lib, url } = await abrir();
            const b = mapa.getBounds().pad(0.1);
            const feicoes = await lerArea(lib, url, c.consulta, [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
            if (minha !== vez) return;
            const a = state.feicaoAtual, atual = a && a.camada === c.id ? c.feicoes[a.chave] : null;
            if (atual && !feicoes.some(f => f.id === atual.id)) feicoes.push(atual);
            c.feicoes = feicoes;
            if (atual) a.chave = feicoes.findIndex(f => f.id === atual.id);
            aoMudar(c);
        } catch (e) { if (minha === vez) aoErro(e.message); }
    }

    return { atualizar };
}

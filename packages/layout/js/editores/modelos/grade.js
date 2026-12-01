/**
 * Grade e encaixe do editor de layout (puro, sem DOM; mm).
 * Com `snap` ligado, as bordas do bloco ficam sempre em linhas da grade (dx na horizontal, dy na vertical), ao mover
 * e ao redimensionar; as margens e as bordas/centros dos outros blocos atraem a borda quando estão perto (limiar),
 * para o bloco poder encostar na margem mesmo que ela não caia na grade. Sem `snap`, a posição só é arredondada a 0,1 mm.
 */
export const MIN_LADO = 2;
const arred = (v) => Math.round(v * 100) / 100;
const naGrade = (v, passo) => (passo > 0 ? Math.round(v / passo) * passo : v);

/** Linhas-guia: margens, centro da área útil e os retângulos dos outros blocos */
export function alvosDe(pagina, margens, outros = []) {
    const xs = [margens.e, pagina.w - margens.d, pagina.w / 2], ys = [margens.s, pagina.h - margens.i, pagina.h / 2];
    outros.forEach(r => { xs.push(r.x, r.x + r.w / 2, r.x + r.w); ys.push(r.y, r.y + r.h / 2, r.y + r.h); });
    return { xs, ys };
}

function melhor(valores, alvos, limiar) {
    let m = null;
    valores.forEach(v => alvos.forEach(a => { const d = a - v; if (Math.abs(d) <= limiar && (!m || Math.abs(d) < Math.abs(m.delta))) m = { delta: d, alvo: a }; }));
    return m;
}

/** Move `r` por (dx, dy). @returns {{rect, guias:{x:number[],y:number[]}}} */
export function mover(r, dx, dy, pagina, grade, alvos, limiar = 1) {
    let x = r.x + dx, y = r.y + dy; const guias = { x: [], y: [] };
    if (grade.snap) {
        const ex = melhor([x, x + r.w], alvos.xs, limiar), ey = melhor([y, y + r.h], alvos.ys, limiar);
        if (ex) { x += ex.delta; guias.x.push(ex.alvo); } else x = naGrade(x, grade.dx);
        if (ey) { y += ey.delta; guias.y.push(ey.alvo); } else y = naGrade(y, grade.dy);
    }
    x = Math.min(Math.max(0, x), pagina.w - r.w); y = Math.min(Math.max(0, y), pagina.h - r.h);
    return { rect: { x: arred(x), y: arred(y), w: r.w, h: r.h }, guias };
}

/** Redimensiona `r` pela alça (n, s, e, w, ne, nw, se, sw) arrastada por (dx, dy) */
export function redimensionar(r, alca, dx, dy, pagina, grade, alvos, limiar = 1) {
    let x0 = r.x, y0 = r.y, x1 = r.x + r.w, y1 = r.y + r.h; const guias = { x: [], y: [] };
    const aj = (v, lista, eixo, passo) => {
        if (!grade.snap) return v;
        const e = melhor([v], lista, limiar); if (e) { guias[eixo].push(e.alvo); return v + e.delta; }
        return naGrade(v, passo);
    };
    if (alca.includes('w')) x0 = Math.min(aj(x0 + dx, alvos.xs, 'x', grade.dx), x1 - MIN_LADO);
    if (alca.includes('e')) x1 = Math.max(aj(x1 + dx, alvos.xs, 'x', grade.dx), x0 + MIN_LADO);
    if (alca.includes('n')) y0 = Math.min(aj(y0 + dy, alvos.ys, 'y', grade.dy), y1 - MIN_LADO);
    if (alca.includes('s')) y1 = Math.max(aj(y1 + dy, alvos.ys, 'y', grade.dy), y0 + MIN_LADO);
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(pagina.w, x1); y1 = Math.min(pagina.h, y1);
    return { rect: { x: arred(x0), y: arred(y0), w: arred(x1 - x0), h: arred(y1 - y0) }, guias };
}

/** Alinha um retângulo à grade (usado quando o snap é ligado ou o bloco é criado) */
export function alinharRetangulo(r, grade, pagina) {
    if (!grade.snap) return r;
    const x0 = naGrade(r.x, grade.dx), y0 = naGrade(r.y, grade.dy);
    const x1 = Math.max(x0 + Math.max(grade.dx, MIN_LADO), naGrade(r.x + r.w, grade.dx)), y1 = Math.max(y0 + Math.max(grade.dy, MIN_LADO), naGrade(r.y + r.h, grade.dy));
    return { x: arred(Math.max(0, x0)), y: arred(Math.max(0, y0)), w: arred(Math.min(x1, pagina.w) - Math.max(0, x0)), h: arred(Math.min(y1, pagina.h) - Math.max(0, y0)) };
}

/** Histórico de desfazer/refazer de instantâneos (texto). `grupo` junta registros seguidos (digitação) */
export function criarHistorico(inicial, janelaMs = 800) {
    const pilha = [inicial]; let i = 0, ultimo = { grupo: null, t: 0 };
    return {
        registrar(snap, grupo = null, agora = Date.now()) {
            if (snap === pilha[i]) return false;
            pilha.length = i + 1;
            if (grupo && ultimo.grupo === grupo && agora - ultimo.t < janelaMs && i > 0) pilha[i] = snap; else { pilha.push(snap); i++; }
            ultimo = { grupo, t: agora }; return true;
        },
        desfazer() { if (i > 0) { i--; ultimo = { grupo: null, t: 0 }; return pilha[i]; } return null; },
        refazer() { if (i < pilha.length - 1) { i++; ultimo = { grupo: null, t: 0 }; return pilha[i]; } return null; },
        pode: () => ({ desfazer: i > 0, refazer: i < pilha.length - 1 }),
        atual: () => pilha[i]
    };
}

import { edgeAllowed } from "./access.js";
/** Builds the lookup used by A*. Returns null when the graph has no restrictions. */
export function buildTurnRestrictionIndex(graph) {
    const fromEdges = graph.turnRestrictionFromEdges;
    const toEdges = graph.turnRestrictionToEdges;
    if (!fromEdges || !toEdges || !fromEdges.length)
        return null;
    if (fromEdges.length !== toEdges.length)
        throw new Error("Turn restriction arrays must have the same length.");
    const index = new Map();
    for (let pair = 0; pair < fromEdges.length; pair += 1) {
        // A shared restriction list carries every vehicle's bans; this vehicle's
        // mask says which of them it obeys. `except=hgv` lifts one for lorries and
        // leaves it standing for cars.
        if (!edgeAllowed(graph.restrictionMask, pair))
            continue;
        const banned = index.get(fromEdges[pair]);
        if (banned)
            banned.add(toEdges[pair]);
        else
            index.set(fromEdges[pair], new Set([toEdges[pair]]));
    }
    return index.size ? index : null;
}
export function isTurnBanned(index, fromEdge, toEdge) {
    return index.get(fromEdge)?.has(toEdge) ?? false;
}
/** Normalises banned pairs into the deduplicated, sorted arrays the codec writes. */
export function packTurnRestrictions(pairs) {
    const unique = new Set();
    const sorted = [];
    for (const [fromEdge, toEdge] of pairs) {
        const key = `${fromEdge}:${toEdge}`;
        if (unique.has(key))
            continue;
        unique.add(key);
        sorted.push([fromEdge, toEdge]);
    }
    sorted.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    return {
        turnRestrictionFromEdges: Uint32Array.from(sorted, (pair) => pair[0]),
        turnRestrictionToEdges: Uint32Array.from(sorted, (pair) => pair[1]),
    };
}
export function buildTurnSequenceIndex(graph) {
    const offsets = graph.turnRestrictionSequenceOffsets;
    const edges = graph.turnRestrictionSequenceEdges;
    if (!offsets || !edges || offsets.length < 2)
        return null;
    const sequences = [];
    const startingAt = new Map();
    // Sequences sit after the pairs in the vehicle's restriction mask, so their
    // bits start where the pairs' end.
    const pairs = graph.turnRestrictionFromEdges?.length ?? 0;
    for (let index = 0; index + 1 < offsets.length; index += 1) {
        if (!edgeAllowed(graph.restrictionMask, pairs + index))
            continue;
        const sequence = Array.from(edges.subarray(offsets[index], offsets[index + 1]));
        if (sequence.length < 3)
            continue;
        const id = sequences.length;
        sequences.push(sequence);
        const bucket = startingAt.get(sequence[0]);
        if (bucket)
            bucket.push(id);
        else
            startingAt.set(sequence[0], [id]);
    }
    if (!sequences.length)
        return null;
    const stride = sequences.reduce((longest, sequence) => Math.max(longest, sequence.length), 0) + 1;
    return { sequences, startingAt, stride };
}
/** Flattens banned runs into the two arrays the codec writes. */
export function packTurnSequences(sequences) {
    const kept = sequences.filter((sequence) => sequence.length >= 3);
    const unique = new Map(kept.map((sequence) => [sequence.join(","), sequence]));
    const ordered = [...unique.values()].sort((a, b) => a[0] - b[0] || a.length - b.length || a[1] - b[1]);
    const turnRestrictionSequenceOffsets = new Uint32Array(ordered.length + 1);
    for (let index = 0; index < ordered.length; index += 1)
        turnRestrictionSequenceOffsets[index + 1] = turnRestrictionSequenceOffsets[index] + ordered[index].length;
    const turnRestrictionSequenceEdges = new Uint32Array(turnRestrictionSequenceOffsets[ordered.length]);
    let at = 0;
    for (const sequence of ordered)
        for (const edge of sequence)
            turnRestrictionSequenceEdges[at++] = edge;
    return { turnRestrictionSequenceOffsets, turnRestrictionSequenceEdges };
}
const guardedCache = new WeakMap();
export function guardedJunctionsFor(graph, restrictions, sequences) {
    const held = guardedCache.get(graph);
    if (held)
        return held;
    const nodes = graph.nodeLatitudes.length;
    const edges = graph.edgeTargets.length;
    const guarded = new Uint8Array(nodes);
    if (restrictions)
        for (const edge of restrictions.keys())
            guarded[graph.edgeTargets[edge]] = 1;
    if (sequences) {
        for (const sequence of sequences.sequences) {
            for (const edge of sequence)
                guarded[graph.edgeTargets[edge]] = 1;
        }
    }
    const stateOfEdge = new Int32Array(edges).fill(-1);
    let count = 0;
    for (let edge = 0; edge < edges; edge += 1)
        if (guarded[graph.edgeTargets[edge]])
            stateOfEdge[edge] = count++;
    const edgeOfState = new Int32Array(count);
    for (let edge = 0; edge < edges; edge += 1)
        if (stateOfEdge[edge] >= 0)
            edgeOfState[stateOfEdge[edge]] = edge;
    const index = { guarded, stateOfEdge, edgeOfState, count };
    guardedCache.set(graph, index);
    return index;
}

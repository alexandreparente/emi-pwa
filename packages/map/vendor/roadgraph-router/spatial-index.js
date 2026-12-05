function cellKey(latitude, longitude, cellSizeDegrees) {
    return `${Math.floor(latitude / cellSizeDegrees)}:${Math.floor(longitude / cellSizeDegrees)}`;
}
function coordinateFor(graph, nodeId) {
    const scale = graph.coordinateScale ?? 1;
    return { lat: graph.nodeLatitudes[nodeId] / scale, lng: graph.nodeLongitudes[nodeId] / scale };
}
/** Builds a uniform-grid index. It can be created after decoding without changing the graph format. */
export function createSpatialIndex(graph, cellSizeDegrees = 0.02) {
    if (!Number.isFinite(cellSizeDegrees) || cellSizeDegrees <= 0)
        throw new Error("Spatial index cell size must be positive.");
    const buckets = new Map();
    for (let nodeId = 0; nodeId < graph.nodeLatitudes.length; nodeId += 1) {
        const coordinate = coordinateFor(graph, nodeId);
        const key = cellKey(coordinate.lat, coordinate.lng, cellSizeDegrees);
        const bucket = buckets.get(key);
        if (bucket)
            bucket.push(nodeId);
        else
            buckets.set(key, [nodeId]);
    }
    return {
        cellSizeDegrees,
        cells: new Map([...buckets].map(([key, ids]) => [key, Uint32Array.from(ids)])),
    };
}
export function withSpatialIndex(graph, cellSizeDegrees) {
    return { ...graph, spatialIndex: createSpatialIndex(graph, cellSizeDegrees) };
}
export function nearbyNodeIds(index, coordinate, maxDistanceMeters) {
    const latitudeDelta = maxDistanceMeters / 110_574;
    const longitudeDelta = maxDistanceMeters / Math.max(1, 111_320 * Math.cos(coordinate.lat * Math.PI / 180));
    const minLatitudeCell = Math.floor((coordinate.lat - latitudeDelta) / index.cellSizeDegrees);
    const maxLatitudeCell = Math.floor((coordinate.lat + latitudeDelta) / index.cellSizeDegrees);
    const minLongitudeCell = Math.floor((coordinate.lng - longitudeDelta) / index.cellSizeDegrees);
    const maxLongitudeCell = Math.floor((coordinate.lng + longitudeDelta) / index.cellSizeDegrees);
    const ids = [];
    for (let latitudeCell = minLatitudeCell; latitudeCell <= maxLatitudeCell; latitudeCell += 1) {
        for (let longitudeCell = minLongitudeCell; longitudeCell <= maxLongitudeCell; longitudeCell += 1) {
            const bucket = index.cells.get(`${latitudeCell}:${longitudeCell}`);
            if (bucket)
                ids.push(...bucket);
        }
    }
    return ids;
}

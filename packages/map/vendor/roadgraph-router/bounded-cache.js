/**
 * Caches whose size is counted in bytes, for the decoded tiles and stitched
 * corridors a bundle keeps between routes.
 *
 * Without a bound, every tile a browser tab ever routed through stayed in
 * memory, and every corridor stitched from them: in a city-sized bundle,
 * hundreds of megabytes over a session. Counting entries does not help, since a
 * corridor across a region is many times the size of one across a district.
 */
/**
 * The bytes held in a value's typed arrays, nested ones (spatial index cells,
 * edge limits) included, each array counted once. Plain numbers and object
 * overhead are small beside them and left out.
 */
export function heldBytes(value, seen = new Set()) {
    if (!value || typeof value !== "object")
        return 0;
    if (ArrayBuffer.isView(value)) {
        if (seen.has(value))
            return 0;
        seen.add(value);
        return value.byteLength;
    }
    let total = 0;
    const values = value instanceof Map ? value.values() : Array.isArray(value) ? value : Object.values(value);
    for (const item of values)
        total += heldBytes(item, seen);
    return total;
}
/**
 * A least-recently-used map of pending values, bounded by count and by bytes.
 * A value's size is known only once it resolves, so it counts from then; a
 * failed one is forgotten, so it is fetched afresh next time.
 */
export class BoundedCache {
    options;
    entries = new Map();
    bytes = 0;
    constructor(options) {
        this.options = options;
    }
    get size() {
        return this.entries.size;
    }
    get heldBytes() {
        return this.bytes;
    }
    get(key) {
        const entry = this.entries.get(key);
        if (!entry)
            return undefined;
        // Re-insert so the map's own order is least recently used first.
        this.entries.delete(key);
        this.entries.set(key, entry);
        return entry.value;
    }
    has(key) {
        return this.entries.has(key);
    }
    keys() {
        return this.entries.keys();
    }
    set(key, value) {
        if (this.options.maxEntries <= 0 || this.options.maxBytes <= 0)
            return;
        this.delete(key);
        const entry = { value, bytes: 0 };
        this.entries.set(key, entry);
        this.trimCount(key);
        value.then((resolved) => {
            // Replaced or dropped meanwhile: nothing to count.
            if (this.entries.get(key) !== entry)
                return;
            entry.bytes = this.options.sizeOf(resolved);
            this.bytes += entry.bytes;
            this.trimBytes(key);
        }, () => {
            if (this.entries.get(key) === entry)
                this.delete(key);
        });
    }
    delete(key) {
        const entry = this.entries.get(key);
        if (!entry)
            return;
        this.entries.delete(key);
        this.bytes -= entry.bytes;
    }
    evict(key) {
        this.delete(key);
        this.options.onEvict?.(key);
    }
    trimCount(spare) {
        for (const key of [...this.entries.keys()]) {
            if (this.entries.size <= this.options.maxEntries)
                return;
            if (key !== spare)
                this.evict(key);
        }
    }
    /** Drops the least recently used until within budget, sparing the entry just counted. */
    trimBytes(spare) {
        // Too big to keep at all: it goes, and nothing else is dropped for it.
        const own = this.entries.get(spare)?.bytes ?? 0;
        if (own > this.options.maxBytes && !this.options.keepOversized)
            return this.evict(spare);
        for (const key of [...this.entries.keys()]) {
            if (this.bytes <= this.options.maxBytes)
                return;
            if (key !== spare)
                this.evict(key);
        }
    }
}

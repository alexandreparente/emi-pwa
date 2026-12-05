import { createRouteGraphLoader } from "./manifest.js";
import { openRoadGraphBundle } from "./bundle.js";
import { route } from "./router.js";
import { DEFAULT_MAX_STRETCH, checkAlternativeOptions, routeAlternatives } from "./alternatives.js";
import { getRoutingProfile, getRoutingProfileById, maxSpeedMpsFor } from "./routing-profile.js";
import { RouterError } from "./types.js";
import { DEFAULT_VEHICLE_PRESET, resolveVehicle } from "./vehicle.js";
import { assertRailwayConstraints } from "./railway.js";
/**
 * How much further than the straight line the first attempt is willing to look.
 * It is a fraction of the journey rather than a count of tiles, so the first
 * download does not change when a region is recompiled at a different tile size.
 */
const INITIAL_DETOUR_FACTOR = 1.4;
const MINIMUM_BUDGET_METERS = 5_000;
/** Widening steps used only while no route has been found at all. */
const SEARCH_WIDENING_FACTORS = [3, 8, Infinity];
/** Safety stop; each pass can only lower the cost, so this is never reached in practice. */
const MAX_CONFIRMATION_PASSES = 4;
function isBundle(loader) {
    return Boolean(loader && "tilesWithinBudget" in loader && "loadTiles" in loader);
}
function haversineMeters(a, b) {
    const radians = Math.PI / 180;
    const dLat = (b.lat - a.lat) * radians;
    const dLng = (b.lng - a.lng) * radians;
    const value = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * radians) * Math.cos(b.lat * radians) * Math.sin(dLng / 2) ** 2;
    return 6_371_000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}
export class RoadRouter {
    graph;
    loader;
    options;
    profileId;
    bundleVehicle;
    constructor(graph, loader, options = {}, profileId, bundleVehicle) {
        this.graph = graph;
        this.loader = loader;
        this.options = options;
        this.profileId = profileId;
        this.bundleVehicle = bundleVehicle;
        const profile = getRoutingProfileById(profileId ?? 0);
        // Caller first, then whatever the bundle was compiled to suggest, then the
        // library's own default. Each layer is visible rather than guessed at.
        //
        // Dimensions are carried past the vehicles that cannot act on them, which
        // is what lets a reader move from a lorry to a car and back: they wait,
        // unused, and apply again on the way back. Pairing them with a vehicle
        // that cannot use them is refused in open(), where the caller made the
        // pairing, rather than here, where carrying them is the point.
        this.vehicle = profile?.usesPhysicalLimits && options.vehicle !== null
            ? resolveVehicle(options.vehicle ?? undefined, bundleVehicle ?? DEFAULT_VEHICLE_PRESET)
            : undefined;
    }
    /** The lorry these routes are for, where the profile depends on one. */
    vehicle;
    static fromGraph(graph) {
        return new RoadRouter(graph);
    }
    /**
     * Asking for dimensions a profile cannot act on is a mistake worth saying
     * out loud: accepting them silently would look like they had been applied.
     * It is checked where the caller made the pairing, not when switching
     * profiles, where carrying them over is deliberate.
     */
    static assertVehicleApplies(profileId, options) {
        if (options.vehicle === undefined || options.vehicle === null)
            return;
        const profile = getRoutingProfileById(profileId);
        if (profile && !profile.usesPhysicalLimits) {
            throw new Error(`The "${profile.name}" profile does not use vehicle dimensions; only a profile that stores physical limits does.`);
        }
    }
    static async open(source, fetcher, options = {}) {
        // First, before a single byte is fetched. A standing constraint that is
        // malformed would otherwise cost a header, a directory and a corridor of
        // tiles before the first route noticed it.
        assertRailwayConstraints(options.railway, "options.railway");
        if (typeof source !== "string") {
            RoadRouter.assertVehicleApplies(source.profileId ?? 0, options);
            return new RoadRouter(source, undefined, options, source.profileId);
        }
        if (source.endsWith(".efrb")) {
            const bundle = await openRoadGraphBundle(source, fetcher, {
                mergedCacheSize: options.mergedCacheSize,
                mergedCacheBytes: options.mergedCacheBytes,
                tileCacheBytes: options.tileCacheBytes,
                profile: options.profile,
            });
            RoadRouter.assertVehicleApplies(bundle.profileId, options);
            return new RoadRouter(undefined, bundle, options, bundle.profileId, bundle.defaultVehicle);
        }
        return new RoadRouter(undefined, await createRouteGraphLoader(source, fetcher), options);
    }
    /** The vehicle this router is routing as, when the source names one. */
    get profile() {
        return getRoutingProfileById(this.profileId ?? 0)?.name;
    }
    /**
     * Every vehicle this source can be read as, so a caller can offer a choice
     * without knowing how the bundle was compiled. A bundle holding one vehicle
     * reports that one, and a plain graph reports none.
     */
    get profiles() {
        if (!isBundle(this.loader))
            return this.profile ? [this.profile] : [];
        return this.loader.profiles.map((id) => getRoutingProfileById(id)?.name).filter((name) => Boolean(name));
    }
    /**
     * The same bundle read as another vehicle. The shared half of every tile is
     * already downloaded and stays so, which is the point of storing the road
     * network once: switching vehicle costs only the small per-vehicle chunks.
     */
    withProfile(name) {
        const wanted = getRoutingProfile(name);
        if (!isBundle(this.loader))
            throw new Error("Only a multi-profile bundle can be read as another vehicle.");
        if (!this.loader.profiles.includes(wanted.id)) {
            throw new Error(`This routing bundle does not hold the "${name}" profile. It holds: ${this.loader.profiles.map((id) => getRoutingProfileById(id)?.name ?? `id ${id}`).join(", ")}.`);
        }
        return new RoadRouter(undefined, this.loader, this.options, wanted.id, this.bundleVehicle);
    }
    /**
     * `when` says when the journey starts, so conditional restrictions apply.
     * Leaving it out ignores them, which is how this library behaved before it
     * could read them.
     */
    async route(from, to, preference = "fastest", when = {}) {
        // A per-route override is checked here rather than after the corridor has
        // been downloaded; `route()` checks it again for callers that reach it
        // directly, which costs nothing on an object that has already passed.
        assertRailwayConstraints(when.railway, "railway");
        if (this.graph)
            return route(this.graph, from, to, preference, { vehicle: this.vehicle, railway: this.options.railway, ...when });
        if (isBundle(this.loader))
            return this.routeOverBundle(this.loader, from, to, preference, when);
        return this.routeOverLoader(this.loader, from, to, preference, when);
    }
    /**
     * Downloads a corridor, routes, then asks whether any tile left out could
     * still hold something better. A route through a tile costs at least the
     * detour to reach it, so the answer is a geometric test against the route
     * already found: tiles that fail it are provably useless and stay
     * undownloaded, and when none passes, the route is the best the compiled
     * graph contains. Because the test measures ground distance rather than
     * counting neighbours, the answer does not depend on the tile size.
     */
    /**
     * Several ways there, best first, with up to `count - 1` alternatives after
     * it. Fewer than asked for means the network held nothing else worth
     * offering, which is the usual answer where there is one obvious way.
     *
     * Over a bundle this downloads a wider corridor than a single route needs:
     * an alternative may be worse than the best by as much as `maxStretch`, and
     * the tiles holding it lie outside the corridor that proved the best route.
     */
    async routeAlternatives(from, to, preference = "fastest", options = {}) {
        // Checked here, before a single byte is fetched. The search checks them
        // too, but by the time it runs a remote bundle has already been asked for
        // tiles that an impossible `count` was never going to use.
        checkAlternativeOptions(options);
        const withVehicle = { vehicle: this.vehicle, railway: this.options.railway, ...options };
        if (this.graph)
            return routeAlternatives(this.graph, from, to, preference, withVehicle);
        if (isBundle(this.loader)) {
            const { best, graphNow, widen, reachFor } = await this.bestOverBundle(this.loader, from, to, preference, options);
            // Asked for one route, this is that route: widening the corridor would
            // download tiles only an alternative could use.
            if (options.count !== undefined && options.count <= 1)
                return [best];
            if (options.searchWiderCorridor === false)
                return routeAlternatives(graphNow(), from, to, preference, withVehicle);
            // Widening replaces the stitched graph, so the search has to be given
            // the one that exists now. Reading it before the widening would search
            // the narrower corridor and throw away the tiles just downloaded,
            // losing exactly the alternatives they were fetched for.
            await widen(reachFor(best) * (options.maxStretch ?? DEFAULT_MAX_STRETCH));
            return routeAlternatives(graphNow(), from, to, preference, withVehicle);
        }
        const loader = this.loader;
        return routeAlternatives(await loader.loadForRoute(from, to), from, to, preference, withVehicle);
    }
    async routeOverBundle(bundle, from, to, preference, when = {}) {
        return (await this.bestOverBundle(bundle, from, to, preference, when)).best;
    }
    /**
     * The same corridor walk, stopping with the graph it settled on as well as
     * the route. Alternatives need the graph, and need to be able to widen it
     * once more: a second route may be worse than the best by more than the
     * corridor was ever sized to hold.
     */
    async bestOverBundle(bundle, from, to, preference, when = {}) {
        const straightLine = haversineMeters(from, to);
        const ceiling = straightLine * (this.options.maxDetourFactor ?? Infinity);
        // How far a given duration can reach depends on the vehicle. Sizing a
        // walk's tile budget with a car's top speed would ask for a radius of
        // tiles forty times larger than the walk can cross.
        // A multi-profile bundle's header records the fastest vehicle it holds, so
        // the ceiling for the one actually selected comes from the profile itself.
        const selected = this.profileId ?? bundle.profileId;
        const maxSpeedMps = maxSpeedMpsFor({ profileId: selected, maxSpeedKph: bundle.profiles.length > 1 ? undefined : bundle.maxSpeedKph || undefined });
        const reachFor = (result) => Math.min(ceiling, preference === "fastest" ? result.durationSeconds * maxSpeedMps : result.distanceMeters);
        let budget = Math.max(MINIMUM_BUDGET_METERS, Math.min(ceiling, straightLine * INITIAL_DETOUR_FACTOR));
        let loaded = [];
        let graph = null;
        let best = null;
        let failure;
        const widen = async (nextBudget) => {
            const wanted = bundle.tilesWithinBudget(from, to, nextBudget);
            if (wanted.length <= loaded.length && wanted.every((tile) => loaded.some((held) => held.id === tile.id)))
                return false;
            loaded = wanted;
            graph = await bundle.loadTiles(wanted, selected);
            return true;
        };
        await widen(budget);
        if (!graph)
            throw new RouterError("ROUTE_OUTSIDE_COVERAGE", "The route is outside the available bundle coverage.");
        // Phase 1: find any route, widening only while there is none to measure.
        for (const factor of [1, ...SEARCH_WIDENING_FACTORS]) {
            if (factor !== 1 && !(await widen(factor === Infinity ? Infinity : budget * factor)))
                break;
            try {
                best = route(graph, from, to, preference, { vehicle: this.vehicle, railway: this.options.railway, ...when });
                break;
            }
            catch (error) {
                failure = error;
                if (error.code !== "NO_ROUTE")
                    throw error;
            }
        }
        if (!best)
            throw failure ?? new RouterError("NO_ROUTE", "No route connects the selected points.");
        // Phase 2: confirm it against every tile that could still beat it. The
        // bound makes each pass cheap, since anything no better is abandoned early.
        for (let pass = 0; pass < MAX_CONFIRMATION_PASSES; pass += 1) {
            if (!(await widen(reachFor(best))))
                return { best, graphNow: () => graph, widen, reachFor };
            try {
                best = route(graph, from, to, preference, { costBound: preference === "fastest" ? best.durationSeconds : best.distanceMeters, vehicle: this.vehicle, railway: this.options.railway, ...when });
            }
            catch (error) {
                if (error.code !== "NO_ROUTE")
                    throw error;
                return { best, graphNow: () => graph, widen, reachFor }; // Nothing added beats what we have.
            }
        }
        return { best, graphNow: () => graph, widen, reachFor };
    }
    async routeOverLoader(loader, from, to, preference, when = {}) {
        const graph = await loader.loadForRoute(from, to);
        try {
            return route(graph, from, to, preference, { vehicle: this.vehicle, railway: this.options.railway, ...when });
        }
        catch (error) {
            if (!(error instanceof Error) || error.code !== "NO_ROUTE" || !loader.loadExpandedForRoute)
                throw error;
            // A straight geographic corridor may omit a tile holding a bridge, a
            // one-way detour, or a road around a physical obstacle. Retry once with
            // the immediate ring of neighbouring tiles before reporting no route.
            return route(await loader.loadExpandedForRoute(from, to), from, to, preference, { vehicle: this.vehicle, railway: this.options.railway, ...when });
        }
    }
}

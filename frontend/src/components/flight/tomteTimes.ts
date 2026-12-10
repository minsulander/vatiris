import moment from "moment"

export const TOMTE_ADS = ["EFKT", "EFIV", "EFRO"] as const

export type TomteAd = (typeof TOMTE_ADS)[number]

export function isTomteAd(icao?: string | null): boolean {
    if (!icao) return false
    return (TOMTE_ADS as readonly string[]).includes(icao.toUpperCase())
}

export function inAdSet(icao: string | undefined | null, ads: readonly string[]): boolean {
    if (!icao) return false
    const u = icao.toUpperCase()
    return ads.some((ad) => ad.toUpperCase() === u)
}

/** Seconds from FDP update_timestamp → UTC HHmm, or undefined. */
export function formatFdpSeconds(
    updateTimestamp: string | undefined,
    seconds: number | undefined | null,
): string | undefined {
    if (!updateTimestamp || seconds == null || Number.isNaN(seconds)) return undefined
    return moment(updateTimestamp).add(seconds, "seconds").utc().format("HHmm")
}

function getFlight(fdp: any, callsign: string): any | undefined {
    return fdp?.flights?.[callsign]
}

function getUpdateTimestamp(fdp: any): string | undefined {
    return fdp?.general?.update_timestamp
}

/** First prediction leg whose fix_id matches (case-insensitive). */
export function findLegSeconds(fdpFlight: any, fixId: string): number | undefined {
    const legs = fdpFlight?.prediction?.legs
    if (!Array.isArray(legs)) return undefined
    const needle = fixId.toUpperCase()
    const leg = legs.find(
        (l: any) => typeof l?.fix_id === "string" && l.fix_id.toUpperCase() === needle,
    )
    return typeof leg?.time === "number" ? leg.time : undefined
}

/** Last prediction leg time (ETA convention used by ArrivalList). */
export function lastLegSeconds(fdpFlight: any): number | undefined {
    const legs = fdpFlight?.prediction?.legs
    if (!Array.isArray(legs) || legs.length === 0) return undefined
    const last = legs[legs.length - 1]
    return typeof last?.time === "number" ? last.time : undefined
}

/** First meaningful departure leg time (skip TOC/TOD/runway). */
export function firstDepartureLegSeconds(fdpFlight: any): number | undefined {
    const legs = fdpFlight?.prediction?.legs
    if (!Array.isArray(legs)) return undefined
    for (const leg of legs) {
        if (typeof leg?.time !== "number") continue
        const fix = typeof leg.fix_id === "string" ? leg.fix_id.toUpperCase() : ""
        if (fix === "TOC" || fix === "TOD" || fix.includes("/")) continue
        return leg.time
    }
    for (const leg of legs) {
        if (typeof leg?.time === "number") return leg.time
    }
    return undefined
}

/** Flight-plan EOBT/ETD as seconds from FDP update_timestamp. */
export function flightplanEtdSeconds(fdpFlight: any, updateTimestamp: string): number | undefined {
    const deptime = fdpFlight?.flightplan?.deptime
    if (typeof deptime !== "string" || deptime.length < 4) return undefined
    const hh = parseInt(deptime.slice(0, 2), 10)
    const mm = parseInt(deptime.slice(2, 4), 10)
    if (Number.isNaN(hh) || Number.isNaN(mm)) return undefined

    const update = moment.utc(updateTimestamp)
    if (!update.isValid()) return undefined
    let etd = update.clone().utc().hour(hh).minute(mm).second(0).millisecond(0)
    // deptime is HHMM of day; if far from update, pick nearest day
    if (etd.diff(update, "hours") > 12) etd.subtract(1, "day")
    if (etd.diff(update, "hours") < -12) etd.add(1, "day")
    return etd.diff(update, "seconds")
}

export function isSwedishAccSectorId(id: unknown): boolean {
    if (typeof id !== "string") return false
    const u = id.toUpperCase()
    return u.startsWith("ESOS") || u.startsWith("ESMM") || u.startsWith("ESAA")
}

/**
 * True if FDP sequence shows the flight currently inside any Swedish ACC sector
 * (entry_time <= 0 <= exit_time relative to FDP update).
 */
export function isInsideSwedishFir(fdpFlight: any): boolean {
    const sequence = fdpFlight?.sequence
    if (!Array.isArray(sequence)) return false
    for (const step of sequence) {
        if (!isSwedishAccSectorId(step?.sector?.id)) continue
        const entry = step.entry_time
        const exit = step.exit_time
        if (typeof entry !== "number" || typeof exit !== "number") continue
        if (entry <= 0 && exit >= 0) return true
    }
    return false
}

/**
 * Border time vs Swedish ACC sequence for flights to/from the given aerodromes:
 * - From set into Swedish ACC: first Swedish sector entry_time
 * - Into set leaving Swedish ACC: last Swedish sector exit_time
 * - Within set only: undefined
 */
export function swedishAccBorderSeconds(
    fdpFlight: any,
    adep: string | undefined,
    ades: string | undefined,
    ads: readonly string[],
): number | undefined {
    const sequence = fdpFlight?.sequence
    if (!Array.isArray(sequence) || sequence.length === 0) return undefined

    const fromSet = inAdSet(adep, ads)
    const toSet = inAdSet(ades, ads)
    if (fromSet && toSet) return undefined

    if (fromSet) {
        for (const step of sequence) {
            if (!isSwedishAccSectorId(step?.sector?.id)) continue
            if (typeof step.entry_time === "number") return step.entry_time
        }
        return undefined
    }

    if (toSet) {
        for (let i = sequence.length - 1; i >= 0; i--) {
            const step = sequence[i]
            if (!isSwedishAccSectorId(step?.sector?.id)) continue
            if (typeof step.exit_time === "number") return step.exit_time
        }
        return undefined
    }

    return undefined
}

export function esaaEfinBorderSeconds(
    fdpFlight: any,
    adep?: string,
    ades?: string,
): number | undefined {
    return swedishAccBorderSeconds(fdpFlight, adep, ades, TOMTE_ADS)
}

/** ETA (to ads) / ETD (from ads) from FDP prediction / FP. */
export function etaEtdSeconds(
    fdpFlight: any,
    updateTimestamp: string,
    adep: string | undefined,
    ades: string | undefined,
    ads: readonly string[],
): number | undefined {
    const toSet = inAdSet(ades, ads)
    const fromSet = inAdSet(adep, ads)

    if (toSet && !fromSet) {
        return lastLegSeconds(fdpFlight)
    }
    if (fromSet && !toSet) {
        return (
            firstDepartureLegSeconds(fdpFlight) ?? flightplanEtdSeconds(fdpFlight, updateTimestamp)
        )
    }
    if (toSet && fromSet) {
        // Domestic: prefer ETA at destination
        return lastLegSeconds(fdpFlight)
    }
    return undefined
}

export type TomteTimeKind = "bdr" | "mismo" | "perke" | "pobel" | "eta_etd"

/**
 * Resolve display time + sort seconds for a TOMTE list column.
 * `borderAds` scopes BDR / ETA-ETD to those aerodromes (defaults to Tomte Finnish set).
 */
export function resolveTomteTime(
    fdp: any,
    callsign: string,
    kind: TomteTimeKind,
    adep?: string,
    ades?: string,
    borderAds: readonly string[] = TOMTE_ADS,
): { display: string; sortSeconds: number } {
    const missing = { display: "--", sortSeconds: Number.POSITIVE_INFINITY }
    const fdpFlight = getFlight(fdp, callsign)
    const updateTs = getUpdateTimestamp(fdp)
    if (!fdpFlight || !updateTs) return missing

    let seconds: number | undefined

    if (kind === "mismo") {
        seconds = findLegSeconds(fdpFlight, "MISMO") ?? lastLegSeconds(fdpFlight)
    } else if (kind === "perke") {
        seconds = findLegSeconds(fdpFlight, "PERKE") ?? lastLegSeconds(fdpFlight)
    } else if (kind === "pobel") {
        seconds =
            findLegSeconds(fdpFlight, "POBEL") ??
            swedishAccBorderSeconds(fdpFlight, adep, ades, borderAds) ??
            lastLegSeconds(fdpFlight)
    } else if (kind === "eta_etd") {
        seconds = etaEtdSeconds(fdpFlight, updateTs, adep, ades, borderAds)
    } else {
        seconds = swedishAccBorderSeconds(fdpFlight, adep, ades, borderAds)
    }

    const display = formatFdpSeconds(updateTs, seconds)
    if (!display || seconds == null) return missing
    return { display, sortSeconds: seconds }
}

/**
 * VATCAN Bookings (EVT by CID) + FSS Release Non-Event (by callsign).
 * Ported from VatEFS event-marks-service.
 */

export type FssReneMark = "RENE" | "P" | "NO_R"

const VATCAN_EVENT_URL = "https://bookings.vatcan.ca/api/event"
const VATSIM_DATA_URL = "https://data.vatsim.net/v3/vatsim-data.json"
const FSS_SLOTS_URL = "https://slot-management-server.onrender.com/api/slots"

export type EventMarksPayload = {
    evtCallsigns: string[]
    fssByCallsign: Record<string, FssReneMark>
}

/** Map FSS `released` string → mark. Yes → RENE, Pending → P, else → NO_R. */
export function normalizeFssReleased(released: unknown): FssReneMark {
    const raw = String(released ?? "")
        .trim()
        .toLowerCase()
    if (raw === "yes" || raw === "y" || raw === "true" || raw === "released") {
        return "RENE"
    }
    if (raw === "pending") {
        return "P"
    }
    return "NO_R"
}

function normalizeCallsign(cs: string): string {
    return cs.trim().toUpperCase()
}

async function fetchJson(url: string): Promise<unknown> {
    const res = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(15_000),
    })
    if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${url}`)
    }
    return res.json()
}

export async function fetchVatcanEvtCallsigns(eventCode: string): Promise<string[]> {
    const code = eventCode.trim()
    if (!code) return []

    const [eventRaw, vatsimRaw] = await Promise.all([
        fetchJson(`${VATCAN_EVENT_URL}/${encodeURIComponent(code)}`),
        fetchJson(VATSIM_DATA_URL).catch(() => null),
    ])

    if (
        eventRaw &&
        typeof eventRaw === "object" &&
        !Array.isArray(eventRaw) &&
        "error" in eventRaw
    ) {
        throw new Error(String((eventRaw as { error: unknown }).error))
    }

    const bookedCids = new Set<number>()
    if (Array.isArray(eventRaw)) {
        for (const row of eventRaw) {
            if (!row || typeof row !== "object") continue
            const cid = (row as { cid?: unknown }).cid
            const n = typeof cid === "number" ? cid : Number(cid)
            if (Number.isFinite(n) && n > 0) bookedCids.add(n)
        }
    }

    const out = new Set<string>()
    const pilots =
        vatsimRaw &&
        typeof vatsimRaw === "object" &&
        Array.isArray((vatsimRaw as { pilots?: unknown }).pilots)
            ? (
                  vatsimRaw as {
                      pilots: Array<{ callsign?: unknown; cid?: unknown }>
                  }
              ).pilots
            : []

    for (const p of pilots) {
        const cs = typeof p.callsign === "string" ? normalizeCallsign(p.callsign) : ""
        const cid = typeof p.cid === "number" ? p.cid : Number(p.cid)
        if (!cs || !Number.isFinite(cid)) continue
        if (bookedCids.has(cid)) out.add(cs)
    }

    return [...out].sort()
}

export async function fetchFssReneByCallsign(): Promise<Record<string, FssReneMark>> {
    const raw = await fetchJson(FSS_SLOTS_URL)
    const out: Record<string, FssReneMark> = {}
    if (!Array.isArray(raw)) return out
    for (const row of raw) {
        if (!row || typeof row !== "object") continue
        const cs =
            typeof (row as { callsign?: unknown }).callsign === "string"
                ? normalizeCallsign((row as { callsign: string }).callsign)
                : ""
        if (!cs) continue
        out[cs] = normalizeFssReleased((row as { released?: unknown }).released)
    }
    return out
}

export async function buildEventMarksPayload(options: {
    eventCode: string
    fssEnabled: boolean
}): Promise<EventMarksPayload> {
    const [evtCallsigns, fssByCallsign] = await Promise.all([
        options.eventCode.trim()
            ? fetchVatcanEvtCallsigns(options.eventCode).catch((err) => {
                  console.error("VATCAN EVT fetch failed", err)
                  return [] as string[]
              })
            : Promise.resolve([] as string[]),
        options.fssEnabled
            ? fetchFssReneByCallsign().catch((err) => {
                  console.error("FSS RENE fetch failed", err)
                  return {} as Record<string, FssReneMark>
              })
            : Promise.resolve({} as Record<string, FssReneMark>),
    ])
    return { evtCallsigns, fssByCallsign }
}

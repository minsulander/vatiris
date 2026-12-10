import { defineStore } from "pinia"
import { computed, ref, watch } from "vue"
import axios from "axios"
import { useSettingsStore } from "@/stores/settings"
import { useVatsimStore } from "@/stores/vatsim"
import useEventBus from "@/eventbus"

const backendBaseUrl = import.meta.env.VITE_BACKEND_BASE_URL || "http://localhost:5172"
const POLL_MS = 15_000

export type FssReneMark = "RENE" | "P" | "NO_R"

/** Only show E/R/P/N marks for arrivals to these aerodromes. */
export const EVENT_MARK_ADES = ["ESNQ", "EFRO", "ENTC"] as const

/** Event marks window: 2026-12-12 14:30z – 2026-12-13 01:00z (this year only). */
const EVENT_MARK_START_MS = Date.UTC(2026, 11, 12, 14, 30, 0)
const EVENT_MARK_END_MS = Date.UTC(2026, 11, 13, 1, 0, 0)

/** `?marks=1` forces the event window + mock marks for local preview. */
export function isEventMarksPreview(): boolean {
    if (typeof window === "undefined") return false
    try {
        return new URLSearchParams(window.location.search).has("marks")
    } catch {
        return false
    }
}

export function isEventMarkDay(now = new Date()): boolean {
    if (isEventMarksPreview()) return true
    const t = now.getTime()
    return t >= EVENT_MARK_START_MS && t < EVENT_MARK_END_MS
}

export const useEventMarksStore = defineStore("eventMarks", () => {
    const settings = useSettingsStore()
    const vatsim = useVatsimStore()
    const bus = useEventBus()

    const evtCallsigns = ref<Set<string>>(new Set())
    const fssByCallsign = ref<Record<string, FssReneMark>>({})
    const loading = ref(false)
    const lastError = ref("")

    let pollTimer: ReturnType<typeof setInterval> | undefined
    let subscriptionCount = 0

    const active = computed(
        () =>
            isEventMarkDay() &&
            !!(settings.vatcanEventCode?.trim() || settings.fssReneEnabled),
    )

    function collectArrivalsByAd(): Record<string, string[]> {
        const byAd: Record<string, string[]> = { ESNQ: [], EFRO: [], ENTC: [] }
        const consider = (cs?: string, ades?: string) => {
            const dest = (ades || "").toUpperCase()
            if (!cs || !(dest in byAd)) return
            const u = cs.trim().toUpperCase()
            if (!u || byAd[dest].includes(u)) return
            byAd[dest].push(u)
        }
        for (const p of vatsim.data?.pilots || []) {
            consider(p.callsign, p.flight_plan?.arrival)
        }
        for (const p of vatsim.data?.prefiles || []) {
            consider(p.callsign, p.flight_plan?.arrival)
        }
        return byAd
    }

    /**
     * Deterministic mock marks for live arrivals to ESNQ/EFRO/ENTC (preview only).
     * Patterns mix booked (E+R/P) and unbooked (no EVT → red N via marksFor default).
     */
    function applyPreviewMocks() {
        const byAd = collectArrivalsByAd()
        const evt = new Set<string>()
        const fss: Record<string, FssReneMark> = {}

        // Only seed some flights as booked; the rest stay unbooked → red N
        const patterns: ({ evt: true; fss: FssReneMark } | null)[] = [
            { evt: true, fss: "RENE" }, // E R
            null, // no booking → N
            { evt: true, fss: "P" }, // E P
            null, // no booking → N
            { evt: true, fss: "NO_R" }, // E N
            null, // no booking → N
        ]

        const assignAll = (list: string[]) => {
            for (let i = 0; i < list.length; i++) {
                const cs = list[i]
                const pat = patterns[i % patterns.length]
                if (!pat) continue
                evt.add(cs)
                fss[cs] = pat.fss
            }
        }

        assignAll(byAd.ESNQ)
        assignAll(byAd.EFRO)
        assignAll(byAd.ENTC)

        evtCallsigns.value = evt
        fssByCallsign.value = fss
        lastError.value = ""
    }

    async function fetch() {
        if (!active.value) {
            evtCallsigns.value = new Set()
            fssByCallsign.value = {}
            return
        }

        if (isEventMarksPreview()) {
            applyPreviewMocks()
            return
        }

        loading.value = true
        try {
            const params: Record<string, string> = {
                fss: settings.fssReneEnabled ? "1" : "0",
            }
            const code = settings.vatcanEventCode?.trim()
            if (code) params.eventCode = code
            const { data } = await axios.get<{
                evtCallsigns?: string[]
                fssByCallsign?: Record<string, FssReneMark>
            }>(`${backendBaseUrl}/event-marks`, { params })
            evtCallsigns.value = new Set(
                (data.evtCallsigns || []).map((cs) => cs.toUpperCase()),
            )
            fssByCallsign.value = data.fssByCallsign || {}
            lastError.value = ""
        } catch (e: any) {
            console.error("Failed to fetch event marks", e)
            lastError.value = e?.message || "failed"
        } finally {
            loading.value = false
        }
    }

    function startPolling() {
        stopPolling()
        void fetch()
        pollTimer = setInterval(() => {
            void fetch()
        }, POLL_MS)
    }

    function stopPolling() {
        if (pollTimer) {
            clearInterval(pollTimer)
            pollTimer = undefined
        }
    }

    function subscribe() {
        subscriptionCount++
        if (subscriptionCount === 1 && active.value) startPolling()
        return () => {
            subscriptionCount = Math.max(0, subscriptionCount - 1)
            if (subscriptionCount === 0) stopPolling()
        }
    }

    function hasEvt(callsign: string): boolean {
        return evtCallsigns.value.has(callsign.trim().toUpperCase())
    }

    function fssMark(callsign: string): FssReneMark | undefined {
        if (!settings.fssReneEnabled && !isEventMarksPreview()) return undefined
        return fssByCallsign.value[callsign.trim().toUpperCase()]
    }

    function isEventMarkAdes(ades?: string | null): boolean {
        if (!ades) return false
        const u = ades.trim().toUpperCase()
        return (EVENT_MARK_ADES as readonly string[]).includes(u)
    }

    /**
     * Compact marks next to callsign (only for traffic TO ESNQ / EFRO / ENTC):
     * Active only during event window, or with `?marks=1` for local testing.
     * - E (green) = VATCAN EVT booking
     * - R (green) = FSS released (RENE)
     * - P (orange) = FSS pending
     * - N (red) = not released, or no booking at all
     */
    function marksFor(
        callsign: string,
        ades?: string | null,
    ): { letter: string; className: string; title: string }[] {
        if (!isEventMarkDay() || !isEventMarkAdes(ades)) return []
        const out: { letter: string; className: string; title: string }[] = []

        const evt = hasEvt(callsign)
        const m = fssMark(callsign)

        if (evt) {
            out.push({
                letter: "E",
                className: "event-mark-e",
                title: "EVT booking",
            })
        }

        if (m === "RENE") {
            out.push({
                letter: "R",
                className: "event-mark-r",
                title: "RENE — released",
            })
        } else if (m === "P") {
            out.push({
                letter: "P",
                className: "event-mark-p",
                title: "Pending release",
            })
        } else if (m === "NO_R") {
            out.push({
                letter: "N",
                className: "event-mark-n",
                title: "Not released",
            })
        } else if (!evt) {
            out.push({
                letter: "N",
                className: "event-mark-n",
                title: "No booking",
            })
        }
        return out
    }

    watch(
        () => [settings.vatcanEventCode, settings.fssReneEnabled, subscriptionCount] as const,
        () => {
            if (subscriptionCount > 0 && active.value) startPolling()
            else if (!active.value) {
                stopPolling()
                evtCallsigns.value = new Set()
                fssByCallsign.value = {}
            }
        },
    )

    // Refresh preview mocks when VATSIM traffic updates (immediate covers late subscribe)
    watch(
        () => [vatsim.data?.pilots, vatsim.data?.prefiles, subscriptionCount] as const,
        () => {
            if (isEventMarksPreview() && subscriptionCount > 0) applyPreviewMocks()
        },
        { immediate: true },
    )

    bus.on("refresh", () => {
        if (subscriptionCount > 0) void fetch()
    })

    return {
        evtCallsigns,
        fssByCallsign,
        loading,
        lastError,
        active,
        fetch,
        subscribe,
        hasEvt,
        fssMark,
        isEventMarkDay,
        isEventMarkAdes,
        marksFor,
    }
})

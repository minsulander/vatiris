<template>
    <div class="tomte-list">
        <table style="border-collapse: collapse; width: 100%">
            <thead>
                <tr class="meta-row">
                    <th :colspan="config.columns.length">
                        <div class="meta-bar">
                            <span
                                class="list-range"
                                title="Toggle 90 min list / Within FIR"
                                @click.stop="swedenFirMode = !swedenFirMode"
                                >List: {{ listRangeText }}</span
                            >
                            <span>Update: {{ updateText }}</span>
                        </div>
                    </th>
                </tr>
                <tr class="header-row">
                    <th
                        v-for="col in config.columns"
                        :key="col.key"
                        @click="clickHeader(col.key)"
                    >
                        {{ col.label }} <v-icon>{{ sortIcon(col.key) }}</v-icon>
                    </th>
                </tr>
            </thead>
            <tbody>
                <tr v-if="rows.length === 0">
                    <td :colspan="config.columns.length" class="empty-cell">
                        <template v-if="vatsim.refreshing || fdp.fdp.loading">Loading...</template>
                        <template v-else>No flights</template>
                    </td>
                </tr>
                <tr v-for="row in rows" :key="row.callsign">
                    <td
                        v-for="col in config.columns"
                        :key="col.key"
                        :class="cellClass(col.key, row)"
                    >
                        <template v-if="col.key === 'callsign'">
                            <span class="font-weight-medium">{{ row.callsign }}</span>
                            <span
                                v-for="mark in eventMarks.marksFor(row.callsign, row.ades)"
                                :key="mark.letter + mark.className"
                                class="event-mark"
                                :class="mark.className"
                                :title="mark.title"
                                >{{ mark.letter }}</span
                            >
                        </template>
                        <template v-else>{{ cellValue(col.key, row) }}</template>
                    </td>
                </tr>
            </tbody>
        </table>
    </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue"
import moment from "moment"
import { useVatsimStore } from "@/stores/vatsim"
import { useFdpStore } from "@/stores/fdp"
import { useEventMarksStore } from "@/stores/eventMarks"
import {
    TOMTE_ADS,
    inAdSet,
    isInsideSwedishFir,
    resolveTomteTime,
    type TomteTimeKind,
} from "@/components/flight/tomteTimes"

export type TomteListId =
    | "tomte-arrdep"
    | "tomte-dep"
    | "tomte-mismo"
    | "tomte-perke"
    | "tomte-esnq-arrdep"
    | "tomte-esnq-dep"
    | "tomte-esnq-arr"
    | "tomte-entc-arrdep"
    | "tomte-entc-dep"
    | "tomte-entc-arr"

const props = defineProps<{
    listId: TomteListId
}>()

const vatsim = useVatsimStore()
const fdp = useFdpStore()
const eventMarks = useEventMarksStore()

type ColumnKey = "callsign" | "time" | "adep" | "ades"
type FilterMode = "arrdep" | "dep" | "arr"

interface ColumnDef {
    key: ColumnKey
    label: string
}

interface ListConfig {
    columns: ColumnDef[]
    timeKind: TomteTimeKind
    highlightAdep: boolean
    highlightAdes: boolean
    /** Aerodromes used for filter + BDR + highlight */
    ads: readonly string[]
    mode: FilterMode
}

function adFilter(mode: FilterMode, ads: readonly string[]) {
    return (adep: string, ades: string) => {
        const from = inAdSet(adep, ads)
        const to = inAdSet(ades, ads)
        if (mode === "dep") return from
        if (mode === "arr") return to
        return from || to
    }
}

function arrdepColumns(timeLabel = "BDR"): ColumnDef[] {
    return [
        { key: "callsign", label: "C/S" },
        { key: "time", label: timeLabel },
        { key: "adep", label: "ADEP" },
        { key: "ades", label: "ADES" },
    ]
}

function depColumns(timeLabel = "BDR"): ColumnDef[] {
    return [
        { key: "callsign", label: "C/S" },
        { key: "time", label: timeLabel },
        { key: "adep", label: "ADEP" },
    ]
}

function arrColumns(timeLabel: string): ColumnDef[] {
    return [
        { key: "callsign", label: "C/S" },
        { key: "time", label: timeLabel },
        { key: "ades", label: "ADES" },
    ]
}

const configs: Record<TomteListId, ListConfig> = {
    "tomte-arrdep": {
        columns: arrdepColumns(),
        timeKind: "bdr",
        highlightAdep: true,
        highlightAdes: true,
        ads: TOMTE_ADS,
        mode: "arrdep",
    },
    "tomte-dep": {
        columns: depColumns(),
        timeKind: "bdr",
        highlightAdep: true,
        highlightAdes: false,
        ads: TOMTE_ADS,
        mode: "dep",
    },
    "tomte-mismo": {
        columns: arrColumns("MISMO/BDR"),
        timeKind: "mismo",
        highlightAdep: false,
        highlightAdes: false,
        ads: ["EFRO"],
        mode: "arr",
    },
    "tomte-perke": {
        columns: arrColumns("PERKE/BDR"),
        timeKind: "perke",
        highlightAdep: false,
        highlightAdes: false,
        ads: ["EFKT"],
        mode: "arr",
    },
    // ESNQ — ETA (arr) / ETD (dep)
    "tomte-esnq-arrdep": {
        columns: arrdepColumns("ETA/ETD"),
        timeKind: "eta_etd",
        highlightAdep: true,
        highlightAdes: true,
        ads: ["ESNQ"],
        mode: "arrdep",
    },
    "tomte-esnq-dep": {
        columns: depColumns("ETD"),
        timeKind: "eta_etd",
        highlightAdep: true,
        highlightAdes: false,
        ads: ["ESNQ"],
        mode: "dep",
    },
    "tomte-esnq-arr": {
        columns: arrColumns("ETA"),
        timeKind: "eta_etd",
        highlightAdep: false,
        highlightAdes: true,
        ads: ["ESNQ"],
        mode: "arr",
    },
    // ENTC — POBEL / BDR
    "tomte-entc-arrdep": {
        columns: arrdepColumns("POBEL/BDR"),
        timeKind: "pobel",
        highlightAdep: true,
        highlightAdes: true,
        ads: ["ENTC"],
        mode: "arrdep",
    },
    "tomte-entc-dep": {
        columns: depColumns("POBEL/BDR"),
        timeKind: "pobel",
        highlightAdep: true,
        highlightAdes: false,
        ads: ["ENTC"],
        mode: "dep",
    },
    "tomte-entc-arr": {
        columns: arrColumns("POBEL/BDR"),
        timeKind: "pobel",
        highlightAdep: false,
        highlightAdes: true,
        ads: ["ENTC"],
        mode: "arr",
    },
}

const config = computed(() => configs[props.listId])

interface TomteRow {
    callsign: string
    adep: string
    ades: string
    time: string
    sortSeconds: number
}

const sortBy = ref<ColumnKey>("time")
const sortDescending = ref(false)
/** When true: list aerodrome filter + currently inside Sweden FIR (ignore 90 min horizon). */
const swedenFirMode = ref(false)

let fdpSubscription: string | undefined
let unsubEventMarks: (() => void) | undefined

onMounted(() => {
    fdpSubscription = fdp.subscribe()
    unsubEventMarks = eventMarks.subscribe()
})

onUnmounted(() => {
    if (fdpSubscription) fdp.unsubscribe(fdpSubscription)
    unsubEventMarks?.()
})

function collectFlights(): TomteRow[] {
    const cfg = configs[props.listId]
    const matches = adFilter(cfg.mode, cfg.ads)
    const byCallsign = new Map<string, TomteRow>()

    const consider = (callsign: string, adep?: string, ades?: string) => {
        const dep = (adep || "").toUpperCase()
        const des = (ades || "").toUpperCase()
        if (!callsign || !matches(dep, des)) return
        const { display, sortSeconds } = resolveTomteTime(
            fdp.fdp,
            callsign,
            cfg.timeKind,
            dep,
            des,
            cfg.ads,
        )
        byCallsign.set(callsign, {
            callsign,
            adep: dep,
            ades: des,
            time: display,
            sortSeconds,
        })
    }

    const pilots = vatsim.data?.pilots
    if (Array.isArray(pilots)) {
        for (const pilot of pilots) {
            const fp = pilot.flight_plan
            if (!fp) continue
            consider(pilot.callsign, fp.departure, fp.arrival)
        }
    }

    const prefiles = vatsim.data?.prefiles
    if (Array.isArray(prefiles)) {
        for (const prefile of prefiles) {
            const fp = prefile.flight_plan
            if (!fp) continue
            if (byCallsign.has(prefile.callsign)) continue
            consider(prefile.callsign, fp.departure, fp.arrival)
        }
    }

    const flights = fdp.fdp?.flights
    if (flights && typeof flights === "object") {
        for (const callsign of Object.keys(flights)) {
            if (byCallsign.has(callsign)) continue
            const f = flights[callsign]
            const adep = (f?.flightplan?.departure || f?.pilot?.departure || "").toUpperCase()
            const ades = (f?.flightplan?.arrival || f?.pilot?.arrival || "").toUpperCase()
            consider(callsign, adep, ades)
        }
    }

    return Array.from(byCallsign.values())
}

/** Show traffic from FDP "now" through +90 minutes (same time base as ARR DEP ETA). */
const HORIZON_SECONDS = 90 * 60

const listAnchor = computed(() => {
    const ts = fdp.fdp?.general?.update_timestamp
    const m = ts ? moment.utc(ts) : moment.utc()
    return m.isValid() ? m : moment.utc()
})

const listRangeText = computed(() => {
    if (swedenFirMode.value) return "Within FIR"
    const start = listAnchor.value
    const end = start.clone().add(HORIZON_SECONDS, "seconds")
    return `${start.format("HH:mm")} to ${end.format("HH:mm")}`
})

const updateText = computed(() => listAnchor.value.format("HH:mm"))

const rows = computed(() => {
    const flights = fdp.fdp?.flights
    const list = collectFlights().filter((row) => {
        if (swedenFirMode.value) {
            const fdpFlight = flights?.[row.callsign]
            return !!fdpFlight && isInsideSwedishFir(fdpFlight)
        }
        return (
            Number.isFinite(row.sortSeconds) &&
            row.sortSeconds >= 0 &&
            row.sortSeconds <= HORIZON_SECONDS
        )
    })
    const order = sortDescending.value ? -1 : 1
    return list.sort((a, b) => {
        switch (sortBy.value) {
            case "callsign":
                return order * a.callsign.localeCompare(b.callsign)
            case "adep":
                return order * a.adep.localeCompare(b.adep)
            case "ades":
                return order * a.ades.localeCompare(b.ades)
            case "time":
            default: {
                if (a.sortSeconds !== b.sortSeconds) {
                    return order * (a.sortSeconds - b.sortSeconds)
                }
                return order * a.callsign.localeCompare(b.callsign)
            }
        }
    })
})

function clickHeader(key: ColumnKey) {
    if (sortBy.value === key) {
        sortDescending.value = !sortDescending.value
    } else {
        sortBy.value = key
        sortDescending.value = false
    }
}

function sortIcon(key: ColumnKey) {
    if (sortBy.value !== key) return "mdi-menu-swap"
    return sortDescending.value ? "mdi-menu-down" : "mdi-menu-up"
}

function cellValue(key: ColumnKey, row: TomteRow) {
    switch (key) {
        case "callsign":
            return row.callsign
        case "time":
            return row.time
        case "adep":
            return row.adep
        case "ades":
            return row.ades
    }
}

function cellClass(key: ColumnKey, row: TomteRow) {
    const cfg = config.value
    if (key === "adep" && cfg.highlightAdep && inAdSet(row.adep, cfg.ads)) return "hl-adep"
    if (key === "ades" && cfg.highlightAdes && inAdSet(row.ades, cfg.ads)) return "hl-ades"
    return undefined
}
</script>

<style scoped>
.tomte-list {
    height: 100%;
    overflow: auto;
}

/* Mirror ArrivalList / DepartureList table styling */
table tr.header-row th {
    font-weight: bold;
    color: #555;
    cursor: pointer;
    user-select: none;
    white-space: nowrap;
    font-size: 12px;
    padding: 0 1px;
    border-bottom: 1px solid #ccc;
    text-align: left;
}
table thead tr.meta-row {
    position: sticky;
    top: 0;
    z-index: 3;
    background: #e8e8e8;
}
table thead tr.header-row {
    position: sticky;
    top: 22px;
    z-index: 2;
    background: #ddd;
}
table tr.meta-row th {
    font-weight: normal;
    font-style: italic;
    font-size: 12px;
    color: #444;
    padding: 2px 4px;
    border-bottom: 1px solid #ccc;
    cursor: default;
}
.meta-bar {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    white-space: nowrap;
}
.list-range {
    cursor: pointer;
    user-select: none;
}
.list-range:hover {
    text-decoration: underline;
}
table tr td {
    font-size: 14px;
    padding: 0 2px;
    user-select: auto;
    white-space: nowrap;
}
table tr:nth-child(even) {
    background: #f5f5f5;
}
/* No row hover highlight (unlike Checklist / other tables) */
table tbody tr:nth-child(odd):hover {
    background: transparent;
}
table tbody tr:nth-child(even):hover {
    background: #f5f5f5;
}
.empty-cell {
    text-align: center;
    color: #666;
    padding: 8px 2px !important;
    font-size: 13px !important;
}

/* Same palette as ARR DEP colorful DEP / ARR rows */
.hl-adep,
.hl-adep:hover {
    background-color: #6ce !important;
}
.hl-ades,
.hl-ades:hover {
    background-color: #ec6 !important;
}

.event-mark {
    display: inline-block;
    font-size: 12px;
    font-weight: 900;
    letter-spacing: 0.02em;
    white-space: nowrap;
    margin-left: 0.35em;
    line-height: 1;
}
.event-mark-e,
.event-mark-r {
    color: #006600;
}
.event-mark-p {
    color: #d97700;
}
.event-mark-n {
    color: #b71c1c;
}
</style>

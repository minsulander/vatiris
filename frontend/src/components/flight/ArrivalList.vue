<template>
    <div v-if="arrivals.length === 0" class="text-center">
        <div v-if="vatsim.refreshing || fdp.fdp.loading || esdata.loading">Loading...</div>
        <div v-else>No arrivals</div>
    </div>
    <table v-else style="border-collapse: collapse; width: 100%" :class="settings.colorfulArrDep ? 'colorful' : ''">
        <thead>
            <tr style="position: sticky; top: 0; margin-bottom: 20px; background: #ddd">
                <th v-if="settings.fspEnabled" style="width: 28px"></th>
                <th @click="clickHeader('callsign')">
                    Flight <v-icon>{{ sortIcon("callsign") }}</v-icon>
                </th>
                <th @click="clickHeader('type')">
                    Type <v-icon>{{ sortIcon("type") }}</v-icon>
                </th>
                <th v-if="multipleAirports" @click="clickHeader('ades')">
                    DEST <v-icon>{{ sortIcon("ades") }}</v-icon>
                </th>
                <th @click="clickHeader('stand')">
                    Park <v-icon>{{ sortIcon("stand") }}</v-icon>
                </th>
                <th @click="clickHeader('sta')">
                    STA <v-icon>{{ sortIcon("sta") }}</v-icon>
                </th>
                <th @click="clickHeader('eta')">
                    ETA <v-icon>{{ sortIcon("eta") }}</v-icon>
                </th>
                <th @click="clickHeader('status')">
                    Status <v-icon>{{ sortIcon("status") }}</v-icon>
                </th>
                <th @click="clickHeader('adep')">
                    DEP <v-icon>{{ sortIcon("adep") }}</v-icon>
                </th>
            </tr>
        </thead>
        <tr v-for="arr in arrivals" :key="arr.callsign">
            <td v-if="settings.fspEnabled" style="padding: 2px; width: 28px">
                <v-btn
                    icon
                    size="small"
                    variant="flat"
                    density="compact"
                    :disabled="vatfsp.printing"
                    @click="!vatfsp.isPrinted(arr.callsign) ? printFlight(arr) : null"
                    @dblclick="vatfsp.isPrinted(arr.callsign) ? printFlight(arr) : null"
                    :title="getArrivalButtonTitle(arr)"
                    :class="{
                        'print-btn-flash': shouldFlashArrival(arr),
                    }"
                    :color="getArrivalButtonColor(arr)"
                    style="
                        border-radius: 50%;
                        min-width: 24px;
                        width: 24px;
                        height: 24px;
                        cursor: pointer;
                    "
                >
                </v-btn>
            </td>
            <td class="font-weight-medium">
                {{ arr.callsign
                }}<span
                    v-for="mark in eventMarks.marksFor(arr.callsign, arr.ades)"
                    :key="mark.letter + mark.className"
                    class="event-mark"
                    :class="mark.className"
                    :title="mark.title"
                    >{{ mark.letter }}</span
                >
            </td>
            <td class="type-cell" :class="{ 'wtc-not-medium': isNotMediumWTC(arr.type) }">
                {{ arr.type
                }}<span v-if="settings.showT1 && getT1ForArrival(arr)" class="t1-code"
                    >T{{ getT1ForArrival(arr) }}</span
                >
            </td>
            <td
                v-if="multipleAirports"
                class="airport-cell"
                :class="{
                    pinned: isPinned(arr, 'ades'),
                    'has-actions': hasAirportActions(arr.ades, 'ades'),
                }"
            >
                <span class="airport-code" @click.stop="togglePinned(arr, 'ades')">
                    {{ arr.ades }}
                </span>
                <span
                    v-if="hasAirportActions(arr.ades, 'ades')"
                    class="airport-actions"
                    @click.stop
                >
                    <v-btn
                        v-if="getMetreportId(arr.ades, 'ades')"
                        icon
                        variant="text"
                        size="x-small"
                        density="compact"
                        @click.stop="openWindow(getMetreportId(arr.ades, 'ades')!)"
                    >
                        <v-icon size="12">mdi-cloud</v-icon>
                    </v-btn>
                    <v-btn
                        v-if="getLopId(arr.ades)"
                        icon
                        variant="text"
                        size="x-small"
                        density="compact"
                        @click.stop="openWindow(getLopId(arr.ades)!)"
                    >
                        <v-icon size="12">mdi-map-marker</v-icon>
                    </v-btn>
                    <template v-if="getAipDocs(arr.ades).length === 1">
                        <v-btn
                            icon
                            variant="text"
                            size="x-small"
                            density="compact"
                            @click.stop="openWindow(getAipDocs(arr.ades)[0].id)"
                        >
                            <v-icon size="12">mdi-map</v-icon>
                        </v-btn>
                    </template>
                    <template v-else-if="getAipDocs(arr.ades).length > 1">
                        <v-btn icon variant="text" size="x-small" density="compact">
                            <v-icon size="12">mdi-map</v-icon>
                        </v-btn>
                        <v-menu activator="parent" location="bottom" :close-on-content-click="true">
                            <v-list density="compact">
                                <v-list-item
                                    v-for="doc in getAipDocs(arr.ades)"
                                    :key="doc.id"
                                    @click="openWindow(doc.id)"
                                >
                                    <v-list-item-title>{{ doc.label }}</v-list-item-title>
                                </v-list-item>
                            </v-list>
                        </v-menu>
                    </template>
                </span>
            </td>
            <td class="font-weight-medium">{{ arr.stand }}</td>
            <td>{{ arr.sta }}</td>
            <td>{{ arr.eta }}</td>
            <td>{{ esdata.statusLabel[arr.status] || arr.status }}</td>
            <td
                class="airport-cell"
                :class="{
                    pinned: isPinned(arr, 'adep'),
                    'has-actions': hasAirportActions(arr.adep, 'adep'),
                }"
            >
                <span class="airport-code" @click.stop="togglePinned(arr, 'adep')">
                    {{ arr.adep }}
                </span>
                <span
                    v-if="hasAirportActions(arr.adep, 'adep')"
                    class="airport-actions"
                    @click.stop
                >
                    <v-btn
                        v-if="getMetreportId(arr.adep, 'adep')"
                        icon
                        variant="text"
                        size="x-small"
                        density="compact"
                        @click.stop="openWindow(getMetreportId(arr.adep, 'adep')!)"
                    >
                        <v-icon size="12">mdi-cloud</v-icon>
                    </v-btn>
                    <v-btn
                        v-if="getLopId(arr.adep)"
                        icon
                        variant="text"
                        size="x-small"
                        density="compact"
                        @click.stop="openWindow(getLopId(arr.adep)!)"
                    >
                        <v-icon size="12">mdi-map-marker</v-icon>
                    </v-btn>
                    <template v-if="getAipDocs(arr.adep).length === 1">
                        <v-btn
                            icon
                            variant="text"
                            size="x-small"
                            density="compact"
                            @click.stop="openWindow(getAipDocs(arr.adep)[0].id)"
                        >
                            <v-icon size="12">mdi-map</v-icon>
                        </v-btn>
                    </template>
                    <template v-else-if="getAipDocs(arr.adep).length > 1">
                        <v-btn icon variant="text" size="x-small" density="compact">
                            <v-icon size="12">mdi-map</v-icon>
                        </v-btn>
                        <v-menu activator="parent" location="bottom" :close-on-content-click="true">
                            <v-list density="compact">
                                <v-list-item
                                    v-for="doc in getAipDocs(arr.adep)"
                                    :key="doc.id"
                                    @click="openWindow(doc.id)"
                                >
                                    <v-list-item-title>{{ doc.label }}</v-list-item-title>
                                </v-list-item>
                            </v-list>
                        </v-menu>
                    </template>
                </span>
            </td>
        </tr>
    </table>
</template>

<style scoped>
table tr th {
    font-weight: bold;
    color: #555;
    cursor: pointer;
    user-select: none;
    white-space: nowrap;
    font-size: 12px;
    padding: 0 1px;
    border-bottom: 1px solid #ccc;
}
table thead tr {
    position: sticky;
    top: 0;
    z-index: 2;
    background: #ddd;
}
table tr td {
    font-size: 14px;
    padding: 0 2px;
}

table tr td.type-cell {
    white-space: nowrap;
    padding: 0 1px;
}

table:not(.colorful) tr td.type-cell.wtc-not-medium {
    font-weight: 500;
}
table.colorful tr td.type-cell.wtc-not-medium {
    background-color: #ffb933 !important;
}
table tr:nth-child(even) {
    background: #f5f5f5;
}
table.colorful tr:nth-child(even) {
    background: #ec6;
}
table.colorful tr:nth-child(odd) {
    background: #fe8;
}
table td {
    user-select: auto;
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
table td.airport-cell {
    position: relative;
    white-space: nowrap;
}
.airport-code {
    display: inline-block;
    transition: opacity 0.1s ease-in-out;
}
.airport-cell.has-actions .airport-code {
    cursor: pointer;
}
.airport-actions {
    display: inline-flex;
    gap: 0px;
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    align-items: center;
    visibility: hidden;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.1s ease-in-out;
}
.airport-cell.has-actions:hover .airport-code,
.airport-cell.has-actions.pinned .airport-code {
    opacity: 0;
}
.airport-cell:hover .airport-actions,
.airport-cell.pinned .airport-actions {
    visibility: visible;
    opacity: 1;
    pointer-events: auto;
}
.airport-actions .v-btn {
    width: 14px;
    min-width: 14px;
    height: 14px;
    padding: 0;
}
.airport-actions .v-btn .v-icon {
    font-size: 12px;
    width: 12px;
    height: 12px;
}
table th .v-icon {
    margin-left: -8px;
    margin-right: -10px;
}

.print-btn-flash {
    animation: flash-button 2s infinite;
}

@keyframes flash-button {
    0%,
    100% {
        opacity: 1;
    }
    50% {
        opacity: 0.3;
    }
}

.t1-code {
    color: #1976d2;
    font-weight: 600;
    margin-left: 2px;
    font-size: 9px;
}
</style>

<script setup lang="ts">
import { useVatsimStore } from "@/stores/vatsim"
import { useFdpStore } from "@/stores/fdp"
import { useEsdataStore } from "@/stores/esdata"
import { useAirportStore } from "@/stores/airport"
import { useAircraftStore } from "@/stores/aircraft"
import { useVatfspStore } from "@/stores/vatfsp"
import { useSettingsStore } from "@/stores/settings"
import { useEventMarksStore } from "@/stores/eventMarks"
import { useEaipStore } from "@/stores/eaip"
import useEventBus from "@/eventbus"
import { computed, onMounted, onUnmounted, ref, watch, type PropType } from "vue"
import {
    distanceToAirport,
    flightplanArrivalTime,
    flightplanDepartureTime,
    formatRFL,
    normalizeFlightRules,
} from "@/flightcalc"
import moment from "moment"
import constants from "@/constants"
import { metarAirports } from "@/metcommon"
import lopPages from "@/data/wiki-pages.json"

const props = defineProps({
    airports: {
        type: Array as PropType<string[]>,
        default: () => [],
    },
    excludeStatus: {
        type: Array as PropType<string[]>,
        default: () => [],
    },
})

const vatsim = useVatsimStore()
const fdp = useFdpStore()
const esdata = useEsdataStore()
const airportStore = useAirportStore()
const aircraftStore = useAircraftStore()
const vatfsp = useVatfspStore()
const settings = useSettingsStore()
const eventMarks = useEventMarksStore()
const eaip = useEaipStore()
const bus = useEventBus()


const sortBy = ref("eta")
const sortDescending = ref(false)
const sortIcon = (key: string) =>
    sortBy.value != key
        ? ""
        : sortDescending.value
          ? "mdi-triangle-small-down"
          : "mdi-triangle-small-up"

const multipleAirports = computed(() => props.airports.length == 0 || props.airports.length > 1)
const pinnedAirport = ref<{ callsign: string; field: "adep" | "ades" } | null>(null)

interface Arrival {
    callsign: string
    type: string
    ades: string
    stand: string
    sta: string
    std: string
    eta: string
    status: string
    adep: string
    sortTime: number
    squawk?: string
    route?: string
    rfl?: string
    flightRules?: string
    tas?: string
    remarks?: string
}

const arrivals = computed(() => {
    if (!vatsim.data || !vatsim.data.pilots) return []
    // Start with VATSIM pilots
    let arrivals = vatsim.data.pilots
        .filter(
            (pilot) =>
                pilot.flight_plan &&
                ((props.airports.length == 0 &&
                    (pilot.flight_plan.arrival.startsWith("ES") ||
                        constants.arrDepExtraAds.includes(pilot.flight_plan.arrival))) ||
                    (props.airports.length > 0 &&
                        props.airports.includes(pilot.flight_plan.arrival))),
        )
        .map((pilot) => {
            return {
                callsign: pilot.callsign,
                type: pilot.flight_plan?.aircraft_short,
                ades: pilot.flight_plan?.arrival,
                sta: flightplanArrivalTime(pilot.flight_plan)?.format("HHmm"),
                std: flightplanDepartureTime(pilot.flight_plan)?.format("HHmm"),
                adep: pilot.flight_plan?.departure,
                sortTime: flightplanArrivalTime(pilot.flight_plan)
                    ?.utc()
                    .diff(moment().utc(), "seconds"),
                stand:
                    pilot.groundspeed < constants.motionGroundspeed
                        ? airportStore.getStandNameAtLocation(pilot.flight_plan?.arrival, [
                              pilot.longitude,
                              pilot.latitude,
                          ])
                        : "",
                squawk: pilot.flight_plan?.assigned_transponder,
                route: pilot.flight_plan?.route,
                rfl: pilot.flight_plan?.altitude,
                flightRules: normalizeFlightRules(
                    pilot.flight_plan?.flight_rules,
                    pilot.flight_plan?.route,
                ), // Auto-detect Y/Z from I/V
                tas: pilot.flight_plan?.cruise_tas,
                remarks: pilot.flight_plan?.remarks,
            } as Arrival
        })
    for (const arr of arrivals) {
        // Add FDP flight info
        if (
            fdp.fdp &&
            fdp.fdp.general &&
            fdp.fdp.general.update_timestamp &&
            fdp.fdp.flights &&
            arr.callsign in fdp.fdp.flights
        ) {
            const fdpFlight = fdp.fdp.flights[arr.callsign]
            const prediction = fdpFlight.prediction
            if (prediction) {
                const lastLeg = prediction.legs[prediction.legs.length - 1]
                arr.sortTime = lastLeg.time
                arr.eta = moment(fdp.fdp.general.update_timestamp)
                    .add(lastLeg.time, "seconds")
                    .utc()
                    .format("HHmm")
            }
        } else if (arr.ades in airportStore.airports) {
            const airport = airportStore.airports[arr.ades]
            const pilot = vatsim.data.pilots.find((p) => p.callsign === arr.callsign)
            const distance = distanceToAirport(pilot, airport)
            if (pilot) {
                if (pilot.groundspeed >= constants.inflightGroundspeed) {
                    const seconds = (distance / pilot.groundspeed) * 3600
                    arr.sortTime = seconds
                    arr.eta = moment().utc().add(seconds, "seconds").format("HHmm")
                    arr.status = "NOFDP"
                } else if (distance < constants.atAirportDistance) {
                    arr.status = "LAND"
                    arr.sortTime = 0
                } else {
                    arr.status = "STAT"
                }
            }
        }
        // Add Euroscope data if there is any
        if (esdata.data && arr.callsign in esdata.data) {
            const esd = esdata.data[arr.callsign]
            if (esd.groundstate) arr.status = esd.groundstate
            if (!arr.stand) arr.stand = esd.stand
        }
        // Skip departure statuses if departed or closer to arrival than departure
        if (
            fdp.fdp &&
            fdp.fdp.flights &&
            ["ONFREQ", "DE-ICE", "STARTUP", "PUSH", "TAXI", "LINEUP", "DEPA"].includes(arr.status)
        ) {
            const pilot = vatsim.data.pilots.find((p) => p.callsign === arr.callsign)
            const depAirport = airportStore.airports[arr.adep]
            const fdpFlight = fdp.fdp.flights[arr.callsign]
            if (
                (pilot &&
                    depAirport &&
                    distanceToAirport(pilot, depAirport) > constants.atAirportDistance) ||
                (fdpFlight &&
                    (fdpFlight.departure_distance > constants.atAirportDistance ||
                        fdpFlight.arrival_distance < fdpFlight.departure_distance))
            ) {
                arr.status = ""
            }
        }
    }
    return arrivals
        .filter((arr) => arr.sortTime < 3600 && !props.excludeStatus.includes(arr.status))
        .sort((a, b) =>
            sortBy.value == "eta"
                ? (esdata.statusOrder[b.status] || 0) - (esdata.statusOrder[a.status] || 0)
                : a.sortTime - b.sortTime,
        )
        .sort((a, b) => {
            let order = sortDescending.value ? -1 : 1
            switch (sortBy.value) {
                case "callsign":
                    return order * a.callsign.localeCompare(b.callsign)
                case "type":
                    return order * a.type.localeCompare(b.type)
                case "ades":
                    return order * (a.ades || "ZZZZ").localeCompare(b.ades || "ZZZZ")
                case "adep":
                    return order * (a.adep || "ZZZZ").localeCompare(b.adep || "ZZZZ")
                case "stand":
                    return order * (a.stand || "").localeCompare(b.stand || "")
                case "sta":
                    return order * (parseInt(a.sta) - parseInt(b.sta))
                case "status":
                    return (
                        order *
                        ((esdata.statusOrder[b.status] || 0) - (esdata.statusOrder[a.status] || 0))
                    )
                default:
                    return order * (a.sortTime - b.sortTime)
            }
        })
})

let fdpSubscription: any = undefined
let esdataSubscription: any = undefined

function clickHeader(name: string) {
    if (sortBy.value === name) {
        sortDescending.value = !sortDescending.value
    } else {
        sortBy.value = name
        sortDescending.value = false
    }
}

function normalizeIcao(icao?: string) {
    return (icao || "").toUpperCase()
}

function openWindow(id: string) {
    bus.emit("select", id)
}

function isPinned(arr: Arrival, field: "adep" | "ades") {
    return pinnedAirport.value?.callsign === arr.callsign && pinnedAirport.value?.field === field
}

function togglePinned(arr: Arrival, field: "adep" | "ades") {
    if (isPinned(arr, field)) {
        pinnedAirport.value = null
    } else {
        pinnedAirport.value = { callsign: arr.callsign, field }
    }
}

function getMetreportId(icao?: string, field?: "adep" | "ades") {
    const normalized = normalizeIcao(icao)
    if (!normalized || !metarAirports.includes(normalized)) return undefined
    if (normalized === "ESSA") {
        if (field === "adep") return "metrepESSAdep"
        if (field === "ades") return "metrepESSAarr"
    }
    return `metrep${normalized}`
}

function getLopId(icao?: string) {
    const normalized = normalizeIcao(icao)
    if (!normalized) return undefined
    const lopKey = `lop-${normalized.toLowerCase()}`
    if (lopKey in lopPages) return `wiki-${lopKey}`
    if (["ESSA", "ESSB", "ESOW", "ESOS"].includes(normalized)) return "wikipdf-lpm-esos"
    return undefined
}

function getAipDocs(icao?: string) {
    const normalized = normalizeIcao(icao)
    if (!normalized || !("airports" in eaip.aipIndex)) return []
    const airport = (eaip.aipIndex.airports as any[]).find(
        (entry) => entry.icao === normalized,
    )
    if (!airport || !airport.documents) return []
    return airport.documents.map((document: any) => ({
        id: `aip${document.prefix}`,
        label: document.name,
    }))
}

function hasAirportActions(icao?: string, field?: "adep" | "ades") {
    return !!(
        getMetreportId(icao, field) ||
        getLopId(icao) ||
        getAipDocs(icao).length
    )
}

let unsubEventMarks: (() => void) | undefined

onMounted(() => {
    fdpSubscription = fdp.subscribe()
    esdataSubscription = esdata.subscribe()
    unsubEventMarks = eventMarks.subscribe()
    loadOptions()
})

onUnmounted(() => {
    fdp.unsubscribe(fdpSubscription)
    esdata.unsubscribe(esdataSubscription)
    unsubEventMarks?.()
})

watch([sortBy, sortDescending], () => {
    saveOptions()
})

function loadOptions() {
    if ("arrOptions" in localStorage) {
        const options = JSON.parse(localStorage.arrOptions)
        sortBy.value = options.sortBy || sortBy.value
        sortDescending.value = options.sortDescending || sortDescending.value
    }
}

function saveOptions() {
    localStorage.arrOptions = JSON.stringify({
        sortBy: sortBy.value,
        sortDescending: sortDescending.value,
    })
}

function printFlight(arr: Arrival) {
    vatfsp.printFlightStrip(
        {
            callsign: arr.callsign,
            type: arr.type,
            adep: arr.adep,
            ades: arr.ades,
            stand: arr.stand,
            sta: arr.sta,
            std: arr.std,
            eta: arr.eta,
            status: arr.status,
            flightRules: arr.flightRules,
            tas: arr.tas,
        },
        true, // isArrival
        arr.squawk, // squawk
        arr.route, // route
        formatRFL(arr.rfl), // rfl
        undefined, // sid - not relevant for arrivals
        undefined, // wtc
    )
}

function shouldFlashArrival(arr: Arrival): boolean {
    if (vatfsp.isPrinted(arr.callsign)) return false
    if (!arr.eta) return false

    // Parse ETA and check if within 10 minutes
    const now = moment().utc()
    const etaTime = moment.utc(arr.eta, "HHmm")

    // Handle day rollover
    if (etaTime.isBefore(now.clone().subtract(12, "hours"))) {
        etaTime.add(1, "day")
    }

    const minutesUntilArrival = etaTime.diff(now, "minutes")
    return minutesUntilArrival >= 0 && minutesUntilArrival <= 10
}

function getArrivalButtonColor(arr: Arrival): string {
    if (vatfsp.isPrinted(arr.callsign)) {
        return "grey-darken-1" // Already printed
    }
    if (shouldFlashArrival(arr)) {
        return "red" // Urgent - ETA within 10 minutes
    }
    return "orange" // Ready to print
}

function getArrivalButtonTitle(arr: Arrival): string {
    if (vatfsp.isPrinted(arr.callsign)) {
        return "Double-click to reprint flight strip"
    }
    if (shouldFlashArrival(arr)) {
        return "Click to print flight strip (ETA within 10 minutes)"
    }
    return "Click to print flight strip"
}

function getT1ForArrival(arr: Arrival): string | undefined {
    return aircraftStore.getT1(arr.ades, arr.remarks)
}

function isNotMediumWTC(aircraftType: string | undefined): boolean {
    return aircraftStore.isNotMediumWTC(aircraftType)
}
</script>

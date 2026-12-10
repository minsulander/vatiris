<template>
    <v-app-bar color="#2b2d31" height="30" elevation="0">
        <system-menu />
        <main-menu />
        <v-spacer />
        <main-toolbar />
    </v-app-bar>
    <v-main>
        <template v-for="(win, id) in availableWindows">
            <Window
                v-if="id in windows.layout && windows.layout[id].enabled"
                :key="id"
                :id="'' + id"
                :title="win.title"
                :width="win.width"
                :height="win.height"
                :class="win.class"
            >
                <component :is="win.component" v-bind="win.props" />
            </Window>
        </template>
        <Welcome v-if="!Object.values(windows.layout).find((l) => l.enabled)" />
        <v-dialog v-model="showAboutDialog" max-width="730">
            <v-card>
                <v-card-title class="font-weight-light text-grey pl-6 pt-3">
                    <img src="/vatiris-icon2.png" style="max-width: 40px; float: right" />
                    About VatIRIS
                </v-card-title>
                <v-card-text>
                    <About />
                </v-card-text>
                <v-card-actions>
                    <v-spacer />
                    <v-btn variant="text" color="primary" @click="showAboutDialog = false"
                        >Got it</v-btn
                    >
                </v-card-actions>
            </v-card>
        </v-dialog>
    </v-main>
</template>

<script setup lang="ts">
import SystemMenu from "@/components/menu/SystemMenu.vue"
import MainMenu from "@/components/menu/MainMenu.vue"
import MainToolbar from "@/components/menu/MainToolbar.vue"
import Window from "@/components/Window.vue"
import Welcome from "@/components/Welcome.vue"
import Metreport from "@/components/met/Metreport.vue"
import MetsensorWX from "@/components/met/MetsensorWX.vue"
import MetsensorMETAR from "@/components/met/MetsensorMETAR.vue"
import Notam from "@/components/Notam.vue"
import Echarts from "@/components/Echarts.vue"
import Smhi from "@/components/met/Smhi.vue"
import Image from "@/components/Image.vue"
import ECFMP from "@/components/ECFMP.vue"
import SApush from "@/components/SApush.vue"
import DCT from "@/components/DCT.vue"
import Notepad from "@/components/Notepad.vue"
import Alias from "@/components/Alias.vue"
import Checklist from "@/components/Checklist.vue"
import MetarTaf from "@/components/met/MetarTaf.vue"
import Sun from "@/components/met/Sun.vue"
import Airport from "@/components/met/Airport.vue"
import WikiPage from "@/components/WikiPage.vue"
import WikiPdf from "@/components/WikiPdf.vue"
import { onBeforeUnmount, onMounted, onUnmounted, ref, shallowReactive, watch } from "vue"
import { useWindowsStore } from "@/stores/windows"
import directsData from "@/data/dct/directs.json"
import { metarAirports, wxAirports } from "@/metcommon"
import GGpush from "@/components/GGpush.vue"
import OccupancyChart from "@/components/fdp/OccupancyChart.vue"
import { useWakeLock } from "@vueuse/core"
import QuickRef from "@/components/QuickRef.vue"
import Pdf from "@/components/Pdf.vue"
import About from "@/components/About.vue"
import ATCBookings from "@/components/ATCBookings.vue"
import ArrDep from "@/components/flight/ArrDep.vue"
import TomteList from "@/components/flight/TomteList.vue"
import StripTvEssa from "@/components/striptv/StripTvEssa.vue"
import StripTvStream from "@/components/striptv/StripTvStream.vue"
import useEventBus from "@/eventbus"
import AircraftTypes from "@/components/icao/AircraftTypes.vue"
import Callsigns from "@/components/icao/Callsigns.vue"
import Aerodromes from "@/components/icao/Aerodromes.vue"
import Iframe from "@/components/Iframe.vue"
import Windrose from "@/components/met/Windrose.vue"
import { useEaipStore } from "@/stores/eaip"
import CdmActions from "@/components/atfcm/IFFActions.vue"

const apiBaseUrl = "https://api.vatiris.se"
const wikiBaseUrl = "https://wiki.vatsim-scandinavia.org"

const wakelock = useWakeLock()
const bus = useEventBus()
const eaip = useEaipStore()

export interface WindowSpec {
    title: string
    component: any
    props?: any
    class?: string
    width: string | number
    height: string | number
}

const windows = useWindowsStore()

const showAboutDialog = ref(false)
const availableWindows = shallowReactive({
    notam: {
        title: "NOTAM",
        component: Notam,
        width: 600,
        height: 600,
    },
    echarts: {
        title: "eCharts",
        component: Echarts,
        width: 600,
        height: 600,
    },
    smhi: {
        title: "SMHI",
        component: Smhi,
        width: 600,
        height: 600,
    },
    swc: {
        title: "SWC NORDEN",
        component: Image,
        props: { id: "swc", src: "https://aro.lfv.se/tor/nswc2aro.gif", refresh: "3600" },
        width: 480,
        height: 700,
    },
    vfr: {
        title: "VFR",
        component: Image,
        props: { id: "vfr", src: "https://aro.lfv.se/tor/vfrkarta.gif", refresh: "3610" },
        width: 400,
        height: 690,
    },
    ECFMP: {
        title: "ECFMP Flow Measures",
        component: ECFMP,
        width: 700,
        height: 300,
    },
    "cdm-actions": {
        title: "IFF Actions",
        component: CdmActions,
        width: 450,
        height: 277,
        class: "no-max",
    },
    SApush: {
        title: "ESSA Pushback",
        component: SApush,
        width: 700,
        height: 600,
    },
    aircrafttypes: {
        title: "Aircraft Types ICAO",
        component: AircraftTypes,
        width: 800,
        height: 400,
    },
    callsigns: {
        title: "Callsigns ICAO",
        component: Callsigns,
        width: 800,
        height: 400,
    },
    aerodromes: {
        title: "Aerodromes ICAO",
        component: Aerodromes,
        width: 800,
        height: 400,
    },
    notepad: {
        title: "NOTEPAD",
        component: Notepad,
        width: 400,
        height: 500,
    },
    metartaf: {
        title: "METAR/TAF",
        component: MetarTaf,
        width: 700,
        height: 500,
    },
    alias: {
        title: "Text Alias",
        component: Alias,
        width: 650,
        height: 750,
    },
    GGpush: {
        title: "ESGG Pushback",
        component: GGpush,
        width: 575,
        height: 895,
        class: "no-max",
    },
    "quickref-esgg-twr": {
        title: "ESGG TWR",
        component: QuickRef,
        props: { ad: "ESGG", type: "TWR", src: `${wikiBaseUrl}/attachments/118?open=true` },
        width: 575,
        height: 855,
        class: "no-max",
    },
    "quickref-esgg-app": {
        title: "ESGG APP",
        component: QuickRef,
        props: { ad: "ESGG", type: "APP", src: `${wikiBaseUrl}/attachments/118?open=true` },
        width: 575,
        height: 855,
        class: "no-max",
    },
    "quickref-essb-twr": {
        title: "ESSB TWR",
        component: QuickRef,
        props: { ad: "ESSB", type: "TWR", src: `${wikiBaseUrl}/attachments/121?open=true` },
        width: 575,
        height: 872,
        class: "no-max",
    },
    "quickref-essb-app": {
        title: "ESSB APP",
        component: QuickRef,
        props: { ad: "ESSB", type: "APP", src: `${wikiBaseUrl}/attachments/121?open=true` },
        width: 575,
        height: 872,
    },
    "quickref-essa-twr": {
        title: "ESSA TWR",
        component: QuickRef,
        props: { ad: "ESSA", type: "TWR", src: `${wikiBaseUrl}/attachments/119?open=true` },
        width: 575,
        height: 808,
    },
    "quickref-essa-app": {
        title: "ESSA APP",
        component: QuickRef,
        props: { ad: "ESSA", type: "APP", src: `${wikiBaseUrl}/attachments/120?open=true` },
        width: 575,
        height: 872,
    },
    atcbookings: {
        title: "ATC Bookings",
        component: ATCBookings,
        width: 330,
        height: 420,
        class: "no-max",
    },
    arrdep: {
        title: "ARR DEP",
        component: ArrDep,
        width: 680,
        height: 400,
    },
    "tomte-arrdep": {
        title: "Tomte ARR/DEP",
        component: TomteList,
        props: { listId: "tomte-arrdep" },
        width: 260,
        height: 320,
    },
    "tomte-dep": {
        title: "Tomte DEP",
        component: TomteList,
        props: { listId: "tomte-dep" },
        width: 260,
        height: 320,
    },
    "tomte-mismo": {
        title: "MISMO Arr EFRO",
        component: TomteList,
        props: { listId: "tomte-mismo" },
        width: 260,
        height: 320,
    },
    "tomte-perke": {
        title: "PERKE Arr EFKT",
        component: TomteList,
        props: { listId: "tomte-perke" },
        width: 260,
        height: 320,
    },
    "tomte-esnq-arrdep": {
        title: "ESNQ ARR/DEP",
        component: TomteList,
        props: { listId: "tomte-esnq-arrdep" },
        width: 260,
        height: 320,
    },
    "tomte-esnq-dep": {
        title: "ESNQ DEP",
        component: TomteList,
        props: { listId: "tomte-esnq-dep" },
        width: 260,
        height: 320,
    },
    "tomte-esnq-arr": {
        title: "ESNQ ARR",
        component: TomteList,
        props: { listId: "tomte-esnq-arr" },
        width: 260,
        height: 320,
    },
    "tomte-entc-arrdep": {
        title: "ENTC ARR/DEP",
        component: TomteList,
        props: { listId: "tomte-entc-arrdep" },
        width: 260,
        height: 320,
    },
    "tomte-entc-dep": {
        title: "ENTC DEP",
        component: TomteList,
        props: { listId: "tomte-entc-dep" },
        width: 260,
        height: 320,
    },
    "tomte-entc-arr": {
        title: "ENTC ARR",
        component: TomteList,
        props: { listId: "tomte-entc-arr" },
        width: 260,
        height: 320,
    },
    "striptv-essa": {
        title: "STRIPVIEW ESSA",
        component: StripTvEssa,
        width: 1100,
        height: 700,
    },
    "striptv-esgg": {
        title: "STRIPVIEW ESGG",
        component: StripTvStream,
        width: 960,
        height: 540,
    },
    sectors: {
        title: "Sectors",
        component: Iframe,
        props: { src: "https://esaa-sectors.lusep.fi/" },
        width: 800,
        height: 600,
    },
    "fss-map": {
        title: "FSS MAP",
        component: Iframe,
        props: { src: "https://fss-map.lusep.fi/" },
        width: 900,
        height: 700,
    },
    windrose: {
        title: "Windrose",
        component: Windrose,
        width: 300,
        height: 300,
    },
} as any)

for (const icao of metarAirports) {
    if (icao == "ESSA") {
        availableWindows[`metrep${icao}arr`] = {
            title: `METREPORT ${icao} ARR`,
            component: Metreport,
            props: { id: icao, type: "ARR" },
            width: 420,
            height: 380,
            class: "no-max",
        }
        availableWindows[`metrep${icao}dep`] = {
            title: `METREPORT ${icao} DEP`,
            component: Metreport,
            props: { id: icao, type: "DEP" },
            width: 420,
            height: 380,
            class: "no-max",
        }
    }
    availableWindows[`metrep${icao}`] = {
        title: `METREPORT ${icao}`,
        component: Metreport,
        props: { id: icao },
        width: 360,
        height: 300,
        class: "no-max",
    }
    availableWindows[`windrose${icao}`] = {
        title: `WINDROSE ${icao}`,
        component: Windrose,
        props: { id: icao },
        width: 400,
        height: 500,
        class: "no-max",
    }
    if (icao == "ESSA") {
        availableWindows[`windrose${icao}`].title += " ARR"
        availableWindows[`windrose${icao}DEP`] = {
            title: `WINDROSE ${icao} DEP`,
            component: Windrose,
            props: { id: icao, dep: true },
            width: 400,
            height: 500,
            class: "no-max",
        }
    }
}
for (const icao of wxAirports) {
    availableWindows[`metsen${icao}`] = {
        title: `METSENSOR ${icao}`,
        component: MetsensorWX,
        props: { id: icao },
        width: 360,
        height: 380,
        class: "no-max",
    }
}
// Register metsensor windows for airports that have METAR but not AWOS
for (const icao of metarAirports) {
    if (!wxAirports.includes(icao)) {
        availableWindows[`metsen${icao}`] = {
            title: `METSENSOR ${icao}`,
            component: MetsensorMETAR,
            props: { id: icao },
            width: 360,
            height: 380,
            class: "no-max",
        }
    }
}
for (const icao of metarAirports) {
    availableWindows[`sun${icao}`] = {
        title: `SUN ${icao}`,
        component: Sun,
        props: { id: icao },
        width: 340,
        height: 155,
        class: "no-max",
    }
}
for (const icao of wxAirports) {
    availableWindows[`airport${icao}`] = {
        title: `${icao}`,
        component: Airport,
        props: { id: icao },
        width: 380,
        height: 900,
        class: "no-max",
    }
}

function fillAip() {
    const aip = eaip.aipIndex
    if ("enroute" in aip) {
        for (const document of aip.enroute) {
            const id = `aip${document.prefix.replaceAll(" ", "")}`
            availableWindows[id] = {
                title: `AIP ${document.name}`,
                component: Pdf,
                props: { id, src: document.url, externalLink: true },
                width: 800,
                height: 600,
            }
        }
    }
    if ("airports" in aip) {
        for (const airport of aip.airports) {
            for (const document of airport.documents) {
                const id = `aip${document.prefix}`
                availableWindows[id] = {
                    title: `AIP ${airport.icao} ${document.name}`,
                    component: Pdf,
                    props: { id, src: document.url, externalLink: true },
                    width: 800,
                    height: 600,
                }
            }
        }
    }
}
fillAip()
watch(eaip.aipIndex, fillAip, { deep: true })

import("@/data/wiki-pdfs.json").then((module) => {
    for (const id in module.default) {
        const pdf = (module.default as any)[id]
        availableWindows[`wikipdf-${id}`] = {
            title: pdf.title,
            component: WikiPdf,
            props: {
                id: pdf.attachmentId,
                src: `${wikiBaseUrl}/attachments/${pdf.attachmentId}?open=true`,
            },
            width: 800,
            height: 600,
        }
    }
})
import("@/data/wiki-pages.json").then((module) => {
    for (const id in module.default) {
        const page = (module.default as any)[id]
        const props = page.pages
            ? { book: page.book, pages: page.pages, ...(page.src && { src: page.src }) }
            : {
                  book: page.book,
                  page: page.page,
                  src: `${wikiBaseUrl}/books/${page.book}/page/${page.page}`,
              }
        availableWindows[`wiki-${id}`] = {
            title: page.title,
            component: WikiPage,
            props,
            width: 800,
            height: 600,
        }
    }
})
import("@/data/occupancy-sectors.json").then((module) => {
    for (const id in module.default) {
        const entry = (module.default as any)[id]
        availableWindows[`occupancy-${id}`] = {
            title: `${entry.title} - Occupancy`,
            component: OccupancyChart,
            props: { sectors: entry.sectors },
            width: 600,
            height: 200,
        }
    }
})

for (const name of ["open-position", "close-position", "handover-takeover", "rwy-change"]) {
    import(`@/data/checklist/${name}.json`).then((module) => {
        const checklist = module.default
        availableWindows[`checklist-${name}`] = {
            title: `Checklist - ${checklist.title}`,
            component: Checklist,
            props: { id: name, checklist },
            width: checklist.width || 600,
            height: checklist.height || 700,
        }
    })
}

for (const direct of directsData) {
    const id = direct.id.toLowerCase().replace(/\s+/g, "-")
    availableWindows[`coord-${id}`] = {
        title: `${direct.id} Directs`,
        component: DCT,
        props: { id: direct.id },
        width: 550,
        height: 700,
    }
}

function select(id: string | object) {
    let ctrl = false
    if (typeof id == "string" && id.startsWith("ctrl+")) {
        ctrl = true
        id = id.substr(5)
    }
    if (typeof id == "object") {
        // submenu
    } else if (id in availableWindows) {
        if (ctrl && availableWindows[id].props && availableWindows[id].props.src) {
            // ctrl-click on image/iframe opens in new tab
            window.open(availableWindows[id].props.src, "_blank")
        } else if (id in windows.winbox) {
            if (windows.winbox[id].min) {
                windows.winbox[id].restore()
                setTimeout(() => {
                    // Workaround for WinBox not updating position when restoring from minimized state
                    for (const wb of Object.values(windows.winbox)) {
                        if (wb.min) wb.restore().minimize()
                    }
                }, 250)
            }
            windows.winbox[id].focus()
        } else {
            if (id in windows.layout) {
                windows.layout[id].enabled = true
            } else {
                windows.layout[id] = { enabled: true }
            }
        }
        windows.focusId = id
    } else if (id.startsWith && id.startsWith("https://")) {
        const [url, target] = id.split("|")
        window.open(url, target || "_blank")
    } else if (id == "about") {
        showAboutDialog.value = true
    } else {
        console.error(`Unknown menu selection: ${id}`)
    }
}

function unselect(id: string) {
    if (id in windows.winbox) {
        windows.winbox[id].close()
    }
}

onMounted(() => {
    wakelock.request("screen")
    document.addEventListener("visibilitychange", onVisibilityChange)
    bus.on("select", select)
    bus.on("unselect", unselect)

    const handleKeyDown = (e: KeyboardEvent) => {
        if ((e.shiftKey || e.ctrlKey) && e.key === "Escape" && windows.focusId) {
            unselect(windows.focusId)
        }
        if (
            document.activeElement?.tagName != "INPUT" &&
            document.activeElement?.tagName != "TEXTAREA" &&
            !document.activeElement?.classList.contains("ql-editor")
        ) {
            if (e.shiftKey && e.key === "ArrowLeft" && windows.focusId) {
                const winbox = windows.winbox[windows.focusId]
                if (winbox) winbox.move(0, winbox.y)
            }
            if (e.shiftKey && e.key === "ArrowRight" && windows.focusId) {
                const winbox = windows.winbox[windows.focusId]
                if (winbox) {
                    const windowWidth = window.innerWidth
                    const boxWidth = winbox.width
                    winbox.move(windowWidth - boxWidth, winbox.y)
                }
            }
            if (e.shiftKey && e.key === "ArrowUp" && windows.focusId) {
                const winbox = windows.winbox[windows.focusId]
                if (winbox) winbox.move(winbox.x, 0)
            }
            if (e.shiftKey && e.key === "ArrowDown" && windows.focusId) {
                const winbox = windows.winbox[windows.focusId]
                if (winbox) {
                    const windowHeight = window.innerHeight
                    const boxHeight = winbox.height
                    winbox.move(winbox.x, windowHeight - boxHeight)
                }
            }
        }
    }

    window.addEventListener("keydown", handleKeyDown)

    onUnmounted(() => {
        window.removeEventListener("keydown", handleKeyDown)
    })
})

function onVisibilityChange() {
    if (document.visibilityState == "visible") {
        wakelock.request("screen")
    }
}

onBeforeUnmount(() => {
    windows.unmounting = true
    document.removeEventListener("visibilitychange", onVisibilityChange)
    wakelock.release()
})

onUnmounted(() => {
    windows.unmounting = false
})
;(window as any).select = select
</script>

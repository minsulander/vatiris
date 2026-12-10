import "./env"
import http from "http"
import express, { Request, Response } from "express"
import cors from "cors"
import bodyparser from "body-parser"
import db from "./db"
import auth from "./auth"

const vatsimAuthBaseUri = process.env.VATSIM_AUTH_BASE_URI || "https://auth-dev.vatsim.net/"
const clientId = process.env.CLIENT_ID || "682"
const clientSecret = process.env.CLIENT_SECRET || ""
const redirectUri = process.env.REDIRECT_URI || "http://localhost:5173/login"

const app = express()
const port = process.env.PORT || 5172

app.use(cors())
app.use("/aman", bodyparser.json({ limit: "2mb" }))
app.use(bodyparser.json())

import axios from "axios"

app.get("/", async (req: Request, res: Response) => {
    res.redirect("https://vatiris.se/")
})

app.get("/token", async (req: Request, res: Response) => {
    try {
        const result = await axios.post(`${vatsimAuthBaseUri}oauth/token`, {
            grant_type: req.query.refresh_token ? "refresh_token" : "authorization_code",
            client_id: clientId,
            client_secret: clientSecret,
            redirect_uri: redirectUri,
            code: req.query.code,
            refresh_token: req.query.refresh_token,
        })
        res.send(result.data)
        console.log("Token")
    } catch (error: any) {
        console.log("Token error", error.response.data)
        res.status(error.response.status).json(error.response.data)
    }
})

app.post("/login", async (req: Request, res: Response) => {
    try {
        const user = await auth.requireUser(req, res)
        console.log("Login", user.cid, user.personal.name_full)
        await db.upsertUserAtLogin(user.cid, user.personal.name_full, user.vatsim.division.name, user.vatsim.subdivision.name)
        res.send("kthx")
    } catch (e) {
        console.error(e)
        res.status(500).send("failed")
    }
})

import dataRoutes from "./routes/data"
app.use("/data", dataRoutes)

import wikiRoutes from "./routes/wiki"
app.use("/wiki", wikiRoutes)

import esdataRoutes from "./routes/esdata"
app.use("/esdata", esdataRoutes)

import eaipRoutes from "./routes/eaip"
app.use("/eaip", eaipRoutes)

import notamRoutes from "./routes/notam"
app.use("/notam", notamRoutes)

import fspRoutes from "./routes/fsp"
app.use("/fsp", fspRoutes)

import wxRoutes from "./routes/wx"
app.use("/wx", wxRoutes)

import efsSyncRoutes from "./routes/efs-sync"
app.use("/efs/sync", efsSyncRoutes)

import cdmRoutes from "./routes/cdm"
app.use("/cdm", cdmRoutes)

import amanRoutes from "./routes/aman"
import amanRoomRoutes from "./routes/aman-rooms"
app.use("/aman/rooms", amanRoomRoutes)
app.use("/aman", amanRoutes)

import aupRoutes from "./routes/aup"
app.use("/aup", aupRoutes)
app.use("/lara", aupRoutes)

import striptvRoutes from "./routes/striptv"
app.use("/striptv", striptvRoutes)

import smhiRoutes from "./routes/smhi"
app.use("/smhi", smhiRoutes)

import eventMarksRoutes from "./routes/event-marks"
app.use("/event-marks", eventMarksRoutes)

app.use(express.static("public"))
app.get(/.*/, (req, res) => {
    res.status(404).send()
})

import { attachEfsSyncWebSocket } from "./efs-sync/ws"

const server = http.createServer(app)
attachEfsSyncWebSocket(server)

server.listen(port, async () => {
    console.log(`Server running at http://localhost:${port}`)
    console.log("  Using VATSIM Auth Base URI:", vatsimAuthBaseUri)
    console.log("  Using Client ID:", clientId)
    console.log("  Using Redirect URI:", redirectUri)
    if (!clientSecret) console.warn("  No CLIENT_SECRET set - VATSIM auth (/token) will fail")
    try {
        console.log("  DB Time:", await db.testQuery())
    } catch (e) {
        console.error(e)
    }
})


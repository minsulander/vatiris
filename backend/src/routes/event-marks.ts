import { Router, Request, Response } from "express"
import { buildEventMarksPayload } from "../event-marks"

const eventMarks = Router()

/** Default VATCAN Bookings event code (Fly and See Santa / related). */
export const DEFAULT_VATCAN_EVENT_CODE = "jqSyN"

/**
 * GET /event-marks?eventCode=jqSyN&fss=1
 * Returns { evtCallsigns: string[], fssByCallsign: Record<string, FssReneMark> }
 */
eventMarks.get("/", async (req: Request, res: Response) => {
    try {
        const eventCode =
            typeof req.query.eventCode === "string" && req.query.eventCode.trim()
                ? req.query.eventCode.trim()
                : DEFAULT_VATCAN_EVENT_CODE
        const fssEnabled = req.query.fss !== "0" && req.query.fss !== "false"
        const payload = await buildEventMarksPayload({ eventCode, fssEnabled })
        res.json(payload)
    } catch (e) {
        console.error("event-marks", e)
        res.status(500).json({ error: "failed" })
    }
})

export default eventMarks

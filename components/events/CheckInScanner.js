/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source · low-profit · human-first*/

import { useCallback, useEffect, useId, useRef, useState } from "react"
import { createScanGate, describeScan, deviceLabel, loadCheckInSummary, submitScan, summaryLabel } from "@/utils/check-in"

const TONE_CLASS = { success: "alert-success", warning: "alert-warning", error: "alert-error" }

// The door scanner. It reads QR codes with the phone's camera, or from a typed or pasted code (which is also what a USB barcode
// scanner does), and shows the API's answer in large type. The code is only ever checked by the API.
export default function CheckInScanner({ eventId, dates, dated }) {
  const uid = useId()
  const idOf = (name) => `${uid}-${name}`
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)
  const gateRef = useRef(createScanGate())
  const inputRef = useRef(null)
  const occurrenceRef = useRef("")

  const [occurrenceId, setOccurrenceId] = useState(dated && dates.length > 0 ? String(dates[0].id) : "")
  const [cameraOn, setCameraOn] = useState(false)
  const [cameraError, setCameraError] = useState("")
  const [manual, setManual] = useState("")
  const [outcome, setOutcome] = useState(null)
  const [problem, setProblem] = useState("")
  const [summary, setSummary] = useState({ total: 0, checkedIn: 0, recent: [] })

  useEffect(() => {
    occurrenceRef.current = occurrenceId
  }, [occurrenceId])

  const refreshSummary = useCallback(async () => {
    const result = await loadCheckInSummary({ eventId, occurrenceId: occurrenceRef.current })
    if (result.ok) setSummary(result.data)
  }, [eventId])

  useEffect(() => {
    let cancelled = false
    loadCheckInSummary({ eventId, occurrenceId }).then((result) => {
      if (!cancelled && result.ok) setSummary(result.data)
    })
    return () => {
      cancelled = true
    }
  }, [eventId, occurrenceId])

  const check = useCallback(async (code) => {
    if (!gateRef.current.start(code)) return
    setProblem("")
    const result = await submitScan({ eventId, code, occurrenceId: occurrenceRef.current, deviceInfo: deviceLabel(typeof navigator === "undefined" ? "" : navigator.userAgent) })
    gateRef.current.done()
    if (!result.ok) {
      setOutcome(null)
      setProblem(result.message)
      return
    }
    setOutcome(describeScan(result.data))
    if (result.data.admitted) refreshSummary()
  }, [eventId, refreshSummary])

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setCameraOn(false)
  }, [])

  // Turn the camera on, and read a frame about five times a second until it is turned off.
  useEffect(() => {
    if (!cameraOn) return undefined
    let stopped = false
    let timer
    ;(async () => {
      try {
        const { default: jsQR } = await import("jsqr")
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false })
        if (stopped) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        streamRef.current = stream
        const video = videoRef.current
        video.srcObject = stream
        await video.play()
        const canvas = canvasRef.current
        const context = canvas.getContext("2d", { willReadFrequently: true })
        timer = setInterval(() => {
          if (!video.videoWidth) return
          const scale = Math.min(1, 640 / video.videoWidth)
          canvas.width = Math.round(video.videoWidth * scale)
          canvas.height = Math.round(video.videoHeight * scale)
          context.drawImage(video, 0, 0, canvas.width, canvas.height)
          const frame = context.getImageData(0, 0, canvas.width, canvas.height)
          const found = jsQR(frame.data, frame.width, frame.height, { inversionAttempts: "dontInvert" })
          if (found?.data) check(found.data)
        }, 200)
      } catch (error) {
        setCameraError(error?.name === "NotAllowedError" ? "Camera access was blocked. Allow it in the browser, or type the code below." : "The camera could not be started. Type the code below instead.")
        setCameraOn(false)
      }
    })()
    return () => {
      stopped = true
      clearInterval(timer)
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }, [cameraOn, check])

  const submitManual = async (e) => {
    e.preventDefault()
    const code = manual
    setManual("")
    await check(code)
    inputRef.current?.focus()
  }

  return (
    <section className="space-y-4" aria-labelledby={idOf("heading")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={idOf("heading")} className="text-xl font-bold">Scan tickets</h2>
        <p className="badge badge-lg" aria-live="polite">{summaryLabel(summary)}</p>
      </div>

      {dated ? (
        <div className="form-control">
          <label htmlFor={idOf("date")} className="label-text font-medium mb-1">Date being checked in</label>
          <select id={idOf("date")} className="select select-bordered" value={occurrenceId} onChange={(e) => { setOccurrenceId(e.target.value); setOutcome(null) }}>
            <option value="">Any date (use each ticket&apos;s own)</option>
            {dates.map((date) => <option key={date.id} value={date.id}>{date.label}</option>)}
          </select>
        </div>
      ) : null}

      <div className="space-y-2">
        <button type="button" className={`btn ${cameraOn ? "btn-outline" : "btn-primary"}`} onClick={() => { setCameraError(""); if (cameraOn) stopCamera(); else setCameraOn(true) }}>
          {cameraOn ? "Turn the camera off" : "Scan with the camera"}
        </button>
        {cameraError ? <p role="alert" className="text-sm text-error">{cameraError}</p> : null}
        <div className={cameraOn ? "rounded-box overflow-hidden border border-base-300 bg-black" : "hidden"}>
          <video ref={videoRef} playsInline muted className="w-full max-h-96 object-contain" aria-label="Camera view for scanning tickets" />
        </div>
        <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
      </div>

      <form onSubmit={submitManual} className="flex flex-wrap items-end gap-2">
        <div className="form-control flex-1 min-w-48">
          <label htmlFor={idOf("code")} className="label-text font-medium mb-1">Or type, paste or scan a code</label>
          <input id={idOf("code")} ref={inputRef} className="input input-bordered font-mono" value={manual} onChange={(e) => setManual(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck="false" />
        </div>
        <button type="submit" className="btn" disabled={!manual.trim()}>Check ticket</button>
      </form>

      <div aria-live="assertive">
        {problem ? <div role="alert" className="alert alert-error"><span>{problem}</span></div> : null}
        {outcome ? (
          <div role="status" className={`alert ${TONE_CLASS[outcome.tone] || "alert-error"} items-start`}>
            <div>
              <p className="text-2xl font-bold">{outcome.title}</p>
              {outcome.message ? <p>{outcome.message}</p> : null}
              {outcome.lines.map((line) => <p key={line} className="text-sm">{line}</p>)}
            </div>
          </div>
        ) : null}
      </div>

      {summary.recent.length > 0 ? (
        <div>
          <h3 className="font-semibold mb-1">Latest check-ins</h3>
          <ul className="text-sm divide-y divide-base-300">
            {summary.recent.map((item) => <li key={item.id} className="py-1">{item.attendee || "Guest"} · {item.type}</li>)}
          </ul>
        </div>
      ) : null}
    </section>
  )
}

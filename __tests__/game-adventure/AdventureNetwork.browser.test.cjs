const { test } = require("node:test")
const { chromium, firefox } = require("playwright-core")
const url = process.env.PREVIEW_URL || "http://127.0.0.1:18180"
test("Soketi private channels and real RTC data in both directions", { skip: !process.env.COOP }, async (t) => {
    const room = require("crypto").randomBytes(8).toString("hex").toUpperCase()
    const pages = []
    for (const engine of [firefox, chromium]) {
        const browser = await engine.launch()
        t.after(() => browser.close())
        const p = await browser.newPage()
        pages.push(p)
        p.on("pageerror", (e) => console.error(e.message))
        p.on("response", (r) => {
            if (r.url().includes("/adventure/signal")) t.diagnostic(engine.name() + " auth " + r.status())
        })
        p.on("websocket", (ws) => {
            ws.on("framereceived", ({ payload }) => t.diagnostic(engine.name() + " " + JSON.parse(payload).event))
        })
        await p.route("**/empty", (r) => r.fulfill({ contentType: "text/html", body: "<title>RTC</title>" }))
        if (process.env.RELAY_URL)
            await p.route("**/adventure/signal", async (r) => {
                const origin = process.env.RELAY_URL
                const response = await p.request.post(origin + "/adventure/signal", {
                    headers: { Origin: origin, "Content-Type": "application/json" },
                    data: r.request().postData(),
                })
                await r.fulfill({ response })
            })
        await p.goto(url + "/empty")
        await p.evaluate(
            async ({ room, host, relay }) => {
                if (relay) {
                    const Native = RTCPeerConnection
                    window.RTCPeerConnection = class extends Native {
                        constructor(o) {
                            super({ ...o, iceTransportPolicy: "relay" })
                        }
                    }
                }
                const { WebRtcTransport } = await import("/src/game/systems/Adventure/Multiplayer/WebRtcTransport.ts")
                window.net = new WebRtcTransport(room, host, {
                    identity() {},
                    open(id) {
                        if (host && id === "host") window.ready = true
                        else net.send("test", 1, "")
                    },
                    lost() {
                        window.error = "lost"
                    },
                    admit() {},
                    error(e) {
                        window.error = e
                    },
                    receive(id, m) {
                        window.received = m.kind === "test"
                    },
                })
                await net.connect()
            },
            { room, host: engine === firefox, relay: !!process.env.RELAY },
        )
        if (engine === firefox)
            await p.waitForFunction(() => {
                if (window.error) throw Error(window.error)
                return window.ready
            })
    }
    async function verify(p) {
        await p
            .waitForFunction(
                () => {
                    if (window.error) throw Error(window.error)
                    return window.received
                },
                null,
                { timeout: 20000 },
            )
            .catch(async (e) => {
                for (const x of pages)
                    console.log(
                        await x.evaluate(() => [
                            window.error,
                            net.pusher?.connection.state,
                            [...net.links.values()].map((l) => [l.opened, l.pc.connectionState]),
                        ]),
                    )
                throw e
            })
        const result = await p.evaluate(async () => {
            const stats = await [...net.links.values()][0].pc.getStats()
            const pair = [...stats.values()].find((x) => x.type === "candidate-pair" && x.nominated && x.state === "succeeded")
            return [stats.get(pair.localCandidateId).candidateType, pair.currentRoundTripTime, pair.bytesSent]
        })
        t.diagnostic(JSON.stringify(result))
        require("node:assert").equal(result[0] === "relay", !!process.env.RELAY)
    }
    for (const p of pages) await verify(p)
    if (process.env.RELAY) {
        const renewals = pages.map((p) =>
            p.waitForResponse((r) => r.url().endsWith("/adventure/signal") && r.request().postDataJSON().op === "ice" && r.ok()),
        )
        for (const p of pages)
            await p.evaluate(() => {
                window.originalId = net.access.id
                const turn = net.access.iceServers.find((s) => s.username)
                turn.username = `1:${net.room}:${net.access.id}`
                turn.credential = "expired"
                window.received = false
            })
        await pages[1].evaluate(() => net.links.get("host").channels.get("state").close())
        for (const p of pages) await p.waitForFunction(() => window.error === "lost" && !net.links.size)
        for (const p of pages)
            await p.evaluate(() => {
                window.error = undefined
            })
        await pages[1].evaluate(() => net.knock())
        await Promise.all(renewals)
        for (const p of pages) {
            await verify(p)
            require("node:assert").ok(await p.evaluate(() => originalId === net.access.id))
        }
        // First join by another guest: stall only its TURN renewal after the SDP offer.
        const guest = pages[1]
        await guest.evaluate(async () => {
            const { AdventureSession } = await import("/src/game/systems/Adventure/Multiplayer/AdventureSession.ts")
            const { messages } = await import("/src/game/systems/Adventure/Multiplayer/AdventureLobby.ts")
            const send = window.fetch
            window.fetch = (url, options) => {
                if (url !== "/adventure/signal" || JSON.parse(options.body).op !== "ice") return send(url, options)
                window.renewal = options.signal
                return new Promise((_, reject) => {
                    renewal.addEventListener("abort", () => reject(renewal.reason), { once: true })
                })
            }
            window.joining = new AdventureSession(() => {})
            window.expectedError = messages.offline
            joining.connect(net.room)
        })
        await guest.waitForFunction(() => window.renewal && !renewal.aborted && joining.busy)
        await guest.waitForFunction(() => renewal.aborted && !joining.busy && joining.status === expectedError, null, { timeout: 15000 })
    }
    const closed = pages[0].waitForResponse((r) => r.url().endsWith("/adventure/signal") && r.status() === 204)
    for (const p of pages) await p.evaluate(() => net.close())
    await closed
})

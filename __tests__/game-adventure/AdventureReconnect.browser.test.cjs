const { test } = require("node:test")
const assert = require("node:assert/strict")
const { chromium } = require("playwright-core")
const url = process.env.PREVIEW_URL || "http://127.0.0.1:18180"
const click = (p, name) => p.getByRole("button", { name, exact: typeof name === "string" }).click()
test(
    "state under latency, jitter and loss, signaling outage and reservation expiry",
    { skip: !process.env.COOP, timeout: 180000 },
    async (t) => {
        const browser = await chromium.launch({ args: ["--disable-webgl"] })
        t.after(() => browser.close())
        async function open() {
            const p = await browser.newPage()
            p.setDefaultTimeout(50000)
            await p.addInitScript(() => {
                window.rtc = []
                window.delay = 0
                window.frames = 0
                const Native = RTCPeerConnection
                window.RTCPeerConnection = class extends Native {
                    constructor(o) {
                        super(o)
                        rtc.push(this)
                    }
                }
                const send = RTCDataChannel.prototype.send
                RTCDataChannel.prototype.send = function (text) {
                    if (!delay || this.label !== "state") return send.call(this, text)
                    const n = ++frames
                    if (n % 8 === 0) return
                    const deliver = () => {
                        if (this.readyState === "open") send.call(this, text)
                    }
                    setTimeout(deliver, delay + (n % 3 === 0 ? 70 : 0))
                    if (n % 5 === 0) setTimeout(deliver, delay + 90)
                }
            })
            await p.goto(url, { waitUntil: "domcontentloaded" })
            await p.evaluate(async () => {
                const { EventBus } = await import("/src/game/tools/EventBus.ts")
                EventBus.on("game-ready", (s) => {
                    window.s = s
                })
            })
            await click(p, "Jogar")
            await click(p, "Aventura")
            return p
        }
        const [a, b] = await Promise.all([open(), open()])
        await click(a, /Convidar amigos/i)
        await b.getByLabel("Código da sala").fill(await a.getByTestId("room").innerText())
        await click(b, /Entrar com código/i)
        await b.waitForFunction(() => document.body.innerText.includes("J2"))
        await click(b, /Laherce/i)
        await click(b, /Estou pronto/i)
        await click(a, /Iniciar aventura/i)
        for (const p of [a, b]) {
            await p.waitForFunction(() => window.s && !s.loading && s.combatClock.nowMs > 0)
            await p.evaluate(() => s.session.net.pusher.disconnect())
        }
        for (const ms of [50, 100, 200]) {
            for (const p of [a, b]) await p.evaluate((n) => (window.delay = n), ms)
            const key = ms === 100 ? "a" : "d",
                start = await a.evaluate(() => s.party[1].unit.x)
            await b.keyboard.down(key)
            await a.waitForFunction((x) => Math.abs(s.party[1].unit.x - x) > 24, start)
            await b.keyboard.up(key)
            await b.waitForTimeout(ms * 3 + 650)
            const x = await a.evaluate(() => s.party[1].unit.x),
                drift = await b.evaluate((x) => Math.abs(x - s.hero.x), x)
            t.diagnostic(`delay=${ms} drift=${drift}`)
            assert.ok(drift < 3)
        }
        await b.evaluate(() => s.session.net.links.get("host").channels.get("control").close())
        await a.waitForFunction(() => !s.session.lobby.members[1].online)
        await b.waitForFunction(() => s.adventureHud.panel.texts.some(t => t.visible && t.text.includes('Reconectando à aventura')))
        await a.waitForFunction(() => s.session.lobby.members.length === 1)
        await b.getByText(/O tempo para reconectar terminou/).waitFor()
        assert.equal(await a.evaluate(() => s.party[1].unit.active), false)
    },
)

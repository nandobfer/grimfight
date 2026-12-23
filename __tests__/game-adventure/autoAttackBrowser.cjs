// Pointer helpers shared by the automatic attack browser scripts (GRI-225 and GRI-234).
async function mouseAt(p, dx, dy) {
    const point = await p.evaluate(
        ([dx, dy]) => {
            const r = s.game.canvas.getBoundingClientRect()
            return [r.x + (r.width * (h.x + dx - s.view.x)) / s.view.width, r.y + (r.height * (h.y + dy - s.view.y)) / s.view.height]
        },
        [dx, dy],
    )
    await p.mouse.move(...point)
}
/** Both sticks through real touch events on the canvas (the Touch.browser.test.cjs pattern). */
async function touchSticks(p) {
    const cdp = await p.context().newCDPSession(p)
    const base = await p.evaluate(() => {
        const r = s.game.canvas.getBoundingClientRect()
        const at = (fraction) => ({ x: Math.round(r.x + r.width * fraction), y: Math.round(r.y + r.height * 0.62) })
        return { aim: at(0.72), move: at(0.2) }
    })
    const held = new Map()
    const send = (type) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: [...held.values()] })
    const drag = async (stick, id, x, y) => {
        if (!held.has(stick)) {
            held.set(stick, { id, ...base[stick] })
            await send("touchStart")
        }
        held.set(stick, { id, x: base[stick].x + x * 60, y: base[stick].y + y * 60 })
        await send("touchMove")
    }
    return {
        async aim(x, y) {
            await drag("aim", 7, x, y)
            await p.waitForFunction(([x]) => s.encounter.command.aimSource === "touch" && Math.sign(s.encounter.command.aimX) === x, [x])
        },
        async move(x, y) {
            await drag("move", 3, x, y)
            await p.waitForFunction(([x]) => Math.sign(s.encounter.command.moveX) === x, [x])
        },
        /** Lifts every finger. */
        async release() {
            held.clear()
            await send("touchEnd")
            await p.waitForFunction(() => !s.controls.touch.vector("aim") && !s.controls.touch.vector("move"))
        },
    }
}

module.exports = { mouseAt, touchSticks }

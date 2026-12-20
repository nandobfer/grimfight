const { zone } = require("./inventoryCanvas.cjs")
module.exports = async function controls(p) {
    const cdp = await p.context().newCDPSession(p)
    const send = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints })
    if (process.env.ADVENTURE_SHOTS)
        await p.evaluate(() => {
            const contacts = new Map()
            for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"])
                window.addEventListener(
                    type,
                    (event) => {
                        for (const e of event.changedTouches) {
                            let dot = contacts.get(e.identifier)
                            if (type === "touchstart") {
                                dot = document.body.appendChild(document.createElement("div"))
                                dot.style.cssText =
                                    "position:fixed;pointer-events:none;width:24px;height:24px;border:2px solid cyan;background:#00ffff44;border-radius:50%;transform:translate(-50%,-50%)"
                                contacts.set(e.identifier, dot)
                            }
                            if (!dot) return
                            dot.style.left = e.clientX + "px"
                            dot.style.top = e.clientY + "px"
                            if (type === "touchend" || type === "touchcancel") {
                                dot.remove()
                                contacts.delete(e.identifier)
                            }
                        }
                    },
                    true,
                )
        })
    const point = async (name = "interact", id = 3) => {
        const r = await zone(p, name).boundingBox()
        return { id, x: r.x + r.width / 2, y: r.y + r.height / 2 }
    }
    const pause = () => p.waitForTimeout(process.env.ADVENTURE_SHOTS ? 320 : 55)
    const tap = async (name) => {
        const pt = await point(name)
        await send("touchStart", pt)
        await p.waitForTimeout(95)
        await send("touchEnd", pt)
    }
    return { send, point, pause, tap }
}

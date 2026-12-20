// Read geometry only. All operations, including scrolling, use browser input.
function zone(p, name) {
    const query = ({ name, box }) => {
        const hud = window.s?.inventoryHud
        if (!hud || s.scale.width !== s.game.canvas.width) return false
        const r = [...(s.adventureHud?.zones??[]),...(hud.root.visible?hud.zones:[])].find((z) => z.name === name || z.name.startsWith(name + " ·") || z.item?.key === name || z.item?.id === name)
        if (!r || !box) return !!r
        const c = s.game.canvas.getBoundingClientRect(),
            sx = c.width / s.scale.width,
            sy = c.height / s.scale.height
        return { x: c.x + r.x * sx, y: c.y + r.y * sy, width: r.width * sx, height: r.height * sy }
    }
    const waitFor = () => p.waitForFunction(query, { name })
    async function scrollIntoViewIfNeeded() {
        if (!name.startsWith("bag:")) return waitFor()
        await p.waitForFunction(() => window.s?.inventoryHud?.layout)
        if (await p.evaluate(query, { name })) return
        const g = await zone(p, "grid").boundingBox()
        await p.mouse.move(g.x + 5, g.y + 5)
        await p.mouse.wheel(0, name === "bag:0" ? -100 : 100)
        await waitFor()
    }
    async function boundingBox() {
        await scrollIntoViewIfNeeded()
        return p.evaluate(query, { name, box: true })
    }
    const center = async (loc) => {
        const r = await loc.boundingBox()
        return [r.x + r.width / 2, r.y + r.height / 2]
    }
    const loc = {
        boundingBox,
        innerText:()=>p.evaluate(name=>{const p=s.adventureHud.panel,r=p.zones.find(a=>a.name===name);return p.texts.filter(t=>t.visible&&t.x>=r.x&&t.x<=r.x+r.width&&t.y>=r.y&&t.y<=r.y+r.height).map(t=>t.text).join(' ')},name),
        waitFor,
        scrollIntoViewIfNeeded,
        click: async () => p.mouse.click(...(await center(loc))),
        hover: async () => p.mouse.move(...(await center(loc))),
        tap: async () => p.touchscreen.tap(...(await center(loc))),
        dragTo: async (target) => {
            const end = await center(target)
            await loc.hover()
            await p.mouse.down()
            await p.mouse.move(...end, { steps: 8 })
            await p.mouse.up()
        },
    }
    return loc
}
const message = (p, text) =>
    p.waitForFunction((text) => {
        const h = s.inventoryHud
        return h.hint.includes(text) || (h.feedback.visible && h.feedback.text.includes(text))
    }, text)
module.exports = { zone, message }

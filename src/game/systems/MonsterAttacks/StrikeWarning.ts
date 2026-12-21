import { halfCone, hit, shapeOf, type Strike } from "./StrikeGeometry"

/** Warning of a strike: the same geometry the resolver uses. */
export function drawStrike(g: Phaser.GameObjects.Graphics, s: Strike, stencil = false) {
    if (s.lanes) {
        for (const line of s.lanes) drawStrike(g, { ...line, remaining: s.remaining }, stencil)
        return
    }
    const { origin: o, radius: r, angle: a } = s
    g.lineStyle(3, 0xffc076).fillStyle(0xff3827, 0.16 + 0.35 * (1 - s.remaining / s.duration))
    if (s.regions) {
        for (const poly of s.regions) {
            if (!stencil) g.beginPath()
            g.moveTo(poly[0].x,poly[0].y)
            for (let i=1;i<poly.length;i++) g.lineTo(poly[i].x,poly[i].y)
            g.closePath().fillPath().strokePath()
        }
    } else if (shapeOf(s) === "cone")
        g.beginPath()
            .moveTo(o.x, o.y)
            .arc(o.x, o.y, r, a - halfCone, a + halfCone)
            .closePath()
            .fillPath()
            .strokePath()
    else if (shapeOf(s) === "strip") {
        const x = r * Math.sin(a),
            y = -r * Math.cos(a),
            p = s.points[0]
        if (!stencil) g.beginPath()
        g.moveTo(o.x + x, o.y + y)
            .lineTo(p.x + x, p.y + y)
            .lineTo(p.x - x, p.y - y)
            .lineTo(o.x - x, o.y - y)
            .closePath()
            .fillPath()
            .strokePath()
    } else
        for (const p of s.points) {
            if (stencil) {
                g.moveTo(p.x+r,p.y).arc(p.x,p.y,r,0,Math.PI*2).closePath().fillPath()
                continue
            }
            g.fillCircle(p.x, p.y, r)
                .strokeCircle(p.x, p.y, r)
                .strokeCircle(p.x, p.y, r * (1 - s.remaining / s.duration))
        }
    if (s.spikes && s.remaining < 320) {
        const rise = 1 - s.remaining / 320
        g.fillStyle(0xffe5bc, rise).lineStyle(2, 0x431833, rise)
        for (const { x, y } of s.points) {
            for (const i of [-1, 0, 1]) {
                const base = x + i * 17,
                    top = y + 10 - rise * (64 - Math.abs(i) * 18)
                if (s.regions && !s.regions.some(region => {
                    const piece = {...s, regions:[region]}
                    return hit(piece,{x:base-7,y:y+10}) && hit(piece,{x:base+7,y:y+10}) && hit(piece,{x:base+i*10,y:top})
                })) continue
                g.fillTriangle(base - 7, y + 10, base + 7, y + 10, base + i * 10, top).strokeTriangle(
                    base - 7,
                    y + 10,
                    base + 7,
                    y + 10,
                    base + i * 10,
                    top,
                )
            }
        }
    }
}

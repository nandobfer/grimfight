import { halfCone, hit, shapeOf, type Strike } from "./StrikeGeometry"

/** Warning of a strike: the same geometry the resolver uses. */
export function drawStrike(g: Phaser.GameObjects.Graphics, s: Strike, stencil = false) {
    if (s.lanes) {
        for (const line of s.lanes) drawStrike(g, { ...line, remaining: s.remaining }, stencil)
        return
    }
    const { origin: o, radius: r, angle: a } = s
    g.lineStyle(3, 0xffc076).fillStyle(0xff3827, 0.16 + 0.35 * (1 - s.remaining / s.duration))
    if (!stencil && s.solar) {
        g.lineStyle(4, 0x372265).fillStyle(0xffbe18, .24 + .42 * (1 - s.remaining / s.duration))
        // Each clipped piece is convex. Intersect its edges with the beam axis so
        // even the bright core stops at the shadow of each column.
        const cos = Math.cos(a), sin = Math.sin(a)
        const core = (from:number,to:number) => {
            g.lineStyle(5,0xfffbd4).beginPath().moveTo(o.x+from*cos,o.y+from*sin)
                .lineTo(o.x+to*cos,o.y+to*sin).strokePath()
        }
        if (!s.regions) core(0,s.length)
        else for (const poly of s.regions) {
            let lo = Infinity, hi = -Infinity
            for (let i=0;i<poly.length;i++) {
                const p=poly[i], q=poly[(i+1)%poly.length]
                const h=(p.y-o.y)*cos-(p.x-o.x)*sin, k=(q.y-o.y)*cos-(q.x-o.x)*sin
                if (h*k>0 || h===k) continue
                const t=h/(h-k)
                const d=(p.x-o.x+t*(q.x-p.x))*cos+(p.y-o.y+t*(q.y-p.y))*sin
                lo=Math.min(lo,d)
                hi=Math.max(hi,d)
            }
            if (lo<hi) core(lo,hi)
        }
        g.lineStyle(4,0x372265)
    }
    if (!stencil && s.preparation === 'aegis' && s.aegis) {
        g.lineStyle(4,0xffec85).strokeCircle(o.x,o.y,46).lineStyle(3,0x402459)
    }
    if (!stencil && s.preparation === 'gravity') {
        const phase = (1-s.remaining/s.duration)*3
        g.lineStyle(3,0x81fff8).fillStyle(0x922bea,.3)
        if (!s.regions && s.remaining > .3*s.duration)
            g.strokeCircle(o.x,o.y,r*(1-phase%1))
    }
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

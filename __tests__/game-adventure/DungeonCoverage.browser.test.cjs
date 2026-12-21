const { fillSeed } = require("./lobbyBrowser.cjs")
const { test } = require("node:test")
const { chromium } = require("playwright-core")
const assert = require("node:assert/strict")
const viewport = { width: 1366, height: 768 },
    dir = process.env.ADVENTURE_SHOTS

test("Porta real: mira, passo físico, rajada, passagem e retorno", async (t) => {
    const browser = await chromium.launch({ args: [process.env.WEBGL ? "--enable-unsafe-swiftshader" : "--disable-webgl"] })
    const p = await browser.newPage({ viewport, recordVideo: dir ? { dir, size: viewport } : undefined })
    // SwiftShader runs the lighting pipeline on CPU in headless CI.
    if(process.env.WEBGL) p.setDefaultTimeout(120000)
    const errors = []
    p.on("pageerror", (e) => {
        errors.push(e.message)
        console.error(e.stack)
    })
    t.after(async () => {
        await p.close()
        if (dir) await p.video().saveAs(`${dir}/cobertura.webm`)
        await browser.close()
        assert.deepEqual(errors, [])
    })
    const click = (name) => p.getByRole("button", { name, exact: typeof name === "string" }).click()
    await p.route("https://fonts.googleapis.com/**", (r) => r.abort())
    await p.goto(process.env.PREVIEW_URL || "http://localhost:6193", { waitUntil: "domcontentloaded" })
    await p.evaluate(async () => {
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        EventBus.on("game-ready", (scene) => {
            window.s = scene
            window.h = s.hero
        })
    })
    await click("Jogar")
    await click("Aventura")
    await click(/Laherce/i)
    await fillSeed(p, "42")
    await click(/Iniciar aventura/i)
    await p.waitForFunction(() => window.h?.active)
    const renderer = await p.evaluate(() => {
        s.graphicsQuality.setPreset("low")
        window.d = s.geometry.doors.find((d) => d.bounds.width === 64 && !d.bounds.gate)
        const { x, y } = d.bounds
        window.enemy = s.enemyTeam.getChildren().find(u=>u.name==='skeleton')
        enemy.teleportTo(x + 160, y + 64)
        for (const u of s.enemyTeam.getChildren()) u.frozen = true
        h.teleportTo(x - 80, y + 64)
        s.view = undefined
        window.hp = enemy.health
        window.mapPixel = () => {
            const tex = s.textures.get('adventure-map')
            const project = (p, origin, total, span) => p * 6 / 64 - Math.round(Math.min(total * 6 - span, Math.max(0, origin * 6 / 64 - span / 2)))
            const x = project(enemy.x, h.x, s.layout.width, tex.width)
            const y = project(enemy.y, h.y, s.layout.height, tex.height)
            return [...tex.context.getImageData(x, y, 1, 1).data].slice(0, 3)
        }
        return s.game.renderer.type
    })
    assert.equal(renderer, process.env.WEBGL ? 2 : 1)
    await p.waitForFunction(() => s.geometry.interaction.near === d)
    await p.mouse.move(985, 384)
    await p.keyboard.down("d")
    await p.waitForFunction(() => h.body.right >= d.bounds.x - 1)
    await p.keyboard.up("d")
    assert.ok(await p.evaluate(() => !enemy.visible && !enemy.hud.healthBar.elements.some(o=>o.visible) && !h.target && !enemy.target && !h.control.clearLine(h, enemy)))
    const red = [255, 76, 72]
    assert.notDeepEqual(await p.evaluate(() => mapPixel()), red)
    await p.evaluate(async () => {
        const { Arrow } = await import("/src/game/objects/Projectile/Arrow.ts")
        window.shots = [-0.18, 0, 0.18].map((angle) => new Arrow(s, h.x - 50, h.y, h).fireAtAngle(angle, h.x - 50, h.y))
        s.physics.world.once("worldstep", () => {
            window.first = shots.map((q) => [q.body.center.x, q.body.center.y])
        })
    })
    await p.waitForFunction(() => shots.every((q) => q.lifecycle.hasHitWall))
    assert.ok(await p.evaluate(() => enemy.health === hp && first.every(([x]) => x < d.bounds.x)))
    const pointer = await p.evaluate(() => [
        (d.bounds.x + 32 - s.view.x) * s.camera.zoom,
        (d.bounds.y + 64 - s.view.y) * s.camera.zoom,
    ])
    await p.mouse.move(...pointer)
    await p.waitForFunction(() => s.geometry.interaction.hovered === d)
    if (dir) await p.screenshot({ path: `${dir}/hover.jpg` })
    await p.keyboard.down("e")
    await p.waitForFunction(() => d.open)
    await p.keyboard.up("e")
    await p.waitForFunction(() => enemy.health < hp)
    assert.deepEqual(await p.evaluate(() => mapPixel()), red)
    t.diagnostic(JSON.stringify(await p.evaluate(() => ({ first, door: d.bounds, damage: hp - enemy.health }))))
    await p.keyboard.down("d")
    await p.waitForFunction(() => h.body.x > d.bounds.x + 64)
    await p.keyboard.up("d")
    await p.keyboard.down("a")
    await p.waitForFunction(() => h.body.right < d.bounds.x)
    await p.keyboard.up("a")
    await p.evaluate(() => {
        for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
            const x = Math.floor(enemy.x / 64) + i, y = Math.floor(enemy.y / 64) + j
            const at = { x: x * 64 + 32, y: y * 64 + 32 }
            if (s.layout.free(x, y) && !h.control.clearLine(at, enemy) &&
                !s.geometry.doors.some(({bounds:b}) => at.x >= b.x && at.x <= b.x+b.width && at.y >= b.y && at.y <= b.y+b.height)) {
                h.teleportTo(at.x, at.y)
                return
            }
        }
        throw Error('Sem cobertura próxima')
    })
    await p.waitForFunction(() => enemy.active && !enemy.visible && !h.control.clearLine(h, enemy))
    assert.deepEqual(await p.evaluate(() => mapPixel()), [101, 92, 96]) // remembered stone, no red dot
    // Keep the projectile's lane clear; only the shooter moves behind cover after release.
    await p.evaluate(() => {
        const cover = { x: h.x, y: h.y }
        const archer = s.enemyTeam.getChildren().find(u => u.name === 'skeleton_archer')
        const { x, y } = enemy
        enemy.frozen = archer.frozen = false
        enemy.teleportTo(cover.x, cover.y)
        enemy.frozen = true
        h.teleportTo(x, y)
        archer.teleportTo(x - Math.min(120, archer.calculateAttackRange() * 0.8), y)
        s.reveal()
        if (!archer.control.clearLine(archer, h)) throw Error('Trajeto inicial bloqueado')
        archer.target = h
        archer.attacking = true
        archer.control.behavior.state = 'combat'
        archer.control.beginAttack(h)()
        const arrow = s.projectiles.getChildren().find(q => q.owner === archer && q.active)
        if (!arrow) throw Error('Flecha não lançada')
        const hit = arrow.onHit.bind(arrow)
        arrow.onHit = target => {
            const before = target.health
            const existing = new Set(s.children.list.filter(c => c.front && c.visible))
            hit(target)
            const damage = before - target.health
            window.contact = {
                hero: target === h, hidden: !archer.control.clearLine(archer, h), damage,
                feedback: s.children.list.some(c => c.front && c.visible && !existing.has(c) &&
                    Math.abs(c.x - h.x) <= 2 && c.y === h.y - 54 && c.front.text === String(Math.round(damage)))
            }
        }
        archer.teleportTo(cover.x, cover.y)
        archer.target = undefined
        archer.frozen = true
    })
    await p.waitForFunction(() => window.contact)
    const contact = await p.evaluate(() => window.contact)
    assert.ok(contact.hero && contact.hidden && contact.damage > 0 && contact.feedback, JSON.stringify(contact))
    await p.keyboard.press("Escape")
    await click(/Inspecionar/)
    await p.getByLabel("Mostrar colisões").check()
    if (dir) await p.screenshot({ path: `${dir}/colisoes.jpg` })
    await p.getByLabel("Ir para área").selectOption(await p.evaluate(() => String(s.layout.room("chefe").id)))
    await p.waitForFunction(() => s.encounter.phase === "playing" && s.view)
    assert.ok(
        await p.evaluate(() => {
            const { area: r } = s.layout.room("chefe")
            return h.x >= r.x * 64 && h.x < (r.x + r.width) * 64 && h.y >= r.y * 64 && h.y < (r.y + r.height) * 64
        }),
    )
    const corner = await p.evaluate(async () => {
        const { DungeonLayout } = await import('/src/game/systems/Adventure/Dungeon/DungeonGenerator.ts')
        const { DungeonGeometry } = await import('/src/game/systems/Adventure/Dungeon/DungeonGeometry.ts')
        const { DungeonVisibility } = await import('/src/game/systems/Adventure/Dungeon/DungeonVisibility.ts')
        s.scene.pause()
        const map = new DungeonLayout(36, 30, 1)
        map.carve(1, 1, 6, 4)
        map.cells[2 * map.width + 2] = 0
        const geo = new DungeonGeometry(map)
        s.sight = s.fog.sight = s.minimap.sight = new DungeonVisibility(geo)
        s.minimap.terrain.width = map.width * 6
        s.minimap.terrain.height = map.height * 6
        s.minimap.revision = -1
        // Use the real stone layer for the synthetic corner, away from the loaded boss room.
        s.rig.map = map
        s.rig.chunks.set('dungeon:0:0', s.rig.compose(0, 0, 'corner'))
        h.setPosition(96, 80)
        const archer = s.enemyTeam.getChildren().find(u => u.name === 'skeleton_archer')
        archer.setPosition(250, 144)
        s.view = { x:0, y:0, width:512, height:384 }
        s.reveal()
        h.control.aim = { origin:h, walls:geo, command:{aimX:154, aimY:64}, range:h.calculateAttackRange(),
            halfAngle:Math.PI/9, view:s.view, alignment:0.8, margin:0 }
        h.target = h.control.eligible(archer) ? archer : undefined
        let marked = false
        const ellipse = s.marker.strokeEllipse.bind(s.marker)
        s.marker.strokeEllipse = (x,y,...args) => {
            marked = x === archer.x && y === archer.y + 10
            return ellipse(x,y,...args)
        }
        s.drawMarkers()
        s.fog.sync(s.view,h)
        s.minimap.sync(h,true)
        const {image,texture} = s.fog
        const alpha = (x,y) => texture.context.getImageData((x-image.x)/image.scaleX,(y-image.y)/image.scaleY,1,1).data[3]
        const initial = [archer.visible, !!h.target, marked, alpha(250,144)<255, alpha(250,145)<255, alpha(224,160)===255]
        h.setPosition(96,104)
        s.reveal()
        s.fog.sync(s.view,h)
        s.minimap.sync(h,true)
        const pixel = (x,y) => [...texture.context.getImageData((x-image.x)/image.scaleX,(y-image.y)/image.scaleY,1,1).data]
        const mini = (x,y) => [...s.minimap.texture.context.getImageData(x*6/64,y*6/64,1,1).data]
        const terrain = s.minimap.terrain.getContext('2d')
        return { initial, hidden: !archer.visible, seen: pixel(250,144), unknown: pixel(224,160),
            remembered: [...terrain.getImageData(23,13,1,1).data],
            mapped: mini(250,144), unmapped: mini(224,160), blank: mini(320,256) }
    })
    assert.deepEqual(corner.initial, [true,true,true,true,true,true])
    assert.ok(corner.hidden)
    assert.equal(corner.seen[3],255)
    assert.deepEqual(corner.unknown,[5,4,10,255])
    assert.notDeepEqual(corner.seen,corner.unknown)
    assert.deepEqual(corner.unmapped,corner.blank)
    assert.deepEqual(corner.remembered,[101,92,96,255])
    // This minimap pixel also spans a sliver of currently lit floor above the shadow.
    assert.ok(corner.mapped[0] >= corner.remembered[0] && corner.mapped[0] < 181)
})

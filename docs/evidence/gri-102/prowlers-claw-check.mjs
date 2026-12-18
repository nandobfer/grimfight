// Run against pnpm dev-nolog with playwright-core and Chromium available:
// GF_URL=http://localhost:8080 pnpm exec node docs/evidence/gri-102/prowlers-claw-check.mjs
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const { chromium } = createRequire(import.meta.url)('playwright-core')
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
    for (const scenario of ['growth', 'approaching wall', 'smaller target', 'right wall', 'walking target', 'moving target', 'double kill']) {
        const page = await browser.newPage({ baseURL: process.env.GF_URL, viewport: { width: 1280, height: 800 } })
        await page.addInitScript(() => {
            Object.defineProperty(Object.prototype, 'removeCanvas', {
                configurable: true,
                set(value) {
                    Object.defineProperty(this, 'removeCanvas', { value, writable: true, configurable: true })
                    if (this.scene && this.textures && this.anims) window.game102 = this
                },
            })
            Object.defineProperty(window, 'scene102', { get: () => window.game102?.scene.getScenes(true)[0] })
        })
        await page.goto('/')
        await page.getByRole('button', { name: 'Nova Masmorra' }).click()
        await page.waitForFunction(() => window.scene102?.sys.settings.key === 'Game' && window.scene102.canPrepare())
        await page.evaluate(async () => {
            const { CharacterRegistry } = await import('/src/game/creature/CharacterRegistry.ts')
            const { MonsterRegistry } = await import('/src/game/creature/monsters/MonsterRegistry.ts')
            const { ProwlersClaw } = await import('/src/game/systems/Items/artifact/ProwlersClaw.ts')
            const s = window.scene102
            for (const team of [s.playerTeam, s.enemyTeam]) {
                for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
            }
            // Isolate the item from autonomous attacks. Physics, tweens, damage and rendering run normally.
            const add = (team, unit) => {
                team.add(unit)
                unit.refreshStats()
                unit.update = () => {}
            }
            const holder = CharacterRegistry.create('zairon', s, 'gri102')
            add(s.playerTeam, holder)
            holder.equipItem(new ProwlersClaw(s))
            for (let i = 0; i < 4; i++) add(s.enemyTeam, MonsterRegistry.create('zombie', s))
            s.requestStartRound()
        })
        await page.waitForFunction(() => window.scene102.state === 'fighting')
        const result = await page.evaluate(async scenario => {
            const moving = scenario !== 'double kill'
            const walking = scenario === 'walking target'
            const s = window.scene102
            const [holder] = s.playerTeam.getChildren()
            const [victim, current, distant, near] = s.enemyTeam.getChildren()
            const target = moving ? distant : near
            // Leave enough headroom for the full vertical offset of the larger body.
            const verticalOffset = scenario === 'smaller target' || scenario === 'approaching wall'
            const y = verticalOffset || scenario === 'growth' ? s.arenaBounds.top + 170 : s.scale.height * 0.4
            for (const [unit, x, hp, max] of [[victim, 220, 1, 500], [current, 400, 100, 200], [distant, 650, 200, 1000], [near, 140, 160, 400]]) {
                unit.body.reset(x, y)
                unit.health = hp
                unit.maxHealth = max
                unit.shield = 0
                unit.hud.showHealth()
            }
            holder.body.reset(100, y)
            holder.target = current
            const moves = [], hits = []
            const now = () => s.combatClock.nowMs
            const distance = () => Math.hypot(holder.x - target.x, holder.y - target.y)
            const particles = () => s.children.list.filter(o => o.type === 'ParticleEmitter' && o.texture.key === 'blood')
            const text = () => s.children.list.filter(o => o.type === 'Container' && o.visible && o.alpha > 0)
            const initial = target.health
            let before, seen, visual
            holder.on('move', () => {
                moves.push({ at: now(), distance: distance(), hp: target.health, wallGap: s.arenaBounds.right - holder.body.right })
                before = new Set(text())
                seen = new Set(particles().flatMap(o => o.alive))
            })
            holder.on('afterAttack', enemy => {
                hits.push({ at: now(), correct: enemy === target, distance: distance(), hp: target.health })
                const { x, y } = target
                window.game102.events.once('postrender', () => {
                    const number = text().find(o => !before.has(o) && Math.abs(o.x - x) <= 3 && Math.abs(o.y - y + 18) <= 2)
                    visual = {
                        layers: number?.list.map(t => ({ text: t.text, visible: t.visible && t.alpha > 0 && t.scaleX > 0 && number.scaleX > 0 })),
                        blood: particles().some(o => o.visible && o.alpha > 0 && o.scaleX > 0 && o.alive.some(p =>
                            !seen.has(p) && p.alpha > 0 && p.scaleX > 0 && Math.hypot(p.x - x, p.y - y) < 2)),
                    }
                })
            })
            const jump = () => s.tweens.getTweensOf(holder).find(t => t.data.some(d => d.key === 'x'))
            if (scenario === 'growth') {
                holder.setScale(1)
                holder.body.updateFromGameObject()
                distant.body.reset(s.arenaBounds.right - holder.body.width / 2 - 68, y)
                distant.randomPointAround = () => ({ x: distant.x + 68, y: distant.y })
            } else if (verticalOffset) {
                holder.setScale(1.5)
                distant.setScale(1)
                holder.body.updateFromGameObject()
                distant.body.updateFromGameObject()
                const inset = scenario === 'approaching wall' ? 32 : 0
                distant.body.reset(s.arenaBounds.right - distant.body.width / 2 - inset, y)
                distant.randomPointAround = () => ({ x: distant.x, y: distant.y - 90 })
            } else if (scenario === 'right wall') {
                const { bodyExtentsOf } = await import('/src/game/systems/Movement/ArenaBounds.ts')
                distant.body.reset(s.arenaBounds.right - bodyExtentsOf(holder).right - 100, y)
                distant.randomPointAround = () => ({ x: distant.x + 85, y: distant.y })
            } else if (walking) {
                distant.body.reset(530, y)
                distant.randomPointAround = () => ({ x: distant.x - 85, y: distant.y })
            }
            const startX = distant.x
            let landingShift
            if (verticalOffset || scenario === 'growth') {
                const reset = holder.body.reset.bind(holder.body)
                holder.body.reset = (x, y) => {
                    landingShift ??= Math.hypot(holder.x - x, holder.y - y)
                    return reset(x, y)
                }
            }
            victim.takeDamage(10000, holder, 'true')
            const first = jump().data[0].duration
            if (moving) {
                holder.target = near
                if (scenario === 'growth') {
                    jump().once('update', () => holder.setScale(holder.scale * 1.5))
                } else if (scenario === 'smaller target') {
                    jump().on('update', (tween, key) => {
                        if (key === 'y') distant.body.reset(startX, y + 24 * tween.data[1].progress)
                    })
                } else if (walking || scenario === 'right wall' || scenario === 'approaching wall') {
                    // Advance the walker before landing even when a slow frame completes the tween.
                    const travel = walking ? 32 : 24
                    jump().on('update', (tween, key) => {
                        if (key === 'x') distant.body.reset(startX + travel * tween.data[0].progress, y)
                    })
                } else jump().once('update', () => distant.body.reset(340, y + 180))
            }
            else distant.takeDamage(10000, holder, 'true')
            const second = jump().data[0].duration
            await new Promise(resolve => s.time.delayedCall(first + second + 500, resolve))
            return { first, second, initial, moves, hits, visual, landingShift, finalDistance: distance(), currentHP: current.health, dx: distant.x - startX, dy: distant.y - y }
        }, scenario)
        console.log(scenario, JSON.stringify(result))
        const { moves, hits, initial, visual } = result
        assert.equal(moves.length, 1)
        if (scenario === 'double kill') assert.ok(result.first > result.second)
        if (scenario === 'growth' || scenario === 'approaching wall') {
            assert.ok(Math.abs(moves[0].wallGap) < 0.001 && result.landingShift < 0.001)
            assert.ok(Math.abs(moves[0].distance - (scenario === 'growth' ? 52 : 90)) < 0.001)
        }
        if (scenario === 'smaller target') {
            assert.equal(result.dy, 24)
            assert.ok(result.landingShift < 0.001)
            assert.ok(Math.abs(moves[0].wallGap) < 0.001 && Math.abs(moves[0].distance - 16) < 0.001)
        }
        if (scenario === 'right wall') {
            assert.equal(result.dx, 24)
            assert.ok(Math.abs(moves[0].wallGap) < 0.001 && Math.abs(moves[0].distance - 76) < 0.001)
        }
        if (scenario === 'walking target') assert.ok(result.dx > 5 && Math.abs(moves[0].distance - 85) < 0.001)
        if (scenario === 'moving target') assert.ok(result.dx < -250)
        assert.equal(hits.length, 1)
        assert.ok(hits[0].correct && hits[0].distance <= 90.001 && result.finalDistance <= 90.001)
        assert.equal(result.currentHP, 100)
        assert.ok(moves.every(move => move.hp === initial))
        assert.ok(Number.isFinite(hits[0].at) && hits[0].at === moves.at(-1).at && hits[0].hp < initial)
        assert.equal(visual.layers.length, 2)
        assert.ok(visual.layers.every(layer => layer.visible && layer.text === String(Math.round(initial - hits[0].hp))))
        assert.ok(visual.blood)
        await page.close()
    }
} finally {
    await browser.close()
}

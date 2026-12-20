import "../support/skeletonRuntime"
import { afterEach, expect, it, vi } from "vitest"
import "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { IceShard } from "../../src/game/objects/Projectile/IceShard"
import { iceVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { Blizzard } from "../../src/game/fx/Blizzard"
import { fxTextures } from "../support/fxTextures"
import { EventBus } from "../../src/game/tools/EventBus"
import { createCombatArena } from "../support/combatArena"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

it.each([iceVisuals.iceshard, iceVisuals.renoLance])("tracks the actual velocity through all octants for $id", (visual) => {
    const { scene, addPlayer } = createCombatArena()
    const mage = addPlayer(CharacterRegistry.create("jadis", scene, "a"))
    const shard = new IceShard(scene, 10, 20, mage, undefined, visual)
    const rotation = vi.spyOn(shard, "setRotation")
    for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4
        Object.assign(shard.body!.velocity, { x: Math.cos(angle), y: Math.sin(angle) })
        shard.preUpdate(i, 16)
        expect(Math.cos(rotation.mock.calls.at(-1)![0]! - angle)).toBeCloseTo(1)
    }
    shard.destroy()
})

it("keeps the default shard for Jadis and Skeleton Cryomancer", () => {
    const { scene, addPlayer, addEnemy, overlaps } = createCombatArena()
    const jadis = addPlayer(CharacterRegistry.create("jadis", scene, "mage"))
    const cryomancer = addEnemy(MonsterRegistry.create("skeleton_cryomancer", scene), 180, 0)
    jadis.target = cryomancer
    cryomancer.target = jadis
    jadis.landAttack()
    cryomancer.landAttack()
    const shots = new Set(overlaps.map(o => o.projectile).filter(p => p instanceof IceShard))
    expect(shots.size).toBe(2)
    for (const shot of shots) {
        expect(shot.sprite).toBe(iceVisuals.iceshard.textureKey)
        shot.destroy()
    }
})

// Record the actual Sprite setters on physics registration, before visual initialization.
function trackIceBodies(scene: ReturnType<typeof createCombatArena>["scene"]) {
    Object.assign(scene.physics.add, {
        existing(sprite: IceShard | Blizzard) {
            if (!(sprite instanceof IceShard || sprite instanceof Blizzard)) return
            const data = fxTextures.get(sprite.sprite)!.customData
            const { w, h } = data.frames[data.animations.play[0]].sourceSize
            Object.assign(sprite, {
                width: w, height: h,
                setOrigin(x: number, y: number) {
                    Object.assign(sprite, { originX: x, originY: y, displayOriginX: x * w, displayOriginY: y * h })
                    return sprite
                },
                setSize(width: number, height: number) {
                    Object.assign(sprite.body!, { sourceWidth: width, sourceHeight: height })
                    return sprite
                },
                setOffset(x: number, y: number) {
                    Object.assign(sprite.body!, { offset: { x, y } })
                    return sprite
                },
            })
            Object.defineProperty(sprite, "displayWidth", { get: () => w * sprite.scaleX })
        },
    })
}

function expectBody(sprite: IceShard | Blizzard, size: number, start: number) {
    const body = sprite.body as Phaser.Physics.Arcade.Body
    expect(body.sourceWidth * sprite.scaleX).toBeCloseTo(size, 6)
    expect(body.sourceHeight * sprite.scaleY).toBeCloseTo(size, 6)
    expect((body.offset.x - sprite.displayOriginX) * sprite.scaleX).toBeCloseTo(start, 6)
    expect((body.offset.y - sprite.displayOriginY) * sprite.scaleY).toBeCloseTo(start, 6)
}

it("installs the centered storm on Jadis's cast and scales its edges with the cast factor", () => {
    const { scene, addPlayer, addEnemy, overlaps } = createCombatArena()
    const mage = addPlayer(CharacterRegistry.create("jadis", scene, "a"))
    const target = addEnemy(MonsterRegistry.create("skeleton", scene), 240, 130)
    trackIceBodies(scene)
    mage.target = target
    mage.castAbility()
    const storm = overlaps.find(o => o.projectile instanceof Blizzard)!.projectile as Blizzard
    expectBody(storm, 384, -192)
    storm.destroy()
    const small = new Blizzard(mage, target, 1, 1)
    expectBody(small, 192, -96)
    small.destroy()
})

it("Reno fifth shot pierces two targets once each", () => {
    const { scene, addPlayer, addEnemy, overlaps } = createCombatArena()
    const reno = addPlayer(CharacterRegistry.create("reno", scene, "a"))
    const enemies = [60, 90].map((x) => addEnemy(MonsterRegistry.create("skeleton", scene), x, 0))
    reno.target = enemies[0]
    trackIceBodies(scene)
    for (let i = 0; i < 5; i++) reno.landAttack()
    const shots = [...new Set(overlaps.map((o) => o.projectile).filter((o) => o instanceof IceShard))]
    expect(shots).toHaveLength(5)
    const big = shots[4]
    expect(shots.map(s => s.sprite)).toEqual([...Array(4).fill("fx-iceshard"), "fx-reno-frost-lance"])
    expect(big.destroyOnWallHit).toBe(true)
    for (const shot of shots.slice(0, 4)) expectBody(shot, 1.44, -7.2)
    expectBody(big, 36, -18)
    expect(big.scaleX).toBeGreaterThan(shots[0].scaleX)
    const { meta } = fxTextures.get(big.sprite)!.customData
    const tip = big.width * meta.anchor.x + 15 * meta.resolution
    expect((tip - big.displayOriginX) * big.scaleX).toBeCloseTo(18, 6)
    expect(big.speed).toBeGreaterThan(shots[0].speed)
    const hit = overlaps.find((o) => o.projectile === big && o.group?.contains(enemies[0]))!
    for (const unit of enemies) {
        const damage = vi.spyOn(unit, "takeDamage")
        hit.callback(big, unit)
        hit.callback(big, unit)
        expect(damage).toHaveBeenCalledOnce()
        expect(damage.mock.calls[0][2]).toBe("cold")
        expect(big.active).toBe(true)
    }
    shots.forEach((s) => s.destroy())
})

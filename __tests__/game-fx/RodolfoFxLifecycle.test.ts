import { it, expect, vi } from "vitest"
import { FakeScene, FakeSprite } from "../support/fakePhaser"
import { installChainScene } from "../support/chainScene"
import blast from "../../public/assets/particles/rig/rodolfo-nuclear-blast.json"
vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
const { RodolfoNukeFx } = await import("../../src/game/fx/RodolfoNukeFx")

it.each(["complete", "shutdown", "reset", "idle", "sprite", "long", "lethal"])("keeps nuclear damage on the eased clock: %s", (mode) => {
    const scene = new FakeScene(),
        fx = installChainScene(scene)
    const origin = { x: 132, y: 87 }
    const sprite = Object.assign(new FakeSprite(scene), {
        frame: "",
        setTexture(key: string, frame: string) {
            this.texture = key
            this.frame = frame
        },
        setFrame(frame: string) { this.frame = frame },
    })
    Object.assign(scene.add, {
        zone: () => new FakeSprite(scene),
        sprite: (x: number, y: number) => Object.assign(sprite, { x, y }),
    })
    const damage = 15
    const enemy = { x: origin.x + 100, y: origin.y, health: damage, active: true, canBeTargeted: true, takeDamage: vi.fn() }
    const caster = {
        scene,
        active: true,
        getEnemyTeam: () => ({ getChildren: () => [enemy] }),
        calculateDamage: (value: number) => ({ value, crit: false }),
    }
    const before = scene.snapshot()
    new RodolfoNukeFx(caster as never, origin.x, origin.y, damage, 50, "nuke")
    const timer = fx.counter(),
        tick = (v: number) => timer.onUpdate({ getValue: () => v })
    expect(timer.ease).toBe("Sine.easeIn")
    tick(320 / timer.duration - 0.0001)
    expect(enemy.takeDamage).not.toHaveBeenCalled()
    caster.active = false
    enemy.x = origin.x + 50
    if (mode === "shutdown") scene.events.emit("shutdown")
    if (mode === "reset") scene.perRoundFx.clear(true, true)
    if (mode === "idle") scene.events.emit("gamestate", "idle")
    if (mode === "sprite") sprite.destroy()
    if (mode === "lethal") {
        expect(sprite.texture).toBe("fx-rodolfo-nuclear-ignition")
        expect(enemy.health).toBe(damage)
        // Observe the rendered frame before the lethal hit registers its cleanup.
        scene.events.once("render", () => {
            expect(enemy.health).toBe(0)
            expect(sprite).toMatchObject({ ...origin, active: true, visible: true, texture: "fx-rodolfo-nuclear-blast", frame: blast.animations.play[0] })
        })
        enemy.takeDamage.mockImplementation((amount: number) => {
            enemy.health -= amount
            if (enemy.health > 0) return
            Object.assign(scene, { roundFlow: { isEnding: true } })
            scene.events.emit("gamestate", "idle")
        })
    }
    tick(mode === "long" ? 1 : 320 / timer.duration)
    if (mode === "lethal") {
        expect(sprite.active).toBe(true)
        scene.events.emit("render")
        expect(sprite.destroyed).toBe(true)
    }
    tick(1)
    expect(enemy.takeDamage).toHaveBeenCalledTimes(["complete", "sprite", "long", "lethal"].includes(mode) ? 1 : 0)
    timer.onComplete()
    expect(scene.snapshot()).toEqual(before)
    expect(sprite.destroyed).toBe(true)
})

import { expect, it, vi } from "vitest"
import { projectileScene, Zone } from "../support/projectileArcade"
import type { Creature } from "../../src/game/creature/Creature"
import { HolyShield } from "../../src/game/objects/Projectile/HolyShield"
import atlas from "../../public/assets/particles/rig/holy-shield.json"

it.each([1, 2, 3, 4])("resolves the first overlap, then the closest eligible targets among %i", (count) => {
    const { scene, world } = projectileScene("holy_shield", atlas, false)
    const hits: number[] = []
    const targets = Array.from({ length: count }, (_, i) =>
        Object.assign(new Zone(scene, 150 + i * 60, 200, 20, 20), {
            takeDamage: (value: number, _owner: Creature, type: string, crit: boolean) => {
                expect([value, type, crit]).toEqual([17, "holy", true])
                hits.push(i)
            },
        }),
    )
    const team = Object.assign(targets.slice(1), { minions: [targets[0]], getChildren: () => targets })
    world.enable(targets, 1)
    Object.assign(scene.physics.add, { overlap: world.addOverlap.bind(world) })
    const owner = {
        getEnemyTeam: () => team,
        calculateDamage: (_value: number, crit: boolean) => ({ value: 17, crit }),
    } as unknown as Creature
    const shot = new HolyShield(scene, 100, 200, owner)
    const burns = vi.spyOn(shot, "burn").mockImplementation(() => {})
    shot.critGuaranteed = shot.applyBurn = true
    shot.fire(targets[count - 1] as unknown as Creature, 100, 200)
    try {
        for (let step = 0; step < 80 && shot.active; step++) {
            world.update((step * 1000) / 60, 1000 / 60)
            world.postUpdate()
        }
        expect(hits).toEqual(targets.slice(0, 3).map((_, i) => i))
        expect(burns.mock.calls.map(([target]) => targets.indexOf(target as unknown as (typeof targets)[number]))).toEqual(hits)
        expect(shot.active).toBe(false)
    } finally {
        shot.destroy()
        targets.forEach((t) => t.destroy())
        world.destroy()
    }
})

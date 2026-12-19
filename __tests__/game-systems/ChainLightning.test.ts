import { expect, it, vi } from "vitest"
import { ChainLightning } from "../../src/game/systems/ChainLightning/ChainLightning"
import { ChainLightningFx } from "../../src/game/fx/ChainLightningFx"
vi.mock("../../src/game/fx/ChainLightningFx", () => ({ ChainLightningFx: vi.fn() }))

function setup() {
    const enemy = (x: number) => ({ x, y: 0, active: true, canBeTargeted: true, takeDamage: vi.fn() })
    const primary = enemy(50),
        summon = enemy(60),
        tie = enemy(40),
        far = enemy(200)
    const scene = { state: "fighting" }
    const children = vi.fn((include: boolean) => [
        primary,
        { ...enemy(51), active: false },
        { ...enemy(52), canBeTargeted: false },
        ...(include ? [summon, summon] : []),
        tie,
        far,
    ])
    const caster = {
        scene,
        x: 0,
        y: 20,
        active: true,
        getEnemyTeam: () => ({ getChildren: children }),
        calculateDamage: vi.fn((value: number) => ({ value, crit: value === 60 })),
    }
    const config = { damage: 120, ratio: 0.5, limit: 3, source: "chain" }
    return { primary, summon, tie, far, scene, caster, config, run: () => ChainLightning.strike(caster as never, primary as never, config) }
}

it("freezes the route before damage, includes summons once, breaks ties by team order and rolls per contact", () => {
    const { primary, summon, tie, far, caster, scene, config, run } = setup()
    primary.takeDamage.mockImplementation(() => {
        caster.x = 500
        summon.x = 800
    })
    run()
    ;[primary, summon, tie].forEach((target, index) => {
        const damage = config.damage * config.ratio ** index
        expect(target.takeDamage).toHaveBeenCalledExactlyOnceWith(damage, caster, "lightning", index === 1, true, config.source)
    })
    expect(caster.calculateDamage).toHaveBeenCalledTimes(config.limit)
    expect(far.takeDamage).not.toHaveBeenCalled()
    expect(ChainLightningFx).toHaveBeenLastCalledWith(scene, { x: 0, y: 20 }, [
        { x: 50, y: 0 },
        { x: 60, y: 0 },
        { x: 40, y: 0 },
    ])
})

it("tracks only actual Rodolfo contacts without reordering the frozen route", () => {
    const { primary, summon, tie, caster, config, scene } = setup()
    primary.takeDamage.mockImplementation(() => {
        summon.active = false
        tie.x = 400
    })
    ChainLightning.strike(caster as never, primary as never, { ...config, visual: "rodolfo" })
    expect(ChainLightningFx).toHaveBeenLastCalledWith(
        scene,
        { x: 0, y: 20 },
        [
            { x: 50, y: 0 },
            { x: 40, y: 0 },
        ],
        { follow: [caster, primary, tie] },
    )
    expect(summon.takeDamage).not.toHaveBeenCalled()
    expect(tie.takeDamage).toHaveBeenCalledOnce()
})

it("skips deactivated links and stops immediately when damage ends combat", () => {
    const { primary, summon, tie, far, scene, config, run } = setup()
    config.limit = 4
    primary.takeDamage.mockImplementation(() => {
        summon.active = false
    })
    tie.takeDamage.mockImplementation(() => {
        scene.state = "idle"
    })
    run()
    run()
    expect(primary.takeDamage).toHaveBeenCalledOnce()
    expect(summon.takeDamage).not.toHaveBeenCalled()
    expect(tie.takeDamage).toHaveBeenCalledOnce()
    expect(far.takeDamage).not.toHaveBeenCalled()
})

import { expect, it, vi } from "vitest"
import { setup } from "../support/bolor"
it("o custo visual estabiliza e a contagem continua até a morte do hóspede", () => {
    const { a, z, scene, spores } = setup()
    const sprites = vi.spyOn(scene.add, "sprite")
    a.manaLocked = true
    for (let i = 0; i < 30; i++) a.landAttack()
    expect(spores()[0].count).toBe(30)
    const caps = sprites.mock.results.filter((_, i) => sprites.mock.calls[i][2] === "fx-bolor-cap")
    expect(caps.length).toBeGreaterThan(0)
    expect(caps.length).toBeLessThan(30)
    z.takeDamage(z.health * 10, a, "true")
    expect(spores()).toEqual([])
    expect(caps.every((r) => !r.value.active)).toBe(true)
})
it("oculta a infestação e encerra os ouvintes ao sair da cena", () => {
    const { a, z, scene, spores } = setup()
    const count = scene.events.listenerCount("postupdate")
    const sprites = vi.spyOn(scene.add, "sprite")
    a.landAttack()
    z.visible = false
    scene.events.emit("postupdate")
    const cap = sprites.mock.results[sprites.mock.calls.findIndex((c) => c[2] === "fx-bolor-cap")].value
    expect(cap.visible).toBe(false)
    scene.events.emit("shutdown")
    expect(spores()).toEqual([])
    expect(cap.active).toBe(false)
    expect(scene.events.listenerCount("postupdate")).toBe(count)
})

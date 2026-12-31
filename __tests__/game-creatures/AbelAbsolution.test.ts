import { it, expect, vi } from "vitest"
import { arena } from "../support/abel"
import { absolutionRadius } from "../../src/game/creature/classes/AbelFormulas"

it.each([0,1])("rola uma vez, borda +%i, contato somente no principal", offset => {
    const {a,z,s,overlaps} = arena()
    a.empowered = true
    z.health = 0
    a.landAttack()
    expect(a.empowered).toBe(true)
    z.health = 10000
    s.x = z.x + absolutionRadius + offset
    const roll = vi.spyOn(a, "calculateDamage").mockReturnValue({value:400,crit:true})
    const primary = vi.spyOn(z,"takeDamage"), secondary = vi.spyOn(s,"takeDamage")
    const hit = vi.spyOn(a,"onHit")
    a.landAttack()
    expect(a.empowered).toBe(false)
    expect(roll).toHaveBeenCalledTimes(1)
    expect(hit).toHaveBeenCalledTimes(1)
    expect(primary).toHaveBeenCalledWith(400,a,"holy",true,true,"Absolvição","basic-attack")
    expect(secondary).toHaveBeenCalledTimes(offset ? 0 : 1)
    if (!offset) expect(secondary).toHaveBeenCalledWith(400,a,"holy",true,true,"Absolvição")
    a.landAttack()
    expect(primary.mock.calls.at(-1)?.[2]).toBe("normal")
    expect(overlaps).toHaveLength(0)
})

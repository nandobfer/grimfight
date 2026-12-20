import { it, expect, vi } from "vitest"
import { AdventureCombatState } from "../../src/game/systems/Adventure/AdventureCombatState"
import type { Creature } from "../../src/game/creature/Creature"

function member() {
    const combatClock = { nowMs: 0 },
        enemyTeam = { minions: {} }
    const emit = vi.fn(),
        expire = vi.fn()
    const unit = { active: true, health: 10, emit, scene: { state: "fighting", combatClock, enemyTeam } }
    const state = new AdventureCombatState(unit as unknown as Creature, expire)
    const attack = () => state.contact({ team: enemyTeam } as Creature)
    const advance = (dt: number) => {
        combatClock.nowMs += dt
        state.advance()
    }
    return { unit, state, expire, emit, attack, advance, combatClock }
}

it("fecha antes do evento no limite, inclusive sem update intermediário", () => {
    const a = member(),
        b = member()
    a.advance(123.5)
    a.attack()
    expect(a.emit).not.toHaveBeenCalled()
    a.advance(4999)
    a.attack()
    expect(a.state.generation).toBe(1)
    a.combatClock.nowMs += 5000
    a.attack()
    expect(a.expire).toHaveBeenCalledOnce()
    expect(a.state.generation).toBe(2)
    expect(b.state.fighting).toBe(false)
    a.advance(8000)
    expect(a.state.fighting).toBe(false)
    expect(a.expire).toHaveBeenCalledTimes(2)
})
it("ignora aliados e suspende ganhos, sem parar o prazo durante a morte", () => {
    const a = member()
    a.state.contact({ team: {} } as Creature)
    expect(a.state.fighting).toBe(false)
    a.attack()
    a.advance(0)
    a.unit.active = false
    a.advance(4000)
    a.attack()
    expect(a.emit).not.toHaveBeenCalled()
    a.unit.active = true
    a.advance(999.5)
    expect(a.emit).toHaveBeenCalledWith("adventure-combat-time", 999.5, false)
    a.unit.active = false
    a.advance(0.5)
    expect(a.expire).toHaveBeenCalledOnce()
})

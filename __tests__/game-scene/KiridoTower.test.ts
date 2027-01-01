import {it,expect} from 'vitest'
import {duel} from '../support/kirido'
import {CharacterRegistry} from '../../src/game/creature/CharacterRegistry'
import {Kirido} from '../../src/game/creature/classes/Kirido'
it('offers a single Kirido, hydrates a levelled bench offer and resets the temporary stance',()=>{
    const {scene,u}=duel(),def=CharacterRegistry.definition('kirido')
    expect(def.sheet(1)).toMatchObject({maxHealth:340,attackDamage:40,abilityPower:50,attackSpeed:1.15,armor:5})
    expect(def.describe(1)).toContain('55 de dano físico')
    expect(CharacterRegistry.getAllRegistered()).not.toContain('kirido_dual')
    const other=CharacterRegistry.load(def.offerDto('bench',2),scene)
    expect(other).toBeInstanceOf(Kirido);expect(other.level).toBe(2)
    u.gainMana(100);expect(u.remaining).toBeGreaterThan(0)
    const dto=u.getDto();expect(dto).not.toHaveProperty('dual')
    const restored=CharacterRegistry.load(dto,scene) as Kirido
    expect(restored.remaining).toBe(0);expect(restored.id).toBe(u.id)
})

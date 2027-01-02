import {it,expect,vi} from "vitest"
import {nest} from "../support/filomena"
import {FilomenaProjectile} from "../../src/game/objects/Projectile/FilomenaProjectile"
import {CharacterRegistry} from "../../src/game/creature/CharacterRegistry"
it("evolui no disparo, mesmo sem acerto, e separa eliminações próprias",()=>{
    const {u,enemy,add,addPlayer,scene}=nest()
    const ally=addPlayer(CharacterRegistry.create("kirido",scene,"second"))
    const bystander=add(250)
    add(350)
    vi.spyOn(u,"rollDestiny").mockReturnValue(6)
    u.setPoints(19)
    u.landAttack()
    expect(u.evolution.points).toBe(25)
    expect(u.evolution.form.index).toBe(1)
    enemy.health=1
    u.castAbility()
    expect(u.evolution.points).toBe(35)
    bystander.health=1
    bystander.takeDamage(50,ally,"true")
    expect(u.evolution.points).toBe(35)
})
it("só o disparo conta e só a vítima recebe o impacto",()=>{
    const {u,enemy,add}=nest(),other=add(16)
    const roll=vi.spyOn(u,"rollDestiny").mockReturnValue(6)
    const shot=vi.spyOn(FilomenaProjectile.prototype,"fire")
    u.target=undefined
    u.mana=u.maxMana
    u.startCastingAbility()
    u.landAttack()
    expect(u.mana).toBe(u.maxMana)
    expect(roll).not.toHaveBeenCalled()
    u.target=enemy
    u.landAttack()
    expect(roll).toHaveBeenCalledExactlyOnceWith(6)
    const dart=shot.mock.contexts[0]
    dart.onHit(other)
    expect(other.health).toBe(other.maxHealth)
    enemy.health=1
    dart.onHit(enemy)
    expect(u.evolution.points).toBe(16)
    expect(dart.active).toBe(false)
})
it("cuspe mantém o poder da conjuração",()=>{
    const {u,enemy}=nest()
    const shot=vi.spyOn(FilomenaProjectile.prototype,"fire")
    u.startCastingAbility()
    const spit=shot.mock.contexts.at(-1)!
    u.setPoints(100)
    const hit=vi.spyOn(enemy,"takeDamage")
    spit.onHit(enemy)
    expect(hit.mock.calls[0][0]).toBe(75)
})

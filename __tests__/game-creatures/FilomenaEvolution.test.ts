import {it,expect,vi} from "vitest"
import {nest} from "../support/filomena"
import {FilomenaProjectile} from "../../src/game/objects/Projectile/FilomenaProjectile"

it("mede os patamares em combate controlado curto e prolongado, sem eliminações",()=>{
    const {u,scene}=nest()
    const flights=vi.spyOn(FilomenaProjectile.prototype,"fire")
    vi.spyOn(u,"rollDestiny").mockReturnValue(5)
    const transitions:number[]=[]
    let previous=0
    for(let i=1;i<=24;i++){
        scene.combatClock.advance(1000/u.attackSpeed)
        u.landAttack()
        flights.mock.contexts[i-1].destroy()
        if(previous!==u.evolution.form.index){
            transitions.push(i)
            previous=u.evolution.form.index
        }
        if(i===3)expect(previous).toBe(0)
    }
    expect(transitions).toEqual([4,10,20])
    expect(u.evolution.form.extra).toBe(4)
    flights.mockRestore()
})

it.each([[19,0,0],[20,25,0],[49,25,0],[50,60,0],[99,60,0],[100,120,0],[104,120,0],[105,120,1],[1105,120,201]])("substitui o bônus aos %i pontos",(p,b,e)=>{
    const {u}=nest()
    u.health=u.maxHealth-20
    u.setPoints(p)
    u.setPoints(p)
    expect(u.maxHealth).toBeCloseTo(275*(1+b/100))
    expect(u.health).toBeCloseTo(u.maxHealth-20)
    expect(u.abilityPower).toBeCloseTo(50*(1+(b+e)/100))
    expect(u.attackDamage).toBeCloseTo(25*(1+b/100))
    u.refreshStats()
    expect(u.health).toBeCloseTo(u.maxHealth-20)
})
it("separa amplificação final, equipamentos e evolução",()=>{
    const {u}=nest()
    u.attributes.damage.set({},{flat:30,percent:20})
    u.attributes.power.set("gear",{flat:12,percent:10})
    u.setPoints(105)
    u.rebuildForm()
    expect(u.attackDamage).toBeCloseTo((55+30)*1.2)
    expect(u.abilityPower).toBeCloseTo((110.5+12)*1.1)
})

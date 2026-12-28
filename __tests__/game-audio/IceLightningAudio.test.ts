import { expect,it,afterEach } from "vitest"
import { iceArena } from "./iceArena"
import { ChainLightning } from "../../src/game/systems/ChainLightning/ChainLightning"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { EventBus } from "../../src/game/tools/EventBus"
import { Reno } from "../../src/game/creature/classes/Reno"
import { Snowball } from "../../src/game/objects/Projectile/Snowball"
import { IceShard } from "../../src/game/objects/Projectile/IceShard"

afterEach(()=>{EventBus.emit("gamestate","idle")})
it("restaura a lança e a bola de neve em voo sem novas solturas",()=>{
    const a=iceArena(),reno=a.hero("reno") as Reno
    const ice=new IceShard(a.scene,0,0,reno)
    reno.makeBigShot(ice,false)
    const snow=new Snowball(a.scene,0,0,a.hero("jacrost"))
    for(const shot of [ice,snow]){
        shot.resumeFlight(0,10,10)
        shot.destroy()
    }
    expect(a.cues()).toEqual([])
})
it.each([["jadis","jadisShard","shatter"],["jacrost","snowThrow","snowHit"],["reno","renoShot","shatter"]])(
    "%s solta uma vez e substitui o contato comum", (name,launch,impact)=>{
        const a=iceArena()
        a.hero(name).landAttack()
        a.resolveProjectiles()
        expect(a.cues()).toEqual([launch,impact])
        expect(a.emit.mock.calls[1][4]).toBe(a.enemy)
    })
it("interrompe a carga de Reno e preserva a precedência do escudo",()=>{
    const a=iceArena(),reno=a.hero("reno") as Reno
    reno.attacksCount=3
    reno.landAttack()
    a.resolveProjectiles()
    expect(a.cues()).toContain("renoDraw")
    reno.emit("frozen")
    expect(a.stopPersistent).toHaveBeenCalledOnce()
    reno.showCharge()
    a.enemy.shield=100000
    reno.landAttack()
    a.resolveProjectiles()
    expect(a.cues().slice(-2)).toEqual(["renoLance","absorb"])
    expect(a.stopPersistent).toHaveBeenCalledTimes(2)
})
it("Arthas cancela o retorno, alterna a área e só drena com cura efetiva",()=>{
    const a=iceArena(),u=a.hero("arthas")
    u.castAbility()
    expect(a.cues()).toEqual(["frostCut"])
    u.emit("frozen")
    expect(a.stopPersistent).toHaveBeenCalledOnce()
    u.castAbility()
    expect(a.cues()).toContain("frostWide")
    u.health-=30
    u.castAbility()
    expect(a.cues()).toContain("icePillar")
    expect(a.cues()).toContain("frostDrain")
    expect(a.cues()).not.toContain("drain")
})
it("após eliminação, o primeiro contato restante recebe a descarga; Rodolfo conserva sua própria corrente",()=>{
    const a=iceArena()
    const caster=a.hero("statikk")
    a.enemy.active=false
    for(const x of [60,80,100]) a.addEnemy(MonsterRegistry.create("zombie",a.scene),x,20)
    const config={limit:4,ratio:.5,source:"chain",damage:1}
    ChainLightning.strike(caster,a.enemy,config)
    expect(a.cues()).toEqual(["lightning","sparkJump","sparkJump"])
    expect(new Set(a.emit.mock.calls.map(c=>c[5])).size).toBe(1)
    expect(a.emit.mock.calls.map(c=>c[6])).toEqual([0,1,2])
    ChainLightning.strike(a.hero("rodolfo"),a.enemy,{...config,visual:"rodolfo"})
    expect(a.cues()).toHaveLength(3)
})

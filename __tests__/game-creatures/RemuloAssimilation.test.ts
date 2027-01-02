import {expect,it,vi} from "vitest"
import {EventEmitter} from "node:events"
import {battle} from "../support/godric"
import {CharacterRegistry} from "../../src/game/creature/CharacterRegistry"
import {Remulo} from "../../src/game/creature/classes/Remulo"
import {active,passive,attributesOnly,GeneticMemory,fraction,validMemory} from "../../src/game/creature/classes/remulo/GeneticMemory"
import {CombatThreatRegistry,vortexMs} from "../../src/game/systems/CombatThreats/CombatThreatRegistry"
import {gelGeometry,GelatinOrb} from "../../src/game/objects/Projectile/GelatinOrb"
import {ClericTrait} from "../../src/game/systems/Traits/ClericTrait"
import {remuloVisuals} from "../../src/game/fx/visual/EffectVisualRegistry"
import {Deathbolt} from "../../src/game/objects/Projectile/Deathbolt"
import {SkeletonCryomancer} from "../../src/game/creature/monsters/SkeletonCryomancer"
import {SkeletonPyromancer} from "../../src/game/creature/monsters/SkeletonPyromancer"
import {ExplosivePumpkinFx} from "../../src/game/fx/ExplosivePumpkinFx"
import {ExplosivePumpkinTiming} from "../../src/game/fx/ExplosivePumpkinTiming"
import {SkeletonAssassin} from "../../src/game/creature/monsters/SkeletonAssassin"
import {AdventureDisplacement} from "../../src/game/systems/Adventure/Heroes/AdventureDisplacement"
import {AdventureCombatState} from "../../src/game/systems/Adventure/AdventureCombatState"

it.each([false,true].flatMap(adventure=>[false,true].map(open=>({adventure,open}))))(
    "intercepta Shadow Strike contra o aliado: aventura $adventure, vórtice já aberto $open",({adventure,open})=>{
        const {scene,u,add,addEnemy,tweens}=battle()
        const clock={nowMs:1,frameDeltaMs:500}
        Object.assign(scene,{combatClock:clock,events:new EventEmitter(),audioDirector:undefined,
            combatProximity:{queryCircle:()=>[],invalidate:vi.fn()},arenaBounds:undefined})
        const r=add("remulo") as Remulo
        const assassin=addEnemy(new SkeletonAssassin(scene),40,0)
        const motion=new AdventureDisplacement(assassin,[])
        assassin.target=u
        vi.spyOn(assassin,"getFartestEnemy").mockReturnValue(u)
        vi.spyOn(u,"randomPointAround").mockReturnValue({x:16,y:0})
        if(adventure){
            Object.defineProperty(scene,"usesBoard",{value:false})
            Object.assign(assassin,{control:{motion,destination:{x:16,y:0},clearLine:()=>true,local:()=>true,encounterGroup:"A",engaged:true}})
            r.target=assassin
            r.adventureCombat=new AdventureCombatState(r,()=>{})
            r.adventureCombat.contact(assassin)
        }
        const damage=vi.spyOn(u,"takeDamage")
        const dash=()=>tweens.filter(t=>t.config.targets===assassin&&t.config.x===16).at(-1)
        const finish=()=>adventure?motion.tick():(dash()?.config.onComplete as (()=>void)|undefined)?.()
        if(open)expect(r.castAbility()).toBe(true)
        assassin.castAbility()
        if(!open){
            expect(adventure?!!motion.step:!!dash()).toBe(true)
            expect(r.castAbility()).toBe(true)
        }
        expect(r.suctionState()).toHaveLength(1)
        expect(assassin.casting).toBe(false)
        expect(motion.step).toBeUndefined()
        if(!adventure&&dash())expect(dash()?.stopped).toBe(true)
        clock.nowMs+=vortexMs
        finish()
        expect(damage).not.toHaveBeenCalled()
        assassin.castAbility()
        finish()
        expect(damage).toHaveBeenCalledOnce()
        r.emit("disengaged")
    })

it("absorve Slam contra outro aliado, preserva o básico e libera o próximo Slam",()=>{
    const {u,scene,enemy,add}=battle()
    const clock={nowMs:1}
    Object.assign(scene,{combatClock:clock})
    const r=add("remulo") as Remulo
    enemy.target=u
    const damage=vi.spyOn(u,"takeDamage")
    r.castAbility()
    enemy.castAbility()
    expect(damage).not.toHaveBeenCalled()
    expect(r.suctionState()).toHaveLength(1)
    enemy.landAttack()
    expect(damage).toHaveBeenCalledTimes(1)
    clock.nowMs+=vortexMs
    enemy.castAbility()
    expect(damage).toHaveBeenCalledTimes(2)
})
it("não suga a ruptura após a detonação da abóbora",()=>{
    const {u,scene,add,addEnemy,flushTimers}=battle()
    Object.assign(scene,{combatClock:{nowMs:1,frameDeltaMs:0},audioDirector:undefined,events:new EventEmitter()})
    const r=add("remulo") as Remulo
    const fire=addEnemy(new SkeletonPyromancer(scene),40,0)
    const fuse=vi.spyOn(ExplosivePumpkinFx.prototype,"advanceFuse")
    const damage=vi.spyOn(u,"takeDamage")
    const timing=new ExplosivePumpkinTiming()
    while(timing.advance(16)==="waiting")continue
    fire.plant(u.x,u.y,timing.elapsedMs)
    const pumpkin=fuse.mock.instances[0] as unknown as ExplosivePumpkinFx
    fuse.mockRestore()
    flushTimers()
    expect(damage).toHaveBeenCalled()
    expect(pumpkin.pendingMs).toBeUndefined()
    r.castAbility()
    expect(pumpkin.active).toBe(true)
    expect(r.suctionState()).toEqual([])
    scene.events.emit("shutdown")
})

it("classifica o elenco inteiro uma vez",()=>{
    expect([...active,...passive,...attributesOnly].sort()).toEqual(CharacterRegistry.getAllRegistered().sort())
})
it.each(["serginho","filomena"])("assimila e salva os atributos de %s sem copiar seu sistema próprio",name=>{
    const {scene,add}=battle()
    Object.assign(scene,{combatClock:{nowMs:1}})
    const remulo=add("remulo") as Remulo
    const donor=add(name)
    vi.spyOn(remulo,"rollDestiny").mockReturnValue(20)
    const before=remulo.maxHealth
    const donorHealth=donor.maxHealth
    donor.health=0
    donor.die()
    expect(remulo.maxHealth).toBeCloseTo(before+donorHealth)
    expect(validMemory(remulo.captureMemory())).toBe(true)
    expect(remulo.castAbility()).toBe(true)
    expect(remulo.memory.busy).toBe(false)
    remulo.emit("disengaged")
})
it("registra três mortes simultâneas mesmo congelado e separa passivas na ficha",()=>{
    const {scene,add,u}=battle()
    Object.assign(scene,{combatClock:{nowMs:1}})
    const r=add("remulo") as Remulo
    r.frozen=true
    vi.spyOn(r,"rollDestiny").mockReturnValue(17)
    const before=r.maxHealth
    for(const donor of [u,add("vania"),add("abel")]){
        donor.health=0
        donor.die()
    }
    expect(r.memory.entries.map(m=>m.name)).toEqual(["godric","vania","abel"])
    expect(r.maxHealth).toBeCloseTo(before+r.memory.entries.reduce((total,m)=>total+m.hp,0))
    expect(r.getAbilityDescription()).toContain("Vania · d20: 17 (50%) · Somente atributos")
    expect(r.assimilationState().map(s=>s.elapsed)).toEqual([0,0,0])
    r.emit("disengaged")
})
it("Cleric mantém os patamares e ganha o sexto",()=>{
    const trait=new ClericTrait([])
    expect([...trait.stages].map(([n,s])=>[n,s.hpMultiplier,s.statsMultiplier])).toEqual([[2,10,20],[4,15,30],[6,20,40]])
})
it("aplica Cleric antes da parcela fixa e preserva ambos após reconstrução",()=>{
    const {scene,add,u}=battle()
    Object.assign(scene,{combatClock:{nowMs:1}})
    const r=add("remulo") as Remulo
    r.refreshStats()
    const trait=new ClericTrait(["remulo","melo"])
    trait.activeStage=2
    trait.applyModifier(r)
    vi.spyOn(r,"rollDestiny").mockReturnValue(20)
    const before=r.maxHealth
    u.health=0
    u.die()
    const expected=before*(1+trait.stages.get(2)!.hpMultiplier/100)+u.maxHealth
    expect(r.maxHealth).toBeCloseTo(expected)
    const snapshot=r.captureMemory()
    expect(snapshot.cleric.hp).toBeGreaterThan(0)
    r.refreshStats()
    expect(r.maxHealth).toBeCloseTo(expected)
    r.restoreMemory(snapshot)
    expect(r.maxHealth).toBeCloseTo(expected)
    r.emit("disengaged")
    expect(r.maxHealth).toBeCloseTo(before)
})
it("o orbe ignora um vizinho e atinge somente o alvo original",()=>{
    const {add,enemy,scene,resolveProjectiles,overlaps,addEnemy}=battle()
    const r=add("remulo") as Remulo
    r.target=enemy
    const other=addEnemy(new (enemy.constructor as new(s:typeof scene)=>typeof enemy)(scene),16,0)
    const hit=vi.spyOn(r,"onAttackLand")
    r.landAttack()
    const orb=overlaps.find(o=>o.projectile instanceof GelatinOrb)!.projectile
    r.target=other
    resolveProjectiles()
    expect(hit).not.toHaveBeenCalled()
    r.target=enemy
    resolveProjectiles()
    expect(hit.mock.calls[0][1]).toBe(enemy)
    expect(orb.active).toBe(false)
})
it("morte real alimenta uma conjuração, acompanha no pós-update e limpa",()=>{
    const {add,scene,u}=battle()
    const clock={nowMs:1}
    Object.assign(scene,{combatClock:clock,events:new EventEmitter()})
    const r=add("remulo") as Remulo
    r.refreshStats()
    expect(r.mana).toBe(20)
    const count=()=>scene.events.listenerCount("postupdate")
    const before=count()
    u.health=0
    u.die()
    expect(r.memory.entries[0]?.name).toBe("godric")
    expect(r.castAbility()).toBe(true)
    expect(r.castAbility()).toBe(false)
    r.setPosition(42,51).setDepth(20).setScale(2)
    scene.events.emit("postupdate")
    expect(r.devouring).toBe(true)
    const sprite=Reflect.get(r,"vortex") as Phaser.GameObjects.Sprite
    expect([sprite.x,sprite.y,sprite.depth,sprite.scale]).toEqual([r.x,r.y,r.depth+1,r.scale])
    expect(remuloVisuals.vortex.textureKey).toContain("vortex")
    r.emit("disengaged")
    expect(count()).toBe(before)
    expect(r.devouring).toBe(false)
})
it("respeita as bordas da tabela de Destiny",()=>{
    expect([1,5,6,10,11,15,16,19,20].map(fraction)).toEqual([.1,.1,.2,.2,.3,.3,.5,.5,1])
})
it("mantém a ordem, espera a ação e adia a nova morte",()=>{
    const memory=new GeneticMemory()
    const add=(name:string)=>memory.remember({rollDestiny:()=>20},{id:name,name,visual:name,placement:"back",hp:10,ad:1,ap:2,roll:0,casts:0})
    add("godric");add("frank");add("abel")
    memory.begin()
    expect(memory.begin()).toBe(false)
    add("kirido")
    expect(memory.advance(400,true)).toBeUndefined()
    expect(memory.advance(1,false)?.name).toBe("godric")
    const snapshot=memory.snapshot()
    expect(validMemory(snapshot)).toBe(true)
    expect(validMemory({...snapshot,cursor:100})).toBe(false)
    expect(memory.advance(memory.wait,false)?.name).toBe("abel")
    expect(memory.advance(memory.wait,false)).toBeUndefined()
    memory.begin()
    expect(memory.advance(memory.wait,false)?.name).toBe("godric")
})
it("absorve apenas uma vez e descarta ao sair do combate",()=>{
    const {add,u,scene}=battle()
    Object.assign(scene,{combatClock:{nowMs:1}})
    const r=add("remulo") as Remulo
    const roll=vi.spyOn(r,"rollDestiny").mockReturnValue(20)
    const hp=r.maxHealth,ad=r.attackDamage,ap=r.abilityPower
    const grant=r.prepareAssimilation(u)!
    grant();grant()
    expect(roll).toHaveBeenCalledExactlyOnceWith(20)
    expect(r.maxHealth).toBe(hp+u.maxHealth)
    expect(r.attackDamage).toBe(ad+u.attackDamage)
    expect(r.abilityPower).toBe(ap+u.abilityPower)
    r.emit("disengaged")
    expect([r.maxHealth,r.attackDamage,r.abilityPower]).toEqual([hp,ad,ap])
})
it("suspende ao morrer e recupera os atributos sem reiniciar o vórtice nem repetir o d20",()=>{
    const {scene,add,u}=battle()
    Object.assign(scene,{combatClock:{nowMs:1}})
    const r=add("remulo") as Remulo
    const base=r.maxHealth
    const roll=vi.spyOn(r,"rollDestiny").mockReturnValue(20)
    r.prepareAssimilation(u)!()
    r.castAbility()
    r.health=0
    r.die()
    expect(r.maxHealth).toBe(base)
    expect(r.prepareAssimilation(u)).toBeUndefined()
    r.revive()
    expect(r.maxHealth).toBe(base+u.maxHealth)
    expect(r.memory.busy||r.devouring).toBe(false)
    r.prepareAssimilation(u)!()
    expect(roll).toHaveBeenCalledOnce()
    expect(r.memory.entries).toHaveLength(1)
})
it("intercepta ameaças pendentes e novas até o limite, preserva aliados",()=>{
    const {scene,u,enemy}=battle()
    const clock={nowMs:1}
    Object.assign(scene,{combatClock:clock})
    const registry=CombatThreatRegistry.of(scene)
    const cancel=vi.fn()
    registry.track(enemy,enemy,cancel)
    registry.open(u)
    registry.track(enemy,enemy,cancel)
    registry.track(u,u,cancel)
    clock.nowMs+=vortexMs
    registry.track(enemy,enemy,cancel)
    expect(cancel).toHaveBeenCalledTimes(2)
})
it("centraliza o círculo na arte e preserva o raio ao redimensionar",()=>{
    const g=gelGeometry(128)
    expect(g.offset+g.radius).toBe(64)
    expect(g.radius*g.scale).toBe(5)
})
it("Belzebu sem memórias cancela disparos reais dirigidos a outro aliado",()=>{
    const {add,scene,enemy,u,resolveProjectiles}=battle()
    Object.assign(scene,{combatClock:{nowMs:1}})
    const r=add("remulo") as Remulo
    const fire=()=>new Deathbolt(scene,enemy.x,enemy.y,enemy).fire(u)
    enemy.target=u
    const hit=vi.spyOn(enemy,"onAttackLand")
    const first=fire()
    expect(first.active).toBe(true)
    expect(r.castAbility()).toBe(true)
    expect(first.active).toBe(false)
    expect(fire().active).toBe(false)
    resolveProjectiles()
    expect(hit).not.toHaveBeenCalled()
})
it("desarma a abóbora e consome a Nevasca sem impedir o próximo anúncio",()=>{
    const {scene,add,addEnemy,u}=battle()
    const clock={nowMs:1}
    Object.assign(scene,{combatClock:clock,audioDirector:undefined,events:new EventEmitter()})
    const r=add("remulo") as Remulo
    const ice=new SkeletonCryomancer(scene),fire=new SkeletonPyromancer(scene)
    addEnemy(ice,50,0)
    addEnemy(fire,60,0)
    Object.assign(fire,{control:{clearLine:()=>true}})
    ice.target=u
    expect(ice.blizzard.canStart()).toBe(true)
    ice.blizzard.cast()
    fire.plant(u.x,u.y)
    expect(ice.blizzard.active).toBe(true)
    expect(fire.pendingPumpkins()).toHaveLength(1)
    r.castAbility()
    expect(fire.pendingPumpkins()).toHaveLength(0)
    expect(ice.blizzard.active).toBe(false)
    expect(ice.casting).toBe(false)
    clock.nowMs+=vortexMs
    expect(ice.blizzard.canStart()).toBe(true)
    ice.blizzard.cast()
    expect(ice.blizzard.active).toBe(true)
    scene.events.emit("shutdown")
})

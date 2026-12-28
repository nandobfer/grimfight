import {afterEach,expect,it,vi} from "vitest"
import {iceArena} from "./iceArena"
import {EventBus} from "../../src/game/tools/EventBus"
import {arcaneExamples} from "../../src/game/systems/Audio/ArcaneAudio"
import {arcaneSounds} from "../../src/game/systems/Audio/ArcaneAudioCatalog"
import {Rokmora} from "../../src/game/creature/classes/Rokmora"
import {Dranho} from "../../src/game/creature/classes/Dranho"
import {DRANHO_CHANNEL_TICK_MS} from "../../src/game/creature/classes/DranhoChannel"

afterEach(()=>{EventBus.emit("gamestate","idle")})
it("permite comparar todas as fases de seis heróis",()=>{
    const keys=new Set<string>(Object.values(arcaneExamples).flat())
    expect(Object.keys(arcaneSounds).filter(k=>!keys.has(k))).toEqual([])
    expect(new Set(Object.values(arcaneSounds).map(s=>s.owner)).size).toBe(6)
})
it.each(["freud","rodolfo"])("%s: escudo substitui o contato e não a partida",name=>{
    const a=iceArena(),hero=a.hero(name)
    a.enemy.shield=1e6
    vi.spyOn(hero,"tryCrit").mockReturnValue(false)
    hero.landAttack()
    a.resolveProjectiles()
    expect(a.cues()).toEqual([name==="freud"?"psiThrow":"fateOrb","absorb"])
    for(const call of a.emit.mock.calls) expect(call[4]).toBe(a.enemy)
})
it("Taça: uma resposta para a onda coletiva",()=>{
    const a=iceArena(),hero=a.hero("rokmora") as Rokmora
    hero.health-=10
    a.hero("freud").health-=10
    hero["emitChaliceAura"]()
    expect(a.cues()).toEqual(["skyWave"])
})
it.each(["freeze","lost","range","death","resume"])("Dranho: canal e interrupção %s",reason=>{
    const a=iceArena(),hero=a.hero("dranho") as Dranho
    const range=vi.spyOn(hero,"isInAttackRange").mockReturnValue(true)
    if(reason==="resume") hero.channel.resume(a.enemy,DRANHO_CHANNEL_TICK_MS/2)
    hero["lastUpdateDelta"]=DRANHO_CHANNEL_TICK_MS/2
    hero.withTargetUpdate()
    hero.withTargetUpdate()
    expect(a.cues()).toEqual(reason==="resume"?["flowPulse"]:["flowStart","flowPulse"])
    expect(a.startPersistent).toHaveBeenCalledOnce()
    if(reason==="freeze") hero.frozen=true
    else if(reason==="death") hero.die()
    else {
        if(reason==="range") range.mockReturnValue(false)
        else hero.target=undefined
        hero.withTargetUpdate()
    }
    expect(a.stopPersistent).toHaveBeenCalledOnce()
})

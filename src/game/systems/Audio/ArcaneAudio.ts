import type { Creature } from "../../creature/Creature"
import type { Cue, Point } from "./AudioCatalog"
import { faces, prizes } from "./ArcaneAudioCatalog"
import { occurrenceId } from "./CombatAudio"

/** Created at the gameplay decision or when the authoritative presentation is applied. */
export function resolution(key:Cue, occurrence=occurrenceId({})) {
    return Object.freeze({key,occurrence,at:performance.now()})
}
export type Resolution=ReturnType<typeof resolution>

export function announceResult(actor:Creature, result:Resolution, point:Point, victim?:Creature){
    actor.scene.audioDirector?.emit(result.key,point,actor,false,victim,result.occurrence,undefined,undefined,undefined,result)
}

export const arcaneExamples: Record<string,readonly Cue[]> = {
    "Freud · Mente Ágil e Mente Afiada":["ready-throw","psiThrow","psiCut","psiShield"],
    "Rokmora · Arqueiro":["skyArcher","skyCharge","skyShot","skyHit"],
    "Rokmora · Dragão e Taça":["skyDragon","skyWard","skyCup","skyWave"],
    "Robilton · Gravidade":["massArrow","massHit","massMark","massStart","massPull","massFlight","massCollapse","massBreak","massHole"],
    "Dranho · concentração e interrupção":["flowStart","flowBeam","flowPulse","flowCut"],
    "Rodolfo · ataque e Water Orb":["fateOrb","fateDrop","fateWater","fateSplash"],
    "Rodolfo · Earth Drill, Chain Lightning e Nuclear":["fateDrill","fateStone","fateChain","fateIgnite","fateBlast"],
    "Sorita · dados e saque":[...faces,...Object.values(prizes)],
}

export const arcaneFlights = new Set<string>(["psiThrow","skyShot","massArrow","massFlight","fateOrb","fateWater","fateDrill"])
export const arcaneScopes = new Set<string>(["flowStart","massStart","fateIgnite","skyCharge",...arcaneFlights])
export function windup(actor:Creature, key:Cue, victim?:Creature, point:Point=actor) {
    const director=actor.scene?.audioDirector
    const id=occurrenceId({})
    director?.emit(key,point,actor,false,victim,id)
    return ()=>director?.cancelCue?.(id)
}

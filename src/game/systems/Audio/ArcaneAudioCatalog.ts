import type { SoundDefinition } from "./AudioCatalog.ts"

export const arcanePack = "arcano-10"
const abilities = {
    freud: "Freud · Lâminas Psíquicas",
    rokmora: "Rokmora · Círculo das Estrelas",
    robilton: "Robilton · Estrela de Nêutrons",
    dranho: "Dranho · Arcane Communion",
    rodolfo: "Rodolfo · Fate Sorcery",
    sorita: "Sorita · Loaded Dice",
}
type Role = "signature" | "contact" | "detail" | "loop" | "result"
function family(owner: keyof typeof abilities) {
    return (slug:string, label:string, role:Role, gain=.55, duration=.56, target=false) => ({
        owner, role, target, pack:arcanePack, title:`${abilities[owner]} · ${label}`,
        loopMargin:role==="loop"?.1:undefined,
        files:["a","b","c"].map(v=>`audio/${arcanePack}/${slug}-${v}.mp3`),
        channel:"combat", spatial:true, duration, gain, impact:0,
        mode:role==="loop"?"persistent":"instant",
        priority:role==="detail" || role==="loop"?4:3, limit:role==="loop"?3:2,
        groupMs:role==="result"?0:role==="detail"?160:65,
    } satisfies SoundDefinition & {owner:string;role:Role;target:boolean})
}
const mind=family("freud"), sky=family("rokmora"), mass=family("robilton")
const flow=family("dranho"), fate=family("rodolfo"), die=family("sorita")
export const arcaneSounds = {
    psiThrow:mind("psiThrow","Mente Ágil · voo","signature",.52,.38,true),
    psiCut:mind("psiCut","Contato e cravamento","contact"),
    psiShield:mind("psiShield","Mente Afiada · crítico e escudo","detail",.55,.56,true),
    skyArcher:sky("skyArcher","Arqueiro · transição","detail",.32),
    skyDragon:sky("skyDragon","Dragão · transição","detail",.32),
    skyCup:sky("skyCup","Taça · transição","detail",.32),
    skyCharge:sky("skyCharge","Arqueiro · formação","detail",.35,.26,true),
    skyShot:sky("skyShot","Arqueiro · voo","signature",.54,.42,true),
    skyHit:sky("skyHit","Arqueiro · contato","contact",.5,.46,true),
    skyWard:sky("skyWard","Dragão · escudo","signature",.42),
    skyWave:sky("skyWave","Taça · onda de cura","signature",.42,.84),
    massArrow:mass("massArrow","Flecha · voo","detail",.54,.38,true),
    massHit:mass("massHit","Flecha · contato","contact",.48,.38,true),
    massMark:mass("massMark","Orbe · marca","detail",.32,.32,true),
    massStart:mass("massStart","Concentração","signature",.52,.36,true),
    massPull:mass("massPull","Carga","loop",.46,1.8),
    massFlight:mass("massFlight","Lançamento e voo","detail",.68,.62,true),
    massCollapse:mass("massCollapse","Colapso","result",.85,1.12),
    massBreak:mass("massBreak","Ruptura dos orbes","detail",.46,.56,true),
    massHole:mass("massHole","Buraco negro · sucção","loop",.39,1.6),
    flowStart:flow("flowStart","Concentração","signature",.55,.48,true),
    flowBeam:flow("flowBeam","Canalização · cristais","loop",.38,2.4),
    flowPulse:flow("flowPulse","Pulso","contact",.39,.38,true),
    flowCut:flow("flowCut","Interrupção","detail",.35,.28),
    fateOrb:fate("fateOrb","Water Orb · ataque básico","detail",.48,.36,true),
    fateDrop:fate("fateDrop","Water Orb · contato básico","contact",.44,.4),
    fateWater:fate("fateWater","Water Orb · conjuração","signature",.62,.62,true),
    fateSplash:fate("fateSplash","Water Orb · respingo","contact",.6,.76),
    fateDrill:fate("fateDrill","Earth Drill · voo","signature",.65,.82,true),
    fateStone:fate("fateStone","Earth Drill · perfuração","contact",.48,.36),
    fateChain:fate("fateChain","Chain Lightning · corrente","signature",.69,.84,true),
    fateIgnite:fate("fateIgnite","Nuclear · ignição","signature",.53,.46),
    fateBlast:fate("fateBlast","Nuclear · explosão","result",.8,1.18),
    die1:die("die1","D6 · 1","result",.67,.42,true),
    die2:die("die2","D6 · 2","result",.67,.42,true),
    die3:die("die3","D6 · 3","result",.67,.46,true),
    die4:die("die4","D6 · 4","result",.67,.5,true),
    die5:die("die5","D6 · 5","result",.67,.56,true),
    die6:die("die6","D6 · 6 crítico","result",.78,.82,true),
    lootPart:die("lootPart","D100 · componente","result"),
    lootFull:die("lootFull","D100 · completo","result",.62,.78),
    lootRelic:die("lootRelic","D100 · artefato","result",.72,1.08),
}
export type ArcaneCue = keyof typeof arcaneSounds
export const arcane = (key:string) => Object.prototype.hasOwnProperty.call(arcaneSounds,key) ? arcaneSounds[key as ArcaneCue] : undefined
export const faces = ["die1","die2","die3","die4","die5","die6"] as const
export const prizes = {component:"lootPart",completed:"lootFull",artifact:"lootRelic"} as const

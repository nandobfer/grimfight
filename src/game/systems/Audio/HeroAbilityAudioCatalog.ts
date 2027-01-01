import type { SoundDefinition } from "./AudioCatalog.ts"

export const heroPack = "herois-09"
const titles = {
    uriel:"Uriel",
    helyna:"Helyna · Druidism", melo:"Melo · Healing Prayer", lalatina:"Lalatina · Avenging Shield",
    edno:"Edno · Spectral Aegis", silvia:"Silvia · Correntes da Matriarca", dracula:"Dracula · Caça Sangrenta",
    frank:"Frank · Life Drain", zairon:"Zairon · Arise",
    godric:"Godric · Divine Fervor",
}
function sound(hero:keyof typeof titles, phase:string, duration:number, gain=.56, priority=3, signature=false) {
    return {hero, signature, pack:heroPack, title:`${titles[hero]} · ${phase}`, duration, gain, priority,
        channel:"combat", spatial:true, impact:0, files:[] as string[], mode:"instant",
        limit:2, groupMs:priority===4 ? 210 : 75} satisfies SoundDefinition & {hero:string; signature:boolean}
}
export const heroSounds = {
    bloom:sound("helyna","Regrowth · cura natural",.78,.58,2,true),
    sprout:sound("helyna","Rejuvenation · pulso",.38,.25,4),
    bearForm:sound("helyna","Transformação · urso",.78,.68,2,true),
    bearStrike:sound("helyna","Bear Cleave · varredura",.46),
    bearPulse:sound("helyna","Regeneração Frenética · pulso",.44,.32,4),
    catForm:sound("helyna","Transformação · gato",.52,.61,2,true),
    catLeap:sound("helyna","Salto",.26,.35,4),
    rakeBite:sound("helyna","Rake · mordida",.38,.5,3,true),
    humanForm:sound("helyna","Retorno · humana",.58,.42),
    prayer:sound("melo","Oração · cura sagrada coletiva",1.04,.66,2,true),
    holyFlight:sound("melo","Holybolt · lançamento e voo",.42,.45),
    holyTouch:sound("melo","Holybolt · contato",.42,.47),
    wardAura:sound("lalatina","Protection · aura de proteção",.78),
    smiteAura:sound("lalatina","Smite · aura ofensiva",.69),
    guardianAura:sound("lalatina","Guardian · aura de cura",.88),
    wardGift:sound("lalatina","Protection · voto coletivo",.58),
    smiteFire:sound("lalatina","Smite · ignição",.38,.29,4),
    smiteSpark:sound("lalatina","Smite · crítico",.32,.24,4),
    guardianGift:sound("lalatina","Guardian · voto de cura",.69),
    guardianGuard:sound("lalatina","Guardian · proteção passiva",.38,.25,4),
    shieldCast:sound("lalatina","Lançamento e voo",.58,.58,2,true),
    shieldTurn:sound("lalatina","Ricochete",.32,.4),
    shieldClang:sound("lalatina","Contato",.46),
    aegisRise:sound("edno","Barreira · formação",.84,.58,2,true),
    aegisHigh:sound("edno","Barreira · formação reforçada",.94,.69,2,true),
    aegisHum:{...sound("edno","Barreira · manutenção",1.8,.18,4),mode:"persistent" as const, loopMargin:.1},
    aegisBlock:sound("edno","Barreira · interceptação",.54),
    aegisEnd:sound("edno","Barreira · dissipação",.72,.39),
    chainsOut:sound("silvia","Preparação e voo dos elos",.58,.63,2,true),
    chainsLock:sound("silvia","Engate",.36),
    chainsIn:sound("silvia","Recolhimento",.42,.48),
    chainsTaunt:sound("silvia","Provocação",.48),
    bloodHunt:sound("dracula","Caçada · presa",.58,.6,2,true),
    bloodDash:sound("dracula","Caçada · avanço na Aventura",.26),
    bloodClaw:sound("dracula","Caçada · golpe fortalecido",.48),
    bloodPrize:sound("dracula","Recompensa pela presa",.69),
    lifeDraw:sound("frank","Drenagem · retirada",.58,.63,2,true),
    lifeBack:sound("frank","Drenagem · retorno",.46,.36,4),
    graveCut:sound("zairon","Dark Slash · contato",.42),
    graveRaise:sound("zairon","Invocação · selo e ossos",.94,.65,2,true),
}
export const solarPack="uriel-01"
function solar(title:string,duration:number,gain:number,priority:number,signature=false){
    return {...sound("uriel",title,duration,gain,priority,signature),hero:"uriel",title:`Uriel · ${title}`,pack:solarPack}
}
export const solarSounds={
    solarSwing:solar("Alabarda",.36,.46,3), solarContact:solar("Corte celestial",.3,.55,3),
    solarHeat:solar("Calor Radiante",.46,.16,4), solarWings:solar("Asas",.5,.52,2,true),
    solarStrike:solar("Cravada",.6,.68,2), solarWave:solar("Ira Celestial",.8,.56,2),
    solarSeal:solar("Solo Consagrado",.94,.19,4), solarAsh:solar("Dissolução",.52,.28,4),
}
export const godricSounds = {
    divineFervor: {...sound("godric","Sino e coro",1.46,.65,2,true), pack:"godric-01"},
}
export const abilitySounds = {...heroSounds,...godricSounds,...solarSounds}
export type HeroCue = keyof typeof abilitySounds
for(const [key,s] of Object.entries(abilitySounds))
    s.files = ["a","b","c"].map(v=>`audio/${s.pack}/${key}-${v}.mp3`)
export function heroCue(key:string) {
    return Object.prototype.hasOwnProperty.call(abilitySounds,key) ? abilitySounds[key as HeroCue] : undefined
}
export const heroContacts = new Set<string>(["solarContact","bearStrike","holyTouch","shieldClang","aegisBlock","chainsLock","bloodClaw","graveCut"])
export const heroScopes = new Set<string>(["chainsOut","chainsIn","bloodDash","catLeap","aegisHum","wardAura","smiteAura","guardianAura"])
export const heroGroups = new Set<string>(["prayer","bloom","wardGift"])
const untargeted = new Set<string>(["solarAsh","solarStrike","solarWave","bearForm","catForm","humanForm","wardAura","smiteAura","guardianAura",
    "aegisRise","aegisHigh","aegisHum","aegisEnd","bloodPrize","lifeBack"])
export function needsRecipient(key:string){return !untargeted.has(key)}

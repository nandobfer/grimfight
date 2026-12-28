import type { SoundDefinition } from "./AudioCatalog"

export const artifactPack = "artefatos-12"
// The keys also identify the owning registry entry, except for the two stages of Claw.
function cue(key: string, title: string, duration: number, gain = .38, groupMs = 155, ui = false): SoundDefinition {
    return {
        pack: artifactPack, title, duration, gain, groupMs, impact: 0, mode: "instant",
        priority: gain < .34 ? 4 : 3, limit: 2, spatial: !ui, channel: ui ? "interface" : "combat",
        files: ["a","b","c"].map(v => `audio/${artifactPack}/${key}-${v}.mp3`),
    }
}
export const gear = {
    titanichydra: cue("titanichydra","Titanic Hydra · Colossal Hydra · cone de cobre",.48,.64,95),
    ludenstempest: cue("ludenstempest","Luden’s Tempest · Echo Tempest · explosão de mana",.62,.66,105),
    lichbane: cue("lichbane","Lich Bane · descarga",.42),
    goldcollector: cue("goldcollector","Gold Collector · execução",.46,.53),
    prowlersclaw: cue("prowlersclaw","Prowler's Claw · investida",.26,.36,0),
    clawArrival: cue("clawArrival","Prowler's Claw · contato",.32,.46),
    talismanofascension: cue("talismanofascension","Talisman of Ascension · ascensão",.88,.64),
    unendingdespair: cue("unendingdespair","Unending Despair · ruptura",.52,.5),
    manazane: cue("manazane","Manazane · Manaspire · corrente de mana",.58),
    innervatinglocket: cue("innervatinglocket","Innervating Locket · recuperação",.44,.31,250),
    witsend: cue("witsend","Wit's End · drenagem",.35,.31),
    dawncore: cue("dawncore","Dawncore · limite de mana",.48,.32),
    bloodthirster: cue("bloodthirster","Bloodthirster · barreira de sangue",.51,.52),
    sterak: cue("sterak","Sterak · Last Stand Gauntlet · escudo",.45,.51),
    nightedge: cue("nightedge","Night Edge · fumaça",.49,.54),
    titanresolve: cue("titanresolve","Titan's Resolve · crescimento",.62,.55),
    crownguard: cue("crownguard","Crown Guard · proteção",.51),
    protectorsvow: cue("protectorsvow","Protector's Vow · proteção",.48),
    steadfastheart: cue("steadfastheart","Steadfast Heart · reação",.32,.29,245),
    bramblevest: cue("bramblevest","Bramble Vest · espinhos",.28,.3),
    ionicspark: cue("ionicspark","Ionic Spark · retaliação",.37,.45),
    nashor: cue("nashor","Nashor · Wyrm's Tooth · golpe mágico",.28,.29),
    voidstaff: cue("voidstaff","Void Staff · dreno",.3,.24,250),
    redbuff: cue("redbuff","Red Buff · Crimson Brand · ignição",.31,.29),
    morello: cue("morello","Morello · Necronomicon · ignição",.37,.29),
    sunfire: cue("sunfire","Sunfire Cape · ignição",.38,.31),
    hextechgunblade: cue("hextechgunblade","Hextech Gunblade · Arcane Gunblade · transferência",.39,.25,320),
    dragonclaw: cue("dragonclaw","Dragon Claw · regeneração",.43,.2,510),
    spiritvisage: cue("spiritvisage","Spirit Visage · regeneração",.46,.2,510),
    thiefsgloves: cue("thiefsgloves","Thief's Gloves · transformação",.42),
}
export const augmentSounds = {
    bonushealth: cue("bonushealth","Bonus Health · vidas",.85,.72,0,true),
    item: cue("item","Item · concessão",.61,.56,0,true),
    anvil: cue("anvil","Anvil · oferta",.69,.59,0,true),
    colossus: cue("colossus","Colossus · linha de frente",.73,.58,0,true),
}
export const artifactSounds = {...gear,...augmentSounds}
export type Gear = keyof typeof gear
export const isAudibleAugment = (key:string):key is keyof typeof augmentSounds =>
    Object.prototype.hasOwnProperty.call(augmentSounds,key)
export const isGear = (key:string):key is Gear => Object.prototype.hasOwnProperty.call(gear,key)
export const targeted = new Set<Gear>(["titanichydra","ludenstempest","lichbane","goldcollector","prowlersclaw","clawArrival",
    "unendingdespair","witsend","bramblevest","ionicspark","nashor","voidstaff","redbuff","morello","sunfire","hextechgunblade"])
export const silentItems = [
    "sword","bow","vest","cloak","rod","tear","belt","gloves",
    "adaptivehelm","archangelstaff","bluebuff","deathblade","evenshroud","gargoylestoneplate","giantslayer","guinsoo",
    "handofjustice","infinityedge","jeweledgauntlet","krakenslayer","lastwhisper","quicksilver","rabadon","shojin","strikersflail","warmog",
    "trinityforce","hullcrusher","rapidfirecannon","flickerblade","seekersarmguard","sinergizer",
]
export const silentAugments = ["attacker","caster","powerful","dexterous","critical","devastator"]

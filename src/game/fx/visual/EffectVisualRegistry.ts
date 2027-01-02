import { EffectVisualDefinition } from "./EffectVisualDefinition"
import { SORITA_DIE_FACES } from "../../creature/classes/SoritaDice"
import { JsonAtlasEffectVisualDefinition } from "./JsonAtlasEffectVisualDefinition"

export class EffectVisualRegistry {
    private static registry = new Map<string, EffectVisualDefinition>()

    static register(name: string, visual: EffectVisualDefinition): void {
        if (this.registry.has(name)) throw Error(`Duplicate effect visual: ${name}`)
        this.registry.set(name, visual)
    }

    static get(name: string): EffectVisualDefinition | undefined {
        return this.registry.get(name)
    }

    static *atlasPaths() {
        for (const visual of this.registry.values()) {
            if (!(visual instanceof JsonAtlasEffectVisualDefinition)) throw Error(`Missing offline paths: ${visual.textureKey}`)
            yield* visual.paths
        }
    }

    static preload(scene: Phaser.Scene): void {
        for (const visual of this.registry.values()) {
            visual.preload(scene)
        }
    }
}

export const fireVisuals = {
    fireball: new JsonAtlasEffectVisualDefinition("fireball", "fx-fireball", "flight"),
    firehit: new JsonAtlasEffectVisualDefinition("firehit", "fx-firehit", "contact"),
    explosion: new JsonAtlasEffectVisualDefinition("explosion", "explosion", "burst"),
    flamingOrb: new JsonAtlasEffectVisualDefinition("flaming-orb", "fx-flaming-orb", "preparation"),
    empowerment: new JsonAtlasEffectVisualDefinition("melisandre-fire-aura", "fx-melisandre-fire-aura", "empowerment"),
    flameSlash: new JsonAtlasEffectVisualDefinition("flame-slash", "fx-flame-slash", "sweep"),
    raySource: new JsonAtlasEffectVisualDefinition("fire-ray-source", "fx-fire-ray-source", "ignition"),
    raySegment: new JsonAtlasEffectVisualDefinition("fire-ray-segment", "fx-fire-ray-segment", "flow"),
    rayTip: new JsonAtlasEffectVisualDefinition("fire-ray-tip", "fx-fire-ray-tip", "discharge"),
    pumpkin: new JsonAtlasEffectVisualDefinition("explosive-pumpkin", "fx-explosive-pumpkin", "burst"),
}
export const iceVisuals = {
    iceshard: new JsonAtlasEffectVisualDefinition("iceshard", "fx-iceshard", "flight"),
    coldhit: new JsonAtlasEffectVisualDefinition("coldhit", "fx-coldhit", "contact"),
    blizzard: new JsonAtlasEffectVisualDefinition("blizzard", "fx-blizzard", "storm"),
    frozen: new JsonAtlasEffectVisualDefinition("frozen", "fx-frozen", "prison"),
    froststrike: new JsonAtlasEffectVisualDefinition("froststrike", "fx-froststrike", "cut"),
    froststrikeWide: new JsonAtlasEffectVisualDefinition("froststrike-wide", "fx-froststrike-wide", "cut"),
    icespike: new JsonAtlasEffectVisualDefinition("icespike", "fx-icespike", "eruption"),
    froststrikeRim: new JsonAtlasEffectVisualDefinition("froststrike-rim", "fx-froststrike-rim", "rim"),
    freezingNova: new JsonAtlasEffectVisualDefinition("freezing-nova", "fx-freezing-nova", "wave"),
    renoCharge: new JsonAtlasEffectVisualDefinition("reno-frost-charge", "fx-reno-frost-charge", "preparation"),
    renoRelease: new JsonAtlasEffectVisualDefinition("reno-frost-release", "fx-reno-frost-release", "release"),
    renoLance: new JsonAtlasEffectVisualDefinition("reno-frost-lance", "fx-reno-frost-lance", "flight"),
    renoImpact: new JsonAtlasEffectVisualDefinition("reno-frost-impact", "fx-reno-frost-impact", "contact"),
}
export const poisonVisuals = {
    attack: new JsonAtlasEffectVisualDefinition("poison-attack", "poison_attack", "application"),
    hit: new JsonAtlasEffectVisualDefinition("poison-hit", "poison", "contact"),
    bubble: new JsonAtlasEffectVisualDefinition("poison-bubble", "fx-poison-bubble", "flight"),
    trail: new JsonAtlasEffectVisualDefinition("poison-bubble-trail", "fx-poison-bubble-trail", "trail"),
    burst: new JsonAtlasEffectVisualDefinition("poison-bubble-burst", "fx-poison-bubble-burst", "burst"),
    gas: new JsonAtlasEffectVisualDefinition("saulo-poison-gas", "fx-saulo-poison-gas", "field"),
    gasFront: new JsonAtlasEffectVisualDefinition("saulo-poison-gas-front", "fx-saulo-poison-gas-front", "field"),
}
export const lightningVisuals = {
    chainlightning: new JsonAtlasEffectVisualDefinition("chainlightning", "fx-chainlightning", "connection"),
    lightninghit: new JsonAtlasEffectVisualDefinition("lightninghit", "fx-lightninghit", "contact"),
}
export const necromancyVisuals = {
    slash: new JsonAtlasEffectVisualDefinition("dark-slash", "dark_slash", "contact"),
    circle: new JsonAtlasEffectVisualDefinition("magic-circle", "magic_circle2", "summon"),
    cleave: new JsonAtlasEffectVisualDefinition("dark-cleave", "clover-dark-cleave", "flight"),
    bolt: new JsonAtlasEffectVisualDefinition("deathbolt", "deathbolt", "flight"),
    drainSource: new JsonAtlasEffectVisualDefinition("vital-drain-source", "fx-vital-drain-source", "source"),
    drainPulse: new JsonAtlasEffectVisualDefinition("vital-drain-pulse", "fx-vital-drain-pulse", "flow"),
    drainReceiver: new JsonAtlasEffectVisualDefinition("vital-drain-receiver", "fx-vital-drain-receiver", "receiver"),
    souls: new JsonAtlasEffectVisualDefinition("soul-particles", "fx-soul-particles", "recovery"),
    skull: new JsonAtlasEffectVisualDefinition("death-skull", "fx-death-skull", "death"),
}
export const snowVisuals = {
    snowball: new JsonAtlasEffectVisualDefinition("snowball", "fx-snowball", "flight"),
    frost: new JsonAtlasEffectVisualDefinition("protective-frost", "fx-protective-frost", "storm"),
}
export const cassioVisuals = {
    bolt: new JsonAtlasEffectVisualDefinition("cassio-bolt", "fx-cassio-bolt", "flight"),
    mark: new JsonAtlasEffectVisualDefinition("last-rites-mark", "fx-last-rites-mark", "mark"),
    vanish: new JsonAtlasEffectVisualDefinition("last-rites-vanish", "fx-last-rites-vanish", "vanish"),
    emerge: new JsonAtlasEffectVisualDefinition("last-rites-emerge", "fx-last-rites-emerge", "emerge"),
    cross: new JsonAtlasEffectVisualDefinition("last-rites-cross", "fx-last-rites-cross", "impact"),
    shatter: new JsonAtlasEffectVisualDefinition("last-rites-shatter", "fx-last-rites-shatter", "burst"),
}
for (const visual of Object.values(cassioVisuals)) EffectVisualRegistry.register(visual.textureKey, visual)
export const vaniaVisuals = {
    flash: new JsonAtlasEffectVisualDefinition("crossbow-flash", "fx-crossbow-flash", "release"),
    silverFlash: new JsonAtlasEffectVisualDefinition("silver-bolt-flash", "fx-silver-bolt-flash", "release"),
    bolt: new JsonAtlasEffectVisualDefinition("silver-bolt", "fx-silver-bolt", "flight"),
}
export const lunarVisuals = {
    arrow:new JsonAtlasEffectVisualDefinition("luna-arrow","luna-arrow","light"),
    arcane:new JsonAtlasEffectVisualDefinition("luna-arcane","luna-arcane","light"),
    trail:new JsonAtlasEffectVisualDefinition("luna-trail","luna-trail","light"),
    orb:new JsonAtlasEffectVisualDefinition("luna-orb","luna-orb","light"),
    eclipse:new JsonAtlasEffectVisualDefinition("luna-eclipse","luna-eclipse","light"),
    blessing:new JsonAtlasEffectVisualDefinition("luna-blessing","luna-blessing","light"),
    shield:new JsonAtlasEffectVisualDefinition("luna-shield","luna-shield","light"),
    impact:new JsonAtlasEffectVisualDefinition("luna-impact","luna-impact","light"),
}
export const holyVisuals = {
    fervor: new JsonAtlasEffectVisualDefinition("divine-fervor","fx-divine-fervor","prayer"),
    bolt: new JsonAtlasEffectVisualDefinition("holybolt", "holybolt", "flight"),
    heal: new JsonAtlasEffectVisualDefinition("holy-heal", "holy_beam", "healing"),
    hit: new JsonAtlasEffectVisualDefinition("holy-hit", "fx-holyhit", "contact"),
}
export const paladinVisuals = {
    flight: new JsonAtlasEffectVisualDefinition("holy-shield", "holy_shield", "flight"),
    shield: new JsonAtlasEffectVisualDefinition("holy-shield-aura", "fx-holy-shield-aura", "announcement"),
    swords: new JsonAtlasEffectVisualDefinition("holy-swords", "holy_swords", "announcement"),
    cross: new JsonAtlasEffectVisualDefinition("holy-cross", "holy_cross", "announcement"),
}
export const natureVisuals = {
    bolt:new JsonAtlasEffectVisualDefinition("nature-bolt","fx-nature-bolt","flight"),
    call:new JsonAtlasEffectVisualDefinition("pack-call","fx-pack-call","activation"),
    fury:new JsonAtlasEffectVisualDefinition("pack-fury","fx-pack-fury","empowerment"),
    grief:new JsonAtlasEffectVisualDefinition("wild-grief","fx-wild-grief","empowerment"),
    dive:new JsonAtlasEffectVisualDefinition("raven-dive","fx-raven-dive","contact"),
    mist: new JsonAtlasEffectVisualDefinition("druid-mist", "fx-druid-mist", "activation"),
    heal: new JsonAtlasEffectVisualDefinition("nature-heal", "fx-nature-heal", "healing"),
    bite: new JsonAtlasEffectVisualDefinition("rake-bite", "fx-rake-bite", "contact"),
    cleave: new JsonAtlasEffectVisualDefinition("bear-cleave", "fx-bear-cleave", "sweep"),
}
for (const family of [lunarVisuals, fireVisuals, iceVisuals, poisonVisuals, lightningVisuals, necromancyVisuals, snowVisuals, vaniaVisuals, holyVisuals, paladinVisuals, natureVisuals]) {
    for (const visual of Object.values(family)) EffectVisualRegistry.register(visual.textureKey, visual)
}

export const arrowVisual = new JsonAtlasEffectVisualDefinition("arrow", "fx-arrow", "flight")
EffectVisualRegistry.register(arrowVisual.textureKey, arrowVisual)

export const magicShieldVisual = new JsonAtlasEffectVisualDefinition("magic-shield", "magic_shield", "activation")
EffectVisualRegistry.register(magicShieldVisual.textureKey, magicShieldVisual)

export const soulKnifeVisual = new JsonAtlasEffectVisualDefinition("soul-knife", "fx-soul-knife", "flight")
EffectVisualRegistry.register(soulKnifeVisual.textureKey, soulKnifeVisual)

export const chichiVisuals = {
    arrival: new JsonAtlasEffectVisualDefinition("ki-clone-arrival", "fx-ki-clone-arrival", "summon"),
    departure: new JsonAtlasEffectVisualDefinition("ki-clone-departure", "fx-ki-clone-departure", "departure"),
    razor: new JsonAtlasEffectVisualDefinition("wind-razor", "fx-wind-razor", "flight"),
    breeze: new JsonAtlasEffectVisualDefinition("wind-breeze", "fx-wind-breeze", "healing"),
    source: new JsonAtlasEffectVisualDefinition("renewing-mist-source", "fx-renewing-mist-source", "source"),
    pulse: new JsonAtlasEffectVisualDefinition("renewing-mist-pulse", "fx-renewing-mist-pulse", "flow"),
    receiver: new JsonAtlasEffectVisualDefinition("renewing-mist-receiver", "fx-renewing-mist-receiver", "receiver"),
}
for (const visual of Object.values(chichiVisuals)) EffectVisualRegistry.register(visual.textureKey, visual)

export const ragnarosVisuals = {
    body: new JsonAtlasEffectVisualDefinition("ragnaros-lava", "fx-ragnaros-lava", "body"),
    cone: new JsonAtlasEffectVisualDefinition("ragnaros-lava-cone", "fx-ragnaros-lava-cone", "retaliation"),
}
for (const visual of Object.values(ragnarosVisuals)) EffectVisualRegistry.register(visual.textureKey, visual)

export const nalaVisuals = {
    head: new JsonAtlasEffectVisualDefinition('nala-serpent-head', 'fx-nala-serpent-head', 'flight'),
    body: new JsonAtlasEffectVisualDefinition('nala-serpent-body', 'fx-nala-serpent-body', 'flight'),
    tail: new JsonAtlasEffectVisualDefinition('nala-serpent-tail', 'fx-nala-serpent-tail', 'flight'),
    splash: new JsonAtlasEffectVisualDefinition('nala-serpent-splash', 'fx-nala-serpent-splash', 'contact'),
}
for (const visual of Object.values(nalaVisuals)) EffectVisualRegistry.register(visual.textureKey, visual)

export const shadowStepVisuals = {
    departure: new JsonAtlasEffectVisualDefinition('shadow-step-departure', 'fx-shadow-step-departure', 'departure'),
    arrival: new JsonAtlasEffectVisualDefinition('shadow-step-arrival', 'fx-shadow-step-arrival', 'arrival'),
}
for (const visual of Object.values(shadowStepVisuals)) EffectVisualRegistry.register(visual.textureKey, visual)

export const iagoWhirlwindVisual = new JsonAtlasEffectVisualDefinition('iago-whirlwind', 'fx-iago-whirlwind', 'storm')
EffectVisualRegistry.register(iagoWhirlwindVisual.textureKey, iagoWhirlwindVisual)

export const ednoVisuals = {
    shield: new JsonAtlasEffectVisualDefinition('edno-spectral-shield', 'fx-edno-spectral-shield', 'body'),
    impact: new JsonAtlasEffectVisualDefinition('edno-spectral-impact', 'fx-edno-spectral-impact', 'contact'),
}
const solar = (name:string,purpose="solar") => new JsonAtlasEffectVisualDefinition(`uriel-${name}`, `fx-uriel-${name}`, purpose)
export const urielVisuals = {
    heat:solar("radiant-heat","flow"), wings:solar("wing-glow","flow"), cut:solar("cleave"),
    pillar:solar("light-pillar"), wave:solar("celestial-wrath"), seal:solar("consecrated-ground","flow"), end:solar("ground-end"),
}
for (const visual of Object.values(urielVisuals)) EffectVisualRegistry.register(visual.textureKey,visual)
for (const visual of Object.values(ednoVisuals)) EffectVisualRegistry.register(visual.textureKey, visual)

export const bolorVisuals = {
    cap: new JsonAtlasEffectVisualDefinition("bolor-cap","fx-bolor-cap","grow"),
    burst: new JsonAtlasEffectVisualDefinition("bolor-burst","fx-bolor-burst","burst"),
    pulse: new JsonAtlasEffectVisualDefinition("bolor-pulse","fx-bolor-pulse","pulse"),
    return: new JsonAtlasEffectVisualDefinition("bolor-return","fx-bolor-return","return"),
}
for(const visual of Object.values(bolorVisuals)) EffectVisualRegistry.register(visual.textureKey,visual)

export const antonioVisuals = {
    egg: new JsonAtlasEffectVisualDefinition('antonio-egg', 'fx-antonio-egg', 'incubation'),
    hatch: new JsonAtlasEffectVisualDefinition('antonio-hatch', 'fx-antonio-hatch', 'rupture'),
    antling: new JsonAtlasEffectVisualDefinition('antonio-antling', 'fx-antonio-antling', 'march'),
}
for (const visual of Object.values(antonioVisuals)) EffectVisualRegistry.register(visual.textureKey, visual)

export const soritaVisuals = Array.from({ length: SORITA_DIE_FACES }, (_, index) => {
    const id = `sorita-dice-${index + 1}`
    return new JsonAtlasEffectVisualDefinition(id, `fx-${id}`, "roll")
})
for (const visual of soritaVisuals) EffectVisualRegistry.register(visual.textureKey, visual)

export const maricuriVisuals = {
    small: new JsonAtlasEffectVisualDefinition('maricuri-flask-small', 'fx-maricuri-flask-small', 'throw'),
    large: new JsonAtlasEffectVisualDefinition('maricuri-flask-large', 'fx-maricuri-flask-large', 'throw'),
    smallBurst: new JsonAtlasEffectVisualDefinition('maricuri-burst-small', 'fx-maricuri-burst-small', 'burst'),
    largeBurst: new JsonAtlasEffectVisualDefinition('maricuri-burst-large', 'fx-maricuri-burst-large', 'burst'),
    gas: new JsonAtlasEffectVisualDefinition('maricuri-gas-cloud', 'fx-maricuri-gas-cloud', 'flow'),
}
for (const visual of Object.values(maricuriVisuals)) EffectVisualRegistry.register(visual.textureKey, visual)

export const dranhoVisuals = {
    ally: new JsonAtlasEffectVisualDefinition('dranho-ally-flow', 'fx-dranho-ally-flow', 'flow'),
    core: new JsonAtlasEffectVisualDefinition('dranho-arcane-core', 'fx-dranho-arcane-core', 'source'),
    mote: new JsonAtlasEffectVisualDefinition('dranho-arcane-mote', 'fx-dranho-arcane-mote', 'flow'),
    pulse: new JsonAtlasEffectVisualDefinition('dranho-beam-pulse', 'fx-dranho-beam-pulse', 'flow'),
    receiver: new JsonAtlasEffectVisualDefinition('dranho-beam-receiver', 'fx-dranho-beam-receiver', 'receiver'),
}
for (const visual of Object.values(dranhoVisuals)) EffectVisualRegistry.register(visual.textureKey, visual)

export const silviaVisuals = {
    source: new JsonAtlasEffectVisualDefinition('silvia-chain-source', 'fx-silvia-chain-source', 'release'),
    link: new JsonAtlasEffectVisualDefinition('silvia-chain-link', 'fx-silvia-chain-link', 'link'),
    hook: new JsonAtlasEffectVisualDefinition('silvia-chain-hook', 'fx-silvia-chain-hook', 'hook'),
    contact: new JsonAtlasEffectVisualDefinition('silvia-chain-contact', 'fx-silvia-chain-contact', 'contact'),
    pulse: new JsonAtlasEffectVisualDefinition('silvia-chain-pulse', 'fx-silvia-chain-pulse', 'tension'),
}
for (const visual of Object.values(silviaVisuals)) EffectVisualRegistry.register(visual.textureKey, visual)

export const rokmoraVisuals = {
    archer: new JsonAtlasEffectVisualDefinition('rokmora-archer', 'fx-rokmora-archer', 'constellation'),
    dragon: new JsonAtlasEffectVisualDefinition('rokmora-dragon', 'fx-rokmora-dragon', 'constellation'),
    chalice: new JsonAtlasEffectVisualDefinition('rokmora-chalice', 'fx-rokmora-chalice', 'constellation'),
    star: new JsonAtlasEffectVisualDefinition('rokmora-star', 'fx-rokmora-star', 'orbit'),
    flight: new JsonAtlasEffectVisualDefinition('rokmora-star-flight', 'fx-rokmora-star-flight', 'flight'),
    wave: new JsonAtlasEffectVisualDefinition('rokmora-chalice-wave', 'fx-rokmora-chalice-wave', 'pulse'),
    dragonStar: new JsonAtlasEffectVisualDefinition('rokmora-star-dragon', 'fx-rokmora-star-dragon', 'orbit'),
    chaliceStar: new JsonAtlasEffectVisualDefinition('rokmora-star-chalice', 'fx-rokmora-star-chalice', 'orbit'),
    chargedStar: new JsonAtlasEffectVisualDefinition('rokmora-star-charge', 'fx-rokmora-star-charge', 'orbit'),
}
for (const visual of Object.values(rokmoraVisuals)) EffectVisualRegistry.register(visual.textureKey, visual)

function gravity(id: string, purpose: string) {
    return new JsonAtlasEffectVisualDefinition(`robilton-${id}`, `fx-robilton-${id}`, purpose)
}
export const robiltonVisuals = {
    arrow: gravity('gravity-arrow', 'flight'),
    orb: gravity('gravity-orb', 'orbit'),
    core: gravity('neutron-core', 'star'),
    ring: gravity('accretion-ring', 'accretion'),
    trail: gravity('neutron-trail', 'trail'),
    explosion: gravity('neutron-explosion', 'impact'),
    hole: gravity('black-hole', 'horizon'),
    spiral: gravity('gravity-spiral', 'infall'),
}
for (const visual of Object.values(robiltonVisuals)) EffectVisualRegistry.register(visual.textureKey, visual)

function fateVisual(name: string, phase: string) {
    return new JsonAtlasEffectVisualDefinition(`rodolfo-${name}`, `fx-rodolfo-${name}`, phase)
}
export const rodolfoVisuals = {
    water: fateVisual('water-orb', 'flight'),
    large: fateVisual('water-orb-large', 'flight'),
    splash: fateVisual('water-splash', 'burst'),
    drill: fateVisual('earth-drill', 'flight'),
    pulse: fateVisual('chain-pulse', 'connect'),
    ignition: fateVisual('nuclear-ignition', 'charge'),
    blast: fateVisual('nuclear-blast', 'blast'),
}
for (const visual of Object.values(rodolfoVisuals)) EffectVisualRegistry.register(visual.textureKey, visual)

export const slimeVisuals = {
    splitSplash: new JsonAtlasEffectVisualDefinition('slime-split-splash', 'fx-slime-split-splash', 'split'),
}
for (const visual of Object.values(slimeVisuals)) EffectVisualRegistry.register(visual.textureKey, visual)

export const physicalImpactVisuals = {
    smoke: new JsonAtlasEffectVisualDefinition('threshold-smoke', 'fx-threshold-smoke', 'particle'),
    blood: new JsonAtlasEffectVisualDefinition('blood-drop', 'fx-blood-drop', 'particle'),
    bone: new JsonAtlasEffectVisualDefinition('bone-shard', 'fx-bone-shard', 'particle'),
    pool: new JsonAtlasEffectVisualDefinition('blood-pool', 'fx-blood-pool', 'settle'),
}
for (const visual of Object.values(physicalImpactVisuals)) EffectVisualRegistry.register(visual.textureKey, visual)

export const feralThreatVisual = new JsonAtlasEffectVisualDefinition("feral-threat", "fx-feral-threat", "threat")
EffectVisualRegistry.register(feralThreatVisual.textureKey, feralThreatVisual)

export const artifactVisuals = {
    mana: new JsonAtlasEffectVisualDefinition('ludens-tempest', 'fx-ludens-tempest', 'burst'),
    cone: new JsonAtlasEffectVisualDefinition('titanic-hydra', 'fx-titanic-hydra', 'cleave'),
}
for (const visual of Object.values(artifactVisuals)) EffectVisualRegistry.register(visual.textureKey, visual)

export const woodlandVisuals = {
    root:new JsonAtlasEffectVisualDefinition('wild-roots','fx-wild-roots','impact'),
    web:new JsonAtlasEffectVisualDefinition('silk-snare','fx-silk-snare','impact'),
}
for (const visual of Object.values(woodlandVisuals)) EffectVisualRegistry.register(visual.textureKey, visual)
export const bossVisuals = {
    'dark-dungeon': new JsonAtlasEffectVisualDefinition('boss-royal','fx-boss-royal','seal'),
    'frozen-cathedral': new JsonAtlasEffectVisualDefinition('boss-glacial','fx-boss-glacial','seal'),
    'infernal-throne': new JsonAtlasEffectVisualDefinition('boss-infernal','fx-boss-infernal','seal'),
    'celestial-temple': new JsonAtlasEffectVisualDefinition('boss-solar','fx-boss-solar','seal'),
    'dragons-lair': new JsonAtlasEffectVisualDefinition('boss-dragon','fx-boss-dragon','seal'),
    'abyssal-void': new JsonAtlasEffectVisualDefinition('boss-abyss','fx-boss-abyss','seal'),
    necropolis: new JsonAtlasEffectVisualDefinition('boss-funerary','fx-boss-funerary','seal'),
    'forgotten-forest': new JsonAtlasEffectVisualDefinition('boss-ancient','fx-boss-ancient','seal'),
}
for (const visual of Object.values(bossVisuals)) EffectVisualRegistry.register(visual.textureKey,visual)

export const dragonVisuals = {
    breath: new JsonAtlasEffectVisualDefinition('dragon-breath','fx-dragon-breath','flow'),
    thrust: new JsonAtlasEffectVisualDefinition('dragon-thrust','fx-dragon-thrust','cut'),
    sweep: new JsonAtlasEffectVisualDefinition('dragon-sweep','fx-dragon-sweep','arc'),
    blast: new JsonAtlasEffectVisualDefinition('dragon-blast','fx-dragon-blast','burst'),
}
for(const visual of Object.values(dragonVisuals)) EffectVisualRegistry.register(visual.textureKey,visual)
export const adventureLootVisuals = {
    pile: new JsonAtlasEffectVisualDefinition('adventure-gold-pile', 'fx-adventure-gold-pile', 'loot'),
    silver: new JsonAtlasEffectVisualDefinition('adventure-loot-beam-silver', 'fx-adventure-loot-beam-silver', 'loot'),
    gold: new JsonAtlasEffectVisualDefinition('adventure-loot-beam-gold', 'fx-adventure-loot-beam-gold', 'loot'),
}
for (const visual of Object.values(adventureLootVisuals)) EffectVisualRegistry.register(visual.textureKey, visual)

export const abelVisuals = {
    veil: new JsonAtlasEffectVisualDefinition("abel-veil","fx-abel-veil","veil"),
    links: new JsonAtlasEffectVisualDefinition("abel-links","fx-abel-links","links"),
    faith: new JsonAtlasEffectVisualDefinition("abel-faith","fx-abel-faith","faith"),
    grace: new JsonAtlasEffectVisualDefinition("abel-grace","fx-abel-grace","grace"),
    ward: new JsonAtlasEffectVisualDefinition("abel-ward","fx-abel-ward","ward"),
    rise: new JsonAtlasEffectVisualDefinition("abel-rise","fx-abel-rise","rise"),
    impact: new JsonAtlasEffectVisualDefinition("abel-impact","fx-abel-impact","impact"),
    penance: new JsonAtlasEffectVisualDefinition("abel-penance","fx-abel-penance","penance"),
    flail: new JsonAtlasEffectVisualDefinition("abel-flail","fx-abel-flail","flail"),
}
for (const v of Object.values(abelVisuals)) EffectVisualRegistry.register(v.textureKey, v)

function tideVisual(id:string) {
    const visual=new JsonAtlasEffectVisualDefinition(`neryssa-${id}`,`fx-neryssa-${id}`,id)
    EffectVisualRegistry.register(visual.textureKey, visual)
    return visual
}
export const tideVisuals={orb:tideVisual('orb'),deep:tideVisual('deep'),surf:tideVisual('surf'),
    burst:tideVisual('burst'),bubble:tideVisual('bubble'),pearl:tideVisual('pearl')}
for (const id of ['legion-guard','legion-spear','legion-dust','legion-stun'])
    EffectVisualRegistry.register(id,new JsonAtlasEffectVisualDefinition(id,id,'body'))

const blade = (name:string)=>new JsonAtlasEffectVisualDefinition(`kirido-${name}`,`fx-kirido-${name}`,'blade')
export const kiridoVisuals={awakening:blade('awakening'),'eclipse-slash':blade('eclipse-slash'),'aurora-slash':blade('aurora-slash'),parry:blade('parry'),'dual-parry':blade('dual-parry'),dodge:blade('dodge')}
for(const effect of Object.values(kiridoVisuals)) EffectVisualRegistry.register(effect.textureKey,effect)
const gel = (name:string)=>new JsonAtlasEffectVisualDefinition(`remulo-${name}`,`fx-remulo-${name}`,'flow')
export const remuloVisuals={orb:gel('orb'),splash:gel('splash'),vortex:gel('vortex')}
for(const effect of Object.values(remuloVisuals)) EffectVisualRegistry.register(effect.textureKey,effect)

export const shadowVisuals=new Map(['extract','rise','absorb','transform','return','dissolve','revive','mark','crown','aura'].map(name=>{
    const v=new JsonAtlasEffectVisualDefinition(`serginho-${name}`,`fx-serginho-${name}`,'mist')
    EffectVisualRegistry.register(v.textureKey,v)
    return [name,v] as const
}))

const silk=(id:string)=>new JsonAtlasEffectVisualDefinition(`filomena-${id}`,`fx-filomena-${id}`,"silk")
export const silkVisuals={dart:silk("dart"),spit:silk("spit"),impact:silk("impact"),root:silk("root"),
    mark:silk("mark"),molt:silk("molt"),spread:silk("spread"),cathedral:silk("cathedral"),close:silk("close")}
for(const effect of Object.values(silkVisuals)) EffectVisualRegistry.register(effect.textureKey,effect)

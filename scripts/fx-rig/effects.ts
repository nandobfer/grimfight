import {remuloEffects} from "../../assets-src/fx/remulo/remulo.fx.ts"
import {silkEffects} from "../../assets-src/fx/filomena/filomena.fx.ts"
import {kiridoEffects} from "../../assets-src/fx/kirido/kirido.fx.ts"
import {serginhoEffects} from "../../assets-src/fx/serginho/serginho.fx.ts"
import { tides } from "../../assets-src/fx/parts/neryssa.ts"
import { legionEffects } from "../../assets-src/fx/legion-guard/legion.fx.ts"
import { slimeSplitSplash } from '../../assets-src/fx/slime-split-splash/slime-split-splash.fx.ts'
import { explosivePumpkin } from '../../assets-src/fx/explosive-pumpkin/explosive-pumpkin.fx.ts'
import { bloodDrop } from '../../assets-src/fx/blood-drop/blood-drop.fx.ts'
import { deathSkull } from '../../assets-src/fx/death-skull/death-skull.fx.ts'
import { feralThreat } from '../../assets-src/fx/feral-threat/feral-threat.fx.ts'
import { boneShard } from '../../assets-src/fx/bone-shard/bone-shard.fx.ts'
import { bloodPool } from '../../assets-src/fx/blood-pool/blood-pool.fx.ts'
import { melisandreFireAura } from "../../assets-src/fx/melisandre-fire-aura/melisandre-fire-aura.fx.ts"
import { divineFervor } from "../../assets-src/fx/divine-fervor/divine-fervor.fx.ts"
import { fireball } from "../../assets-src/fx/fireball/fireball.fx.ts"
import { firehit } from "../../assets-src/fx/firehit/firehit.fx.ts"
import { explosion } from "../../assets-src/fx/explosion/explosion.fx.ts"
import { iceshard } from "../../assets-src/fx/iceshard/iceshard.fx.ts"
import { coldhit } from "../../assets-src/fx/coldhit/coldhit.fx.ts"
import { blizzard } from "../../assets-src/fx/blizzard/blizzard.fx.ts"
import { frozen } from "../../assets-src/fx/frozen/frozen.fx.ts"
import { poisonAttack } from "../../assets-src/fx/poison-attack/poison-attack.fx.ts"
import { poisonHit } from "../../assets-src/fx/poison-hit/poison-hit.fx.ts"
import { chainlightning } from "../../assets-src/fx/chainlightning/chainlightning.fx.ts"
import { lightninghit } from "../../assets-src/fx/lightninghit/lightninghit.fx.ts"
import { arrow } from "../../assets-src/fx/arrow/arrow.fx.ts"
import { magicShield } from "../../assets-src/fx/magic-shield/magic-shield.fx.ts"
import { darkSlash } from "../../assets-src/fx/dark-slash/dark-slash.fx.ts"
import { darkCleave } from "../../assets-src/fx/dark-cleave/dark-cleave.fx.ts"
import { magicCircle } from "../../assets-src/fx/magic-circle/magic-circle.fx.ts"
import { froststrike } from "../../assets-src/fx/froststrike/froststrike.fx.ts"
import { froststrikeWide } from "../../assets-src/fx/froststrike-wide/froststrike-wide.fx.ts"
import { icespike } from "../../assets-src/fx/icespike/icespike.fx.ts"
import { froststrikeRim } from "../../assets-src/fx/froststrike-rim/froststrike-rim.fx.ts"
import { snowball } from "../../assets-src/fx/snowball/snowball.fx.ts"
import { protectiveFrost } from "../../assets-src/fx/protective-frost/protective-frost.fx.ts"

import { freezingNova } from "../../assets-src/fx/freezing-nova/freezing-nova.fx.ts"
import { soulKnife } from "../../assets-src/fx/soul-knife/soul-knife.fx.ts"
import { crossbowFlash } from "../../assets-src/fx/crossbow-flash/crossbow-flash.fx.ts"
import { silverBoltFlash } from "../../assets-src/fx/silver-bolt-flash/silver-bolt-flash.fx.ts"
import { cassioEffects } from "../../assets-src/fx/parts/last-rites.ts"
import { silverBolt } from "../../assets-src/fx/silver-bolt/silver-bolt.fx.ts"
import { lunar } from "../../assets-src/fx/parts/luna.ts"
import { holybolt } from "../../assets-src/fx/holybolt/holybolt.fx.ts"
import { holyHeal } from "../../assets-src/fx/holy-heal/holy-heal.fx.ts"
import { holyHit } from "../../assets-src/fx/holy-hit/holy-hit.fx.ts"

import { holyShield } from '../../assets-src/fx/holy-shield/holy-shield.fx.ts'
import { holyShieldAura } from '../../assets-src/fx/holy-shield-aura/holy-shield-aura.fx.ts'
import { holySwords } from '../../assets-src/fx/holy-swords/holy-swords.fx.ts'
import { holyCross } from '../../assets-src/fx/holy-cross/holy-cross.fx.ts'
import { druidMist } from '../../assets-src/fx/druid-mist/druid-mist.fx.ts'
import { natureHeal } from '../../assets-src/fx/nature-heal/nature-heal.fx.ts'
import { rakeBite } from '../../assets-src/fx/rake-bite/rake-bite.fx.ts'
import { urielEffects } from '../../assets-src/fx/uriel/uriel.fx.ts'
import { bearCleave } from '../../assets-src/fx/bear-cleave/bear-cleave.fx.ts'
import {silvanoFx} from '../../assets-src/fx/silvano/silvano.fx.ts'
import { arrival } from '../../assets-src/fx/ki-clone-arrival/ki-clone-arrival.fx.ts'
import { departure } from '../../assets-src/fx/ki-clone-departure/ki-clone-departure.fx.ts'
import { razor } from '../../assets-src/fx/wind-razor/wind-razor.fx.ts'
import { breeze } from '../../assets-src/fx/wind-breeze/wind-breeze.fx.ts'
import { source } from '../../assets-src/fx/renewing-mist-source/renewing-mist-source.fx.ts'
import { pulse } from '../../assets-src/fx/renewing-mist-pulse/renewing-mist-pulse.fx.ts'
import { receiver } from '../../assets-src/fx/renewing-mist-receiver/renewing-mist-receiver.fx.ts'
import { flamingOrb } from '../../assets-src/fx/flaming-orb/flaming-orb.fx.ts'
import { flameSlash } from '../../assets-src/fx/flame-slash/flame-slash.fx.ts'
import { fireRaySource } from '../../assets-src/fx/fire-ray-source/fire-ray-source.fx.ts'
import { fireRaySegment } from '../../assets-src/fx/fire-ray-segment/fire-ray-segment.fx.ts'
import { fireRayTip } from '../../assets-src/fx/fire-ray-tip/fire-ray-tip.fx.ts'

import { ragnarosLava } from '../../assets-src/fx/ragnaros-lava/ragnaros-lava.fx.ts'
import { ragnarosLavaCone } from '../../assets-src/fx/ragnaros-lava-cone/ragnaros-lava-cone.fx.ts'
import { poisonBubble } from '../../assets-src/fx/poison-bubble/poison-bubble.fx.ts'
import { poisonBubbleTrail } from '../../assets-src/fx/poison-bubble-trail/poison-bubble-trail.fx.ts'
import { poisonBubbleBurst } from '../../assets-src/fx/poison-bubble-burst/poison-bubble-burst.fx.ts'

import { serpentHead } from '../../assets-src/fx/nala-serpent-head/nala-serpent-head.fx.ts'
import { serpentBody } from '../../assets-src/fx/nala-serpent-body/nala-serpent-body.fx.ts'
import { serpentTail } from '../../assets-src/fx/nala-serpent-tail/nala-serpent-tail.fx.ts'
import { serpentSplash } from '../../assets-src/fx/nala-serpent-splash/nala-serpent-splash.fx.ts'
import { sauloPoisonGas } from '../../assets-src/fx/saulo-poison-gas/saulo-poison-gas.fx.ts'
import { sauloPoisonGasFront } from '../../assets-src/fx/saulo-poison-gas-front/saulo-poison-gas-front.fx.ts'
import { shadowDeparture } from '../../assets-src/fx/shadow-step-departure/shadow-step-departure.fx.ts'
import { shadowArrival } from '../../assets-src/fx/shadow-step-arrival/shadow-step-arrival.fx.ts'
import { whirlwind } from '../../assets-src/fx/iago-whirlwind/iago-whirlwind.fx.ts'
import { spectralShield } from '../../assets-src/fx/edno-spectral-shield/edno-spectral-shield.fx.ts'
import { spectralImpact } from '../../assets-src/fx/edno-spectral-impact/edno-spectral-impact.fx.ts'
import { antonioEgg } from '../../assets-src/fx/antonio-egg/antonio-egg.fx.ts'
import { antonioHatch } from '../../assets-src/fx/antonio-hatch/antonio-hatch.fx.ts'
import { antonioAntling } from '../../assets-src/fx/antonio-antling/antonio-antling.fx.ts'
import { die1 } from '../../assets-src/fx/sorita-dice-1/sorita-dice-1.fx.ts'
import { die2 } from '../../assets-src/fx/sorita-dice-2/sorita-dice-2.fx.ts'
import { die3 } from '../../assets-src/fx/sorita-dice-3/sorita-dice-3.fx.ts'
import { die4 } from '../../assets-src/fx/sorita-dice-4/sorita-dice-4.fx.ts'
import { die5 } from '../../assets-src/fx/sorita-dice-5/sorita-dice-5.fx.ts'
import { die6 } from '../../assets-src/fx/sorita-dice-6/sorita-dice-6.fx.ts'
import { smallFlask } from '../../assets-src/fx/maricuri-flask-small/maricuri-flask-small.fx.ts'
import { largeFlask } from '../../assets-src/fx/maricuri-flask-large/maricuri-flask-large.fx.ts'
import { smallBurst } from '../../assets-src/fx/maricuri-burst-small/maricuri-burst-small.fx.ts'
import { largeBurst } from '../../assets-src/fx/maricuri-burst-large/maricuri-burst-large.fx.ts'
import { maricuriGas } from '../../assets-src/fx/maricuri-gas-cloud/maricuri-gas-cloud.fx.ts'
import { allyFlow } from '../../assets-src/fx/dranho-ally-flow/dranho-ally-flow.fx.ts'
import { arcaneCore } from '../../assets-src/fx/dranho-arcane-core/dranho-arcane-core.fx.ts'
import { arcaneMote } from '../../assets-src/fx/dranho-arcane-mote/dranho-arcane-mote.fx.ts'
import { beamPulse } from '../../assets-src/fx/dranho-beam-pulse/dranho-beam-pulse.fx.ts'
import { beamReceiver } from '../../assets-src/fx/dranho-beam-receiver/dranho-beam-receiver.fx.ts'
import { chainSource } from '../../assets-src/fx/silvia-chain-source/silvia-chain-source.fx.ts'
import { chainLink } from '../../assets-src/fx/silvia-chain-link/silvia-chain-link.fx.ts'
import { chainHook } from '../../assets-src/fx/silvia-chain-hook/silvia-chain-hook.fx.ts'
import { chainContact } from '../../assets-src/fx/silvia-chain-contact/silvia-chain-contact.fx.ts'
import { chainPulse } from '../../assets-src/fx/silvia-chain-pulse/silvia-chain-pulse.fx.ts'
import { archer } from '../../assets-src/fx/rokmora-archer/rokmora-archer.fx.ts'
import { dragon } from '../../assets-src/fx/rokmora-dragon/rokmora-dragon.fx.ts'
import { chalice } from '../../assets-src/fx/rokmora-chalice/rokmora-chalice.fx.ts'
import { orbitalStar, dragonStar, chaliceStar, chargedStar } from '../../assets-src/fx/rokmora-star/rokmora-star.fx.ts'
import { starFlight } from '../../assets-src/fx/rokmora-star-flight/rokmora-star-flight.fx.ts'
import { chaliceWave } from '../../assets-src/fx/rokmora-chalice-wave/rokmora-chalice-wave.fx.ts'
import { arrow as gravityArrow } from '../../assets-src/fx/robilton-gravity-arrow/robilton-gravity-arrow.fx.ts'
import { orb as gravityOrb } from '../../assets-src/fx/robilton-gravity-orb/robilton-gravity-orb.fx.ts'
import { core as neutronCore } from '../../assets-src/fx/robilton-neutron-core/robilton-neutron-core.fx.ts'
import { ring as accretionRing } from '../../assets-src/fx/robilton-accretion-ring/robilton-accretion-ring.fx.ts'
import { trail as neutronTrail } from '../../assets-src/fx/robilton-neutron-trail/robilton-neutron-trail.fx.ts'
import { explosion as neutronExplosion } from '../../assets-src/fx/robilton-neutron-explosion/robilton-neutron-explosion.fx.ts'
import { hole as blackHole } from '../../assets-src/fx/robilton-black-hole/robilton-black-hole.fx.ts'
import { spiral as gravitySpiral } from '../../assets-src/fx/robilton-gravity-spiral/robilton-gravity-spiral.fx.ts'
import { deathbolt } from '../../assets-src/fx/deathbolt/deathbolt.fx.ts'
import { drainSource } from '../../assets-src/fx/vital-drain-source/vital-drain-source.fx.ts'
import { drainPulse } from '../../assets-src/fx/vital-drain-pulse/vital-drain-pulse.fx.ts'
import { drainReceiver } from '../../assets-src/fx/vital-drain-receiver/vital-drain-receiver.fx.ts'
import { soulParticles } from '../../assets-src/fx/soul-particles/soul-particles.fx.ts'
import { ludensTempest } from '../../assets-src/fx/ludens-tempest/ludens-tempest.fx.ts'
import { titanicHydra } from '../../assets-src/fx/titanic-hydra/titanic-hydra.fx.ts'
import { charge as frostCharge } from '../../assets-src/fx/reno-frost-charge/reno-frost-charge.fx.ts'
import { release as frostRelease } from '../../assets-src/fx/reno-frost-release/reno-frost-release.fx.ts'
import { lance as frostLance } from '../../assets-src/fx/reno-frost-lance/reno-frost-lance.fx.ts'
import { impact as frostImpact } from '../../assets-src/fx/reno-frost-impact/reno-frost-impact.fx.ts'

import {woodland} from '../../assets-src/fx/parts/woodland.ts'
import {bossRune} from '../../assets-src/fx/parts/adventure-boss.ts'
import {dragonTile} from '../../assets-src/fx/parts/dragon.ts'
import { pile } from '../../assets-src/fx/adventure-gold-pile/adventure-gold-pile.fx.ts'
import { silverBeam } from '../../assets-src/fx/adventure-loot-beam-silver/adventure-loot-beam-silver.fx.ts'
import { goldBeam } from '../../assets-src/fx/adventure-loot-beam-gold/adventure-loot-beam-gold.fx.ts'
import { abelEffects } from "../../assets-src/fx/parts/abel.ts"
import { bolorEffects } from "../../assets-src/fx/parts/bolor.ts"
export const effects = [
    ...abelEffects,
    ...bolorEffects,
    fireball,
    firehit,
    explosion,
    iceshard,
    coldhit,
    blizzard,
    frozen,
    poisonAttack,
    poisonHit,
    chainlightning,
    lightninghit,
    arrow,
    magicShield,
    darkSlash,
    magicCircle,
    darkCleave,
    froststrike,
    froststrikeWide,
    icespike,
    froststrikeRim,
    freezingNova,
    snowball,
    protectiveFrost,
    soulKnife,
    crossbowFlash,
    silverBoltFlash,
    silverBolt,
    ...cassioEffects,
    ...['arrow', 'arcane', 'orb', 'eclipse', 'blessing', 'shield', 'impact', 'trail'].map(lunar),
    holybolt,
    holyHeal,
    holyHit,
    holyShield,
    holyShieldAura,
    holySwords,
    holyCross,
    druidMist,
    natureHeal,
    rakeBite,
    bearCleave,
    ...silvanoFx,
    ...urielEffects,
    ...kiridoEffects,
    ...remuloEffects,
    ...serginhoEffects,
    ...silkEffects,
    arrival, departure, razor, breeze, source, pulse, receiver,
    flamingOrb,
    melisandreFireAura,
    divineFervor,
    flameSlash,
    ragnarosLava,
    ragnarosLavaCone,
    poisonBubble,
    poisonBubbleTrail,
    poisonBubbleBurst,
    fireRaySource, fireRaySegment, fireRayTip,
    serpentHead, serpentBody, serpentTail, serpentSplash,
    sauloPoisonGas,
    sauloPoisonGasFront,
    shadowDeparture, shadowArrival,
    whirlwind,
    spectralShield, spectralImpact,
    antonioEgg, antonioHatch, antonioAntling,
    die1, die2, die3, die4, die5, die6,
    smallFlask, largeFlask, smallBurst, largeBurst, maricuriGas,
    allyFlow, arcaneCore, arcaneMote, beamPulse, beamReceiver,
    chainSource, chainLink, chainHook, chainContact, chainPulse,
    archer, dragon, chalice, orbitalStar, starFlight, chaliceWave,
    dragonStar, chaliceStar, chargedStar,
    gravityArrow, gravityOrb, neutronCore, accretionRing, neutronTrail, neutronExplosion, blackHole, gravitySpiral,
    ...tides,
    ...legionEffects,
    waterOrb, waterOrbLarge, waterSplash, earthDrill, fatePulse, ignition, blast,
    explosivePumpkin,
    deathbolt, drainSource, drainPulse, drainReceiver, soulParticles,
    slimeSplitSplash,
    bloodDrop, boneShard, bloodPool,
    deathSkull, feralThreat,
    ludensTempest, titanicHydra,
    frostCharge, frostRelease, frostLance, frostImpact, thresholdSmoke,
    pile, silverBeam, goldBeam,
    woodland(true), woodland(false),
    bossRune('royal'), bossRune('glacial'), bossRune('ancient'), bossRune('infernal'), bossRune('funerary'), bossRune('solar'), bossRune('abyss'), bossRune('dragon'),
    dragonTile('breath'), dragonTile('thrust'), dragonTile('sweep'), dragonTile('blast'),
]
import { thresholdSmoke } from '../../assets-src/fx/threshold-smoke/threshold-smoke.fx.ts'
import {waterOrb} from '../../assets-src/fx/rodolfo-water-orb/rodolfo-water-orb.fx.ts'
import {waterOrbLarge} from '../../assets-src/fx/rodolfo-water-orb-large/rodolfo-water-orb-large.fx.ts'
import {waterSplash} from '../../assets-src/fx/rodolfo-water-splash/rodolfo-water-splash.fx.ts'
import {earthDrill} from '../../assets-src/fx/rodolfo-earth-drill/rodolfo-earth-drill.fx.ts'
import {fatePulse} from '../../assets-src/fx/rodolfo-chain-pulse/rodolfo-chain-pulse.fx.ts'
import {ignition} from '../../assets-src/fx/rodolfo-nuclear-ignition/rodolfo-nuclear-ignition.fx.ts'
import {blast} from '../../assets-src/fx/rodolfo-nuclear-blast/rodolfo-nuclear-blast.fx.ts'

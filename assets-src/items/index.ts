import { sword } from "./pilots/sword.ts"
import { deathblade } from "./pilots/deathblade.ts"
import { trinityforce } from "./pilots/trinityforce.ts"
import type { ItemRig } from "./rig/types.ts"
import { bloodthirster } from "./blades/bloodthirster.ts"
import { infinityedge } from "./blades/infinityedge.ts"
import { guinsoo } from "./blades/guinsoo.ts"
import { lichbane } from "./blades/lichbane.ts"
import { flickerblade } from "./blades/flickerblade.ts"
import { witsend } from "./blades/witsend.ts"
import { bow } from "./pilots/bow.ts"
import { lastwhisper } from "./pilots/lastwhisper.ts"
import { giantslayer } from "./pilots/giantslayer.ts"
import { krakenslayer } from "./pilots/krakenslayer.ts"
import { goldcollector } from './firearms/goldcollector.ts'
import { rapidfirecannon } from './firearms/rapidfirecannon.ts'
import { hextechgunblade } from './firearms/hextechgunblade.ts'
import { rod } from './staves/rod.ts'
import { archangelstaff } from './staves/archangelstaff.ts'
import { voidstaff } from './staves/voidstaff.ts'
import { ludenstempest } from './staves/ludenstempest.ts'
import { tear } from './crystals/tear.ts'
import { bluebuff } from './crystals/bluebuff.ts'
import { redbuff } from './crystals/redbuff.ts'
import { ionicspark } from './crystals/ionicspark.ts'
import { talismanofascension } from './crystals/talismanofascension.ts'
import { morello } from './relics/morello.ts'
import { sinergizer } from './relics/sinergizer.ts'
import { manazane } from './relics/manazane.ts'
import { dawncore } from './relics/dawncore.ts'
import { innervatinglocket } from './relics/innervatinglocket.ts'
import { gloves } from './gauntlets/gloves.ts'
import { thiefsgloves } from './gauntlets/thiefsgloves.ts'
import { jeweledgauntlet } from './gauntlets/jeweledgauntlet.ts'
import { handofjustice } from './gauntlets/handofjustice.ts'
import { sterak } from './gauntlets/sterak.ts'
import { seekersarmguard } from './gauntlets/seekersarmguard.ts'

import { vest } from './armor/vest.ts'
import { bramblevest } from './armor/bramblevest.ts'
import { gargoylestoneplate } from './armor/gargoylestoneplate.ts'
import { warmog } from './armor/warmog.ts'
import { spiritvisage } from './armor/spiritvisage.ts'
import { unendingdespair } from './armor/unendingdespair.ts'

import { cloak } from './textiles/cloak.ts'
import { belt } from './textiles/belt.ts'
import { nightedge } from './textiles/nightedge.ts'
import { quicksilver } from './textiles/quicksilver.ts'
import { rabadon } from './textiles/rabadon.ts'
import { sunfire } from './textiles/sunfire.ts'
import { titanresolve } from './protection/titanresolve.ts'
import { adaptivehelm } from './protection/adaptivehelm.ts'
import { crownguard } from './protection/crownguard.ts'
import { protectorsvow } from './protection/protectorsvow.ts'
import { evenshroud } from './protection/evenshroud.ts'
import { steadfastheart } from './protection/steadfastheart.ts'
import { shojin } from './polearms/shojin.ts'
import { hullcrusher } from './polearms/hullcrusher.ts'
import { titanichydra } from './polearms/titanichydra.ts'
import { strikersflail } from './polearms/strikersflail.ts'
import { dragonclaw } from './organicBlades/dragonclaw.ts'
import { nashor } from './organicBlades/nashor.ts'
import { prowlersclaw } from './organicBlades/prowlersclaw.ts'

export function registerRigs(...entries: Record<string, ItemRig>[]): Readonly<Record<string, ItemRig>> {
    const rigs: Record<string, ItemRig> = Object.create(null)
    for (const entry of entries) {
        for (const [key, rig] of Object.entries(entry)) {
            if (key in rigs) throw Error(`Duplicate item rig: ${key}`)
            rigs[key] = rig
        }
    }
    return rigs
}

export const itemRigs = registerRigs(
    {sword}, {deathblade}, {trinityforce},
    {bloodthirster}, {infinityedge}, {guinsoo}, {lichbane}, {flickerblade}, {witsend},
    {bow}, {lastwhisper}, {giantslayer}, {krakenslayer},
    {goldcollector}, {rapidfirecannon}, {hextechgunblade},
    {rod}, {archangelstaff}, {voidstaff}, {ludenstempest},
    {tear}, {bluebuff}, {redbuff}, {talismanofascension}, {ionicspark},
    {morello}, {manazane}, {dawncore}, {innervatinglocket}, {sinergizer},
    {gloves}, {thiefsgloves}, {jeweledgauntlet}, {handofjustice}, {sterak}, {seekersarmguard},
    {vest}, {bramblevest}, {gargoylestoneplate}, {warmog}, {spiritvisage}, {unendingdespair},
    {cloak}, {belt}, {nightedge}, {quicksilver}, {rabadon}, {sunfire},
    {titanresolve}, {adaptivehelm}, {crownguard}, {protectorsvow}, {evenshroud}, {steadfastheart},
    {shojin}, {hullcrusher}, {titanichydra}, {strikersflail},
    {dragonclaw}, {nashor}, {prowlersclaw},
)
export { healthpotion } from './consumables/healthpotion.ts'

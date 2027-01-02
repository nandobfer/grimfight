import {remuloSkin,remuloPoses,remuloRig} from "../../assets-src/creatures/remulo/remulo.skin.ts"
import { swordsman } from "../../assets-src/creatures/kirido/kirido.skin.ts"
import { monarch } from "../../assets-src/creatures/serginho/serginho.skin.ts"
import { lunarRig } from "../../assets-src/creatures/luna/luna.skin.ts"
import { tideRig, tideSkin, tidePoses } from "../../assets-src/creatures/neryssa/neryssa.skin.ts"
import { dragonRig } from '../../assets-src/creatures/rig/lair.ts'
import {expeditionRig} from '../../assets-src/creatures/rig/expedition.ts'
import { creatureRig } from "../../src/game/creature/visual/CreatureRigCatalog.ts"
import { RIG_TIMING } from "./reference.ts"
/** Creatures exported by `pnpm atlas:creatures`: rig, skin, timing reference and output paths. */
import { DEMONIC_POSES, DEMONIC_RIG, DEMONIC_SKIN } from "../../assets-src/creatures/demonic/demonic.skin.ts"
import { DRANHO_SKIN } from "../../assets-src/creatures/dranho/dranho.skin.ts"
import { HUMANOID_FEET, HUMANOID_RIG } from "../../assets-src/creatures/rig/humanoid.ts"
import { bishop } from "../../assets-src/creatures/godric/godric.skin.ts"
import { HUMANOID_POSES } from "../../assets-src/creatures/rig/poses.ts"
import { HELYNA_POSES, HELYNA_RIG, HELYNA_SKIN } from "../../assets-src/creatures/helyna/helyna.skin.ts"
import { DRUID_BEAR_POSES, DRUID_BEAR_RIG, DRUID_BEAR_SKIN } from "../../assets-src/creatures/druid_bear/druid_bear.skin.ts"
import { DRUID_CAT_POSES, DRUID_CAT_RIG, DRUID_CAT_SKIN } from "../../assets-src/creatures/druid_cat/druid_cat.skin.ts"
import { QUADRUPED_FEET } from "../../assets-src/creatures/rig/quadruped.ts"
import { PASTOR_BEAR_RIG, PASTOR_BEAR_SKIN, PASTOR_BEAR_POSES } from "../../assets-src/creatures/pastor_bear/pastor_bear.skin.ts"
import { PASTOR_WOLF_RIG, PASTOR_WOLF_SKIN, PASTOR_WOLF_POSES } from "../../assets-src/creatures/pastor_wolf/pastor_wolf.skin.ts"
import { IAGO_POSES, IAGO_RIG, IAGO_SKIN } from "../../assets-src/creatures/iago/iago.skin.ts"
import { ROKMORA_POSES, ROKMORA_RIG, ROKMORA_SKIN } from "../../assets-src/creatures/rokmora/rokmora.skin.ts"
import { JADIS_POSES, JADIS_RIG, JADIS_SKIN } from "../../assets-src/creatures/jadis/jadis.skin.ts"
import { JACROST_FEET, JACROST_POSES, JACROST_RIG, JACROST_SKIN } from "../../assets-src/creatures/jacrost/jacrost.skin.ts"
import { ZOMBIE_POSES, ZOMBIE_RIG, ZOMBIE_SKIN } from "../../assets-src/creatures/zombie/zombie.skin.ts"
import { ASSASSIN_POSES, ASSASSIN_RIG, ASSASSIN_SKIN } from "../../assets-src/creatures/skeleton_assassin/skeleton_assassin.skin.ts"
import { SLIME_POSES, SLIME_RIG, SLIME_SKIN, SLIME_FEET } from "../../assets-src/creatures/slime/slime.skin.ts"
import { KING_SKIN,KING_POSES } from '../../assets-src/creatures/skeleton_king/skeleton_king.skin.ts'
import { ARMORED_POSES, ARMORED_RIG, ARMORED_SKIN } from "../../assets-src/creatures/armored_skeleton/armored_skeleton.skin.ts"
import { CRYOMANCER_POSES, CRYOMANCER_SKIN } from "../../assets-src/creatures/skeleton_cryomancer/skeleton_cryomancer.skin.ts"
import { PYROMANCER_POSES, PYROMANCER_SKIN } from "../../assets-src/creatures/skeleton_pyromancer/skeleton_pyromancer.skin.ts"
import { DRAINER_POSES, DRAINER_SKIN } from "../../assets-src/creatures/skeleton_drainer/skeleton_drainer.skin.ts"
import { NECROMANCER_POSES, NECROMANCER_SKIN } from "../../assets-src/creatures/skeleton_necromancer/skeleton_necromancer.skin.ts"
import { ARCHER_POSES, ARCHER_RIG, ARCHER_SKIN } from "../../assets-src/creatures/skeleton_archer/skeleton_archer.skin.ts"
import { MEGUMIN_POSES, MEGUMIN_RIG, MEGUMIN_SKIN } from "../../assets-src/creatures/megumin/megumin.skin.ts"
import { SKELETON_POSES, SKELETON_RIG, SKELETON_SKIN } from "../../assets-src/creatures/skeleton/skeleton.skin.ts"
import { ARTHAS_POSES, ARTHAS_RIG, ARTHAS_SKIN } from "../../assets-src/creatures/arthas/arthas.skin.ts"
import { LALATINA_POSES, LALATINA_RIG, LALATINA_SKIN } from "../../assets-src/creatures/lalatina/lalatina.skin.ts"
import { MAXIMUS_POSES, MAXIMUS_RIG, MAXIMUS_SKIN } from "../../assets-src/creatures/maximus/maximus.skin.ts"
import { MORDRED_POSES, MORDRED_RIG, MORDRED_SKIN } from "../../assets-src/creatures/mordred/mordred.skin.ts"
import { DRACULA_POSES, DRACULA_RIG, DRACULA_SKIN } from "../../assets-src/creatures/dracula/dracula.skin.ts"
import { CHICHI_POSES, CHICHI_RIG, CHICHI_SKIN } from "../../assets-src/creatures/chichi/chichi.skin.ts"
import { FREUD_POSES, FREUD_RIG, FREUD_SKIN } from "../../assets-src/creatures/freud/freud.skin.ts"
import { LIZWAN_POSES, LIZWAN_RIG, LIZWAN_SKIN } from "../../assets-src/creatures/lizwan/lizwan.skin.ts"
import { LAHERCE_POSES, LAHERCE_RIG, LAHERCE_SKIN } from "../../assets-src/creatures/laherce/laherce.skin.ts"
import { ZAIRON_POSES, ZAIRON_RIG, ZAIRON_SKIN } from "../../assets-src/creatures/zairon/zairon.skin.ts"
import { CASSIO_POSES, CASSIO_RIG, CASSIO_SKIN } from "../../assets-src/creatures/cassio/cassio.skin.ts"
import { VANIA_POSES, VANIA_RIG, VANIA_SKIN } from "../../assets-src/creatures/vania/vania.skin.ts"
import { FRANK_POSES, FRANK_RIG, FRANK_SKIN } from "../../assets-src/creatures/frank/frank.skin.ts"
import { RENO_POSES, RENO_RIG, RENO_SKIN } from "../../assets-src/creatures/reno/reno.skin.ts"
import { BANGUELA_HOVER, BANGUELA_POSES, BANGUELA_RIG, BANGUELA_SKIN } from "../../assets-src/creatures/banguela/banguela.skin.ts"
import { YUE_POSES, YUE_RIG, YUE_SKIN } from "../../assets-src/creatures/yue/yue.skin.ts"
import type { FlyingLocomotion } from "./airborne.ts"
import { RUKIA_POSES, RUKIA_RIG, RUKIA_SKIN } from "../../assets-src/creatures/rukia/rukia.skin.ts"
import { YMIR_POSES, YMIR_RIG, YMIR_SKIN } from "../../assets-src/creatures/ymir/ymir.skin.ts"
import { FANDRAL_POSES, FANDRAL_RIG, FANDRAL_SKIN } from "../../assets-src/creatures/fandral/fandral.skin.ts"
import { MELO_POSES, MELO_RIG, MELO_SKIN } from "../../assets-src/creatures/melo/melo.skin.ts"
import { RAGNAROS_POSES, RAGNAROS_RIG, RAGNAROS_SKIN } from "../../assets-src/creatures/ragnaros/ragnaros.skin.ts"
import { STATIKK_POSES, STATIKK_RIG, STATIKK_SKIN } from "../../assets-src/creatures/statikk/statikk.skin.ts"
import { ROBILTON_POSES, ROBILTON_RIG, ROBILTON_SKIN } from "../../assets-src/creatures/robilton/robilton.skin.ts"
import { MELISANDRE_POSES, MELISANDRE_RIG, MELISANDRE_SKIN } from "../../assets-src/creatures/melisandre/melisandre.skin.ts"
import { GROK_POSES, GROK_RIG, GROK_SKIN } from "../../assets-src/creatures/grok/grok.skin.ts"
import { CLOVER_POSES, CLOVER_RIG, CLOVER_SKIN } from "../../assets-src/creatures/clover/clover.skin.ts"
import { SAULO_POSES, SAULO_RIG, SAULO_SKIN } from "../../assets-src/creatures/saulo/saulo.skin.ts"
import { SILVIA_POSES, SILVIA_RIG, SILVIA_SKIN } from "../../assets-src/creatures/silvia/silvia.skin.ts"
import { NALA_POSES, NALA_RIG, NALA_SKIN } from "../../assets-src/creatures/nala/nala.skin.ts"
import { MARICURI_POSES, MARICURI_RIG, MARICURI_SKIN } from "../../assets-src/creatures/maricuri/maricuri.skin.ts"
import { URIEL_RIG, URIEL_SKIN, URIEL_POSES } from "../../assets-src/creatures/uriel/uriel.skin.ts"
import { EDNO_POSES, EDNO_RIG, EDNO_SKIN } from "../../assets-src/creatures/edno/edno.skin.ts"
import { LUCIO_POSES, LUCIO_RIG, LUCIO_SKIN } from "../../assets-src/creatures/lucio/lucio.skin.ts"
import { ABEL_POSES, ABEL_RIG, ABEL_SKIN } from "../../assets-src/creatures/abel/abel.skin.ts"
import { BOLOR_POSES, BOLOR_RIG, BOLOR_SKIN } from "../../assets-src/creatures/bolor/bolor.skin.ts"
import { ANTONIO_POSES, ANTONIO_RIG, ANTONIO_SKIN } from "../../assets-src/creatures/antonio/antonio.skin.ts"
import { SORITA_POSES, SORITA_RIG, SORITA_SKIN } from "../../assets-src/creatures/sorita/sorita.skin.ts"
import { RODOLFO_POSES, RODOLFO_RIG, RODOLFO_SKIN } from "../../assets-src/creatures/rodolfo/rodolfo.skin.ts"
import type { ClipTimingReference } from "./clips.ts"
import type { Point, PoseLibrary, RigAction, RigDef, SkinDef } from "./types.ts"

function output(name: string, timing: ClipTimingReference) {
    const { texturePath, atlasPath, portraitPath } = creatureRig(name)
    return { texturePath, atlasPath, portraitPath, timing }
}

export type CreatureRigKind = "character" | "monster"

export interface CreatureRigEntry {
    name: string
    kind: CreatureRigKind
    rig: RigDef
    skin: SkinDef
    poses: PoseLibrary
    /** Directory of the skin sources, relative to the repository root. */
    skinDir: string
    /** Ground contact every frame must keep (feet pivot). */
    feet: Point
    /** Sprite origin the game sets on creatures (`Creature` uses 0.5, 0.75). */
    origin: Point
    /** Output paths relative to public/assets. */
    texturePath: string
    atlasPath: string
    /** Rig portrait (characters only, relative to public/assets); monsters have none. */
    portraitPath?: string
    timing: ClipTimingReference
    initialFrame: string
    /** A transformation belongs to its base character and has no portrait. */
    formOf?: string
    /** Form textures exported for this creature (GRI-56: Helyna's bear and jaguar), each an entry with `formOf`. */
    forms?: readonly string[]
    /**
     * Pixels an action may paint past the 64x64 frame on every side (overflow, GRI-57): a swing
     * wider than the creature. The logical frame (origin, feet, Arcade body) does not change.
     */
    drawMargins?: Partial<Record<RigAction, number>>
    /** Always in the air (GRI-59): the shadow stays on the feet pivot and the body above it. Absent: on its feet. */
    locomotion?: FlyingLocomotion
}

export const RIG_SUPERSAMPLE = 4
const CREATURE_ORIGIN: Point = { x: 0.5, y: 0.75 }
const INITIAL_FRAME = "idle_down_0"

/** Margin of the attack overflow: the drawing area is the frame plus one frame around it (192x192). */
const ATTACK_OVERFLOW = 64

export const CREATURE_RIGS: readonly CreatureRigEntry[] = [
    ...[
        { name: "silvano", ...expeditionRig("silvano"), feet: HUMANOID_FEET },
        { name: "pastor_bear", rig: PASTOR_BEAR_RIG, skin: PASTOR_BEAR_SKIN, poses: PASTOR_BEAR_POSES, feet: QUADRUPED_FEET },
        { name: "pastor_wolf", rig: PASTOR_WOLF_RIG, skin: PASTOR_WOLF_SKIN, poses: PASTOR_WOLF_POSES, feet: QUADRUPED_FEET },
        { name: "pastor_raven", ...expeditionRig("pastor_raven"), feet: HUMANOID_FEET },
    ].map(({ name, ...visual }): CreatureRigEntry => ({
        name,
        ...visual,
        kind: "character",
        skinDir: `assets-src/creatures/${name}`,
        ...(name === "silvano" ? { forms: ["pastor_bear", "pastor_wolf", "pastor_raven"] } : { formOf: "silvano" }),
        ...(name === "pastor_raven" ? { locomotion: { kind: "flying" as const, minClearance: 1 } } : {}),
        origin: CREATURE_ORIGIN,
        ...output(name, RIG_TIMING.melee),
        initialFrame: INITIAL_FRAME,
        drawMargins: {
            ...(name === "pastor_bear" || name === "pastor_wolf" ? { idle: 12, walking: 12 } : {}),
            attacking1: ATTACK_OVERFLOW, attacking2: ATTACK_OVERFLOW, casting: ATTACK_OVERFLOW,
        },
    })),
    ...['filomena','filomena_huntress','filomena_predator','filomena_queen'].map((name,i,all):CreatureRigEntry=>{
        const {rig,skin,poses}=expeditionRig('forest_spider')
        rig.name=skin.name=name
        skin.sources=[name+'.svg']
        if(!i)skin.portrait={crop:{x:16,y:23,size:32}}
        for(const view of ['front','side','back'] as const){
            const order=[...skin.drawOrder[view]]
            order.splice(order.indexOf(view+'-head'),1)
            order.splice(view==='back'?1:order.length,0,view+'-head')
            skin.drawOrder={...skin.drawOrder,[view]:order}
        }
        for(const [action,pose] of Object.entries(poses)){
            const beat=Number(action.slice(-1))
            const rise=action.startsWith('casting')?Math.sin(beat*Math.PI/7):0
            if(pose.bones){
                pose.bones.torso.sx=1+.045*Math.sin(beat*Math.PI/2)
                // One of the low feet stays planted while the other raises during casting.
                pose.bones.limb6.rot=(pose.bones.limb6.rot??0)+rise*24
                if(i<3&&action.startsWith('attacking')&&beat===4)
                    pose.views={...pose.views,front:{torso:{y:-2}}}
            }
        }
        return {name,kind:'character',rig,skin,poses,skinDir:'assets-src/creatures/filomena',
            ...(i?{formOf:'filomena'}:{forms:all.slice(1)}),feet:HUMANOID_FEET,origin:CREATURE_ORIGIN,
            initialFrame:INITIAL_FRAME,drawMargins:{idle:12,walking:12,attacking1:18,attacking2:18,casting:18},...output(name,RIG_TIMING.melee)}
    }),
    ...["kirido","kirido_dual"].map((name): CreatureRigEntry => ({
        name, kind:"character", ...swordsman(name), skinDir:"assets-src/creatures/kirido",
        ...(name==="kirido"?{forms:["kirido_dual"]}:{formOf:"kirido"}),
        feet:HUMANOID_FEET, origin:CREATURE_ORIGIN, initialFrame:INITIAL_FRAME,
        drawMargins:{attacking1:ATTACK_OVERFLOW, attacking2:ATTACK_OVERFLOW, casting:ATTACK_OVERFLOW},
        ...output(name,RIG_TIMING.kirido),
    })),
    ...["serginho","serginho_assimilated"].map((name): CreatureRigEntry => ({
        name, kind:"character", ...monarch(name), skinDir:"assets-src/creatures/serginho",
        ...(name==="serginho"?{forms:["serginho_assimilated"]}:{formOf:"serginho"}),
        feet:HUMANOID_FEET, origin:CREATURE_ORIGIN, initialFrame:INITIAL_FRAME,
        drawMargins:{attacking1:ATTACK_OVERFLOW, attacking2:ATTACK_OVERFLOW, casting:ATTACK_OVERFLOW},
        ...output(name,RIG_TIMING.serginho),
    })),
    ...["godric","godric_fervor"].map((name): CreatureRigEntry => ({
        name, kind:"character", ...bishop(name), skinDir:"assets-src/creatures/godric",
        ...(name==="godric"?{forms:["godric_fervor"]}:{formOf:"godric"}),
        feet:HUMANOID_FEET, origin:CREATURE_ORIGIN, initialFrame:INITIAL_FRAME,
        drawMargins:{attacking1:ATTACK_OVERFLOW, attacking2:ATTACK_OVERFLOW, casting:ATTACK_OVERFLOW},
        ...output(name,RIG_TIMING.godric),
    })),
    ...['ice_elemental', 'glacial_guardian', 'forest_wolf', 'forest_spider', 'ancient_ent', 'infernal_brute', 'wraith', 'archdemon', 'lich', "celestial_sentinel", "solar_construct", "abyssal_crawler", "void_watcher", "seraph", "devourer", 'kobold_raider', 'drake', 'kobold_bomber', 'elder_dragon'].map((name):CreatureRigEntry=>({name,kind:'monster',drawMargins:{attacking1:ATTACK_OVERFLOW,attacking2:ATTACK_OVERFLOW,casting:ATTACK_OVERFLOW},...(['drake','elder_dragon'].includes(name)?dragonRig(name):expeditionRig(name)),skinDir:'assets-src/creatures/'+name,feet:HUMANOID_FEET,origin:CREATURE_ORIGIN,...output(name,RIG_TIMING.melee),initialFrame:INITIAL_FRAME})),
    {
        name: "dranho",
        kind: "character",
        rig: HUMANOID_RIG,
        skin: DRANHO_SKIN,
        poses: HUMANOID_POSES,
        skinDir: "assets-src/creatures/dranho",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("dranho", RIG_TIMING.standard),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "iago",
        kind: "character",
        rig: IAGO_RIG,
        skin: IAGO_SKIN,
        poses: IAGO_POSES,
        skinDir: "assets-src/creatures/iago",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("iago", RIG_TIMING.standard),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "neryssa", kind: "character", rig: tideRig, skin: tideSkin, poses: tidePoses,
        skinDir: "assets-src/creatures/neryssa", feet: HUMANOID_FEET, origin: CREATURE_ORIGIN,
        locomotion: { kind: "flying", minClearance: 1 },
        ...output("neryssa", RIG_TIMING.standard), initialFrame: INITIAL_FRAME,
    },
    {
        name: "jacrost",
        kind: "character",
        rig: JACROST_RIG,
        skin: JACROST_SKIN,
        poses: JACROST_POSES,
        skinDir: "assets-src/creatures/jacrost",
        // Two pixels lower than the other humanoids: the shadow center of `jacrost.svg`.
        feet: JACROST_FEET,
        origin: CREATURE_ORIGIN,
        ...output("jacrost", RIG_TIMING.standard),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "jadis",
        kind: "character",
        rig: JADIS_RIG,
        skin: JADIS_SKIN,
        poses: JADIS_POSES,
        skinDir: "assets-src/creatures/jadis",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,

        ...output("jadis", RIG_TIMING.spellcaster),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "zombie",
        kind: "monster",
        rig: ZOMBIE_RIG,
        skin: ZOMBIE_SKIN,
        poses: ZOMBIE_POSES,
        skinDir: "assets-src/creatures/zombie",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("zombie", RIG_TIMING.melee),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "demonic",
        kind: "monster",
        rig: DEMONIC_RIG,
        skin: DEMONIC_SKIN,
        poses: DEMONIC_POSES,
        skinDir: "assets-src/creatures/demonic",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,

        ...output("demonic", RIG_TIMING.shot),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "skeleton",
        kind: "monster",
        rig: SKELETON_RIG,
        skin: SKELETON_SKIN,
        poses: SKELETON_POSES,
        skinDir: "assets-src/creatures/skeleton",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("skeleton", RIG_TIMING.melee),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "arthas",
        kind: "character",
        rig: ARTHAS_RIG,
        skin: ARTHAS_SKIN,
        poses: ARTHAS_POSES,
        skinDir: "assets-src/creatures/arthas",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("arthas", RIG_TIMING.swing),
        initialFrame: INITIAL_FRAME,

        // (GRI-90, D2): Frostmourne raised over his head in the casting loop paints past the frame too.
        drawMargins: { attacking1: ATTACK_OVERFLOW, attacking2: ATTACK_OVERFLOW, casting: ATTACK_OVERFLOW },
    },
    {
        name: "lalatina",
        kind: "character",
        rig: LALATINA_RIG,
        skin: LALATINA_SKIN,
        poses: LALATINA_POSES,
        skinDir: "assets-src/creatures/lalatina",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("lalatina", RIG_TIMING.swing),
        initialFrame: INITIAL_FRAME,

        drawMargins: { attacking1: ATTACK_OVERFLOW, attacking2: ATTACK_OVERFLOW },
    },
    {
        name: "maximus",
        kind: "character",
        rig: MAXIMUS_RIG,
        skin: MAXIMUS_SKIN,
        poses: MAXIMUS_POSES,
        skinDir: "assets-src/creatures/maximus",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("maximus", RIG_TIMING.melee),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "mordred",
        kind: "character",
        rig: MORDRED_RIG,
        skin: MORDRED_SKIN,
        poses: MORDRED_POSES,
        skinDir: "assets-src/creatures/mordred",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("mordred", RIG_TIMING.melee),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "dracula",
        kind: "character",
        rig: DRACULA_RIG,
        skin: DRACULA_SKIN,
        poses: DRACULA_POSES,
        skinDir: "assets-src/creatures/dracula",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("dracula", RIG_TIMING.melee),
        initialFrame: INITIAL_FRAME,
    },    {
        name: "laherce",
        kind: "character",
        rig: LAHERCE_RIG,
        skin: LAHERCE_SKIN,
        poses: LAHERCE_POSES,
        skinDir: "assets-src/creatures/laherce",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,

        ...output("laherce", RIG_TIMING.shot),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "vania",
        kind: "character",
        rig: VANIA_RIG,
        skin: VANIA_SKIN,
        poses: VANIA_POSES,
        skinDir: "assets-src/creatures/vania",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,

        ...output("vania", RIG_TIMING.strike),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "cassio",
        kind: "character",
        rig: CASSIO_RIG,
        skin: CASSIO_SKIN,
        poses: CASSIO_POSES,
        skinDir: "assets-src/creatures/cassio",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,

        ...output("cassio", RIG_TIMING.strike),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "frank",
        kind: "character",
        rig: FRANK_RIG,
        skin: FRANK_SKIN,
        poses: FRANK_POSES,
        skinDir: "assets-src/creatures/frank",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,

        ...output("frank", RIG_TIMING.strike),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "megumin",
        kind: "character",
        rig: MEGUMIN_RIG,
        skin: MEGUMIN_SKIN,
        poses: MEGUMIN_POSES,
        skinDir: "assets-src/creatures/megumin",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,

        ...output("megumin", RIG_TIMING.spellcaster),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "zairon",
        kind: "character",
        rig: ZAIRON_RIG,
        skin: ZAIRON_SKIN,
        poses: ZAIRON_POSES,
        skinDir: "assets-src/creatures/zairon",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("zairon", RIG_TIMING.melee),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "lizwan",
        kind: "character",
        rig: LIZWAN_RIG,
        skin: LIZWAN_SKIN,
        poses: LIZWAN_POSES,
        skinDir: "assets-src/creatures/lizwan",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("lizwan", RIG_TIMING.melee),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "chichi",
        kind: "character",
        rig: CHICHI_RIG,
        skin: CHICHI_SKIN,
        poses: CHICHI_POSES,
        skinDir: "assets-src/creatures/chichi",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("chichi", RIG_TIMING.melee),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "reno",
        kind: "character",
        rig: RENO_RIG,
        skin: RENO_SKIN,
        poses: RENO_POSES,
        skinDir: "assets-src/creatures/reno",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,

        ...output("reno", RIG_TIMING.strike),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "banguela",
        kind: "character",
        rig: BANGUELA_RIG,
        skin: BANGUELA_SKIN,
        poses: BANGUELA_POSES,
        skinDir: "assets-src/creatures/banguela",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,

        ...output("banguela", RIG_TIMING.spellcaster),
        // A small dragon, always flying.
        locomotion: BANGUELA_HOVER,
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "rukia",
        kind: "character",
        rig: RUKIA_RIG,
        skin: RUKIA_SKIN,
        poses: RUKIA_POSES,
        skinDir: "assets-src/creatures/rukia",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,

        ...output("rukia", RIG_TIMING.melee),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "ymir",
        kind: "character",
        rig: YMIR_RIG,
        skin: YMIR_SKIN,
        poses: YMIR_POSES,
        skinDir: "assets-src/creatures/ymir",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("ymir", RIG_TIMING.melee),
        initialFrame: INITIAL_FRAME,
    },
    ...(['luna','luna_warrior','luna_huntress'] as const).map((name):CreatureRigEntry=>({
        name,kind:'character',...lunarRig(name),skinDir:`assets-src/creatures/${name}`,feet:HUMANOID_FEET,origin:CREATURE_ORIGIN,
        ...output(name,RIG_TIMING.melee),initialFrame:INITIAL_FRAME,drawMargins:{attacking1:ATTACK_OVERFLOW,attacking2:ATTACK_OVERFLOW,casting:ATTACK_OVERFLOW},
        ...(name==='luna'?{forms:['luna_warrior','luna_huntress']}:{formOf:'luna'})
    })),
    {
        name: "helyna",
        kind: "character",
        rig: HELYNA_RIG,
        skin: HELYNA_SKIN,
        poses: HELYNA_POSES,
        skinDir: "assets-src/creatures/helyna",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("helyna", RIG_TIMING.melee),
        initialFrame: INITIAL_FRAME,
        forms: ["druid_bear", "druid_cat"],
    },
    ...[
        { name: "druid_bear", rig: DRUID_BEAR_RIG, skin: DRUID_BEAR_SKIN, poses: DRUID_BEAR_POSES },
        { name: "druid_cat", rig: DRUID_CAT_RIG, skin: DRUID_CAT_SKIN, poses: DRUID_CAT_POSES },
    ].map((form): CreatureRigEntry => ({
        ...form,
        kind: "character",
        formOf: "helyna",
        skinDir: `assets-src/creatures/${form.name}`,
        feet: QUADRUPED_FEET,
        origin: CREATURE_ORIGIN,

        ...output(form.name, RIG_TIMING.melee),
        initialFrame: INITIAL_FRAME,
    })),
    {
        name: "rokmora",
        kind: "character",
        rig: ROKMORA_RIG,
        skin: ROKMORA_SKIN,
        poses: ROKMORA_POSES,
        skinDir: "assets-src/creatures/rokmora",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,

        ...output("rokmora", RIG_TIMING.standard),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "yue",
        kind: "character",
        rig: YUE_RIG,
        skin: YUE_SKIN,
        poses: YUE_POSES,
        skinDir: "assets-src/creatures/yue",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,

        ...output("yue", RIG_TIMING.standard),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "melo",
        kind: "character",
        rig: MELO_RIG,
        skin: MELO_SKIN,
        poses: MELO_POSES,
        skinDir: "assets-src/creatures/melo",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,

        ...output("melo", RIG_TIMING.spellcaster),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "ragnaros",
        kind: "character",
        rig: RAGNAROS_RIG,
        skin: RAGNAROS_SKIN,
        poses: RAGNAROS_POSES,
        skinDir: "assets-src/creatures/ragnaros",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // A legless lava colossus replacing ragnaros.svg: the atlas is `characters/ragnaros.*` next to it.
        ...output("ragnaros", RIG_TIMING.standard),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "freud",
        kind: "character",
        rig: FREUD_RIG,
        skin: FREUD_SKIN,
        poses: FREUD_POSES,
        skinDir: "assets-src/creatures/freud",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,

        ...output("freud", RIG_TIMING.doubleSlash),
        initialFrame: INITIAL_FRAME,

        drawMargins: { attacking1: ATTACK_OVERFLOW, attacking2: ATTACK_OVERFLOW },
    },
    {

        name: "fandral",
        kind: "character",
        rig: FANDRAL_RIG,
        skin: FANDRAL_SKIN,
        poses: FANDRAL_POSES,
        skinDir: "assets-src/creatures/fandral",
        feet: QUADRUPED_FEET,
        origin: CREATURE_ORIGIN,
        ...output("fandral", RIG_TIMING.standard),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "statikk",
        kind: "character",
        rig: STATIKK_RIG,
        skin: STATIKK_SKIN,
        poses: STATIKK_POSES,
        skinDir: "assets-src/creatures/statikk",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,

        ...output("statikk", RIG_TIMING.doubleSlash),
        initialFrame: INITIAL_FRAME,

        drawMargins: { attacking1: ATTACK_OVERFLOW, attacking2: ATTACK_OVERFLOW },
    },
    {
        name: "robilton",
        kind: "character",
        rig: ROBILTON_RIG,
        skin: ROBILTON_SKIN,
        poses: ROBILTON_POSES,
        skinDir: "assets-src/creatures/robilton",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,

        ...output("robilton", RIG_TIMING.standard),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "melisandre",
        kind: "character",
        rig: MELISANDRE_RIG,
        skin: MELISANDRE_SKIN,
        poses: MELISANDRE_POSES,
        skinDir: "assets-src/creatures/melisandre",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,

        ...output("melisandre", RIG_TIMING.standard),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "grok",
        kind: "character",
        rig: GROK_RIG,
        skin: GROK_SKIN,
        poses: GROK_POSES,
        skinDir: "assets-src/creatures/grok",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,

        ...output("grok", RIG_TIMING.melee),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "clover",
        kind: "character",
        rig: CLOVER_RIG,
        skin: CLOVER_SKIN,
        poses: CLOVER_POSES,
        skinDir: "assets-src/creatures/clover",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,

        // greatsword is scaled so every swing stays inside the frame: no draw margins.
        ...output("clover", RIG_TIMING.standard),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "saulo",
        kind: "character",
        rig: SAULO_RIG,
        skin: SAULO_SKIN,
        poses: SAULO_POSES,
        skinDir: "assets-src/creatures/saulo",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("saulo", RIG_TIMING.standard),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "silvia",
        kind: "character",
        rig: SILVIA_RIG,
        skin: SILVIA_SKIN,
        poses: SILVIA_POSES,
        skinDir: "assets-src/creatures/silvia",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // Replaces silvia.svg: the atlas is `characters/silvia.*` next to it (GRI-76).
        ...output("silvia", RIG_TIMING.standard),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "nala",
        kind: "character",
        rig: NALA_RIG,
        skin: NALA_SKIN,
        poses: NALA_POSES,
        skinDir: "assets-src/creatures/nala",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // A legless naga archer replacing nala.svg: the atlas is `characters/nala.*` next to it (GRI-80).
        ...output("nala", RIG_TIMING.standard),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "maricuri",
        kind: "character",
        rig: MARICURI_RIG,
        skin: MARICURI_SKIN,
        poses: MARICURI_POSES,
        skinDir: "assets-src/creatures/maricuri",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("maricuri", RIG_TIMING.standard),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "uriel", kind: "character", rig: URIEL_RIG, skin: URIEL_SKIN, poses: URIEL_POSES,
        skinDir: "assets-src/creatures/uriel", feet: HUMANOID_FEET, origin: CREATURE_ORIGIN,
        drawMargins: { attacking1: ATTACK_OVERFLOW, attacking2: ATTACK_OVERFLOW, casting: ATTACK_OVERFLOW },
        ...output("uriel", RIG_TIMING.standard), initialFrame: INITIAL_FRAME,
    },
    {
        name: "edno",
        kind: "character",
        rig: EDNO_RIG,
        skin: EDNO_SKIN,
        poses: EDNO_POSES,
        skinDir: "assets-src/creatures/edno",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("edno", RIG_TIMING.standard),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "lucio",
        kind: "character",
        rig: LUCIO_RIG,
        skin: LUCIO_SKIN,
        poses: LUCIO_POSES,
        skinDir: "assets-src/creatures/lucio",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,

        ...output("lucio", RIG_TIMING.standard),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "antonio",
        kind: "character",
        rig: ANTONIO_RIG,
        skin: ANTONIO_SKIN,
        poses: ANTONIO_POSES,
        skinDir: "assets-src/creatures/antonio",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("antonio", RIG_TIMING.standard),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "bolor",
        kind: "character",
        rig: BOLOR_RIG,
        skin: BOLOR_SKIN,
        poses: BOLOR_POSES,
        skinDir: "assets-src/creatures/bolor",
        drawMargins: { attacking1: ATTACK_OVERFLOW, attacking2: ATTACK_OVERFLOW, casting: ATTACK_OVERFLOW },
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("bolor", RIG_TIMING.standard),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "abel",
        kind: "character",
        rig: ABEL_RIG,
        skin: ABEL_SKIN,
        poses: ABEL_POSES,
        skinDir: "assets-src/creatures/abel",
        drawMargins: { idle: 16, walking: 16, attacking1: ATTACK_OVERFLOW, attacking2: ATTACK_OVERFLOW, casting: ATTACK_OVERFLOW },
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("abel", RIG_TIMING.standard),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "sorita",
        kind: "character",
        rig: SORITA_RIG,
        skin: SORITA_SKIN,
        poses: SORITA_POSES,
        skinDir: "assets-src/creatures/sorita",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("sorita", RIG_TIMING.standard),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "rodolfo",
        kind: "character",
        rig: RODOLFO_RIG,
        skin: RODOLFO_SKIN,
        poses: RODOLFO_POSES,
        skinDir: "assets-src/creatures/rodolfo",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("rodolfo", RIG_TIMING.standard),
        initialFrame: INITIAL_FRAME,
    },
    {
        name:"remulo",kind:"character",rig:remuloRig,skin:remuloSkin,poses:remuloPoses,
        skinDir:"assets-src/creatures/remulo",feet:SLIME_FEET,origin:CREATURE_ORIGIN,
        ...output("remulo",RIG_TIMING.standard),initialFrame:INITIAL_FRAME,
    },
    {
        name: "slime",
        kind: "monster",
        rig: SLIME_RIG,
        skin: SLIME_SKIN,
        poses: SLIME_POSES,
        skinDir: "assets-src/creatures/slime",
        feet: SLIME_FEET,
        origin: CREATURE_ORIGIN,
        ...output("slime", RIG_TIMING.standard),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "skeleton_cryomancer",
        kind: "monster",
        rig: SKELETON_RIG,
        skin: CRYOMANCER_SKIN,
        poses: CRYOMANCER_POSES,
        skinDir: "assets-src/creatures/skeleton_cryomancer",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("skeleton_cryomancer", RIG_TIMING.skeletonCast),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "skeleton_assassin",
        kind: "monster",
        rig: ASSASSIN_RIG,
        skin: ASSASSIN_SKIN,
        poses: ASSASSIN_POSES,
        skinDir: "assets-src/creatures/skeleton_assassin",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("skeleton_assassin", RIG_TIMING.melee),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "skeleton_pyromancer",
        kind: "monster",
        rig: SKELETON_RIG,
        skin: PYROMANCER_SKIN,
        poses: PYROMANCER_POSES,
        skinDir: "assets-src/creatures/skeleton_pyromancer",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("skeleton_pyromancer", RIG_TIMING.skeletonCast),
        initialFrame: INITIAL_FRAME,
    },
    {
        drawMargins:{attacking1:ATTACK_OVERFLOW,attacking2:ATTACK_OVERFLOW,casting:ATTACK_OVERFLOW},
        name:'skeleton_king',kind:'monster',rig:ARMORED_RIG,skin:KING_SKIN,poses:KING_POSES,
        skinDir:'assets-src/creatures/skeleton_king',feet:HUMANOID_FEET,origin:CREATURE_ORIGIN,
        ...output('skeleton_king',RIG_TIMING.melee),initialFrame:INITIAL_FRAME,
    },{
        name: "armored_skeleton",
        kind: "monster",
        rig: ARMORED_RIG,
        skin: ARMORED_SKIN,
        poses: ARMORED_POSES,
        skinDir: "assets-src/creatures/armored_skeleton",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("armored_skeleton", RIG_TIMING.melee),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "skeleton_drainer",
        kind: "monster",
        rig: SKELETON_RIG,
        skin: DRAINER_SKIN,
        poses: DRAINER_POSES,
        skinDir: "assets-src/creatures/skeleton_drainer",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("skeleton_drainer", RIG_TIMING.skeletonCast),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "skeleton_necromancer",
        kind: "monster",
        rig: SKELETON_RIG,
        skin: NECROMANCER_SKIN,
        poses: NECROMANCER_POSES,
        skinDir: "assets-src/creatures/skeleton_necromancer",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("skeleton_necromancer", RIG_TIMING.skeletonCast),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "skeleton_archer",
        kind: "monster",
        rig: ARCHER_RIG,
        skin: ARCHER_SKIN,
        poses: ARCHER_POSES,
        skinDir: "assets-src/creatures/skeleton_archer",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...output("skeleton_archer", RIG_TIMING.shot),
        initialFrame: INITIAL_FRAME,
    },
]

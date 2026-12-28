import { occurrenceId } from "../Audio/CombatAudio"
import { Lalatina } from "../../creature/classes/Lalatina"
import { Creature } from "../../creature/Creature"
import { FxSprite } from "../../fx/FxSprite"
import { HolyCrossFx } from "../../fx/HolyCrossFx"
import { Aura } from "./Aura"
import { announcementAnchor, PaladinPlacement } from "./PaladinAuraSync"

/** Safety cap so an announcement FX always ends by itself, even if its animation never completes. */
const PALADIN_AURA_FX_MAX_LIFETIME_MS = 3000

export class PaladinAura extends Aura {
    caster: Lalatina
    fx: typeof HolyCrossFx
    placement: PaladinPlacement
    private activeFx = new Set<FxSprite>()
    private readonly silentActivation:boolean

    constructor(caster: Lalatina, name: string, fx: typeof HolyCrossFx, placement: PaladinPlacement) {
        super({ name })
        this.caster = caster
        this.silentActivation=!!caster.scene?.isHydratingSavedRun || (caster.scene?.usesBoard===false
            ? caster.scene.restoringAdventureParty===true
            : !caster.scene?.audioDirector)
        this.fx = fx
        this.placement = placement
    }

    // Bonuses only: visual feedback lives in `announce`, so stat refreshes never stack FX.
    applyModifier(_creature: Creature): void {}

    /** Plays the aura's visual feedback once per ally when the aura is activated or changes row. */
    announce(creatures: Creature[]) {
        const scene = this.caster.scene
        if (!scene) return
        const key=this.placement==="front"?"wardAura":this.placement==="middle"?"smiteAura":"guardianAura"
        if(!this.silentActivation && creatures.some(c=>c.active))scene.audioDirector?.emit(key,scene.usesBoard===false?this.caster:announcementAnchor(this.caster),this.caster,false,undefined,occurrenceId(this))

        for (const creature of creatures) {
            if (!creature.active) continue

            const anchor = announcementAnchor(creature)
            const fx = new this.fx(scene, anchor.x + 32, anchor.y - 64)
            fx.setMaxLifetime(PALADIN_AURA_FX_MAX_LIFETIME_MS)
            this.activeFx.add(fx)
            fx.once("destroy", () => this.activeFx.delete(fx))
        }
    }

    /** Ends every announcement FX still alive (aura replaced or removed). */
    dismissFx() {
        this.caster.scene?.audioDirector?.cancelCue?.(occurrenceId(this))
        for (const fx of Array.from(this.activeFx)) {
            fx.cleanup()
        }
        this.activeFx.clear()
    }
}

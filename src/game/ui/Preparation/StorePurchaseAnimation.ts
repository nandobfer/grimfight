import type { Game } from '../../scenes/Game'
import { refusal } from '../Inventory/InventoryPanel'
import type { CharacterStore } from '../../creature/character/CharacterStore'
import type { CharacterDto } from '../../creature/character/Character'
import type { PreparationHud } from './PreparationHud'
import { PreparationCharacterSprite } from './PreparationCharacterSprite'

type Receipt = ReturnType<CharacterStore['buyAutomatic']> | { reason: 'refused'; dragged: PreparationCharacterSprite }

/** An interruptible presentation of a purchase already settled by the store. */
export class StorePurchaseAnimation {
    private finish?: (arrived?: boolean) => void
    previousReserve?: CharacterDto[]

    constructor(private scene: Game, private hud: PreparationHud) {}

    get active() {
        return !!this.finish
    }

    cancel() {
        this.finish?.()
    }

    play(index: number, name: string, receipt: Receipt, figure?: PreparationCharacterSprite, previousReserve?: CharacterDto[]) {
        this.cancel()
        const { offers, origin, zoom, tavern } = this.hud.layout
        const r = offers[index]
        const x = r.x + r.w / 2
        // mergeTriplet reads the donor's live position on its first tween tick.
        // Leave its confirmed cell untouched for persistence and interruption.
        if ('donor' in receipt && receipt.donor) {
            receipt.donor.setPosition(origin.x + x / zoom, origin.y + r.foot / zoom)
            receipt.donor.updateCharUi()
            return
        }
        const dragged = 'dragged' in receipt ? receipt.dragged : undefined
        const ghost = dragged ?? new PreparationCharacterSprite(this.scene, name, x, r.foot, r.size, index)
        if (!dragged) this.hud.root.add(ghost)
        const refused = 'reason' in receipt
        const unit = refused ? undefined : receipt.unit
        const incoming = !refused && !receipt.keeper ? unit : undefined
        const reserve = !refused && !unit
        const target = unit ? { x: (unit.boardX-origin.x)*zoom, y: (unit.boardY-origin.y)*zoom } : tavern
        // Canvas ignores sprite tint; keep the refusal visible in both renderers.
        const flash = refused ? new Phaser.GameObjects.Ellipse(this.scene,x,r.foot-r.size*0.33,r.size*0.85,r.size*0.75,0xff392e,0.45) : undefined
        if (flash) {
            figure?.setVisible(false)
            this.hud.root.addAt(flash,this.hud.root.getIndex(ghost))
            ghost.setTint(0xff8172)
        }
        else {
            incoming?.setPurchaseVisible(false)
            ghost.walk(target.x-x, target.y-r.foot)
            if (reserve) {
                this.previousReserve = previousReserve
                this.hud.indicate('store','bench')
                this.hud.showReserveHint(ghost)
            }
        }
        const animate = () => this.scene.tweens.add({
            targets: ghost,
            ...(refused ? {x:x-5, ...refusal} : {
                ...target, duration: reserve ? 500 : 325,
                scale: unit ? unit.scaleX*zoom : ghost.scaleX*0.75,
                alpha: incoming ? 1 : 0.3,
            }),
            ease:'Sine.easeInOut',
            onComplete: () => {
                if (this.finish === finish) finish(true)
            },
        })
        // Keep ownership of the same sprite through return, recoil and cancellation.
        let tween = dragged ? this.scene.tweens.add({
            targets: dragged, x, y: r.foot, duration: 155,
            onComplete: () => { tween = animate() },
        }) : animate()
        const finish = (arrived = false) => {
            this.finish = undefined
            if (tween.parent && !tween.isFinished()) {
                tween.stop()
                this.scene.tweens.remove(tween)
            }
            if (refused && figure?.active) figure.setVisible(true)
            flash?.destroy()
            ghost.destroy()
            if (incoming?.scene) incoming.setPurchaseVisible(true)
            if (reserve) {
                this.previousReserve = undefined
                this.hud.indicate()
                this.hud.showReserveHint()
                this.hud.refresh()
            }
            if (!refused) {
                // Interrupting the flight still reveals the evolved reserve.
                if (!unit && receipt.merge) this.scene.audioDirector?.play("fusion")
                else if (arrived && unit) this.scene.audioDirector?.play("landHero", { x: unit.boardX, y: unit.boardY })
                else if (arrived) this.scene.audioDirector?.play("landWood")
            }
        }
        this.finish = finish
    }
}

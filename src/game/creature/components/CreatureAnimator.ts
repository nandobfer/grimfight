import { CreatureVisualRegistry } from "../visual/CreatureVisualRegistry"
import type { Creature } from "../Creature"
function scopedImpactKey(texture: string, animation: string): string {
    return `${texture}:${animation}`
}

/** The one-shot play in progress: what `faceCurrentDirection` needs to carry it to another direction. */
interface OneShotPlay {
    key: string
    executeOnFrame: number
    callback: Function
    onCleanup?: Function
    frameRate: number
    /** Removes the play's listeners without running its cleanup. */
    detach: () => void
}

export class CreatureAnimator {
    private readonly impactFrames = new Map<string, number>()
    private oneShot?: OneShotPlay

    constructor(private readonly owner: Creature) {}
    attackSnapshot(){
        const play=this.oneShot, {anims}=this.owner
        if(!play||!this.owner.attacking||anims.currentAnim?.key!==play.key||!anims.currentFrame)return
        return {key:play.key,frameRate:play.frameRate,impact:play.executeOnFrame,startFrame:anims.currentFrame.index-1,accumulator:anims.accumulator,nextTick:anims.nextTick}
    }
    resumeAttack(s:NonNullable<ReturnType<CreatureAnimator['attackSnapshot']>>,impact:()=>void){
        const u=this.owner
        if(!this.get(s.key)||!s.key.startsWith(u.getAnimationTextureName()+'-'))return
        u.attacking=true
        this.startOneShot(s.key,s.impact,impact,()=>{u.attacking=false},{key:s.key,frameRate:s.frameRate,startFrame:s.startFrame,repeat:0},false)
        u.anims.accumulator=s.accumulator
        u.anims.nextTick=s.nextTick
    }

    createAnimations() {
        const visual = CreatureVisualRegistry.get(this.owner.name)
        if (!visual) throw new Error(`Missing creature visual: ${this.owner.name}`)
        visual.createAnimations(this.owner)
    }

    /** Local animation of the sprite, or the shared one registered for its visual. */
    get(key: string): Phaser.Animations.Animation | undefined {
        const owner = this.owner
        return owner.anims.get(key) ?? (owner.scene.anims.exists(key) ? owner.scene.anims.get(key) : undefined)
    }

    /** `<visual>-<action>-<current facing>` */
    keyFor(action: string) {
        return `${this.owner.getAnimationTextureName()}-${action}-${this.owner.facing}`
    }

    idle() {
        if (this.owner.frozen) return
        this.owner.play(this.keyFor("idle"), true)
    }

    walk() {
        if (this.owner.frozen || !this.owner.canPlayWalkAnimation) return
        this.owner.play(this.keyFor("walking"), true)
    }

    stop() {
        this.owner.anims.stop()
    }

    freeze() {
        this.owner.anims?.pause?.()
        const play = this.oneShot
        play?.detach()
        play?.onCleanup?.()
    }

    /**
     * Plays `key` once at the creature's attack speed and calls `callback` on `executeOnFrame`.
     * Completing or stopping the animation removes the play's three listeners and runs the
     * cleanup once. A missing animation runs the callback and the cleanup at once, so the unit
     * never stays stuck mid-attack. Destroying the sprite drops its listeners with it.
     */
    playOnce(key: string, executeOnFrame: number, callback: Function, onCleanup?: Function, override?: boolean) {
        const owner = this.owner
        const anim = this.get(key)
        if (!anim) {
            console.warn(`Missing creature animation: ${key}`)
            callback()
            onCleanup?.()
            return
        }

        this.startOneShot(key, executeOnFrame, callback, onCleanup, { key, frameRate: anim.frames.length * owner.getAttackingSpeed(), repeat: 0 }, !override)
    }

    private startOneShot(key: string, executeOnFrame: number, callback: Function, onCleanup: Function | undefined, config: Phaser.Types.Animations.PlayAnimationConfig & { frameRate: number }, ignoreIfPlaying: boolean) {
        const owner = this.owner
        // startFrame is zero based; impact indices are one based. Turning and
        // resuming must never replay a contact which has already happened.
        let previous = typeof config.startFrame === "number" ? config.startFrame + 1 : 0
        const follow = owner.attacking ? owner.followUpFrame?.() : undefined
        const onUpdate = (animation: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
            if (owner.frozen || this.oneShot !== play || animation.key !== key) return

            const from = previous
            previous = frame.index
            if (follow ? from < executeOnFrame && previous >= executeOnFrame : frame.index === executeOnFrame) callback()
            if (this.oneShot === play && follow && from < follow && previous >= follow) owner.followUpHit?.()
        }

        const detach = () => {
            owner.off("animationupdate", onUpdate)
            owner.off("animationcomplete", cleanup)
            owner.off("animationstop", cleanup)
            if (this.oneShot === play) this.oneShot = undefined
        }
        const cleanup = () => {
            if (this.oneShot !== play) return
            detach()
            onCleanup?.()
        }
        const play: OneShotPlay = { key, executeOnFrame, callback, onCleanup, frameRate: config.frameRate, detach }

        owner.on("animationupdate", onUpdate)

        owner.play(config, ignoreIfPlaying)

        owner.once("animationcomplete", cleanup)
        owner.once("animationstop", cleanup)
        this.oneShot = play
    }

    /**
     * Turns the animation playing now toward the creature's current facing, on the same frame (for
     * an instant change of facing such as a teleport). A one-shot play keeps its speed, its pending
     * impact (fired at most once) and its cleanup; nothing is cut short or played again. The frame
     * clock carries over too: `play` restarts Phaser's per-frame accumulator, so the time already spent
     * on the frame is put back, also when the turn happens inside an `animationupdate` (where Phaser
     * still subtracts the tick that brought the frame once the listeners return).
     */
    faceCurrentDirection() {
        if (this.owner.frozen) return
        const owner = this.owner
        const current = owner.anims?.currentAnim
        const frame = owner.anims?.currentFrame
        if (!current || !frame || !owner.anims.isPlaying) return

        const prefix = `${owner.getAnimationTextureName()}-`
        const separator = current.key.lastIndexOf("-")
        if (!current.key.startsWith(prefix) || separator <= prefix.length) return
        const key = this.keyFor(current.key.slice(prefix.length, separator))
        const turned = this.get(key)
        if (key === current.key || !turned) return

        const startFrame = Math.min(frame.index, turned.frames.length) - 1
        const clock = { accumulator: owner.anims.accumulator, nextTick: owner.anims.nextTick }
        const play = this.oneShot
        if (play?.key === current.key) {
            play.detach()
            this.startOneShot(key, play.executeOnFrame, play.callback, play.onCleanup, { key, frameRate: play.frameRate, repeat: 0, startFrame }, false)
        } else {
            // A single cast can use a looping rig clip with a per-sprite repeat override.
            owner.play({ key, startFrame, repeat: owner.anims.repeat })
        }
        if (typeof clock.accumulator === "number" && typeof clock.nextTick === "number") {
            owner.anims.accumulator = clock.accumulator
            owner.anims.nextTick = clock.nextTick
        }
    }

    /** `texture` scopes the frame to one of the creature's textures (a form), leaving its own visual's frame alone. */
    setImpactFrame(animation: string, frame: number, texture?: string) {
        this.impactFrames.set(texture === undefined ? animation : scopedImpactKey(texture, animation), frame)
    }

    /** Impact frame for the texture the creature plays now, then the creature's own, then its default. */
    impactFrame(animation: string): number {
        return (
            this.impactFrames.get(scopedImpactKey(this.owner.getAnimationTextureName(), animation)) ??
            this.impactFrames.get(animation) ??
            this.owner.attackAnimationImpactFrame
        )
    }

}

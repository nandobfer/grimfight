/**
 * Board counter ("3 / 5") shown during the preparation (GRI-23).
 *
 * The view is derived from the board state by a pure function, and the label
 * only touches the Phaser text when a displayed field changes: `Text.setColor`
 * redraws the text canvas and re-uploads its texture, so calling it every frame
 * costs a texture upload per frame even when nothing changed.
 *
 * Phaser-free: the text object is injected.
 */

export interface CharacterCountInput {
    current: number
    max: number
    state: string
    overlayVisible: boolean
}

export interface CharacterCountColors {
    /** Room left on the board. */
    available: string
    /** Board full (only shown while the drop overlay is up). */
    full: string
}

export interface CharacterCountView {
    visible: boolean
    text: string
    color: string
}

export function characterCountView({ current, max, state, overlayVisible }: CharacterCountInput, colors: CharacterCountColors): CharacterCountView {
    const text = `${current} / ${max}`

    // Room left during the preparation: always shown.
    if (state === "idle" && current < max) return { visible: true, text, color: colors.available }
    // While dragging (overlay up) it is shown even when full.
    if (overlayVisible) return { visible: true, text, color: current === max ? colors.full : colors.available }
    return { visible: false, text, color: colors.available }
}

export interface CountTextLike {
    setText(value: string): unknown
    setColor(color: string): unknown
    setVisible(value: boolean): unknown
}

/** Applies a counter view to a text object, touching only the fields that changed. */
export class CharacterCountLabel {
    private readonly target: CountTextLike
    private text?: string
    private color?: string
    private visible?: boolean

    constructor(target: CountTextLike) {
        this.target = target
    }

    apply(view: CharacterCountView): void {
        // Text and colour are irrelevant while hidden; they are brought up to date when it shows.
        if (view.visible) {
            if (this.text !== view.text) {
                this.text = view.text
                this.target.setText(view.text)
            }
            if (this.color !== view.color) {
                this.color = view.color
                this.target.setColor(view.color)
            }
        }
        this.setVisible(view.visible)
    }

    /** Hide without computing a view (overlay hidden mid-drag). */
    hide(): void {
        this.setVisible(false)
    }

    private setVisible(visible: boolean) {
        if (this.visible === visible) return
        this.visible = visible
        this.target.setVisible(visible)
    }
}

/**
 * Refresh-on-change for the board counter: changes mark it stale, the next frame applies it
 * once. Starts stale so the first frame shows the loaded board.
 */
export class CharacterCountRefresh {
    private dirty = true

    get isDirty(): boolean {
        return this.dirty
    }

    invalidate(): void {
        this.dirty = true
    }

    /** Runs `apply` once if something changed since the last flush. Returns whether it ran. */
    flush(apply: () => void): boolean {
        if (!this.dirty) return false
        this.dirty = false
        apply()
        return true
    }
}

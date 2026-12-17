/** Minimal bus surface, so the drawer's open/close flow runs without Phaser in tests. */
export interface StoreDrawerBus {
    on(event: string, listener: (value?: unknown) => void): unknown
    off(event: string, listener: (value?: unknown) => void): unknown
    emit(event: string, ...args: unknown[]): unknown
}

/**
 * Open/closed state of the store drawer. Every change (swipe, shopkeeper toggle, `open-store`,
 * back to `idle`) goes through `set`, which announces it on `store-open-change` for the
 * controls that follow the drawer (the reroll button beside "fight").
 */
export class StoreDrawerVisibility {
    private open: boolean

    constructor(
        private readonly bus: StoreDrawerBus,
        private readonly onChange: (open: boolean) => void,
        initiallyOpen = true
    ) {
        this.open = initiallyOpen
    }

    get isOpen() {
        return this.open
    }

    readonly openStore = () => this.set(true)

    readonly closeStore = () => this.set(false)

    readonly toggleStore = () => this.set(!this.open)

    private readonly onGameState = (state?: unknown) => {
        if (state === "idle") this.openStore()
    }

    /** Listens to the scene and the shopkeeper; returns the cleanup. */
    subscribe() {
        this.bus.on("gamestate", this.onGameState)
        this.bus.on("open-store", this.openStore)
        this.bus.on("toggle-store", this.toggleStore)

        return () => {
            this.bus.off("gamestate", this.onGameState)
            this.bus.off("open-store", this.openStore)
            this.bus.off("toggle-store", this.toggleStore)
        }
    }

    private set(open: boolean) {
        this.open = open
        this.bus.emit("store-open-change", open)
        this.onChange(open)
    }
}

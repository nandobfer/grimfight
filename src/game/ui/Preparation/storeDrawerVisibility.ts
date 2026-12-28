/** Visibility of the recruits, independent of the renderer. */
export interface StoreDrawerBus {
    on(event: string, listener: (value?: unknown) => void): unknown
    off(event: string, listener: (value?: unknown) => void): unknown
    emit(event: string, ...args: unknown[]): unknown
}

/**
 * Shopkeeper interaction and the return to preparation share the visibility event.
 */
export class StoreDrawerVisibility {
    private open: boolean

    constructor(
        private readonly bus: StoreDrawerBus,
        private readonly onChange: (open: boolean) => void,
        initiallyOpen = true,
        private readonly manual?: (open: boolean) => void,
    ) {
        this.open = initiallyOpen
    }

    get isOpen() {
        return this.open
    }

    readonly openStore = () => this.set(true)

    readonly closeStore = () => this.set(false)

    readonly toggleStore = () => {
        this.set(!this.open)
        this.manual?.(this.open)
    }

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

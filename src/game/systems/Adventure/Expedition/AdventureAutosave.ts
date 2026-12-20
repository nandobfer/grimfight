/** Only the pending request is buffered. Its payload is read at commit time. */
export class AdventureAutosave {
    pending = false
    private closed = false
    private elapsed = 0
    private lastWrite = performance.now()
    constructor(
        private commit: () => void,
        private report: (message: string) => void,
    ) {}
    request() {
        if (!this.closed) this.pending = true
    }
    tick(delta: number, urgent = false) {
        this.request()
        this.elapsed += delta
        // Phaser smooths long frames. Also bound unsaved progress in real time.
        if (urgent || this.elapsed >= 1000 || performance.now() - this.lastWrite >= 1000) this.flush()
    }
    flush() {
        if (this.closed || !this.pending) return true
        this.elapsed = 0
        this.lastWrite = performance.now()
        try {
            this.commit()
            this.pending = false
            this.report("")
            return true
        } catch {
            this.report("Falha ao salvar. Confira o espaço disponível e as outras abas e tente novamente.")
            return false
        }
    }
    cancel() {
        this.closed = true
        this.pending = false
    }
}

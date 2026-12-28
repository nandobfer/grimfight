import { music, type Track } from "./MusicCatalog"
import { MusicLoader } from "./MusicLoader"

type Span = {key:Track; from:number; to:number; overlap?:()=>void}
const schedules=new WeakMap<AudioContext,Map<AudioBufferSourceNode,Span>>()

/** Only the current block and its successor are scheduled. */
export class MusicPlayer {
    private schedule:Map<AudioBufferSourceNode,Span>
    private controller = new AbortController()
    private nodes = new Set<AudioBufferSourceNode>()
    private gain: GainNode
    private dynamics: GainNode
    private level = 1
    intensity(value:number) {
        if (this.level === value) return
        this.level=value
        this.dynamics.gain.setTargetAtTime(value,this.ctx.currentTime,.32)
    }
    get playing() { return this.started && this.ctx.currentTime < this.until }
    private cursor = 0
    private origin = 0
    private until = 0
    private tail?: AudioBufferSourceNode
    private final?: { node: AudioBufferSourceNode; until: number; next?: AudioBufferSourceNode; cancel?: AbortController }
    private retiring = false
    private started = false
    constructor(readonly key: Track, private ctx: AudioContext, output: AudioNode,
        private ready: (position:number) => void, private fail: (error: unknown) => void, private end: () => void,
        private looping = true, private interrupted: () => void = () => {},
        private loader = new MusicLoader(ctx), private short = false, private overlap?:()=>void) {
        this.schedule=schedules.get(ctx) ?? new Map()
        schedules.set(ctx,this.schedule)
        this.gain = ctx.createGain()
        this.dynamics = ctx.createGain()
        this.gain.connect(this.dynamics)
        this.dynamics.connect(output)
    }
    get repeat() { return this.looping }
    set repeat(value: boolean) {
        if (this.looping === value) return
        this.looping = value
        const final = this.final
        if (!final || (final.next && this.ctx.currentTime >= final.until)) return
        if (value) {
            if (this.nodes.size === 1) this.queueReturn()
            return
        }
        final.cancel?.abort()
        final.cancel = undefined
        if (!this.nodes.has(final.node)) {
            this.final = undefined
            this.end()
            return
        }
        if (final.next) {
            final.next.onended = null
            final.next.stop()
            final.next.disconnect()
            this.nodes.delete(final.next)
            this.schedule.delete(final.next)
            final.next = undefined
            this.tail = final.node
            this.until = final.until
            this.advance = undefined
        }
    }
    private queueReturn() {
        const final = this.final
        if (!this.repeat || !final || final.cancel || this.controller.signal.aborted) return
        final.cancel = new AbortController()
        const track = music[this.key]
        void this.queue(track.chunks.findIndex(b => b.start === track.loop), 0, final.cancel.signal)
    }
    position() {
        const track = music[this.key]
        const elapsed = this.cursor + (this.started ? Math.max(0, Math.min(this.ctx.currentTime, this.until) - this.origin) : 0)
        const duration = track.frames / track.rate, loop = track.loop / track.rate
        return elapsed < duration ? elapsed : loop + (elapsed - duration) % (duration - loop)
    }
    start(position = 0) {
        const track = music[this.key]
        this.cursor = position
        const i = track.chunks.findIndex(b => (b.start + b.frames) / track.rate > position)
        if (i < 0) return this.end()
        void this.queue(i, position - track.chunks[i].start / track.rate)
    }
    private async queue(index: number, skip = 0, returning?: AbortSignal) {
        const signal = returning ?? this.controller.signal
        const track = music[this.key]
        const block = track.chunks[index]
        try {
            const { buffer, offset } = this.loader.ready(block) ?? await this.loader.load(block, signal)
            if (signal.aborted || this.controller.signal.aborted) return
            const node = this.ctx.createBufferSource()
            node.buffer = buffer
            node.connect(this.gain)
            const now = this.ctx.currentTime
            const at = Math.max(now, this.until)
            if (!this.started) {
                this.origin = at
                this.gain.gain.setValueAtTime(0, at)
                this.gain.gain.linearRampToValueAtTime(track.gain, at + track.fade)
            } else if (now > this.until) {
                this.interrupted()
                this.origin += now - this.until
            }
            const duration = block.frames / track.rate - skip
            this.until = at + duration
            this.nodes.add(node)
            this.tail = node
            if (returning && this.final) {
                if (this.nodes.has(this.final.node)) this.final.next = node
                else this.final = undefined
            }
            if (index === track.chunks.length - 1) this.final = { node, until: this.until }
            node.onended = () => {
                node.disconnect()
                this.nodes.delete(node)
                this.schedule.delete(node)
                if (this.final?.node === node && (this.final.next || !this.repeat)) this.final = undefined
                if (signal.aborted || this.controller.signal.aborted) return
                if (this.short || (this.tail === node && index === track.chunks.length - 1 && !this.repeat)) this.end()
                else if (this.tail !== node) this.advance?.()
            }
            if (this.short) {
                this.gain.gain.setValueAtTime(track.gain,this.until-.45)
                this.gain.gain.linearRampToValueAtTime(0,this.until)
            }
            const sourceOffset=offset+skip
            node.start(at, sourceOffset, duration)
            // Half-open intervals: adjacent blocks and crossfades between scores are normal.
            for (const span of this.schedule.values()) {
                if (span.key===this.key && Math.max(at,span.from)<Math.min(this.until,span.to)) {
                    const report=this.overlap ?? span.overlap
                    report?.()
                    break
                }
            }
            this.schedule.set(node,{key:this.key,from:at,to:this.until,overlap:this.overlap})
            if (!this.started) {
                this.started = true
                this.ready(block.start/track.rate + (sourceOffset-offset))
            }
            if (this.short) return
            this.advance = () => {
                this.advance = undefined
                if (signal.aborted || this.controller.signal.aborted) return
                if (index + 1 < track.chunks.length) void this.queue(index + 1)
                else this.queueReturn()
            }
            if (this.nodes.size === 1) this.advance()
        } catch (error) {
            if (!signal.aborted && !this.controller.signal.aborted) this.fail(error)
        }
    }
    private advance?: () => void
    fade(seconds: number) {
        if (this.retiring) return
        this.retiring = true
        this.final?.cancel?.abort()
        this.controller.abort()
        const param = this.gain.gain, now = this.ctx.currentTime, level = param.value
        for (const node of this.nodes) {
            const span=this.schedule.get(node)
            if (span) span.to=Math.min(span.to,now+seconds)
        }
        param.cancelScheduledValues(now)
        param.setValueAtTime(level, now)
        param.linearRampToValueAtTime(0, now + seconds)
    }
    dispose() {
        this.final?.cancel?.abort()
        this.controller.abort()
        for (const node of this.nodes) {
            this.schedule.delete(node)
            node.onended = null
            try { node.stop() } catch { /* failed start */ }
            node.disconnect()
        }
        this.nodes.clear()
        this.gain.disconnect()
        this.dynamics.disconnect()
    }
}

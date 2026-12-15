import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { RecountLedger } from "../../src/game/tools/RecountLedger"
import { RECOUNT_PUBLISH_INTERVAL_MS, RecountPublisher } from "../../src/game/tools/RecountPublisher"

const hero = { id: "hero", name: "hero", level: 1 }
const BURST = 200

function setup() {
    const ledger = new RecountLedger()
    ledger.reset([hero])
    const snapshotSpy = vi.spyOn(ledger, "snapshot")
    const publisher = new RecountPublisher(ledger)
    snapshotSpy.mockClear()

    const hit = (amount = 1) => {
        ledger.plotDamage(hero, amount, "physical", "Attack")
        publisher.markDirty()
    }
    const reset = () => {
        ledger.reset([hero])
        publisher.resetNow()
    }
    const total = () => publisher.getState().damage.find((m) => m.character.id === hero.id)?.total ?? 0

    return { ledger, publisher, snapshotSpy, hit, reset, total }
}

describe("RecountPublisher", () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })

    afterEach(() => {
        vi.useRealTimers()
    })

    it("turns a burst of hits into at most one publication per interval", () => {
        const { publisher, hit, total } = setup()
        const listener = vi.fn()
        publisher.subscribe(listener)

        for (let i = 0; i < BURST; i++) hit()
        expect(listener).not.toHaveBeenCalled()

        vi.advanceTimersByTime(RECOUNT_PUBLISH_INTERVAL_MS)
        expect(listener).toHaveBeenCalledTimes(1)
        expect(total()).toBe(BURST)

        // A burst spread across several intervals publishes once per interval, not once per hit.
        const intervals = 4
        const hitsPerInterval = BURST / intervals
        for (let i = 0; i < intervals; i++) {
            for (let h = 0; h < hitsPerInterval; h++) hit()
            vi.advanceTimersByTime(RECOUNT_PUBLISH_INTERVAL_MS)
        }
        expect(listener).toHaveBeenCalledTimes(1 + intervals)
        expect(total()).toBe(BURST * 2)
        expect(publisher.stats.marks).toBe(BURST * 2)
        expect(publisher.stats.publications).toBe(1 + intervals)
    })

    it("does not publish nor build snapshots while nobody listens, and opening shows every event", () => {
        const { publisher, snapshotSpy, hit, total } = setup()

        for (let i = 0; i < BURST; i++) hit(2)
        vi.advanceTimersByTime(RECOUNT_PUBLISH_INTERVAL_MS * 10)

        expect(publisher.stats.publications).toBe(0)
        expect(snapshotSpy).not.toHaveBeenCalled()
        expect(vi.getTimerCount()).toBe(0)

        publisher.subscribe(vi.fn())
        expect(total()).toBe(BURST * 2)
    })

    it("does not publish when nothing changed", () => {
        const { publisher, hit } = setup()
        const listener = vi.fn()
        publisher.subscribe(listener)

        hit()
        vi.advanceTimersByTime(RECOUNT_PUBLISH_INTERVAL_MS)
        listener.mockClear()

        vi.advanceTimersByTime(RECOUNT_PUBLISH_INTERVAL_MS * 10)
        expect(listener).not.toHaveBeenCalled()
        expect(vi.getTimerCount()).toBe(0)
    })

    it("keeps the published reference stable between publications", () => {
        const { publisher, hit } = setup()
        publisher.subscribe(vi.fn())
        const state = publisher.getState()
        hit()
        expect(publisher.getState()).toBe(state)
        vi.advanceTimersByTime(RECOUNT_PUBLISH_INTERVAL_MS)
        expect(publisher.getState()).not.toBe(state)
    })

    it("reopening publishes the current value immediately", () => {
        const { publisher, hit, total } = setup()
        const unsubscribe = publisher.subscribe(vi.fn())
        hit(5)
        unsubscribe()
        hit(5)

        publisher.subscribe(vi.fn())
        expect(total()).toBe(10)
    })

    it("ending mid-interval publishes the final total now and the pending timer adds nothing", () => {
        const { publisher, hit, total } = setup()
        const listener = vi.fn()
        publisher.subscribe(listener)

        hit(3)
        vi.advanceTimersByTime(RECOUNT_PUBLISH_INTERVAL_MS / 2)
        hit(4)
        publisher.flushNow()

        expect(listener).toHaveBeenCalledTimes(1)
        expect(total()).toBe(7)

        vi.advanceTimersByTime(RECOUNT_PUBLISH_INTERVAL_MS * 10)
        expect(listener).toHaveBeenCalledTimes(1)
    })

    it("a new fight publishes zeroed data immediately and never the previous fight", () => {
        const { publisher, hit, reset, total } = setup()
        const listener = vi.fn()
        publisher.subscribe(listener)

        hit(9)
        reset()
        expect(listener).toHaveBeenCalledTimes(1)
        expect(total()).toBe(0)
        expect(vi.getTimerCount()).toBe(0)

        vi.advanceTimersByTime(RECOUNT_PUBLISH_INTERVAL_MS * 10)
        expect(listener).toHaveBeenCalledTimes(1)
        expect(total()).toBe(0)
    })

    it("leaves no callbacks behind after unsubscribe or dispose", () => {
        const { publisher, hit } = setup()
        const first = vi.fn()
        const second = vi.fn()
        const unsubscribeFirst = publisher.subscribe(first)
        const unsubscribeSecond = publisher.subscribe(second)

        hit()
        unsubscribeFirst()
        unsubscribeFirst()
        expect(publisher.consumers).toBe(1)
        expect(publisher.hasPendingPublication).toBe(true)

        // Removing the last consumer cancels the pending batch.
        unsubscribeSecond()
        expect(publisher.hasPendingPublication).toBe(false)
        expect(vi.getTimerCount()).toBe(0)

        const third = vi.fn()
        publisher.subscribe(third)
        // Opening publishes the change made while closed; only later callbacks matter here.
        third.mockClear()
        hit()
        publisher.dispose()
        expect(vi.getTimerCount()).toBe(0)

        hit()
        publisher.flushNow()
        publisher.resetNow()
        vi.advanceTimersByTime(RECOUNT_PUBLISH_INTERVAL_MS * 10)
        expect(first).not.toHaveBeenCalled()
        expect(second).not.toHaveBeenCalled()
        expect(third).not.toHaveBeenCalled()
        expect(publisher.consumers).toBe(0)
    })

    it("publishes on the injected scheduler with the configured interval", () => {
        const ledger = new RecountLedger()
        const scheduled: { callback: () => void; delay: number }[] = []
        const publisher = new RecountPublisher(ledger, {
            schedule: (callback, delay) => scheduled.push({ callback, delay }),
            cancel: () => {},
        })
        const listener = vi.fn()
        publisher.subscribe(listener)

        ledger.plotDamage(hero, 1, "magical", "Bolt")
        publisher.markDirty()
        publisher.markDirty()

        expect(scheduled).toHaveLength(1)
        expect(scheduled[0].delay).toBe(RECOUNT_PUBLISH_INTERVAL_MS)
        scheduled[0].callback()
        expect(listener).toHaveBeenCalledTimes(1)
    })
})

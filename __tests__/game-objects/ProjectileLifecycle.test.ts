import { describe, expect, it, vi } from "vitest"
import {
    PROJECTILE_FALLBACK_FLIGHT_MS,
    ProjectileLifecycle,
    projectileFlightLimitMs,
    resolveWallPolicy,
    type ProjectileScheduler,
} from "../../src/game/objects/Projectile/ProjectileLifecycle"

class FakeScheduler implements ProjectileScheduler {
    now = 0
    timers = new Set<{ at: number; callback: () => void; removed: boolean }>()

    delayedCall(delayMs: number, callback: () => void) {
        const timer = { at: this.now + delayMs, callback, removed: false }
        this.timers.add(timer)
        return {
            remove: () => {
                timer.removed = true
                this.timers.delete(timer)
            },
        }
    }

    get pending() {
        return this.timers.size
    }

    advance(ms: number) {
        this.now += ms
        for (const timer of [...this.timers]) {
            if (timer.removed || timer.at > this.now) continue
            this.timers.delete(timer)
            timer.callback()
        }
    }
}

describe("projectileFlightLimitMs", () => {
    it("is finite and positive, grows with distance and shrinks with speed", () => {
        const base = projectileFlightLimitMs(400, 2000)
        expect(Number.isFinite(base)).toBe(true)
        expect(base).toBeGreaterThan(0)
        expect(projectileFlightLimitMs(400, 4000)).toBeGreaterThan(base)
        expect(projectileFlightLimitMs(200, 2000)).toBeGreaterThan(base)
    })

    it("covers the whole distance at the given speed", () => {
        const speed = 300
        const distance = 1500
        expect(projectileFlightLimitMs(speed, distance)).toBeGreaterThanOrEqual((distance / speed) * 1000)
    })

    it("falls back to a safety duration for invalid inputs", () => {
        for (const [speed, distance] of [
            [0, 1000],
            [-10, 1000],
            [Number.NaN, 1000],
            [400, 0],
            [400, Number.POSITIVE_INFINITY],
        ]) {
            expect(projectileFlightLimitMs(speed, distance)).toBe(PROJECTILE_FALLBACK_FLIGHT_MS)
        }
    })
})

describe("resolveWallPolicy", () => {
    it("maps the wall flag to a policy", () => {
        expect(resolveWallPolicy(true)).toBe("destroy")
        expect(resolveWallPolicy(false)).toBe("stick")
    })
})

describe("ProjectileLifecycle", () => {
    it("keeps a single flight timer when re-armed by ricochets", () => {
        const scheduler = new FakeScheduler()
        const onExpire = vi.fn()
        const lifecycle = new ProjectileLifecycle(scheduler, onExpire)

        for (let leg = 0; leg < 5; leg++) {
            lifecycle.armFlight(1000)
            scheduler.advance(100)
            expect(scheduler.pending).toBe(1)
            expect(lifecycle.pendingTimers).toBe(1)
        }

        expect(onExpire).not.toHaveBeenCalled()
        scheduler.advance(1000)
        expect(onExpire).toHaveBeenCalledOnce()
        expect(scheduler.pending).toBe(0)
    })

    it("disposes once: every disposer runs a single time and all timers are removed", () => {
        const scheduler = new FakeScheduler()
        const lifecycle = new ProjectileLifecycle(scheduler, vi.fn())
        const first = vi.fn()
        const second = vi.fn()
        lifecycle.track(first)
        lifecycle.track(second)
        lifecycle.armFlight(1000)

        lifecycle.dispose()
        lifecycle.dispose()

        expect(first).toHaveBeenCalledOnce()
        expect(second).toHaveBeenCalledOnce()
        expect(scheduler.pending).toBe(0)
        expect(lifecycle.disposed).toBe(true)
    })

    it("keeps running the other disposers when one throws", () => {
        const lifecycle = new ProjectileLifecycle(new FakeScheduler(), vi.fn())
        const after = vi.fn()
        lifecycle.track(after)
        lifecycle.track(() => {
            throw new Error("boom")
        })

        expect(() => lifecycle.dispose()).not.toThrow()
        expect(after).toHaveBeenCalledOnce()
    })

    it("runs late disposers immediately and ignores timers armed after disposal", () => {
        const scheduler = new FakeScheduler()
        const lifecycle = new ProjectileLifecycle(scheduler, vi.fn())
        lifecycle.dispose()

        const late = vi.fn()
        lifecycle.track(late)
        lifecycle.armFlight(1000)
        lifecycle.armLinger(1000)

        expect(late).toHaveBeenCalledOnce()
        expect(scheduler.pending).toBe(0)
    })

    it("claims the wall only once and replaces the flight with the linger", () => {
        const scheduler = new FakeScheduler()
        const onExpire = vi.fn()
        const lifecycle = new ProjectileLifecycle(scheduler, onExpire)
        lifecycle.armFlight(10_000)

        expect(lifecycle.claimWallHit()).toBe(true)
        expect(lifecycle.claimWallHit()).toBe(false)

        lifecycle.armLinger(200)
        lifecycle.armFlight(10_000)
        expect(scheduler.pending).toBe(1)

        scheduler.advance(200)
        expect(onExpire).toHaveBeenCalledOnce()
        expect(scheduler.pending).toBe(0)
    })
})

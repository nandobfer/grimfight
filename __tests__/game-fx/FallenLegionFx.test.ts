import { EventEmitter } from "node:events"
import { it, expect, vi } from "vitest"
import { arena } from "../support/legionArena"
it("reuses guard images and disposes all on shutdown", () => {
    const { scene, cast, l } = arena(),
        images: ReturnType<typeof vi.fn>[] = []
    Object.assign(scene, { events: new EventEmitter(), textures: { exists: () => true } })
    scene.add.image = vi.fn(() => {
        const destroy = vi.fn()
        images.push(destroy)
        return new Proxy({ destroy }, { get: (obj, k, proxy) => (k === "destroy" ? obj.destroy : () => proxy) })
    }) as never
    cast()
    const count = images.length
    expect(count).toBeGreaterThanOrEqual(4)
    l.tick(12)
    expect(images.length).toBe(count)
    scene.events.emit("shutdown")
    for (const destroy of images) expect(destroy).toHaveBeenCalledOnce()
})

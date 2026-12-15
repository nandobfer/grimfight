import { Lifetime } from "./Lifetime"

/**
 * Resources (listeners, timers, effects) owned by one entity, grouped by source key
 * (`item:<id>`, `trait:<name>`, `aura:<id>`...). Renewing a key disposes everything the
 * previous registration under that key owned, so reapplying a modifier replaces its
 * resources instead of stacking them. Every release is idempotent.
 */
export class ResourceScopes {
    private readonly scopes = new Map<string, Lifetime>()

    get size() {
        return this.scopes.size
    }

    keys() {
        return Array.from(this.scopes.keys())
    }

    has(key: string) {
        return this.scopes.has(key)
    }

    /** Disposes the current scope of `key` (if any) and returns a fresh one. */
    renew(key: string) {
        this.release(key)
        const scope = new Lifetime()
        this.scopes.set(key, scope)
        return scope
    }

    /** Disposes the scope of `key`. Returns false when there was nothing to release. */
    release(key: string) {
        const scope = this.scopes.get(key)
        if (!scope) return false

        this.scopes.delete(key)
        scope.dispose()
        return true
    }

    releaseWhere(prefix: string) {
        for (const key of this.keys()) {
            if (key.startsWith(prefix)) this.release(key)
        }
    }

    /**
     * Releases every scope, including scopes a disposer renews while being released
     * (a cleanup that schedules one last refresh). Bounded so a misbehaving disposer that
     * always renews cannot loop forever.
     */
    releaseAll() {
        for (let pass = 0; pass < 8 && this.scopes.size > 0; pass++) {
            for (const key of this.keys()) this.release(key)
        }
    }
}

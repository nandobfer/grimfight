import { architecture } from "./architecture.ts"
import { slate, fracture, wear } from "./slate.ts"
import { snow, crystal, rays } from "./atmosphere.ts"

export function cathedral() {
  const pieces: Record<string, Buffer> = { ...architecture(), wear }
  for (let i = 0; i < 20; i++) pieces["stone" + i] = slate(i)
  for (let i = 0; i < 4; i++) pieces["crack" + i] = fracture(i)
  for (let i = 0; i < 16; i++) {
    pieces["dust" + i] = snow(i)
    pieces["crystal" + i] = crystal(i)
    pieces["rays" + i] = rays(i)
  }
  return pieces
}

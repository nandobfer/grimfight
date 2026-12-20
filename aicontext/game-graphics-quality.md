# Game Graphics Quality

`DeathSkullFx` e `FeralThreatFx` usam atlas compartilhados em todos os presets. As cinzas e brasas são exportadas nos quadros, sem emissor ou luz adicional. O sinal Feral usa um sprite sem física e preserva a região central do personagem. A iluminação opcional das almas continua sob o controle de `SoulParticles`.

`createBurstEmitter` configura sangue e ossos pelo atlas de `physicalImpactVisuals`, tanto no pool quanto no caminho temporário. Os presets controlam quantidade e teto por estilo. A orientação usa a velocidade já sorteada. A poça recebe a iluminação da cena e pertence à rodada; nenhum desses efeitos cria luz. A fumaça por limiar conserva sua textura e reserva próprias.

## Features

### Presets
The player picks a graphics preset in the pause menu (ESC → "Qualidade gráfica"): Econômico, Normal or Alto. Alto reproduces the full visual; Normal keeps it with post processing on demand and less decorative detail; Econômico is the minimum that keeps combat readable. Presets only change visuals. Damage, range, cadence, durations, targeting and the Dranho channel cycle never read the profile.

`src/game/systems/Graphics/GraphicsQuality.ts` (pure, no Phaser) holds the presets, their labels, the `GraphicsProfile` of each one (light budget and animation, arena atmosphere, glow modes, particle scale and alive cap, Dranho detail) and the persistence. Budgets only decrease from Alto to Econômico. Concrete values live only in that file.

`resolveGraphicsProfile(preset, { webgl })` returns the effective profile. Canvas draws neither lights nor post FX, so its profile turns off budgeted lights and every glow whatever the preset, keeping particles and Dranho detail.

### Persistence
The preset is stored under its own `localStorage` key (`graphics-preset`), outside the run keys: starting a new run does not clear it and the soak script's run-write suspension does not block it. A missing or invalid value falls back to the default preset. It is not part of any run DTO, so saves need no migration.

### Scene Controller
`GraphicsQualityController` is created at the start of `Game.create` (before any visual consumer) with the renderer capability, the `EventBus`, the scene light manager and a callback that lists the current creatures. It loads the saved preset, owns the `LightBudget` and applies the profile in place to registered consumers: `ArenaRig`, tavern and shopkeeper glows (`NpcGlow`) and the shared particle pool (`ParticleBurstPool`). On a switch it also calls `applyGraphicsProfile` on every creature (team and minions), which re-applies auras and signature lights.

UI bridge: the pause menu selector (`src/ui/GameMenu/GraphicsQualitySelector.tsx`) only emits `ui-graphics-preset` and asks for the state with `get-graphics-preset`; the controller persists, applies and answers with `graphics-preset` (`{ preset, canvasLimited }`). The selector shows a note when the renderer is Canvas. The controller removes its EventBus listeners and every budget light in `disposeSceneBindings`.

The `LightsManager` is never disabled by a preset: in WebGL, objects using the `Light2D` pipeline are not drawn at all while lights are off.

### Dynamic Light Budget
FX, projectiles and creatures use `acquireDynamicLight` / `releaseDynamicLight` / `shouldAnimateDynamicLights` from `SceneGraphics.ts`. The budget hands out a light only while there is room; without a slot the effect runs unlit and works normally. Lowering the cap removes the oldest lights at once and calls each owner's revoke hook (passed to `acquireDynamicLight`), so the owner stops its light tween and update listener and forgets the light while the effect or projectile keeps running unlit. When the profile does not animate lights, no light tween is created. Scenes without a real controller (tests, other scenes) keep the unlimited Alto behaviour. `FxSprite` moves its light in `preUpdate` instead of a scene `update` listener. Long-lived character lights (Arthas, Fandral) use `FollowingLight`, which re-acquires its slot on a preset switch and releases light, tween and listener on destroy. Banguela places the hidden Fireball's budgeted light at the charge position. `FlamingOrbFx` retains its baked halo when that light is unavailable or revoked.

### Arena atmosphere
`ArenaRig` forwards the profile to `ArenaAtmosphere` on creation and preset switches. The arena profile controls playback and the number of visible dust or ember loops. Static lava remains visible at low quality. Environmental animation draws from the arena's visual seed only. The arena adds no fixed lights.

### Post FX On Demand
`OnDemandGlow` attaches a glow to the post FX list only while it is visible and removes/destroys it when it fades back to zero or its owner is destroyed. Characters get the hover glow only while hovered; the tavern and shopkeeper glows (`NpcGlow`) exist only during hover/drag, plus a faint resting glow when the profile allows it. After a preset switch the target comes from the interaction state (hover, drag, rest), not from the current strength, so a fade-out still running toward the old resting glow is cut when the new preset has none. `Creature.glowTemporarily` attaches the flash glow only during the flash and restores the saved pipeline; without post FX (Econômico, Canvas) it draws a `FlashRing` instead: a ring with a dark outline drawn with `Graphics`, so it renders in WebGL and Canvas and stays visible in white. Sprite tint is not used, because Canvas does not draw it and a white tint changes nothing. One ring per unit; graphic, tween and owner listener are released when it fades out, is replaced or the unit is destroyed. The boss aura (`Creature.addGlow`) keeps its request and is pulsing, static (no tween) or absent according to the profile; bosses stay recognizable by their scale. The Mantis enrage glow follows the same rule.

### Shared Particles
`ParticleBurstPool` keeps one reusable emitter per burst style (blood, bone, smoke) per scene, created on first use, with an alive-particle cap from the profile. Normal hits, skeleton hits and threshold protection use `burstParticles`; scenes without the pool fall back to a short-lived emitter. The pool is disposed with the scene bindings.

Shadow Step reserves both atlas phases against the smoke cap before teleporting. Live protection particles and outstanding reservations share that cap. Under saturation the pair is skipped; protection triggered during the hit can reclaim the newest pair before rendering. Lowering the preset revokes the oldest reservations first. Each sprite releases its share on destruction. Scenes without the pool play both atlas clips directly.

At each original teleport emission point, `replayTeleportSmoke` preserves the Phaser particle draws shared with combat. The pool tracks legacy expiry times separately from atlas reservations. Its smoke clock starts at normal speed on the first teleport or protection puff, like the lazy Phaser emitter. Subsequent `Game.setGameSpeed` calls update it, including when the real protection emitter has yet to be created.

### Dranho Channel Visuals
`DranhoChannelFx.ts` converts the profile into a drawing plan and writes curve points into a reused buffer. `DranhoArcaneChannelFx` follows the validated target every frame and samples allied curves and orbits at the profile interval. Profile changes and inactive sources invalidate the decoration immediately. The channel reuses atlas sprites, disabling surplus ones. Low keeps the core, receiver and directional beam without ally particles. The cached ally list only limits decoration. `cleanupChannel` releases both graphics, sprites and listeners.

### Measurement
The performance monitor reports the effective preset, dynamic lights in use, objects with post FX, particle emitters and alive particles (see `game-performance-monitor.md`). The evidence script and results are in `docs/evidence/gri-25/` and `docs/performance-monitoring.md` (section 8).

Pending: the 144 FPS target in combat and preparation, for every preset, was not measured on a real GPU with a 144 Hz display. The recorded runs used software rendering (SwiftShader WebGL and Canvas) on a shared host. The pause-menu selector layout was only checked in the headless 1280×900 viewport. Mobile widths (360 px, 390 px) were not inspected.

Night Edge e Sniper usam o atlas de variantes `threshold-smoke`. O emissor sorteia o quadro antes da duração, da velocidade e do ângulo, respeitando a reserva compartilhada com Shadow Step.
### Luzes na Aventura

`DungeonLighting` seleciona os humanos vivos antes dos efeitos visíveis, respeitando o limite efetivo do renderizador e do perfil. `delegateLight` redireciona os pedidos dos sprites de efeito e projéteis quando a cena fornece `visualEmitter`. Cada efeito acompanha o sprite no mesmo passo visual; a troca de qualidade preserva o emissor enquanto o sprite existir. O perfil Normal agrupa amostras com cobertura conservadora. Econômico e Canvas usam a composição de névoa simplificada. A Torre mantém `Light2D` e seu orçamento habitual.

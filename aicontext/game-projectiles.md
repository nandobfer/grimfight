# Game Projectiles

## Features

### Projectile Lifecycle And Safety
A classe base `Projectile` estende Arcade Sprite e ignora a gravidade. Ela assegura que um mesmo alvo não receba danos múltiplos no mesmo frame de sobreposição mantendo um conjunto `alreadyOverlaped`. Se viajar além de seu tempo de vida útil ou limites, um timer de `watchdog` promove a autodestruição. 
Seu `destroy` é explícito e garante a limpeza de timers, tweens, luzes (`lights`) e colliders.
O listener de mudança de estado registrado no EventBus também é removido no destroy, inclusive quando o projétil termina antes do fim da rodada.
Cada novo `fire` (como nos ricochetes) remove o `watchdog` anterior antes de criar outro, para não deixar timers em loop. Projéteis saltitantes não redisparam depois de destruídos ao esgotar os alvos.

### Animation Keys
Cada classe de projétil ou FX usa uma chave de animação própria, mesmo quando compartilha a textura com outra classe (por exemplo, `HolyShield` e `HolyShieldFx`). Como as animações são criadas uma única vez por cena (`anims.exists`), chaves compartilhadas fariam a configuração de quem roda primeiro (repetição, frames) valer para as duas classes.

### FX Lifecycle
`FxSprite` termina ao completar a animação e também quando a rodada volta para `idle`. Essas condições ficam em `FxLifecycle` (`src/game/fx/FxLifecycle.ts`, sem Phaser): escuta `gamestate` no EventBus, mantém o timer opcional de `setMaxLifetime` e guarda os recursos registrados por `addLightEffect` via `registerLightResources` (luz, tween e listener de `update`). No destroy, `release` remove o listener, o timer e libera esses recursos uma única vez.

### Combat Resolution
Projéteis transferem a responsabilidade do cálculo final e da emissão de acerto para o atirador original através da chamada a `owner.onAttackLand(damageType, target)`. A emissão de acerto deve acontecer uma única vez por impacto, porque `onAttackLand` já executa o fluxo de `onHit` do atirador. Acertos em paredes desencadeiam efeitos visuais de parede através da cena.

### Registered Visuals
Projéteis podem optar pelo sistema de visual registrado usando `EffectVisualRegistry`. Esse caminho é pensado para spritesheets SVG de `docs/svg-fx.md`: o preload acontece pelo registry, a animação percorre a linha de frames registrada e o construtor base permite desativar o `flipX` legado para preservar projéteis desenhados apontando para a direita.

O comportamento legado permanece como padrão. Classes existentes que criam animações manualmente ou usam imagens estáticas não precisam migrar até que seus assets sejam substituídos por SVGs padronizados.

### Types Of Projectiles
*   **Linear:** Disparos de linha reta (`Arrow`, `Fireball`, `IceShard`, etc.) voam até o alvo ou limite. Variam majoritariamente em velocidade, animação, tipo de dano e iluminação.
*   **Piercing slash:** `DarkCleave` usa uma textura de meia-lua gerada por `Graphics` no preload. A colisão varre o deslocamento entre frames, limita o percurso à primeira parede e aplica o fluxo de dano da habilidade de Clover uma única vez por inimigo ou minion. A morte do alvo original não interrompe o voo; encerramento de combate, morte ou destruição do dono e shutdown da cena limpam o disparo.
*   **Graphic-backed:** `Snowball` usa o ciclo de colisão do `Projectile` base com uma textura mínima de hitbox, mas renderiza a bola de neve com `Phaser.Graphics` sincronizado ao projétil. O gráfico gira durante o voo, causa dano frio ao colidir e deve remover listener de `update`, luz e gráfico no destroy.
*   **Bounce:** Projéteis saltitantes (`LightningBolt`, `HolyShield`) controlam ricochetes varrendo os remanescentes em `getRemainingTargets()` após o impacto, redirecionando o voo para o inimigo ativo mais próximo, diminuindo o número de bounces. `LightningBolt` em particular aplica decréscimo ao seu poder a cada ricochete sucessivo.
*   **Status Imbuement:** Alguns projéteis aplicam debuffs paralelos ao acerto. Por exemplo, versões aprimoradas do `HolyShield` geram e aplicam um `Dot` passivo nos alvos atingidos.

## Fixes

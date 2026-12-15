# Game Projectiles

## Features

### Projectile Lifecycle And Safety
A classe base `Projectile` estende Arcade Sprite e ignora a gravidade. Ela assegura que um mesmo alvo não receba danos múltiplos no mesmo frame de sobreposição mantendo um conjunto `alreadyOverlaped`. Se viajar além de seu tempo de vida útil ou limites, um timer de `watchdog` promove a autodestruição. 
Seu `destroy` é explícito e garante a limpeza de timers, tweens, luzes (`lights`) e colliders.
O listener de mudança de estado registrado no EventBus também é removido no destroy, inclusive quando o projétil termina antes do fim da rodada.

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

### FX Sprites And Area Effects
`FxSprite` é a base dos efeitos animados. Ele se limpa quando a rodada volta a `idle` por meio de um listener de `gamestate` no EventBus que é removido no `destroy`, mesmo quando o efeito termina antes. Overlaps de área devem ser criados com `addOverlap`, que registra o collider em `colliders` para que seja destruído junto com o efeito; overlaps criados diretamente pela física ficam no mundo após o efeito sumir.

`Blizzard` usa `addOverlap` para o time e para as invocações do alvo, aplica a cada inimigo atingido um `Dot` frio e um `Freeze` independentes, e tem expiração própria baseada na duração do dano configurada pelo conjurador, contada a partir da criação. Essa contagem usa o delta bruto do `update` da cena, o mesmo relógio que avança os status effects em `Creature.selfUpdate`, e não o relógio da cena acelerado pela prorrogação; assim a janela de acerto e o dano aplicado mantêm a mesma proporção em qualquer velocidade de jogo. O fim da tempestade não depende dos efeitos aplicados nos alvos: ela termina mesmo sem atingir ninguém, devolve os colliders do mundo ao valor anterior e libera o channeling ou os locks do conjurador uma única vez. Como efeito persistente, continua ativa se o conjurador morrer até expirar ou a rodada terminar.

## Fixes

- Liberação de efeitos temporários: `Blizzard` não registrava seus overlaps no ciclo do `FxSprite` e só terminava quando um `Dot` aplicado expirava; sem alvos atingidos, o efeito, os colliders e o channeling do conjurador ficavam ativos. Também foi corrigido o listener de `gamestate` do `FxSprite`, que era consumido pela primeira mudança de estado e não era removido no `destroy`.

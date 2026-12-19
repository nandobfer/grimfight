# GRI-132 — Bolhas do Lucio

Comparação com `fe632ded`. Esquerda: legado. Direita: FX Rig. Os WebP mostram recortes do tabuleiro a 1×, com seleção de quadros e pausa no contato letal.

| Chromium | Básico, duas Novas, impactos e paredes | Círculo Arcade em ciano | Retaliação letal | Medições |
|---|---|---|---|---|
| Canvas | [animação](canvas.webp) | [geometria](canvas-bounds.webp) | [último quadro](canvas-lethal.webp) | [JSON](canvas.json) |
| WebGL / SwiftShader | [animação](webgl.webp) | [geometria](webgl-bounds.webp) | [último quadro](webgl-lethal.webp) | [JSON](webgl.json) |

## Cenário e resultados

Dois Lucios e cinco esqueletos em posições fixas, sem busca de alvos, com simulação a 60 Hz. O básico mira o esqueleto 2, mas o 4 intercepta. No passo 80 os dois Lucios conjuram juntos. No 115 o perfil muda de Econômico (Canvas) ou Normal (WebGL) para Alto e a velocidade passa a 2×. No 205 volta a 1× e Econômico, o segundo Lucio morre e o primeiro dispara com vida crítica contra a formação. O esqueleto 4 usa Bramble Vest. A retaliação encerra a rodada no passo 245. O último quadro conserva a ruptura.

Para isolar a variação de dano da sequência de chamadas aleatórias do desenho antigo, o cenário fixa a aleatoriedade durante cada `calculateDamage`, restaurando os geradores em seguida. Executa `landAttack`, `castAbility`, voo e overlaps de `Projectile`, `PoisonBubble.onHit`, `Dot.advance/tick`, `takeDamage` e `Game.onHitFx` reais. A comparação exige igualdade dos eventos `[passo,tipo,vítima,autor,valor]`, contatos de parede e amostras de trajetória `[passo,x,y,centroX,centroY,raio]` do primeiro projétil ativo. As duas versões registraram 37 pulsos de veneno, 16 contatos de parede e os mesmos 39 eventos de dano por renderizador. Primeiro passo: origem (330; 421,5), centro (343; 434,5), raio 21. O pico de sprites com prefixo `fx-poison-bubble` (inclui gotas reutilizáveis) foi 80 em Canvas e 94 em WebGL; nenhum restou após o descarte. A contagem não inclui Graphics do legado.

## Memória e pré-carga

O inventário passou de 34.633.716 para 35.350.136 bytes RGBA (+716.420). Os atlas já excediam a referência de 30 MiB e agora somam 33,71 MiB. A busca por `poison_magic`, `poison-magic` e pelo caminho da folha em código, testes, exportadores, inventários e debug encontrou apenas a carga em `Preloader` e referências históricas nas evidências. Removidos o preload e `public/assets/particles/poison_magic.png` (256×256, economia separada de 262.144 bytes RGBA; aumento líquido de 454.276 bytes). A textura física continua disponível. Cada um dos cinco atlas de veneno teve uma requisição PNG e uma JSON por execução. Os demais atlas permaneceram intactos.

## Testes de sensibilidade

Em duas rodadas de mutações temporárias, `PoisonBubbleArcade` detectou raio ligado à largura lógica do atlas e sorteio na apresentação. `PoisonBubbleLifecycle` detectou segundo estouro, remoção antecipada antes de `render` e listener de `postupdate` residual. `Bramblevest` detectou `onHit` após o descarte letal. `LucioPoisonCombatFlow` detectou dano direto no básico e gatilhos de básico na Nova. Todas as alterações de controle foram revertidas antes da validação final.

## Reprodução

1. Com `pnpm install --frozen-lockfile`, sirva primeiro a base e depois esta revisão, uma por vez, via `pnpm dev-nolog --host 127.0.0.1 --port 18132 --strictPort`. Use o script desta revisão nas duas execuções.
2. Prepare `pnpm --dir /tmp/opencode/gri132 add playwright@1.65.1` em uma pasta temporária existente. Execute da raiz desta revisão, usando `before` para a base e `after` para a revisão:

```sh
docker run --rm --network host --ipc=host -v /tmp/opencode/gri132:/out -w /out -i mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - before canvas webgl < docs/evidence/gri-132/combat-check.mjs
docker run --rm --network host --ipc=host -v /tmp/opencode/gri132:/out -w /out -i mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - after canvas webgl mobile < docs/evidence/gri-132/combat-check.mjs
pnpm exec node docs/evidence/gri-132/preview-check.mjs /tmp/opencode/gri132 canvas webgl mobile
pnpm atlas:fx --check --sheet /tmp/opencode/gri132/sheets
```

As folhas `poison-bubble*-1.png` e `poison-bubble*-4.png` vêm do diretório `sheets`.

## Viewport móvel e contraste

O cenário adicional usa Chromium Canvas em viewport de 390×844 e redimensiona a captura do tabuleiro para 390 px de largura. O piso da Catedral Congelada é escuro; o script sobrepõe uma camada clara atrás das unidades para estressar o contraste, sem alterar o tema do jogo. Um esqueleto lança a classe `PoisonBubble` contra Edno. O teste exige um contato de veneno nas coordenadas do disparo sem deixar status em Edno. Lucio e Lizwan atacam o mesmo esqueleto; depois da catálise, a Nova é interrompida por descarte do andar e a contagem de sprites residuais deve zerar.

[Interceptação](mobile-0.webp) · [Voo](mobile-1.webp) · [Catálise](mobile-2.webp) · [Nova](mobile-3.webp)

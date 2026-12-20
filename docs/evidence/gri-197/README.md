# GRI-197 — Frozen Fingers

**[Sequência completa](after.webp)** · [Antes](before.webp) · [Tiro comum à esquerda e quinto à direita](compare.webp) · [Disparo em WebGL](after-webgl.webp)

![Comparação sincronizada na soltura](compare.webp)

Em Canvas, veja a carga surgir enquanto o quarto estilhaço ainda está em voo. Reno avança, congela, recupera a carga e solta a lança. A primeira ruptura ocorre com a lança ainda em movimento. O segundo alvo recebe outra ruptura. A parede encerra o voo. A gravação inclui a limpeza da rodada. O recorte de 512 × 176 preserva os pixels da arena, com simulação a 1× e amostragem a cada dois passos de 60 Hz. O clipe WebGL acompanha o quinto tiro para a esquerda a cada passo.

## Medição

O roteiro [combat.mjs](combat.mjs) usa a cena Phaser do Vite, com dois esqueletos estacionários, decisões de ataque controladas, sorteio de dano reproduzível, `startAttack`, animação, Arcade, `Freeze` e `takeDamage` reais. Os números abaixo são da arena escura em Canvas, preset Econômico. O relógio é relativo ao início da simulação. Os dados completos estão em [before.json](before.json), [after.json](after.json) e [after-webgl.json](after-webgl.json).

| Evento | Passo | Tempo (ms) | Resultado antes e depois |
|---|---:|---:|---|
| Primeiro disparo | 51 | 850 | Origem (219,50; 366,70), 500 px/s; corpo (220,58; 360,44), 1,44 × 1,44, centro relativo (−6,48; −6,48) |
| Segundo / terceiro / quarto | 131 / 211 / 291 | 2183 / 3517 / 4850 | Estilhaço comum; textos dos quatro acertos: 43, 59, 58 e 42 |
| Quinto, primeiro passo físico | 422 | 7033 | Origem (255,50; 366,70), 800 px/s; corpo (250,69; 350,66), 36 × 36, centro relativo (0; 0) |
| Primeiro contato da lança | 427 | 7117 | Sprite (321,44; 376,49), perda de 115,966 de vida, texto 116 |
| Segundo contato da lança | 440 | 7333 | Sprite (492,90; 401,95), perda de 105,823 de vida, texto 106 |
| Último passo ativo | 445 | 7417 | Corpo (554,03; 395,70), seguido de descarte |

`shots` guarda passo, milissegundos, origem, velocidade, textura e destruição na parede. `path` guarda passo, canto superior esquerdo do corpo, dimensões e deslocamento desse canto em relação ao sprite. Os corpos são retangulares. As 84 amostras de trajetória coincidem. `hits.pose` registra x, y, alfa, escala, ativo e visível dentro da chamada de dano. Em ambos os acertos frios: alfa 1, ativo e visível. A escala do sprite muda de 0,5 (atlas 4×) para 1 (atlas 2×), mantendo a ampliação lógica de 2×. O comparador normaliza só a resolução e o identificador da nova arte. A leitura do mesmo passo confirma o número de dano e a ruptura no alvo. Em WebGL, na Catedral Congelada, os contatos para a esquerda ocorrem nos passos 432 e 445.

`EdnoSpectralShieldArcade.test.ts` compara os dois visuais com a mesma partida de (400; 200), em direção ao escudo e, separadamente, à parede. Exige igualdade do percurso, passo de descarte e coordenadas do efeito de contato. `RenoFrostLifecycle.test.ts` cobre também encerramento letal e liberação após renderização.

## Último inimigo — revisão 1

![Ruptura no quadro letal](lethal.png)

Na mesma cena em Canvas, execute `pnpm exec node docs/evidence/gri-197/combat.mjs lethal`. O único esqueleto começa com 250 de vida. Os quatro tiros comuns saem sem clarão e deixam 46,99 de vida. No passo 422 o quinto disparo produz um único clarão na origem e no ângulo da lança. No passo 427, o alvo perde 115,97 de vida e morre. O jogo entra em `idle` por conta própria, com `roundFlow.isEnding` ativo. [Medições](lethal.json).

O roteiro compara os pixels imediatamente antes e depois do desenho da própria ruptura em uma janela de 48 × 48 px centrada no alvo, considerando a transformação da câmera. Dos 1.162 pixels com mudança de cor significativa, 807 conservaram a cor desenhada até o fim do quadro. A verificação exige a destruição do sprite após o desenho nesse mesmo passo, sem emitir `render` manualmente. O caso de Slime ativo em divisão e a continuidade da perfuração são verificados em `RenoFrostLifecycle.test.ts`.

## Reprodução

1. Sirva o worktree com `pnpm dev-nolog --host 127.0.0.1 --port 7719`.
2. Inicie Chromium com CDP local em `127.0.0.1:9417`, `--enable-unsafe-swiftshader --use-angle=swiftshader`. As capturas usaram o Chromium headless da imagem `mcr.microsoft.com/playwright:v1.65.1-noble`.
3. A referência `before` foi coletada com o jogo em `06b337f4`. Para refazê-la, sirva essa revisão na mesma porta e execute `pnpm exec node docs/evidence/gri-197/combat.mjs before` a partir do worktree com o roteiro.
4. Com a revisão nova servida, execute `pnpm exec node docs/evidence/gri-197/combat.mjs after` e `pnpm exec node docs/evidence/gri-197/combat.mjs after-webgl`.

# GRI-116 · Ativação do escudo mágico

Esquerda: `2df4ad6f`. Direita: FX Rig. Recorte 1× do Canvas, a cada dois passos de 1/60 s. [Folha 1×](magic-shield-1.png) · [Folha 4×](magic-shield-4.png).

![Escudos individuais, sobreposição, gelo, cura e escudo arremessado](combat.webp)

## Leitura na arena

- Passo 0: Maximus e os dois Armored Skeleton ativam a proteção. O da direita está em escala 1,7. O primeiro golpe reduz o escudo de Maximus no passo 5, o segundo o rompe no 12 e libera a mana. A borda já formada desaparece em seguida. No passo 40 o golpe de controle tem entrada zero, pois já não há escudo.
- Passos 20 e 45: Jacrost e Ymir iniciam a tempestade e a nova. Maximus ativa de novo em 65. Ymir recebe a barreira em 71; a tempestade protege quatro aliados em 75. No tamanho do tabuleiro, as linhas violetas ficam separadas das pontas azuis de congelamento.
- Passo 84: o voto frontal de Lalatina acrescenta três barreiras. As bordas se sobrepõem em Maximus, mas o torso permanece visível. O projétil dourado e as cruzes de cura têm silhuetas próprias. O roteiro aciona cura e HolyHeal em 94. HolyShield acerta os monstros em 99 e 111.
- Passos 132 e 156: novas ativações no Econômico a 2× e Alto a 1×, este com limite de luzes zerado. Em 180, nova conjuração seguida de reset imediato.

## Medições

O Chromium executou os dois renderizadores. O WebP mostra o Canvas sem luz dinâmica; WebGL foi medido com SwiftShader. A comparação exige igualdade exata dos 49 registros em cada par de arquivos, inclusive valores de entrada e saída de dano. Os quatro resets deixaram zero escudos visuais. O pico por bloco foi de 12/12/9 para 9/3/3 sprites, sem luz própria. `stepMs` inclui carga concorrente no servidor e não é um benchmark de GPU.

`events` usa passo e índice (Maximus, Lalatina, Jacrost, Ymir, esqueleto normal, ampliado). `gain` registra ganho e saldo; `break`, a quebra; `hit`, origem, tipo, entrada, dano, vida, saldo e trava de mana. `fx` registra a primeira observação antes de avançar o quadro (um passo depois para ganhos dentro do tween), x, y, escala, profundidade, largura e altura. Dimensões observadas: 57,6, 76,8 e 130,56 px. Atlas 372×1584: 2.356.992 bytes RGBA; total com tocha 12.388.468 bytes.

Preservados: `castAbility` dos cinco consumidores, resolução da nova e da tempestade, `gainShield`, `takeDamage`, `loseShield` e os callbacks de quebra. Uma mutação temporária chamando `takeDamage` no construtor fez os dois testes de interrupção/conclusão em `MagicShieldCombatFlow` falharem por um acerto extra; ambos passaram após a remoção.

## Reprodução

Com `pnpm dev-nolog --host 127.0.0.1 --port 7616 --strictPort`, execute uma vez na base e outra na revisão nova. Use o roteiro desta revisão para ambas. Prepare um diretório externo `$PW` com Playwright 1.65.1 instalado via pnpm (incluindo o store virtual local) e `$OUT` apontando para esta pasta. Defina `label=before` na base e `label=after` na nova.

```sh
for mode in canvas webgl; do
  docker run --rm --network host -i -v "$PW:/pw" -w /pw -v "$OUT:/out" \
    mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$label" "$mode" < "$OUT/combat.mjs"
done
pnpm exec node docs/evidence/gri-116/compare.mjs "$PW"
```

O cenário usa Nova Masmorra, suspende a IA, fixa a posição, o voto frontal, o avanço dos tweens e as entradas aleatórias. Aciona as habilidades diretamente; a sequência de ataques é controlada. A comparação final deve ser executada na revisão nova, após as quatro capturas.

# GRI-128 · Fire Empowerment

Base `557f69e9` à esquerda, atlas à direita. Recortes em 1× do tabuleiro real (Chromium, 1152 × 768). A composição mantém rosto e torso livres entre as chamas. No cruzamento, os arcos dos aliados se sobrepõem por alguns quadros; a barra da unidade à frente ainda pode ocultar parte da unidade de trás.

![Aplicação](combat.webp)

![Cruzamento](follow.webp)

![Aura, Fireball, FireHit e Explosion](combined.webp)

![Expiração, nova aplicação, renovação, mortes e fim da rodada](expiration.webp)

Sequências completas: [Canvas](canvas.webp) e [WebGL via SwiftShader](webgl.webp). Cada sequência passa pelos presets Normal, Alto e Econômico (orçamento de luz dinâmica zero). Captura de um quadro a cada três passos em Canvas e a cada nove em WebGL, com o mesmo tempo de reprodução.

## Medições

- [Combate](combat.json): seis eventos idênticos antes/depois em cada renderizador, incluindo três danos adicionais, dois ataques de Melisandre e uma Explosion. Cada linha contém passo, índice da vítima, índice do atacante, tipo, fonte, dano enviado, retorno e vida restante. O dano complementar é creditado a Frank. Nenhum novo pulso.
- [Tempo](timing.json): cada entrada ativa contém índice do aliado, cadência e milissegundos do status. Frank, Vania e Megumin foram selecionados entre cinco aliados. O tempo e o quadro ficam congelados na pausa. A renovação reinicia o tempo. O pico foi de três auras. A morte de Vania deixa duas; a morte da conjuradora preserva ambas e impede o dano adicional seguinte.
- `afterAttack` em Frank: 0 → 1 → 0. `postupdate` na cena: 1 → 4 → 1. Zero sprites da aura após expiração e descarte. A posição e a profundidade do sprite foram comparadas com as do aliado a cada passo.
- Atlas: 450 × 1484, 2.671.200 bytes RGBA adicionais; quadro lógico 80 × 112, resolução 2×, 24 quadros a 24 FPS. `pnpm atlas:fx --check` passou e os demais atlas permaneceram intactos.
- O fluxo real de seleção, renovação e dano passou nos três testes comportamentais antes da troca. Em cópia isolada, cada uma das nove mutações produziu falha: segunda aura, assinatura duplicada, assinatura sem remoção, dano duplicado, sorteio no visual, ausência de acompanhamento, escala pelo recorte, aura sem descarte e expiração pelo ciclo visual. As fontes foram restauradas entre execuções.
- Permaneceram intactos `Melisandre.castAbility/landAttack`, `FireEmpowerment.apply/onApply/onAfterAttack/update/onExpire`, `StatusEffect.start/resetDuration/expire`, `CreatureStatus.tick/expireAll`, `CreatureCombat.onHit/takeDamage` e `Game.onHitFx/disposeRoundResources`.

## Reprodução

1. Servir a base na porta 18129 e esta revisão na 18128, em diretórios separados (`pnpm dev-nolog --host 127.0.0.1 --port <porta> --strictPort`).
2. Usar Chromium do Playwright 1.65.1, com acesso aos dois servidores. Nesta execução foi usada a imagem `mcr.microsoft.com/playwright:v1.65.1-noble` com rede do host, Playwright instalado via pnpm em diretório temporário e uma pasta de saída gravável em `/out`. Executar `pnpm exec node combat-check.mjs <before|after> <canvas|webgl>` nas quatro combinações, com o script ao lado do `node_modules` temporário.
3. No worktree da implementação, executar `pnpm exec node docs/evidence/gri-128/preview-check.mjs <pasta-de-saída>` para comparar as medições e compor as animações.

O roteiro substitui as decisões autônomas por movimentos e disparos programados a 60 passos/s. Atualiza explicitamente os status no tempo simulado e pausa o jogo entre os passos 120 e 126. Usa uma sequência separada para as rolagens de dano porque, na primeira captura, o último ataque variou com os sorteios ambientais. A física, a renderização, a escolha dos aliados, o cálculo e o recebimento do dano rodam no jogo. A seleção de invocações e mudanças de escala têm cobertura em Vitest.

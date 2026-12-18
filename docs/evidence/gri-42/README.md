# GRI-42 — Skeleton Necromancer

## Visual e tempo

Referência: `public/assets/spritesheets/monsters/skeleton_necromancer.png`. No repouso LPC faltam partes das pernas e das mãos em algumas vistas. A caminhada e o spellcast mostram o kit completo: capuz, túnica escura sobreposta, mangas, punhos e botas, com as mãos livres. A skin aplica esse kit sobre os ossos, a postura, os loops e o contorno de `skeletonFamily.ts` em todas as ações. As duas mãos e o clarão de disparo têm FX separados. O ataque inicial concentra energia numa mão; o segundo levanta as duas.

[Escala real](preview-skeleton-necromancer-1x.webp) · [2x](preview-skeleton-necromancer-2x.webp) · [Passo manual](preview-skeleton-necromancer-stepped.webp) · [Impacto](preview-skeleton-necromancer-impact.webp) · [Pilotos](preview-pilotos-1x.webp) · [Pilotos no impacto](preview-pilotos-impact.webp)

Na prévia individual: 20 células do rig e 16 do LPC. As quatro células restantes do legado mostram “sem animação”. A automação realinha, avança, volta e confere o índice pausado, depois compara todos os quadros dos dois ataques LPC com a linha de spellcast nas quatro direções. Nos pilotos há um único grupo de 20 células para `skeleton_necromancer`.

`Skeleton.extractSkeletonSpellcast` aplica a linha comum aos quatro conjuradores. Drainer, Pyromancer e Cryomancer mantêm `attacking` no LPC. O Necromancer alterna `attacking1` e `attacking2` por instância também na folha antiga. A invocação continua imediata; o casting do atlas serve só à prévia.

Revisão 2 — [disparo](battle-skeleton-necromancer-impact.webp) → [recuo](battle-recoil.webp) → [repouso](battle-idle.webp) em combate, sem segundo ataque. Na segunda metade do sexto quadro, `SkeletonNecromancer.preUpdate` mostra a postura de abertura sem clarão. Só a imagem do sprite muda: a captura registrou `attacking1-right` ainda no quadro 6, a 55% desse último intervalo, com o projétil em voo. O ensaio espera o fim natural do ataque antes de chamar `idle()`. O teste cobre as duas variantes em velocidades distintas e verifica que o LPC não recebe essa troca. A prévia mostra os seis quadros do atlas; a recuperação dentro do último intervalo é verificada no jogo.

Revisão 3 — o teste `fast update` simula a entrada no quadro de impacto com 70% do intervalo já transcorrido. Antes da correção, o atlas substituía o clarão nessa mesma atualização. Agora o recuo só pode acontecer em uma atualização posterior que permaneça nesse quadro. Se o ataque terminar antes, ele encerra na cadência original, sem prolongar o clipe para exibir o recuo.

## Execução em Chromium 159.0.8154.6 (SwiftShader)

- [Disparo isolado](battle-skeleton-necromancer-impact.webp): `attacking1-right`, quadro 6 de 6, lançamento em (350, 390), na origem. O primeiro passo Arcade levou o projétil a (356,67; 390). No ensaio isolado a formação fica fixa e o Phaser controla animação, física e timers.
- [Colisão](battle-deathbolt-hit.webp): o projétil foi destruído e a vida de Dranho caiu de 260 para 235,91. O evento `damage-taken` identificou o conjurador e o texto visível de 24 em (532, 372), dentro da variação horizontal de 2 px e 18 px acima do alvo em (530, 390).
- [Combate misto](battle-skeleton-necromancer.webp): Drainer LPC, Necromancers, Zombie, Skeleton e Slime com os visuais padrão. Dano e ganho de mana suprimidos para controlar a captura. Uma textura e 20 animações do Necromancer, inclusive com o [chefe](battle-boss.webp).
- [Invocações](battle-summon.webp): sorteio dirigido para Skeleton no navegador, mestre e alvo conferidos nos dois casos. Após aquecer a primeira invocação, a segunda manteve 174 texturas e 155 animações globais. O teste unitário espiona a lista de sorteio da habilidade.
- Cada `castAbility` criou exatamente um círculo novo, visível e animado, antes de retornar no quadro 39. Posições idênticas às dos respectivos minions: (437,10; 275,86) e (418,04; 263,41) para o chefe. A comparação usa as coordenadas sem arredondar e exclui todos os objetos presentes antes de cada chamada.
- Debug → aplicar e recarregar → continuar: [LPC](reversal-legacy.webp) com largura 832 e [atlas restaurado](reversal-atlas.webp) com largura 1056. Mesmos floor, vidas, ouro, personagem, posição, loja e inventário (vazio nesta run). Seis escolhas de ataque preservaram os oito números seguintes do gerador semeado nos dois modos. A remoção definitiva é testada com catálogo local sem a migração.

## Custo

| Medida | LPC | Rig |
|---|---:|---:|
| Página | 832×3456 | 1056×221 |
| RGBA (KiB) | 11.232 | 911,6 |
| Download (bytes) | 184.842 | 291.603 (242.576 PNG + 49.027 JSON) |
| Quadros reproduzidos / únicos | 68 / 67 | 128 / 108 |
| Mediana de sete cargas (ms) | 909,5 | 384,4 |

O LPC conta uma vez a linha compartilhada (inícios 286, 104 e 1; quatro direções; comparação RGBA dos recortes 64×64). O rig inclui as duas variantes e o casting. A memória caiu 91,9%; o download ficou abaixo de 300.000 bytes. O loader do Phaser alternou as versões com URLs novas, descartando a textura e o cache de cada amostra. [Amostras, hashes e resultados brutos](skeleton-necromancer-check.json). O critério 7 da GRI-36 segue pendente em desktop com GPU real.

## Reprodução

Revisão 1: `pnpm atlas:creatures --only skeleton_necromancer --check` passou. Após a regeneração completa do inventário, as nove suítes de `pnpm test SkeletonNecromancer SkeletonRigAtlas SkeletonCryomancerRigAtlas SkeletonSpellcastContract previewCompare PilotAtlases RigLoadTimes --maxWorkers=2` passaram, incluindo a coleta e execução dos oito casos de combate sem o import duplicado em `combatArena.ts`.

`pnpm test --maxWorkers=3`: 4.126 passaram, 51 pulados e um timeout no exportador de portraits. `pnpm test RigPortraitExporter --maxWorkers=1` passou isolado em 478 s. Depois de complementar a cobertura de teardown, convivência com Slime procedural e profundidade dos minions, `pnpm test SkeletonNecromancerRigAtlas` passou nos oito casos. `pnpm exec tsc --noEmit` acusa erros fora dos arquivos alterados, incluindo `PlayerTeam.ts` e imports não usados na UI.

1. `pnpm atlas:creatures` e `pnpm dev-nolog --host 127.0.0.1 --port 7142 --strictPort` (iniciar o Vite após exportar o atlas para carregar o manifesto).
2. Em outro terminal na raiz: `pnpm exec sh docs/evidence/gri-42/run-in-docker.sh`. Para repetir só um cenário, usar `GF_ONLY=preview`, `load`, `isolated`, `battle` ou `reversal`. Ao substituir a medição completa, copiar `inventory` para a chave da criatura em `docs/evidence/gri-36/load-times.json` e regenerar o inventário com o exportador.
3. `pnpm atlas:creatures --check` confirmou os 49 atlas e respectivos portraits. `RigLoadTimes.test.ts` conferiu o inventário regenerado. As mutações em memória (variante fixa e extração duplicada sem passar pelo helper) falharam nos testes de alternância e de contrato, respectivamente; os dois passaram com o código original.

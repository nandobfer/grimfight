# GRI-138 · Dark Cleave

À esquerda, `7cb9c1e7` (procedural); à direita, a onda do FX Rig. Cada metade é um recorte de 512 × 560 pixels do canvas sem redimensionamento. O segundo arco vermelho ou violeta na primeira formação é uma conjuração adicional de Sorcerer.

| Captura | Leitura |
| --- | --- |
| [Combate](combat.webp) | WebGL Normal, disparo frontal e perfuração da fileira. |
| [Contatos](contacts.webp) | Primeiro e último inimigo em câmera lenta; há uma invocação entre eles. |
| [Parede](wall.webp) | A primeira onda termina no limite superior. A segunda já está em voo. |
| [Diagonal](diagonal.webp) | Dois Clovers, mudança de velocidade durante a travessia. |
| [Simultâneos](simultaneous.webp) | WebGL Alto, limite de luzes zerado, Zairon e Megumin. |
| [Canvas](canvas.webp) | Masmorra, sem iluminação dinâmica. |
| [Folha 1×](dark-cleave-1.png) · [4×](dark-cleave-4.png) | Gume contínuo, veios, lascas e esteira. |

## Medição

O procedural ocupa x=4…46, y=7…72 no quadro 64 × 80. O novo quadro lógico preserva o pivô (35, 40); o arco vai de (25, 8) a (25, 72) com frente em (45, 40). O recorte varia por quadro. A escala 0,5 compensa a resolução dupla. No primeiro passo, o círculo Arcade tem raio local 2 → 4 e offset local (0, 0) nos dois casos. Em pixels do mundo o raio continua 2 e o centro fica em (−33, −38) em relação ao sprite. A varredura de criaturas e a projeção contra paredes permanecem independentes desse círculo.

`combat.mjs` controla o relógio e as sementes em `fighting`. Fixa formação, vida inicial e alvos, desabilita perseguição e deixa a Clover principal regenerar mana. Aciona o segundo Clover, o ataque de Zairon e ataque e explosão de Megumin em passos programados para sincronizar a sobreposição. Após o segundo lançamento acelera para 2×; no terceiro ciclo mata a dona durante o voo. O script termina com todos os disparos destruídos.

Os JSON por execução contêm `casts` (passo, mana na entrada, máximo, mana em cada execução, incluindo repetições do trait), `flight` (passo, disparo, posição, rotação, deslocamento do corpo, largura, deslocamento do centro e mana do dono), `events` (passo, alvo, atacante, fonte, dano, crítico, perda de vida e atividade), `ends` (passo, disparo e posição final) e `rng` (estado final dos dois geradores). `pixels` mede, nos contatos capturados da primeira Clover, quantos pixels mudam na região 64 × 64 do alvo ao redesenhar a mesma cena ocultando somente a onda mais próxima. Os grupos contêm três inimigos e uma invocação. A reprodução manual é montar essa fileira à frente de Clover, observar a primeira parede e repetir em diagonal com outro Clover, Zairon e Megumin.

O atlas 378 × 586 custa 886.032 bytes RGBA (PNG 100.795 bytes, JSON 6.455). O inventário passou de 37.596.788 para 38.482.820 bytes, acima da referência histórica de 30 MiB já na base. O inventário soma páginas do rig; a antiga textura gerada em memória não entrava nessa soma. Apenas o preload procedural saiu. O registro solicita uma vez cada arquivo do novo atlas. Nenhum arquivo legado foi removido; os atlas anteriores permaneceram idênticos.

## Resultado

Em cada comparação (Canvas/Masmorra e WebGL/Trono Infernal), os 150 registros de voo dos seis disparos, os 19 eventos de dano de todas as fontes, as entradas de mana, os encerramentos e o estado final dos geradores coincidiram exatamente. A onda alterou pixels nos 14 contatos amostrados por renderizador. No primeiro e último alvo da primeira travessia foram 1.216 e 1.196 pixels em Canvas, 1.182 e 1.154 no WebGL. O Econômico também repetiu as métricas de combate do WebGL Normal/Alto.

Permaneceram intactos `Clover.castAbility`, seleção de alvo, animação corporal, sorteio de ângulo, cálculo de dano, teste de segmento, contato com parede, `DarkCleave.sweep`, `DarkCleave.onHit` e os métodos de `CreatureCombat`. O teste de conjuração compara a perda de vida com o número mostrado em duas ondas seguidas.

Doze alterações temporárias injetadas individualmente na transformação do Vitest falharam por asserção: pivô centralizado, escala sem compensação, rotação zerada, collider mantido, deduplicação removida, minions ignorados, dano através da parede, sorteio visual, destruição no fim do loop, ocultação no contato, preload duplicado e timer sem remoção. As injeções ficaram fora do código versionado.

## Reprodução

Com o script desta revisão disponível em `script`, sirva primeiro `7cb9c1e7` e depois a implementação, na mesma porta, com `pnpm dev-nolog --host 127.0.0.1 --port 17738 --strictPort`. Use `label=before` e depois `label=after`. Prepare o diretório temporário uma vez:

```sh
out=/tmp/opencode/gri138
mkdir -p "$out/pw"
pnpm --dir "$out/pw" add playwright@1.65.1 --config.node-linker=hoisted
script="$PWD/docs/evidence/gri-138/combat.mjs"
```

Execute em cada versão com `mode=canvas` e `mode=webgl`; para a verificação adicional do Econômico use `mode=low` na versão final.

```sh
docker run --rm --network host -i -v "$out:/out" -w /out/pw mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$label" "$mode" < "$script"
```

Na implementação, após as capturas:

```sh
pnpm exec node docs/evidence/gri-138/compare.mjs "$out"
pnpm atlas:fx --only dark-cleave --sheet docs/evidence/gri-138
pnpm atlas:fx --check
pnpm test __tests__/fx-rig __tests__/game-fx DarkCleave CloverRig ArenaPreload --maxWorkers=2
```

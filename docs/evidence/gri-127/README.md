# GRI-127 · Preparação dos Flaming Orbs

## Revisão 2 · Voo e FireHit

[Canvas](v2-canvas.webp) · [WebGL](v2-webgl.webp) · [Medições](v2-measurements.json). Esquerda: `5e8bf234`. Direita: correção. No passo 35 o básico causa 25 de dano normal e abre `firehit-0` no alvo. Os três disparos de Flaming Orbs mantêm 25 de dano de fogo cada, nos passos 95, 110 e 111, com um impacto por acerto. A quarta preparação é cancelada. As quatro Fireballs do Banguela voam a 65% e a da Megumin a 100%. A preparação permanece em escala integral.

Reproduza com o roteiro abaixo usando os rótulos `v1` e `v2`, reiniciando o Vite entre revisões. Use `pnpm exec node docs/evidence/gri-127/compare.mjs "$out" --revision`. Se o diretório temporário pertencer a um workspace pnpm, monte também o `node_modules` compartilhado no caminho relativo correspondente no contêiner. As evidências da migração original ficam preservadas abaixo.

`original` e `flights` guardam os disparos antes e depois. `first` registra o corpo no primeiro `worldstep`, e `pos` a posição do sprite no `postupdate` correspondente. Em 2× pode haver vários passos físicos no mesmo quadro. Por isso a revisão compara o primeiro passo entre versões e, separadamente, `renderedCenter` (centro geométrico após os passos do quadro) com a âncora desenhada, com tolerância de 0,000001 px. O campo `center` é o valor interno do Arcade, que arredonda as meias dimensões. `contact` é lido na entrada de `onHit`, antes da destruição. `previous` e `impacts` registram o retorno de `Game.onHitFx`, incluindo efeitos da Megumin.

### Revisão adversarial · Saída e números de dano

[Onze quadros consecutivos no Canvas sem luz dinâmica](exit-canvas.png), passos 66 a 76. Em cima, a troca imediata da primeira implementação a 65%; embaixo, a saída corrigida. O segundo quadro é o disparo. O sprite radial acompanha o núcleo durante os primeiros 48 px, perdendo opacidade enquanto a cauda aparece. O deslocamento vem da posição do projétil após a física. A transição termina também no contato antecipado ou descarte da rodada.

Em Canvas e WebGL o roteiro lê `front.text`, `front.tintTopLeft`, visibilidade e posição do contêiner criado ou reutilizado no processamento de cada acerto. `numbers` registra a perda de vida, o número e a posição original do alvo. No básico o número é branco quente (`f2eee3`); nos orbes é vermelho (`ff6b6b`). Cada número aparece 18 px acima do alvo, com até 2 px de variação horizontal e `firehit-0` no mesmo passo e alvo.

Para reproduzir os comparativos atualizados, mantenha a referência `v1`, use `exit-before` no Canvas da revisão anterior à transição e `exit-after` na correção com ambos os renderizadores. Execute `pnpm exec node docs/evidence/gri-127/compare.mjs "$out" --exit`. O contador de tweens da cena inclui as animações de texto e interface; o avanço manual dos passos não fixa o relógio interno dos tweens. O teste `EffectLifecycleFlows` verifica separadamente o descarte do sprite e da inscrição em `postupdate`.

### Rodada 2 · Saída a 10×

Com `combat-check.mjs exit-10x canvas`, os quatro disparos avançaram 66,67 px no primeiro quadro a 60 FPS. [Passos 49, 50 e 51](exit-10x.png): preparação, mistura e voo. No evento `render` do primeiro avanço, o orbe estava sobre o projétil com opacidade de 75% e a Fireball com 50%. No avanço seguinte, só a Fireball estava visível, a 100%. O descarte por distância aguarda um quadro misto renderizado. Contato e descarte da rodada continuam imediatos.

## Migração original

Base `237f453e` à esquerda e FX Rig à direita. Abra a 100%: cada metade mostra um recorte de 460 × 400 do canvas, sem redimensionamento. A GRI-172 já havia retirado as quatro tochas da arena nessa base. A chama CraftPix aparece na preparação à esquerda. Para ver também as tochas nos cantos, consulte a [captura histórica da GRI-107](../gri-107/orbs.webp). Após as capturas, a revisão retirou `fx-torch` da pré-carga e preservou os arquivos históricos.

- [Canvas sem WebGL](canvas.webp) · [WebGL via SwiftShader](webgl.webp) · [Medições](measurements.json)
- [Folha 1×](flaming-orb-1.png) · [Folha 4×](flaming-orb-4.png)

## Reprodução no tabuleiro

Em Nova Masmorra, use o debug para posicionar dois Banguela e uma Megumin contra esqueletos resistentes. Inicie o combate. Observe os núcleos crescendo, a circulação de brasas durante a espera e a esteira que aparece na saída. Confira com o preset Econômico e durante a troca de Normal para Alto. Deixe um Banguela morrer entre disparos: as preparações restantes desse personagem somem e a Fireball lançada continua. Repita removendo o alvo antes do vencimento do timer e encerrando a rodada antes do último tiro.

## Captura controlada

O roteiro abre a cena real em Chromium, fixa a simulação em passos de 1/60 s e registra uma imagem a cada dois passos. Desliga decisões automáticas, críticos e variação do multiplicador de dano. Usa `landAttack` e `castAbility`, controla `Math.random` durante a conjuração e mantém os timers, a física e a resolução de dano do jogo. A Megumin dispara e conjura durante a espera. O segundo Banguela recebe o evento `died` depois da primeira saída. O preset passa de Normal para Alto e Econômico, e a velocidade passa para 2× com preparações pendentes.

Sirva cada revisão separadamente com `pnpm dev-nolog --host 127.0.0.1 --port 17427 --strictPort`. Execute o roteiro desta entrega com `label=before` na base e `label=after` na versão atual. Use o mesmo diretório temporário independente de workspaces pnpm nas duas passadas. Prepare-o uma vez:

```sh
out=$(mktemp -d)
echo '{"private":true}' > "$out/package.json"
pnpm --dir "$out" add playwright@1.65.1
```

```sh
for mode in canvas webgl; do
  docker run --rm -i -w /out --network host -v "$out:/out" \
    mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$label" "$mode" \
    < docs/evidence/gri-127/combat-check.mjs
done
```

Depois das duas passadas, execute `pnpm exec node docs/evidence/gri-127/compare.mjs "$out"`. O comparador exige igualdade dos sorteios, preparações, disparos e danos entre revisões para cada renderer. Guarda a série comum uma vez e as contagens de recursos separadas. `launch` contém passo, alvo, origem, velocidade e dimensões do corpo Arcade. `hits` contém passo, vítima, atacante, dano recebido pela função, tipo, crítico, nome e vida perdida. Os índices de unidade seguem a ordem do roteiro.

## Resultado

O comparador passou em Canvas e WebGL. Quatro preparações, três lançamentos nos passos 67, 94 e 100 e um cancelamento. O ataque básico acertou no passo 35 (`normal`); os três acertos de `Flaming Orbs` ocorreram nos passos 95, 110 e 111 (`fire`). A preparação do segundo Banguela desapareceu enquanto o primeiro disparo dele continuou. A borda inferior do recorte corta parte do halo do orbe mais baixo.

No passo 48 o número de luzes caiu de quatro para zero em Canvas e de oito para quatro em WebGL, todas dentro do orçamento. Após `clearFloor` sobraram zero projéteis, FX de rodada, luzes e timers. As duas revisões mantiveram dois tweens globais no Canvas e nenhum no WebGL. Os testes isolados conferem a devolução dos recursos da habilidade.

## Exportação e contratos

`flaming-orb` adiciona uma página de 186 × 272 (202.368 bytes RGBA). A exportação em 1× mantém o quadro lógico, os 24 quadros e a cadência. Com os quatro efeitos da Helyna em `0ae1c45d`, manter `fx-torch` residente custaria 31.657.828 bytes no total. A retirada da pré-carga economiza 2.554.816 bytes. O inventário integrado soma 29.103.012 bytes, abaixo de 30 MiB. Nenhum outro atlas mudou. `FxContracts` compara o inventário às páginas carregadas e verifica que `fx-torch` ficou fora da carga.

`EffectLifecycleFlows` verifica o clipe iniciado por cada orbe e avança o relógio de animação do Phaser antes do disparo. Manter o registro e remover apenas `play()` fez o teste falhar por ausência de clipe em reprodução.

Os testes de fluxo exercitam perda e troca de alvo, destruição, descarte direto, mudança de estado, revogação de luz e atrasos extremos. A preparação não participa do cálculo de dano. `landAttack`, `castAbility`, `randomPointAround`, `resolveBanguelaOrbTarget`, o `onHit` da habilidade, `Projectile.fire`/`fireAtAngle`, `Fireball` e `Game.onHitFx` mantêm as regras da base.

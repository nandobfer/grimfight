# GRI-127 · Preparação dos Flaming Orbs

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

# GRI-135 · Maricuri

Referência: `7cb9c1e7` (origin/main com Saulo). Resultado: árvore da GRI-135. Na [comparação animada](combat.webp), a esquerda mostra Graphics e a direita mostra o FX Rig. Recortes de 512 × 384 sem zoom, na Masmorra. Sequência: dois tamanhos no centro, parede em velocidade dupla e sobreposição com recast. As nuvens anteriores persistem na passagem entre cenários. No Templo Celestial: [centro](light-32.png) e [canto](light-64.png).

| Peça | Folhas de contato | RGBA (bytes) |
|---|---|---:|
| Acid Flask | [1×](maricuri-flask-small-1.png) · [4×](maricuri-flask-small-4.png) | 521.472 |
| Alchemical Detonation | [1×](maricuri-flask-large-1.png) · [4×](maricuri-flask-large-4.png) | 598.272 |
| Ruptura pequena | [1×](maricuri-burst-small-1.png) · [4×](maricuri-burst-small-4.png) | 170.520 |
| Ruptura grande | [1×](maricuri-burst-large-1.png) · [4×](maricuri-burst-large-4.png) | 565.248 |
| Gás | [1×](maricuri-gas-cloud-1.png) · [4×](maricuri-gas-cloud-4.png) | 1.116.016 |

O inventário passou de 37.596.788 para 40.568.316 bytes (+2.971.528). A referência histórica de 30 MiB já era excedida. Cada textura nova tem uma carga de atlas (um PNG e um JSON) e zero recargas quando residente. Nenhum arquivo removido: os desenhos anteriores eram procedurais. Em `Preloader.loadParticles`, `blood` continua em `ParticleBurstPool` e `Creature`, `death_particles` em `SoulParticles`, `DeathSkullFx` e `Xfx`, `deathbolt` em `Deathbolt`, `explosive_pumpkin` em `ExplosivePumpkinFx`. `parry` é gerada localmente. Nenhum atlas anterior mudou.

## Medições

`combat.mjs` usa dois personagens e dois esqueletos resistentes. Fixa destinos e entradas aleatórias da fórmula, suspende a IA e conduz o relógio a 60 Hz, com os presets Normal, Econômico e Alto. `compare.mjs` exige igualdade exata dos registros antes/depois em Canvas e WebGL (SwiftShader): 416 amostras de posição por execução e 88 eventos de dano por execução. `path` contém passo, x e y do frasco até o fim da preparação. `events` registra passo, posição do alvo, origem, tipo, habilidade, valor de entrada e retorno de `takeDamage`. Pico de 4, 6 e 8 sprites da família, nenhuma luz própria e zero sprites após `resetFloor`. `stepMs` é informativo. As capturas claras são um cenário extra com destinos diferentes.

Contratos exercitados: `landAttack`, `castAbility`, `flaskOrigin`, `getValidEnemies`, `buildAttackCloudConfig`, `buildCastCloudConfig`, `advance`, `currentPosition`, `applyDamage`, `applyDamagePulse`, `Dot.advance/tick`, `CreatureCombat.takeDamage` e `Game.onHitFx`. Os testes com arena controlada verificam o primeiro pulso, entrada, saída, limite inclusivo, pilhas até a expiração e descarte mesmo com sprites inativos. As mutações temporárias por transformação Vite foram detectadas individualmente: dano direto, borda exclusiva, resto zerado, nuvem ao completar a animação, pulso condicionado ao sprite, deslocamento pelo recorte, vidro duplicado, preload duplicado e ausência de descarte em voo.

Na execução WebGL simultânea à exportação e aos testes, o preset Alto registrou média de 139,83 ms por `game.step`. O arquivo `repeat-webgl.json` permite comparar uma execução separada, e `unlit-webgl.json` usa orçamento de luzes zerado nos três presets. O tempo de enfileiramento no SwiftShader é sensível a bloqueios e à carga do host; essas amostras não certificam 60 FPS em GPU física.

## Reprodução

Use `pnpm install --frozen-lockfile` e `pnpm dev-nolog --host 127.0.0.1 --port 7535 --strictPort` na revisão em teste. Execute os comandos abaixo na raiz da versão final, com `playwright@1.65.1` instalado via pnpm numa pasta externa `$PW`. Mantenha a mesma pasta temporária para as duas revisões: o comparador lê dela os JSON e os PNG e recebe o caminho do WebP separadamente. Os arquivos versionados ficam intactos.

```sh
SCRIPTS="$PWD/docs/evidence/gri-135"
CAPTURES=$(mktemp -d)
WEBP="$CAPTURES/combat.webp"
capture() {
  docker run --rm --network host --ipc=host -i -v "$PW/node_modules:/node_modules:ro" \
    -v "$CAPTURES:/pw" -w /pw mcr.microsoft.com/playwright:v1.65.1-noble \
    node --input-type=module - "$1" "$2" < "$SCRIPTS/combat.mjs"
}
# Com a referência servida:
capture before canvas
capture before webgl
# Com a versão final servida na mesma porta:
capture after canvas
capture after webgl
capture unlit webgl
capture repeat webgl
capture light canvas
pnpm exec node "$SCRIPTS/compare.mjs" "$CAPTURES" "$WEBP"
pnpm atlas:fx --check --sheet "$CAPTURES/sheets"
```

Para a avaliação artística, abrir Nova Masmorra e adicionar duas Maricuris pelo debug. Observar o giro e a pressurização em velocidade normal, atravessar os círculos com inimigos, conferir as bordas em sobreposição e encerrar durante o voo. Repetir com a dona derrotada e um aliado ainda vivo. A aprovação visual na prévia cabe ao responsável pela tarefa.

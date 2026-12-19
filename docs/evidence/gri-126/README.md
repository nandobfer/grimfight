# GRI-126 · Ki Clone

Base `0ae1c45dd58e6c549be261c1bf965e53f4e518a7` à esquerda e implementação GRI-126 à direita. Abra os WebPs em tamanho original para ver o movimento. Na arena, posicione Chichi na primeira faixa para ver a provocação, na intermediária para o disparo e atrás para a canalização. Mantenha um aliado ferido em movimento e um inimigo entre o clone e o alvo distante.

| Captura | Leitura |
| --- | --- |
| [Frente](front.webp) e [expiração](clone-expiration.webp) | As folhas convergem e o núcleo acende. Na saída, a energia rompe e as folhas se afastam. |
| [Meio](middle.webp) e [contato em câmera lenta](projectile-bounds.webp) | O anel rosa marca o centro Arcade, ampliado para leitura. O ponto real de colisão permaneceu no lugar. |
| [Trás](back.webp) | O fluxo parte do clone à direita e acompanha Iago. Os pulsos luminosos são independentes das brisas periódicas. |
| [Sem luz](no-lights.webp) e [simultâneos](simultaneous.webp) | Catedral congelada em Canvas/Econômico e masmorra em WebGL/Normal. Há um corte entre o início da luta e a expiração no segundo clipe. |
| [Interrupções](interruptions.webp) | Só versão nova. Em cima: cura acelerada e troca de aliado. Embaixo: expiração durante preparação e durante voo, em overtime. |

## Medições

`combat-check.mjs` inicia uma Nova Masmorra no Chromium e controla a cena real com passo de 1/60 s, seed 126 e recorte de 520 × 360 em (126, 218). Três Chichis, Iago e dois esqueletos usam as posições do roteiro. Para reproduzir contatos, o cenário fixa os pontos de invocação e disparo, interrompe a IA e aciona os ataques nos passos 23, 100 e 180. Executa `castAbility`, `landAttack`, `healerUpdate`, `Hot`, `takeDamage`, `heal`, física Arcade, timers, animações e descarte reais. A prévia isola a apresentação; os testes de criaturas exercitam a lógica de combate e a seleção de alvo. O cenário adicional força o fim do contador e chama `destroyClone` durante duas fases do ataque.

- [Antes](combat-before.json) e [depois](combat-after.json): em cada renderer os 53 eventos das seis unidades coincidiram em passo, destinatário, método, valor e fonte. Foram 26 Renewing Mist, 3 Vivify, 3 Ki Orb, 9 Attack e 12 Lifesteal. A cura do clone frontal é verificada em `ChichiCombatFlow`. Os três disparos miraram o esqueleto distante e acertaram o intermediário.
- `flight` registra passo, posição do sprite, centro do corpo e diâmetro. Os 18 passos coincidiram nas coordenadas físicas e no diâmetro de 2 px. O núcleo novo fica no contato; o antigo ficava 47 px à direita e abaixo. `samples` registra passo, X do aliado, canal ativo e frames visíveis. `endpoints` traz passo e posições do emissor e receptor; o roteiro verifica ambas as extremidades a cada passo e a luz quando disponível.
- [Recursos](performance.json): pico de sprites visíveis da família de 6 para 8 em Canvas e de 6 para 9 em WebGL. Grupos `projectiles` e `perRoundFx` vazios após descarte. O teste de ciclo de vida mede a remoção dos auxiliares e listeners. O Chromium usa SwiftShader para WebGL e renderiza amostras selecionadas. Estas medições não estimam FPS de GPU física. Os dois pisos disponíveis nestas capturas têm fundo escuro; contraste sobre piso branco fica sem confirmação.
- `ki-clone-arrival`, `ki-clone-departure`, `wind-razor`, `wind-breeze`, `renewing-mist-source`, `renewing-mist-pulse` e `renewing-mist-receiver` acrescentaram 1.177.268 bytes RGBA. Total com a tocha: 32.632.728 bytes. Por decisão do responsável, foi retirado o limite agregado de 30 MiB do exportador de FX. A contabilização e os testes específicos de fogo continuam ativos. Nenhuma página pré-existente mudou.

## Reprodução

Use duas árvores com dependências instaladas. Na base execute `pnpm dev-nolog --port 17625 --strictPort` e nesta revisão `pnpm dev-nolog --port 17626 --strictPort`. Com Docker em Linux, execute na raiz desta revisão:

```sh
out=$(mktemp -d)
pnpm --dir "$out" add playwright@1.65.1
for version in before after; do
    for renderer in canvas webgl; do
        docker run --rm -i --network host -v "$out/node_modules:/pw/node_modules:ro" -v "$out:/out" -w /pw \
            mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$version" "$renderer" \
            < docs/evidence/gri-126/combat-check.mjs || exit 1
    done
done
pnpm exec node docs/evidence/gri-126/preview-check.mjs "$out"
```

## Verificações

`pnpm atlas:fx` e `pnpm atlas:fx --check` passaram, inclusive inventário. As suítes `fx-rig`, `game-fx`, `ChichiRigAtlas`, `ChichiCombatFlow`, `ProjectileFlight`, `CombatSpeedParity`, `BattleEndCleanup` e `GameSceneContracts` passaram: 584 testes em 65 arquivos. Cada mutação temporária falhou na suíte correspondente: deslocamento do corpo, filtro de alvo exclusivo, luz antes do Arcade, destino fixo, sorteio visual, perda de alvo ignorada e preparação sem cancelamento. A execução final não contém mutações. `tsc --noEmit` registrou 37 diagnósticos já existentes na base (38 na referência), sem novos erros.

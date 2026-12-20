# Asset Preview

`/preview` usa o manifesto virtual de `vite/assetPreviewManifest.mjs`. Cada par PNG + JSON com `meta.creature`, frames e animações produz uma entrada pelo nome da criatura, incluindo as formas da Helyna. As URLs incluem o hash do arquivo. Portraits e FX têm abas próprias.

`/preview/creature-<nome>` mostra as ações nas quatro direções. `/preview/creature-pilotos` compara os rigs na mesma grade. `PreviewPlaybackController` coordena pausa, reprodução, passos, alinhamento inicial ou no impacto e guias. A grade reserva a margem de `drawArea` sem alterar o quadro lógico. O canvas usa uma câmera sobre a área rolável; a troca de asset ou zoom encerra a instância Phaser e remove listeners. A seleção acompanha o histórico do navegador.

A aba FX lê os pares de `particles/rig` com URLs versionadas. O clipe `play` define cadência e repetição. Um clique repete os clipes de execução única. A fase `variants` exibe cada variante do emissor em separado.

O HTML define a raiz do site como base. Assim os bundles relativos gerados pelo Vite continuam acessíveis ao atualizar uma rota interna como `/preview/fx-threshold-smoke`. `pnpm check:assets --dist` resolve as referências do HTML a partir desse endereço e exige os arquivos correspondentes.

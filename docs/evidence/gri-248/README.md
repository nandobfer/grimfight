# GRI-248 · Heróis S09

## Produção

O catálogo `HeroAbilityAudioCatalog.ts` alimenta o jogo, a receita, `audioPaths` e o inventário offline. São 40 efeitos com A/B/C, 120 MP3 estéreo (1.577.283 bytes). As matrizes externas são WAV PCM 24 bits, 44,1 kHz. A receita combina 13 gravações CC0 da V1 com síntese, camadas de ruído filtrado e ressonâncias. Cada variante usa uma semente de composição própria. Créditos e licenças: [guia](../../../assets-src/audio/packages/herois-09/guia.txt). [Hashes SHA-256](../../../assets-src/audio/packages/herois-09/sources.json) e [medições por arquivo e insumos](../../../assets-src/audio/packages/herois-09/conferencia.json).

Execução offline com o ambiente fixado pelo rig (NumPy 2.5.5, SciPy 1.18.1, soundfile 0.14.0 e imageio-ffmpeg 0.8.2). O cache padrão estava vazio. Foi usada uma cópia local do cache já disponível em `/tmp/opencode/gri247-uv`.

```sh
export PATH="$HOME/.local/bin:$PATH" TMPDIR=/tmp/opencode
export UV_CACHE_DIR=/tmp/opencode/gri248-uv
export SFX_SOURCE="$HOME/grimfight-maddox/sfx-piloto"
export SFX_VSCO="$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip"
pnpm audio:import herois-09
pnpm audio:generate herois-09
```

Importação e regeneração: 120/120, com igualdade dos hashes WAV e MP3. Matrizes da regeneração em `/tmp/opencode/grim-audio-qMUBn1/masters` (temporário). Pico máximo estimado a 4×: −4,62 dBTP; maior tempo até ataque: 5,58 ms; maior silêncio final: 252,15 ms. A primeira composição de Smite teve divergência de tamanho após decodificação; a duração de composição foi ajustada antes da exportação final. Nenhuma recodificação dos MP3 distribuídos. O teste conferiu os hashes dos 45 MP3 V1, inclusive ouro e raio. Nenhum arquivo das revisões 02 ou 03 foi usado.

Na sustentação de Edno, o trecho periódico vai de 0,1 a 1,7 s. Maior diferença absoluta entre amostras adjacentes na emenda decodificada: 0,002615 (arredondada para cima). Conferir a emenda nas três variantes em repetição.

## O que ouvir

| Herói | Origem e confirmação | Fases e término |
|---|---|---|
| Helyna · A10 | Cura no aliado, névoa no corpo e varredura no contato | Madeira e ar em Regrowth, pulsos de Rejuvenation e regeneração do urso, peso grave do urso, contração e salto felinos, mordida de Rake. Retorno após descongelar. Arco, garra e mordida básicos usam S02. |
| Melo · A10 | Oração no grupo curado; Holybolt no disparo e na vítima | Sinos ascendentes em uma oração por execução. O projétil retomado conserva o alvo e não repete a partida. |
| Lalatina · A08 | Aura anunciada na postura confirmada; voto em quem recebeu o benefício | Protection metálica, Smite aguda com ignição e Guardian harmônica com proteção. Voo, contato e ricochetes seguem o escudo. A troca encerra a entrada anterior. |
| Edno · A08 | Formação na primeira placa; interceptação em `spectralContact` | Dois pesos de formação. Uma sustentação por zona até expiração ou descarte. A perda de escudo pessoal usa absorção e ruptura da S02. |
| Silvia · A10 | Par de elos na origem, engate e tração na vítima | Um engate; cancelamento independente de voo e recolhimento. Provocação ao confirmar o alvo forçado. |
| Dracula · A08 | Presa e recompensa no caçador; golpe na vítima | Pulso sanguíneo, avanço apenas na Aventura, contato fortalecido e recompensa distinta de roubo de vida. |
| Frank · A08 | Sucção na vítima e retorno quando recupera vida | Drenagem instantânea após o ataque da passiva, sem repetição da cura genérica. |
| Zairon · A10 | Corte na vítima e selo no esqueleto criado | Ressonância grave e ossos no nascimento. O esqueleto segue S04. Comparar com `raiseBones` do inimigo. |

Os oito heróis também estão na Torre. Os contatos respeitam bloqueio, absorção e ruptura. O anfitrião envia eventos mesmo em silêncio local. O convidado valida identidade, sequência, quadro, visibilidade e vínculo de invocação. O protocolo `actions-7` acrescenta beneficiários coletivos e barreiras vigentes no quadro integral. O cancelamento usa `stopCue`. A vítima local de uma interceptação recebe prioridade 1; no teste com orçamento de combate preenchido a voz permaneceu ativa.

## Escuta de aceite pendente

1. Em **Debug → Sons**, abrir **Heróis S09**. Ouvir A/B/C, comparar e repetir. Usar os seis filtros de comparação. Tentar reconhecer cada função de olhos fechados e em volume baixo.
2. **A · Grupo.** Na Torre, ferir vários aliados; ouvir Melo e Helyna, alternar as posturas de Lalatina entre rodadas e interceptar projéteis com Edno enquanto o escudo pessoal se esgota. Somar Frank e Zairon. Conferir legibilidade dos alertas, mortes e impactos em velocidade normal e acelerada.
3. **B · Interrupção.** Trocar aura, renovar barreira durante carga e reprodução, congelar Helyna antes do retorno, interromper Silvia em voo e tração e parar Dracula antes da chegada. Pausar, retomar, salvar, reabrir e encerrar a cena. Verificar ausência de entradas repetidas e sons residuais.
4. Na Aventura A08 e A10, comparar distância, direção, companheiros, troca de foco e retomada. Registrar herói, variante, situação, dispositivo e ajuste desejado. A aprovação artística do dono é obrigatória antes da integração.

## Observação em produção

`play_summary` usa o prefixo `audio_ability_`. `eligible` soma `signed` (início efetivo), `grouped` (representada por execução iniciada) e `dropped` (perda). Cobertura: `(signed + grouped) / eligible`. `overlap / renewals` mede resíduos ao substituir a barreira, com expectativa zero. Desconsiderar denominadores vazios. `samples` e `fps` representam intervalos com atividade; até doze amostras de cinco segundos por janela, com fechamento parcial. `audioOverflow` indica saturação. Dados agregados, sem coordenadas, texto livre ou identificadores.

Comparar janelas de deploy de modo, composição de grupo e FPS semelhantes, considerando tamanho da amostra. Não inferir percepção pelo nginx. Há lacunas no desktop, offline, com DNT, bloqueadores ou poucos eventos. Debug fica fora da medição.

Validação local restrita aos arquivos individuais da tarefa, com Phaser, Web Audio, rede e telemetria simulados. A escuta em dispositivos, o cooperativo real e a prévia não foram executados. Suíte completa, TypeScript do projeto, build, `pnpm audio:check` e `pnpm check:assets` aguardam GitHub Actions ou validação externa autorizada.

| Arquivo executado individualmente com `pnpm exec vitest run` | Aprovados |
|---|---:|
| `__tests__/game-audio/HeroAbilityAudio.test.ts` | 15 |
| `__tests__/game-audio/HeroAbilityLifecycle.test.ts` | 8 |
| `__tests__/game-audio/AdventureHeroAbilityAudio.test.ts` | 4 |
| `__tests__/game-audio/HeroAbilityRig.test.ts` | 1 |
| `__tests__/game-audio/AudioLifecycle.test.ts` | 59 |
| `__tests__/game-audio/PilotCombatAudio.test.ts` | 38 |
| `__tests__/deployment/analytics.test.ts` | 15 |

Na primeira revisão, foram reexecutados apenas os três primeiros arquivos. Os testes reproduzem a ativação da aura antes da instalação da replicação e do áudio, o silêncio na retomada e a escolha do beneficiário local com o aliado original fora de vista. O salto só toca após movimento, é interrompido por raiz e pode terminar em um quadro. A sustentação de Edno se recupera de falha de decodificação sem repetir a formação. Ao renovar pela habilidade real, o mixer manteve uma única camada; simulando falha ao parar a voz anterior, o teste observou duas camadas e uma ocorrência de `ability_overlap`.

Na segunda revisão, apenas `HeroAbilityLifecycle.test.ts` foi executado. Com três zonas simultâneas, os dois casos novos reproduziram a troca indevida de vozes antes da correção. Com cache pronto e com decodificação concorrente, as mesmas duas vozes agora permanecem durante cinco intervalos do relógio simulado. A terceira zona começa a tocar quando uma vaga é liberada.

## Integração com a `main`

Antes de abrir o Pull Request, a `main` com GRI-244 (gelo e eletricidade) e GRI-252 (música da Torre) foi integrada por merge. O protocolo passou a `actions-6`, porque soma os campos da S09 aos de `actions-5`. A barreira de Edno é a única camada persistente aceita como acontecimento cooperativo. Após o merge foram reexecutados, um por vez, os sete arquivos de teste da tabela. Os testes específicos da GRI-244 e da GRI-252 não foram executados no servidor.

Uma segunda integração trouxe a GRI-245 (fogo e lava), que também usava `actions-6` com outro formato. O protocolo combinado é `actions-7`.

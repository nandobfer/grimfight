# GRI-236 · piloto V1

Referência: `sfx-piloto/entrega/grimfight-sfx-piloto.zip`, SHA-256 `24c26b754f820b97d86888aab895bb5fa53af506450df6cae531d41babe71ee6`. As 45 matrizes correspondem às do ZIP. Os 45 MP3 correspondem aos incorporados no player original. As revisões 02 e 03 ficam fora do piloto.

- [Hashes individuais WAV e MP3](../../../assets-src/audio/packages/piloto-01/sources.json) e [amostras e medições por saída](../../../assets-src/audio/packages/piloto-01/conferencia.json).
- 39 amostras conferidas. CC0 1.0 no LICENSE do VSCO 2 CE e nas cinco páginas OpenGameArt do [guia](../../../assets-src/audio/packages/piloto-01/guia.txt), incluindo a opção CC0 de Battle Sound Effects.
- PCM estéreo 24 bits, 44,1 kHz. MP3 originais a 224 kbps, 1.874.697 bytes. Maior pico individual informado: −1,71 dBTP. O extremo do MP3 `11-relampago-c` chega a 0,02914 em amplitude linear; a matriz passa a verificação de extremos. Preservada a saída V1. Ouvir o início e término dessa variante na prévia.
- Regeneração offline idêntica por SHA-256, Python 3.14.4, NumPy 2.5.5, SciPy 1.18.1, SoundFile 0.14.0 e imageio-ffmpeg 0.8.2. `pnpm audio:check` e `pnpm check:assets` aprovados no inventário público.

## Roteiro pendente antes da integração

1. Conferir os hashes independentes do catálogo externo Opex `sfx-piloto-01` quando disponível. A referência usada aqui foi o acervo local do dono.
2. Em **Debug → Sons**, comparar A/B/C de cada família, com atenção a ouro e relâmpago. Testar repetição, parada e fechamento nos dois modos.
3. Fechar a aba, montar Maximus, Laherce e Megumin juntos e ouvir bloqueio, salva e explosão em combate simultâneo. Conferir ataque básico, impacto, reconjuração e troca de velocidade. O impacto instantâneo usa o marcador de 332 ms.
4. Validar a persistência dos volumes, foco, pausa, reinício e retorno ao menu. Conferir solo offline na PWA e no desktop e, em cooperativo, oclusão, queda e retorno de participante e coleta disputada.
5. Aguardar CI para suíte completa, TypeScript e distribuição. Registrar a escuta do dono antes do merge.

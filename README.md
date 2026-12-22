# TAF Runner — base PWA

Projeto pessoal, sem anúncios, cadastro, assinatura ou servidor próprio. Esta é uma primeira base funcional para registrar corridas com GPS, cronômetro, histórico local e exportação.

## Como testar
1. Publique a pasta em um repositório GitHub.
2. Em **Settings → Pages**, habilite publicação pela branch principal e pasta raiz.
3. Abra o endereço HTTPS gerado no Chrome (Android) ou Safari (iPhone).
4. Adicione à tela inicial pelo menu de compartilhamento/navegador.
5. Autorize a localização e teste em área aberta.

Também pode ser servido localmente por um servidor HTTPS. Abrir `index.html` diretamente como arquivo não habilita GPS de forma confiável.

## O que esta base já faz
- GPS de alta precisão via Geolocation API.
- Cronômetro, distância aproximada, ritmo médio e velocidade média.
- Filtro simples de pontos GPS com baixa precisão e saltos improváveis.
- Registro local em IndexedDB.
- Histórico de atividades.
- Exportação de atividade em JSON e pontos GPS em CSV.
- Cache dos arquivos principais para abrir a interface offline.

## Limitações conhecidas
- **Não garante rastreamento com tela bloqueada ou aplicativo em segundo plano.** Navegadores móveis podem suspender a página. Manter a tela ativa durante a corrida é a forma mais segura de testar esta versão.
- A distância é calculada entre pontos GPS aceitos; deve ser validada contra percurso medido.
- Ainda não há integração com relógio, frequência cardíaca ou SpO₂. Isso depende da marca/modelo e das APIs disponíveis.
- Web Bluetooth não é suportado pelo Safari do iPhone; integração BLE pode exigir uma camada nativa ou sincronização/importação do fabricante.
- A sincronização é manual por exportação de arquivos, conforme decisão do projeto.
- O primeiro carregamento precisa de internet para instalar os arquivos; depois a interface fica em cache.

## Próximas etapas
1. Testar modelo/versão Android do Samsung e navegador.
2. Testar GPS em percurso conhecido e ajustar filtros.
3. Confirmar modelo do relógio e caminho de acesso aos dados biométricos.
4. Melhorar exportação de relatório legível (PDF/HTML).
5. Avaliar empacotamento nativo se o rastreamento em segundo plano for indispensável.

## Privacidade
Os registros ficam no armazenamento local do navegador. Limpar os dados do site ou desinstalar/remover os dados do navegador pode apagar o histórico. Exporte backups regularmente.


## Versão 3 — filtro de deriva GPS
- Mantém todos os pontos GPS brutos no CSV para inspeção.
- Só inicia o cálculo de distância quando a precisão reportada é de 15 m ou melhor.
- Usa uma âncora de posição e exige deslocamento acumulado de pelo menos 8 m antes de somar distância, reduzindo falsos metros quando o aparelho está parado.
- Rejeita segmentos com velocidade calculada acima de 7 m/s e reancora após lacunas longas.
- Este filtro é conservador e pode atrasar a contabilização em arrancadas, curvas ou movimentos curtos; precisa ser validado em caminhada/corrida medida.

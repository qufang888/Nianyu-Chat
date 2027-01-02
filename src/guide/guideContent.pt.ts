// Guide content: pt. Translated from guideContent.zh.ts (authoritative mirror: 使用说明.md).
//
// Portuguese guide data (46 sections), mirroring guideContent.zh.ts section-by-section:
// same section ids, same block-type sequence, same list item counts and sub structure.
// Inline markup supports **bold** and `inline code` only.
import type { GuideContent } from './guideTypes';

export const guideContent: GuideContent = {
  metaTitle: 'Guia de uso do Nianyu',
  searchPlaceholder: 'Pesquisar no guia…',
  closeLabel: 'Fechar',
  sections: [
    {
      id: 'guide-start',
      title: 'Início rápido',
      kw: ['início', 'arranque', 'instalação', 'tela de abertura', 'instância única', 'primeira vez', 'start', 'install'],
      body: [
        { type: 'p', text: 'O Nianyu é um cliente de chat local com IA e personagens digitais; todos os dados ficam guardados no seu computador.' },
        {
          type: 'ul',
          items: [
            'Na primeira inicialização é reproduzida uma animação de abertura (apenas na primeira; depois não se repete); por padrão o programa roda em instância única e, ao clicar de novo no ícone, a janela existente recebe o foco.',
            'O primeiro uso traz um assistente de configuração: basta adicionar ao menos um modelo para começar a conversar.',
            'Quando a configuração inicial termina e **ainda não existe nenhum cartão de personagem**, aparece também uma **introdução interativa para iniciantes que pode ser ignorada** (veja «Introdução para iniciantes (pode ser ignorada)» abaixo). Usuários antigos que já têm cartões não a verão após atualizar.',
            'Na interface principal, à esquerda ficam a navegação de funções e a lista de conversas; à direita, a área de chat.',
          ],
        },
      ],
    },
    {
      id: 'guide-tutorial',
      title: 'Introdução para iniciantes (pode ser ignorada)',
      kw: ['introdução', 'guia interativo', 'tutorial', 'onboarding', 'primeiros passos', 'ignorar', 'executar novamente', 'foco', 'criar cartão de personagem', 'primeiro chat'],
      body: [
        { type: 'p', text: 'Ao terminar a configuração inicial, se **você ainda não tem nem um cartão de personagem**, o Nianyu mostra também uma **introdução interativa para iniciantes** que ilumina os elementos reais da interface com uma máscara de foco e acompanha você nos dois primeiros passos.' },
        {
          type: 'ul',
          items: [
            '**Passo 1 · Criar o primeiro cartão de personagem**: clique no «＋» destacado para criar um cartão de personagem (preencha a ficha à mão ou importe um cartão PNG pronto). Só se passa ao passo seguinte quando **o cartão realmente existir**.',
            '**Passo 2 · Iniciar o primeiro chat**: clique no botão «Conversar» do cartão de personagem para entrar na conversa e envie a sua primeira mensagem. A introdução termina sozinha depois de **enviar de fato a primeira mensagem**.',
            '**Progressão pelo cumprimento real**: não basta «clicar em avançar»; só se avança ao completar de verdade a ação correspondente. Se saltar para outra página no meio do caminho, a máscara se recolhe sozinha e continua quando você voltar. Embaixo há botões «Anterior / Próximo» para trocar de passo manualmente a qualquer momento.',
            '**Pode ser ignorada a qualquer momento**: tanto «Ignorar introdução» quanto «Fechar introdução» (no canto superior direito) marcam «já vista» e ela não reaparece durante esta sessão.',
            '**Exclusão mútua com o assistente de configuração inicial**: ela só aparece quando três condições se cumprem ao mesmo tempo — «configuração inicial concluída **e** o assistente inicial não está sendo exibido **e** ainda não existe nenhum cartão de personagem»; por isso **não incomoda os usuários antigos após a atualização** (se já tem cartões, não é acionada).',
            '**Executar novamente**: página de Configurações → bloco «Sobre» → clique em «Executar a introdução novamente». Esse botão só limpa a marca «já vista» e **vai direto para a conversa com a assistente de ensino integrada «Xiaonian»** (o núcleo da introdução é ensinar o usuário a interagir com a Xiaonian; se o cartão dela não existir, é silenciosamente ignorada). Se ainda não houver nenhum cartão de personagem, a introdução voltará a aparecer na próxima inicialização.',
          ],
        },
        { type: 'p', text: 'Diferença para o botão «Executar o assistente de configuração inicial novamente»: este repete de ponta a ponta o assistente completo de três passos (modelos / personagem / tema); aquele afeta apenas esta introdução leve de dois passos.' },
      ],
    },
    {
      id: 'guide-model',
      title: 'Gerenciamento de Modelos (página secundária)',
      kw: ['modelo', 'api', 'baseurl', 'key', 'configuração', 'model', 'modelo padrão', 'parâmetros globais', 'temperatura', 'topp', 'topk', 'sonda', 'detecção', 'capacidades', 'seguir global', 'pesquisa', 'limite de velocidade', 'qps', 'troca de modelo do chat'],
      body: [
        { type: 'p', text: '«Configurações → Gerenciamento de Modelos» é uma página secundária independente que centraliza toda a configuração de modelos:' },
        {
          type: 'ul',
          items: [
            'Adicionar / editar modelos: Base URL, API Key, nome do modelo, comprimento de contexto, etiqueta de grupo, limite QPS etc. **Nem o nome do modelo nem a Base URL vêm preenchidos**; abaixo do campo há um texto cinza com o formato (por exemplo, a Base URL vai até o número da versão e o software concatena o caminho da API; o nome do modelo pode ser digitado à mão ou escolhido com «Atualizar lista de modelos»).',
            'Provedores: OpenAI / DeepSeek / Anthropic / **compatível com Anthropic** / **Gemini (API nativa)** / modelos locais / compatível com OpenAI. O modo compatível com Anthropic aceita endereço de gateway de terceiros (protocolo /v1/messages); o Gemini usa a API nativa generateContent (streaming nativo). O antigo provedor «Personalizado» foi removido e as configurações antigas migram automaticamente para «compatível com OpenAI».',
            'Parâmetros globais do modelo (valores padrão): saída em streaming, temperatura (1.00), Top-P (0.95), Top-K (50); cada modelo pode sobrescrevê-los no seu editor; a caixa «Seguir configuração global» vem marcada e desmarca-se sozinha ao ajustar.',
            'Detecção de capacidades: testes reais por sonda de suporte a visão / ferramentas / JSON / NSFW / streaming e janela de contexto, exibidos como emblemas. O **escopo do teste** (abaixo do botão de detecção) decide o que é realmente testado e não interfere nas «marcações de capacidade» acima; durante a detecção o escopo fica congelado.',
            'O limite QPS também vale para «Detectar capacidades / Testar conexão / Detectar tudo de uma vez»: roda com o QPS preenchido naquele momento na interface e **rascunhos não salvos valem imediatamente** (esperas acima de 1 segundo são anotadas no resultado).',
            'A caixa de pesquisa de modelos faz busca difusa por **nome da configuração de API ou nome do modelo** (várias palavras, sem diferenciar maiúsculas); ao clicar num resultado a página rola até o cartão do modelo e o destaca com um piscar.',
            '**Modelo de visão**: escolhido entre os modelos já adicionados no «Gerenciamento de Modelos» (com busca difusa e lista rolável). Definido, todas as imagens enviadas no chat são entregues a esse modelo para reconhecimento e resposta (a chamada também respeita o limite QPS e a resposta passa pelo fluxo normal de mensagens); sem definição, cada imagem é processada pelo modelo do personagem conforme sua capacidade «suporta entrada de imagem». O cartão designado como modelo de visão leva o emblema «Visão».',
            '«↺ Restaurar valores globais» apaga de uma vez os parâmetros independentes do modelo. Funciona com os seis provedores: DeepSeek / OpenAI / Anthropic / local / personalizado / compatível com OpenAI.',
          ],
        },
      ],
    },
    {
      id: 'guide-model-presets',
      title: 'Predefinições de parâmetros (aplicar com um clique)',
      kw: ['preset', 'predefinições', 'preset do modelo', 'um clique', 'temperatura', 'topp', 'topk', 'temperature', 'preset', 'imersão', 'gentil', 'criativo', 'rigoroso'],
      body: [
        { type: 'p', text: 'Dentro da janela «**Editar**» de cada modelo, logo acima da seção recolhível «**▸ Ajustes avançados**», há uma fileira de botões de **predefinições** que aplicam com um clique temperatura / Top-P / Top-K num conjunto já afinado:' },
        {
          type: 'ul',
          items: [
            '**Imersão**: temperatura 0.90 / Top-P 0.95 / Top-K 50 (interpretação imersiva de tramas)',
            '**Gentil**: temperatura 0.75 / Top-P 0.90 / Top-K 40 (conversa de companhia suave)',
            '**Criativo**: temperatura 1.00 / Top-P 0.95 / Top-K 60 (criação divergente, ideias malucas)',
            '**Rigoroso**: temperatura 0.50 / Top-P 0.85 / Top-K 30 (perguntas técnicas, respostas factuais)',
          ],
        },
        {
          type: 'ul',
          items: [
            '**Regra personalizada**: ao clicar num preset ele é aplicado na hora (os três valores são gravados como valores independentes do modelo e «Seguir configuração global» é desmarcada); se depois você **alterar à mão** qualquer um dos três (incluindo os controles deslizantes dos ajustes avançados, «None» para limpar, «Restaurar valores globais» e «Restaurar padrão»), o estado do preset volta automaticamente a «**Personalizado**» e mostra um resumo dos parâmetros atuais.',
            '**Voltar a trocar**: no estado personalizado os botões de preset continuam clicáveis; clique no que quiser para voltar a trocar com um clique.',
            '**Atalho pela busca**: digite «preset / predefinições» na busca de Configurações para localizar a descrição da entrada de presets da página de gerenciamento de modelos.',
            'Os presets afetam apenas «temperatura / Top-P / Top-K»; não tocam streaming, penalidades de frequência / presença nem requisições personalizadas.',
          ],
        },
      ],
    },
    {
      id: 'guide-error-diagnosis',
      title: 'Diagnóstico de erros e guia de solução',
      kw: ['erro', 'falha', 'diagnóstico', 'solução de problemas', '400', '401', '403', '429', '500', '503', 'rede', 'detail', 'código de status', 'error', 'diagnosis'],
      body: [
        { type: 'p', text: 'Quando um modelo dá erro, o Nianyu faz um diagnóstico estruturado combinando o **detail** devolvido pelo provedor com o código de status HTTP e tenta responder a quatro perguntas: o que aconteceu, por que aconteceu, o que você deve fazer e quando pode se recuperar.' },
        {
          type: 'ul',
          items: [
            '**O detail vale mais que o código de status**: por exemplo, se um 403 também devolve «saldo insuficiente», é classificado como problema de cota, e não de permissões.',
            'Ao expandir a bolha de erro, as respostas às quatro perguntas aparecem direto; em Configurações → Log de erros também é possível ver estatísticas por tipo de diagnóstico e o guia completo.',
          ],
        },
        { type: 'diagnosis' },
      ],
    },
    {
      id: 'guide-roles',
      title: 'Gestão de personagens',
      kw: ['personagem', 'papel', 'humano digital', 'avatar', 'contatos'],
      body: [
        { type: 'p', text: 'Crie e gerencie seus personagens digitais em «Contatos».' },
        {
          type: 'ul',
          items: [
            'Cada personagem pode ter modelo próprio, avatar, ficha de personalidade e voz TTS.',
            'Inicie conversas individuais a partir dos Contatos; personagens também podem entrar em chats em grupo.',
          ],
        },
      ],
    },
    {
      id: 'guide-tutor',
      title: 'Xiaonian (assistente de ensino integrada)',
      kw: ['Xiaonian', 'integrado', 'ensino', 'assistente', 'cartão de personagem integrado', 'não pode ser excluído', 'tutor'],
      body: [
        { type: 'p', text: 'Na primeira inicialização são injetados automaticamente três **cartões de personagem integrados**; «**Xiaonian**» é a **assistente de ensino** integrada:' },
        {
          type: 'ul',
          items: [
            '**Pronta para usar**: não é preciso importar cartões nem configurar personalidade; basta clicar em «Conversar» nos Contatos. A base de conhecimento de ensino integrada da Xiaonian se atualiza automaticamente a cada nova versão (os textos oficiais são sobrescritos; seus dados de conversa e o estado em tempo de execução são preservados).',
            '**Não pode ser excluída**: os cartões integrados são protegidos — o botão de excluir aparece desabilitado nos Contatos e o backend também recusa o pedido; operações de reinício como «Apagar todos os dados» também não ressuscitam cartões integrados já excluídos.',
            "**Configurações bloqueadas, livro de mundo vinculado**: as configurações do cartão de Xiaonian não podem ser editadas (o botão Editar fica desabilitado e o backend rejeita salvamentos). Ela fica permanentemente vinculada ao livro de mundo \"Guia de Uso do Nianyu\" — o vínculo não pode ser alterado e o livro integrado não pode ser editado nem excluído; ele é atualizado automaticamente com o app.",
            '**Limites funcionais (desativado)**: na conversa com a Xiaonian não estão disponíveis: mensagens proativas, eventos aleatórios, imagens de cena, julgamento do valor do vínculo / relação, busca na internet, geração de imagem / vídeo, linha de história (interruptores / nós / bifurcações), injeção de memória longa e destilação automática, resumo de memória por IA; as entradas de ferramenta correspondentes se ocultam sozinhas na interface e o backend também serve de cinto de segurança.',
            '**Capacidades mantidas**: o **chat normal** como qualquer personagem, contexto básico (livro do mundo / regras), memória rápida, leitura em voz alta (TTS), sistema de humor, publicação manual de Momentos etc. funcionam normalmente.',
            'Os outros dois cartões integrados (personagens de exemplo masculino / feminino) se comportam como personagens comuns e também não podem ser excluídos.',
          ],
        },
      ],
    },
    {
      id: 'guide-chat',
      title: 'Chats individuais e em grupo',
      kw: ['chat', 'grupo', 'menção', 'falar', 'chat', 'group', 'imagem', 'internet', 'busca', 'citação', 'rolar para baixo', 'troca de modelo', 'seguir personagem', 'modelo do chat', 'retrocesso'],
      body: [
        { type: 'p', text: 'O chat individual é conversar com um personagem digital; no chat em grupo entram vários personagens, e quem fala é decidido pelo modelo diretor, pelo revezamento ou por uma menção com @.' },
        {
          type: 'ul',
          items: [
            'Permite enviar várias imagens juntas (bolha de galeria), imagem para imagem / vídeo, busca na internet (a bolha de resultados e as citações [n] continuam clicáveis após reiniciar).',
            '**A imagem aparece dentro da bolha** (v3.0.1-beta.4): também é exibida corretamente quando **você envia só imagens sem texto** e não fica presa na animação de «respondendo».',
            '**O modelo consegue ver a imagem?** (v3.0.1-beta.4): a imagem é enviada ao modelo como multimodal `image_url`, mas o modelo precisa **suportar entrada visual**. Se não houver **modelo de visão** configurado e o modelo atual não aceitar imagens, o software avisa claramente «o modelo atual não vê imagens» e faz o modelo perguntar ao usuário pelo conteúdo da imagem **sem adivinhar nem inventar**. Para o modelo ler as imagens de verdade, designe um modelo de visão no «Gerenciamento de Modelos».',
            '**Adicionar imagens arrastando**: arraste arquivos de imagem do explorador até a área da caixa de entrada e solte para adicioná-los à lista de pendentes (equivalente ao botão 📷; vale na janela principal e na mini). Tipos de arquivo não suportados são avisados e ignorados. Soltar em outra área vazia da janela aciona a «Importação rápida».',
            '**Etiqueta do modelo**: à direita do nome do personagem na barra de título aparece o modelo vigente; **clicando, alterna-se entre «nome da configuração de API / nome real do modelo»** (preferência global). Após trocar o modelo do chat, a etiqueta se atualiza na hora. A etiqueta sobre a bolha foi removida; a informação do modelo aparece unificada na barra de título.',
            '**Troca de modelo do chat (apenas chat individual)**: no menu «Outras ações» é possível marcar «Seguir o modelo do personagem (ou o padrão)» — marcado, este chat usa o modelo vinculado na edição do personagem (ou o padrão, se não houver) e não pode ser trocado; desmarcado, você pode escolher outro modelo **apenas para este chat** (os demais chats do personagem não mudam). A lista do seletor é rolável, aceita busca difusa por nome de configuração de API / nome de modelo, e clicar num resultado salta e destaca com um piscar.',
            'Em conversas longas aparece automaticamente o botão «⬇ Rolar para baixo»; há suporte a recuar / retroceder / reenviar mensagens e memória rápida. **Durante a resposta do modelo você pode rolar para cima à vontade** — só acompanha o conteúdo novo se a vista já estava no fundo; ao subir, o acompanhamento para (retorna ao descer até o fim ou clicar em «⬇ Rolar para baixo»).',
            '**Retroceder** apaga todas as mensagens posteriores àquela mensagem, **toda a memória posterior àquele ponto** (manual / automática, editada à mão ou escrita pela IA) e **os Momentos do personagem posteriores àquele ponto** (com ou sem curtida / favorito). «Editar e reenviar» segue a mesma lógica.',
            '**Limpeza em cascata dos nós de história (corrigido na v2.3.90)**: retroceder continua apagando os nós de história (**incluído o próprio nó da mensagem retrocedida**); **esvaziar as mensagens da conversa atual** agora também apaga todos os nós de história daquele chat, do mesmo jeito que apagar a conversa inteira — antes só apagava mensagens e os nós ficavam «órfãos» (a mensagem marcada não existe mais, não abre pela barra lateral e o retrocesso jamais os recupera). **Os nós órfãos existentes são recolhidos de uma só vez na próxima inicialização** (a quantidade recuperada é impressa no console; nós sem mensagem associada são sempre preservados, idempotente e sem gravações duplicadas). Também foi corrigido **o nó de preenchimento apagado por engano**: o carimbo de data/hora do nó é o do **momento da marcação**, não o da mensagem, então marcar mensagens antigas tempos depois não é mais apagado pela limpeza por tempo — os nós já associados são limpos apenas por correspondência exata com a mensagem.',
            'Sistema de streaming de três níveis: interruptor global nas Configurações, interruptor independente no editor de modelos e botão 🌊 no chat que mostra o valor vigente naquela conversa.',
            'Falso streaming (opcional): com «Falso streaming» ativado nas Configurações, o corpo deixa de aparecer palavra por palavra em tempo real (a cadeia de pensamento continua em tempo real) e, quando a resposta inteira está pronta, vai sendo revelada em intervalos fixos; o intervalo é ajustável entre 0,05 e 1 segundo por caractere, padrão 0,2. É pura apresentação de front-end, não muda o modo real da requisição e vale ao mesmo tempo na janela principal e na mini.',
          ],
        },
        { type: 'h', text: 'Ações com clique direito na bolha de mensagem' },
        {
          type: 'ul',
          items: [
            '**Iniciar uma nova conversa a partir daqui**: clique com o botão direito em qualquer bolha → «Iniciar nova conversa a partir daqui»: é criada uma conversa nova a partir daquela mensagem (a original não é tocada); por padrão copia a memória até aquela mensagem e ativa o isolamento de memória; uma mensagem em geração não pode ser ponto de bifurcação.',
            '**Selecionar texto e copiar**: botão direito na bolha → «Selecionar texto e copiar»: abre-se uma caixa de texto; depois de arrastar a seleção, clique em «Copiar seleção»; se nada for selecionado, copia tudo.',
            '**Reenviar / reenvio**: se, após enviar, demorar muito para vir a resposta da IA, ou se você interromper a IA (que ainda não terminou de escrever), aparece sob a bolha o botão «Reenviar / reenvio»; clique para reenviar aquela mensagem (com debounce do estado «gerando», sem acionamentos falsos).',
          ],
        },
      ],
    },
    {
      id: 'guide-worldbook',
      title: 'Livro do mundo',
      kw: ['livro do mundo', 'worldbook', 'ambientação', 'cenário', 'lorebook'],
      body: [
        { type: 'p', text: '«Biblioteca → Livro do mundo» gerencia a ambientação do mundo, injetada na conversa por palavras-chave ou de forma permanente.' },
        {
          type: 'ul',
          items: [
            'Pode ser aplicado a um chat específico (a configuração do chat prevalece: chat > personagem > padrão global).',
            'Aceita reordenar arrastando (apenas ordem de exibição) e importar lorebooks de SillyTavern / NAI.',
          ],
        },
      ],
    },
    {
      id: 'guide-quickimport',
      title: 'Importação rápida',
      kw: ['arrastar', 'soltar', 'importação rápida', 'importar', 'importar cartão de personagem', 'importar plugin', 'importar regras', 'importar livro do mundo'],
      body: [
        { type: 'p', text: 'Arraste arquivos do explorador para uma área vazia da janela e solte: o tipo é reconhecido e importado automaticamente, sem procurar pastas degrau por degrau no seletor de arquivos.' },
        {
          type: 'ul',
          items: [
            'Aceita: cartões de personagem PNG de SillyTavern (cria o cartão direto usando a imagem como avatar), JSON de cartão de personagem, livros do mundo / regras / manifestos de plugins (reconhecimento automático, compatível com os formatos SillyTavern / NovelAI / OpenAI ai-plugin).',
            'Diferenciação por zonas: soltar sobre a **caixa de entrada do chat** = adicionar imagens pendentes de envio (não importa); soltar em **qualquer outra área da janela** = importação rápida. Por vez, no máximo 20 arquivos são processados, importados um a um de forma independente, sem se atrapalharem.',
            'O resultado é notificado com bolhas: em caso de sucesso, tipo e quantidade; em caso de falha, o motivo de cada arquivo (por exemplo «não é um PNG de cartão de personagem», «tipo de arquivo não suportado», «falha ao ler o arquivo»).',
          ],
        },
      ],
    },
    {
      id: 'guide-memory',
      title: 'Sistema de memória',
      kw: ['memória', 'memory', 'extração', 'isolamento', 'esquecimento'],
      body: [
        { type: 'p', text: 'A IA pode extrair automaticamente memórias de longo prazo das conversas, e você também pode adicioná-las manualmente.' },
        {
          type: 'ul',
          items: [
            'Isolamento de memória (ativado por padrão): as memórias do mesmo personagem em chats diferentes são independentes entre si.',
            'Pesquisa rápida de memórias (v2.3.89): a caixa de pesquisa no topo do painel busca por conteúdo / chat / origem / data, permite navegar para a anterior / próxima com destaque de localização e abrir para edição direta.',
            '**Destaque de pesquisa «o que você vê é o que você busca» (v2.3.90)**: o escopo da pesquisa já inclui origem / nome do chat / data, e agora os acertos também destacam **o emblema de origem, o emblema do nome do chat e a etiqueta de data** (antes só o corpo do texto era destacado), com a mesma apresentação visual do corpo — todo campo pesquisável mostra visivelmente o acerto.',
            'A escolha feita em um evento aleatório é gravada na memória junto com o evento; retractar ou excluir a mensagem associada limpa a memória em cascata.',
            'Posse da memória: cada memória fica vinculada a um **personagem** e traz a marcação de «em qual chat foi criada» — extração automática / resumo manual / eventos aleatórios gravam memórias «deste chat» (respeitando o isolamento), enquanto memória rápida por longa pressão na mensagem, memória de imagem e adição manual no painel gravam **memórias compartilhadas no nível do personagem** (legíveis por todos os chats desse personagem com memória longa ativada).',
            '**A reversão limpa em cascata**: ao retroceder até uma mensagem, todas as memórias do personagem naquele chat posteriores àquele ponto (manuais/automáticas, editadas por você ou escritas à mão) e as publicações em Momentos (com ou sem curtida / favorito) são excluídas; a quantidade removida aparece na notificação.',
          ],
        },
      ],
    },
    {
      id: 'guide-asr',
      title: 'Entrada por voz (ASR)',
      kw: ['voz', 'gravação', 'reconhecimento', 'asr', 'entrada', 'wav'],
      body: [
        { type: 'p', text: 'Clique no botão de voz na caixa de entrada para começar a gravar; ao soltar, o áudio é transcrito em texto. Por padrão usa o reconhecimento offline incluído no instalador (tinyasr · chinês): sem chave API nem conexão — as gravações são transcritas localmente e nunca enviadas.' },
        {
          type: 'ul',
          items: [
            '“Configurações → Gerência de modelos → Motor de reconhecimento de voz” alterna a qualquer momento entre o modelo offline incluído e uma API de ASR personalizada; escolher “Usar como ativa” em uma configuração de API muda automaticamente. Quem já tinha uma API de ASR configurada mantém o motor de API após atualizar.',
            'O modelo incluído produz chinês simplificado / tradicional (“Idioma do modelo incluído”); o motor de API personalizado envia wav (16 kHz mono) por padrão, o mais compatível.',
            'O modelo incluído é pré-carregado ao iniciar a gravação; a transcrição normalmente termina em ~1 segundo após soltar. O modelo vem com o instalador (Apache-2.0, atribuição no README).',
          ],
        },
      ],
    },
    {
      id: 'guide-tts',
      title: 'Narração em voz alta (TTS)',
      kw: ['voz', 'narração', 'leitura', 'tts', 'timbre', 'personagem', 'pausar', 'retomar', 'reproduzir', 'interruptor global'],
      body: [
        { type: 'p', text: 'Depois de preencher uma API dedicada de TTS nas configurações de voz, você pode ouvir as mensagens: clique com o botão direito em qualquer bolha com texto e selecione «Ler em voz alta», ou ative «Narração automática global» para reproduzir automaticamente as respostas da IA.' },
        {
          type: 'ul',
          items: [
            '**Interruptor global**: o 🔊/🔇 na barra de título do chat liga/desliga o TTS global com um clique (na minijanela fica no menu da gaveta); ao desligar, as bolhas deixam de mostrar o botão de narração e a reprodução automática para.',
            '**Reproduzir / pausar / retomar**: durante a narração o botão de reprodução vira ⏸; clique para pausar e clique novamente (▶) para continuar de onde parou, sem ressintetizar. Ao lado, ⟳ reproduz novamente — reaproveitando o áudio já sintetizado, sem gerar de novo.',
            '**Regenerar a voz**: clique com o botão direito na mensagem → «Regenerar voz» para ignorar o cache e sintetizar de novo (reprodução / repetição normais sempre usam o cache e não consomem cota).',
            'Reconhecimento automático de múltiplos protocolos (roteado pelo Base URL): OpenAI nativo / gateways compatíveis com OpenAI, MiniMax, Doubao Voice 1.0, Doubao Voice 2.0 e BytePlus, Google Gemini, ElevenLabs, Fish Audio, Azure Speech, AWS Polly, Tencent Cloud, Baidu, Alibaba Tongyi qwen-tts e Cartesia.',
            'A lista «Provedores de TTS compatíveis» na página de Configurações relaciona todos os protocolos suportados e indica se cada um oferece nativamente velocidade / tom e endpoint de lista de timbres, além de distinguir entre site doméstico e internacional; novos provedores serão adicionados automaticamente a essa lista.',
            'Site doméstico / internacional: MiniMax (api.minimaxi.* ↔ api.minimax.io), Doubao/BytePlus da ByteDance, Azure (global ↔ China 21Vianet), Tencent Cloud (doméstico ↔ tts.intl), Alibaba Bailian (doméstico ↔ Singapura ↔ EUA) e AWS Polly (global ↔ China) já são todos compatíveis, roteando automaticamente pelo domínio do Base URL; em geral é preciso informar uma API Key para cada site separadamente.',
            'A lista de timbres é obtida automaticamente da API do fabricante; fabricantes sem endpoint de lista exigem preenchimento manual — o programa não embute nenhuma lista de timbres/modelos e avisa claramente para completar o campo quando a síntese é feita em branco.',
            'Velocidade / tom: enviados pelos parâmetros nativos do protocolo de cada fabricante (sem alteração de velocidade no front-end nem modificação do timbre). Velocidade de 0,5 a 2,0×, tom de -12 a +12 (aproximadamente semitons). A efetividade depende do suporte nativo do protocolo — MiniMax, Doubao, Azure e Baidu suportam tom; OpenAI, Tencent Cloud, Alibaba, ElevenLabs, Fish Audio e Cartesia suportam apenas velocidade; Gemini e AWS Polly não suportam nenhum dos dois. É possível sobrescrever por personagem; deixar em branco herda o valor global.',
            'Velocidade / tom fazem parte da chave de cache da narração: ao ajustá-los, o áudio é ressintetizado, sem reaproveitar o cache antigo por engano.',
            'ByteDance / AWS Polly / Tencent Cloud / Baidu exigem credenciais duplas `ID:Secret` no campo de API Key (por exemplo, na ByteDance: AppID:AccessToken).',
            'Escopo da narração: diálogo / narração / pensamentos do personagem («…» marca pensamento), por padrão apenas diálogo; o áudio sintetizado é armazenado em cache e reaproveitado, então ouvir novamente não consome tokens (pode ser desativado nas Configurações).',
            '«Configurar timbre por personagem»: permite definir Base URL / Key / modelo / timbre / velocidade / tom separadamente para cada personagem; campos em branco herdam a configuração global.',
          ],
        },
      ],
    },
    {
      id: 'guide-minichat',
      title: 'Janela de chat rápida (mini)',
      kw: ['minijanel', 'mini', 'rápida', 'miniwindow', 'gaveta', 'troca de modelo', 'modelo do chat'],
      body: [
        { type: 'p', text: 'A minijanela é uma janela de chat compacta e independente, aberta pela bandeja ou por atalho; fechá-la apenas a oculta, sem encerrar o programa.' },
        {
          type: 'ul',
          items: [
            'Os recursos são os mesmos da janela principal: múltiplas imagens, voz, TTS, pesquisa na internet, interruptor de streaming etc.',
            'A minijanela e a interface principal compartilham as mesmas configurações e dados, sincronizados em tempo real.',
            '**Troca de modelo**: o «menu da gaveta» da minijanela oferece o mesmo recurso da janela principal (apenas para chat individual) — marque «Seguir o modelo do personagem (ou o padrão)» ou desmarque para trocar o modelo apenas deste chat; as duas janelas usam a mesma implementação e o estado é sincronizado em tempo real (trocar em qualquer uma atualiza a outra na hora).',
            '**Interruptor global de TTS**: o menu da gaveta também traz 🔈/🔇 para ligar/desligar a narração global com um clique, sincronizado com a janela principal.',
          ],
        },
      ],
    },
    {
      id: 'guide-image',
      title: 'Geração de imagens e imagens de cena',
      kw: ['gerar imagem', 'desenhar', 'imagem', 'image', 'texto para imagem', 'imagem de cena', 'aviso de estado', 'gerando imagem', 'falha ao gerar imagem', 'imagem gerada', 'imagem dos momentos', 'vídeo dos momentos', 'iniciar geração'],
      body: [
        { type: 'p', text: 'Ao preencher uma API independente de geração de imagens nas Configurações de «Geração de imagens», você pode invocar a geração de imagens a partir de texto durante a conversa.' },
        {
          type: 'ul',
          items: [
            'A geração de imagens é totalmente independente da configuração de modelos, com Base URL e API Key próprios.',
            'O avatar do personagem pode servir como imagem de referência; há suporte a imagens de cena assíncronas.',
          ],
        },
        { type: 'p', text: '**Avisos de estado da geração assíncrona de imagens de cena (três estados, válidos na interface principal e na minijanela)**:' },
        {
          type: 'ul',
          items: [
            '**Gerando imagem**: enquanto você estiver olhando essa conversa, aparece uma barra de estado leve «Gerando imagem…», com ponto luminoso pulsante e segundos decorridos; desaparece automaticamente ao concluir ou falhar. **A partir da v2.3.88**: se você **não estiver** nessa conversa no momento, também recebe um cartão proativo «Início da geração» para saber imediatamente que ela começou (quando está olhando a conversa, só aparece a barra de estado, sem cartão extra — nunca dois avisos na mesma tela).',
            '**Imagem gerada**: enquanto você estiver olhando essa conversa, aparece uma notificação leve dentro dela; quando o programa está em segundo plano (ambas as janelas ocultas/minimizadas) ou você está vendo outra conversa, aparece um cartão de aviso no canto superior direito com o rótulo «Imagem gerada».',
            '**Falha ao gerar imagem**: **avisa exatamente uma vez**, escolhendo automaticamente o modo conforme o que você está fazendo — se está olhando essa conversa, aparece uma notificação leve vermelha com o motivo; se está vendo outro chat ou o programa está em segundo plano, aparece o cartão «Falha ao gerar imagem». Exceto pelo «Modo silencioso» da bandeja, não há silêncio total.',
            'O aviso só aparece quando a geração **realmente começa**: se for decidido que não deve gerar imagem, se houver limitação por intervalo mínimo, se a opção estiver desativada para aquela conversa, se a API não estiver configurada ou se você recusar a confirmação antes de gerar, nada é exibido.',
            '**Trocar de chat não deixa resíduos**: se você estiver aguardando uma imagem no chat A e mudar para o B, o B não mostra «Gerando imagem» — a barra de estado pertence apenas à conversa que realmente está gerando.',
            '**Fallback de tempo limite de 120 segundos**: se a API de geração não responder, a barra de estado desaparece automaticamente após no máximo 120 segundos, sem travar para sempre.',
            '**Resfriamento de 60 segundos após falha**: depois de uma falha, a mesma conversa não tenta novamente nem repete o aviso de erro por 60 segundos, evitando incômodos repetidos e sobrecarga da API quando o serviço falha.',
            'Cada resultado gera apenas um aviso: a notificação leve na conversa e o cartão em segundo plano nunca se acumulam (tanto para sucesso quanto para falha).',
            '**Sucesso e falha têm a mesma intensidade de aviso**: os três níveis (início / sucesso / falha) seguem as mesmas regras — se as janelas estiverem ocultas, aparece um **cartão de aviso**; se a janela estiver visível e você estiver olhando essa conversa, aparece uma **notificação leve dentro da conversa** (no nível de início, a barra de estado); se a janela estiver visível, mas você estiver vendo **outra** conversa, aparece um **cartão de aviso**. Exceto pelo «Modo silencioso» da bandeja, nunca há silêncio total.',
          ],
        },
        { type: 'p', text: '**Avisos de estado da geração automática de imagens / vídeos para os Momentos (novidade da v2.3.88)**:' },
        {
          type: 'ul',
          items: [
            'Nas versões anteriores, as imagens / vídeos gerados automaticamente quando a IA publicava nos Momentos eram **completamente silenciosos** — sem feedback durante a geração, sem aviso de sucesso e com falhas engolidas internamente: você só via uma publicação sem mídia. A partir da v2.3.88, ambos passam a ter **avisos nos três estados** (gerando / gerado / falha).',
            '**Exatamente um aviso por estado**, com as mesmas regras da geração assíncrona de imagens de cena: se você estiver na **página de Momentos**, aparece uma notificação leve interna; se estiver em outra página ou com o programa em segundo plano, aparece um cartão de aviso (com rótulos como «Gerando imagem para Momentos / Gerada / Falha», sem se acumular com a notificação leve).',
            '**O aviso só aparece quando a geração realmente começa**: se a publicação não precisar de mídia, se você recusar a opção «Perguntar antes de gerar automaticamente», se a API não estiver configurada ou se o interruptor correspondente estiver desligado, nenhum aviso é exibido.',
            '**Falha sempre é informada**: se a geração da imagem falhar, a publicação nos Momentos continua sendo rebaixada para texto somente (comportamento anterior inalterado, sem bloquear a publicação), mas você recebe adicionalmente um aviso «Falha na imagem: motivo». O mesmo vale para vídeos.',
            'Os motivos de falha se dividem em dois tipos: se a API lançar uma exceção, a mensagem de erro é exibida (truncada automaticamente se for longa); se a API responder normalmente, mas sem mídia utilizável, é exibido «A API não retornou uma imagem / vídeo utilizável».',
            'O comportamento do modo silencioso permanece inalterado: cartões de aviso em segundo plano continuam sem aparecer; as notificações leves dentro da página de Momentos são feedback de interface e não são afetadas.',
          ],
        },
      ],
    },
    {
      id: 'guide-video',
      title: 'Geração de vídeo',
      kw: ['vídeo', 'gerar vídeo', 'video', 'progresso', 'bolha'],
      body: [
        { type: 'p', text: 'Ao acionar a geração de vídeo, aparece no canto inferior direito uma bolha de progresso flutuante e arrastável.' },
        {
          type: 'ul',
          items: [
            'O back-end reconhece automaticamente APIs «baseadas em tarefas» (consultas a cada 3 segundos) e APIs de «retorno imediato»; ao concluir, a bolha se recolhe sozinha.',
            '(v3.0.27) Antes de gerar, é possível definir nome, proporção da imagem (largura x altura, cada dimensão entre 64 e 4096, padrão 1280x720) e duração (5 / 10 / 15 segundos). O nome afeta apenas o arquivo local, não o título da mensagem no chat.',
            '(v3.0.27) Clicar em ✕ na bolha de progresso a faz desaparecer imediatamente e não é reaberta por atualizações posteriores; continua sendo possível fechá-la após arrastar, e a bolha flutuante para junto. Fechar afeta apenas a interface: o vídeo ainda é salvo em disco e inserido na mensagem.',
            'As mensagens de vídeo são exibidas com um player embutido, pronto para reproduzir; é necessário configurar uma API independente nas Configurações de «Geração de vídeo».',
          ],
        },
      ],
    },
    {
      id: 'guide-moments',
      title: 'Momentos',
      kw: ['momentos', 'publicações', 'curtir', 'favoritar', 'moments', 'vídeo'],
      body: [
        { type: 'p', text: 'Os Momentos são um recurso social: os personagens digitais podem publicar automaticamente (com imagens/vídeos) e você pode interagir.' },
        {
          type: 'ul',
          items: [
            'Oferece geração de publicações pela IA, curtidas, favoritos e avaliação do valor do relacionamento entre personagens.',
            'Cada personagem pode ter um limite diário próprio de publicações automáticas.',
          ],
        },
      ],
    },
    {
      id: 'guide-random',
      title: 'Eventos aleatórios',
      kw: ['evento aleatório', 'evento', 'opções', 'afeição', 'random', 'event'],
      body: [
        { type: 'p', text: 'Durante o chat, janelas de evento são disparadas aleatoriamente e você escolhe como a história segue.' },
        {
          type: 'ul',
          items: [
            'As opções influenciam a afeição e o humor do personagem; as mudanças de humor têm transição suave.',
            'Sua escolha é gravada na memória do personagem junto com o evento (as opções não escolhidas não são gravadas), respeitando o isolamento de memória.',
          ],
        },
      ],
    },
    {
      id: 'guide-observer',
      title: 'Modo Observador (partida)',
      kw: ['observador', 'partida', 'canal público', 'privado', 'observer'],
      body: [
        { type: 'p', text: 'Em chats em grupo é possível ativar o Modo Observador: dois fluxos de informação isolados, o canal público e a janela privada do observador.' },
        {
          type: 'ul',
          items: [
            'É possível configurar congelamento de memória, gravação de memória no canal público / privado e cálculo de emoções.',
            'A tela de estatísticas apresenta a trajetória emocional da partida.',
          ],
        },
      ],
    },
    {
      id: 'guide-proactive',
      title: 'Mensagens proativas (agendamento clássico / NHPP inteligente)',
      kw: ['proativa', 'mensagens', 'ocioso', 'idle', 'nhpp', 'bayesiano', 'não perturbe', 'retorno', 'agendamento', 'aguardando resposta', 'esperar resposta', 'resfriamento', 'adaptação de frequência', 'adaptativo', 'ema', 'aumentar frequência', 'reduzir frequência', 'intervalo'],
      body: [
        { type: 'p', text: 'Nas Configurações, escolha um dos dois modos: agendamento clássico (mecanismo original) ou NHPP inteligente; eles são independentes.' },
        {
          type: 'ul',
          items: [
            'Agendamento clássico: temporizador de intervalo fixo/aleatório, com interruptor e resfriamento independentes por chat.',
            'NHPP: modelagem de intensidade por faixa horária + aprendizado da frequência ideal a partir das suas respostas (responde rápido → aumenta; ignora por muito tempo → reduz) + proteção contra fadiga + janelas de «Não perturbe» + retorno direcionado (mencionar «reunião / almoço» gera um acompanhamento na hora marcada) + limite diário.',
            'Os dados do NHPP ficam em um arquivo independente, proactive-nhpp.json, sem afetar os dados dos chats.',
          ],
        },
        { type: 'p', text: '**Comportamentos proativos de vida (v3.0.31, aprimorados na v3.0.32)**: além de iniciar conversas com você, os personagens também podem agir como pessoas com o próprio ritmo de vida — gerar espontaneamente uma imagem de cena quando o cenário muda claramente, publicar nos Momentos conforme seu próprio estado e vivenciar pequenos eventos aleatórios. As três categorias têm, em «Configurações → Mensagens proativas», interruptor próprio e um controle deslizante de «grau de proatividade» (quanto maior, mais frequente; desligado, param completamente).' },
        {
          type: 'ul',
          items: [
            '**Configuração por personagem (v3.0.32)**: em «Editar personagem → Comportamento proativo (este personagem)», é possível definir separadamente para cada personagem os interruptores das três categorias, grau de proatividade, frequência, resfriamento em minutos, limite diário e modelo; sem configuração, herda o global, e «Restaurar herança» volta ao global. As alterações valem na hora, sem reiniciar. Excluir / duplicar / importar e exportar personagens trata essas configurações junto.',
            '**Roteamento de modelo independente (v3.0.32)**: globalmente é possível designar um modelo padrão para cada comportamento (seguir o padrão do sistema / modelo específico), e o personagem pode sobrescrever. Se o modelo designado deixar de funcionar, há fallback automático para o modelo padrão com registro do motivo; se nenhum estiver disponível, a ação é ignorada com segurança. Todas as chamadas continuam usando a fila de solicitações e as configurações de modelo existentes, sem disparar requisições paralelas extras.',
            '**Integração com a sonda de capacidades (v3.0.32)**: as capacidades do modelo distinguem «suportado / não suportado / desconhecido / não detectável no momento» e registram a origem do julgamento (teste real / metadados / declaração) e a confiabilidade; o nome serve apenas como dica, nunca como prova de suporte. Capacidades profundas ou com custo exigem ativação explícita, e capacidades desconhecidas não são tratadas como suportadas.',
          ],
        },
        {
          type: 'ul',
          items: [
            '**Imagem de cena**: disparada prioritariamente por mudança de cenário (por exemplo, do quarto para a praia, do dia para a noite, ou surgimento de uma cena especial), sem gerar a cada turno nem repetir quando o cenário não mudou; ao desligar, volta integralmente ao mecanismo antigo.',
            '**Momentos**: mesmo que você não tenha enviado mensagens por um tempo, o personagem pode compartilhar um momento do cotidiano conforme seu estado de vida, sem repetir a conversa privada de vocês nem expor suas informações pessoais.',
            '**Eventos aleatórios**: disparados por uma chance independente, equilibrando coerência com o contexto e deduplicação por resfriamento; durante uma conversa contínua são adiados para não interromper. O uso manual de «Evento aleatório» permanece inalterado.',
            'As três categorias compartilham uma coordenação global para não inundar a tela em curto espaço de tempo; os logs de decisão podem ser consultados na depuração. Tudo acontece localmente, sem upload de conteúdo nem chamadas extras a APIs de modelos.',
          ],
        },
        { type: 'p', text: '**Só envia a próxima mensagem depois que você responder (v2.3.92, ativado por padrão, válido para ambos os mecanismos)**: após o envio de uma mensagem proativa, se você não responder, **a próxima mensagem proativa não é enviada**, aguardando sua resposta.' },
        {
          type: 'ul',
          items: [
            '**Agendamento clássico: congelamento real** — durante a espera, a base do temporizador é **realmente congelada** (não é apenas pular o envio, o que acumularia contagens pendentes); após sua resposta, a contagem **recomeça do zero**, sem disparar uma mensagem compensatória imediata.',
            '**NHPP: candidato mantido no lugar** — durante a espera não há nova amostragem nem adiamento do horário candidato; após sua resposta, o agendamento é retomado naturalmente.',
            '**O retorno direcionado segue a mesma restrição**: caso contrário, a espera poderia ser burlada pelo retorno. O estado de espera é independente por chat.',
            '**Número de mensagens que disparam a espera**: o campo numérico ao lado do interruptor define N = enviar N mensagens proativas antes de começar a esperar; preencher 9999 (máximo) = desativa o recurso de espera.',
            'A partir da v2.3.92, esse interruptor foi **movido do bloco exclusivo do modo clássico para a área compartilhada ao lado do interruptor principal** — antes desaparecia ao mudar para NHPP, agora fica visível e utilizável nos dois mecanismos. Desligado, as mensagens são disparadas livremente pelo intervalo/tempo aleatório.',
            '**Limitação conhecida**: após reiniciar o aplicativo, no lado NHPP o estado de espera pode ser recuperado dos registros de feedback existentes (com 4 verificações de consistência para evitar travamento permanente); mas quem usa sempre o agendamento clássico perde o estado de espera ao reiniciar e **pode receber uma mensagem compensatória**.',
          ],
        },
        { type: 'p', text: '**Adaptação de frequência (v2.3.92, ativada por padrão, válida apenas para NHPP)**: Configurações → Mensagens proativas → «Adaptação de frequência».' },
        {
          type: 'ul',
          items: [
            'Modela o **intervalo entre suas respostas** por EMA (média móvel exponencial, coeficiente 0,3): **quanto mais rápido você responde, mais tende a aumentar a frequência; quanto mais devagar ou nunca responde, mais tende a reduzi-la**, com escala limitada a **0,5~1,5×**.',
            'O aprendizado bayesiano original por «resposta / ignorar / tom negativo» **permanece inalterado**; esta versão acrescenta a dimensão de «intervalo de resposta», antes apenas registrada sem entrar no cálculo, além de uma zona cega de 30 minutos (para que uma resposta instantânea não aumente a frequência de imediato).',
            'Desligado, a frequência permanece fixa.',
          ],
        },
        { type: 'p', text: '**Correção adicional (v2.3.92)**: quando o envio de um retorno direcionado falhava, essa mensagem era **perdida para sempre**; agora a falha devolve o item ao pool de candidatos e agenda nova tentativa em 15 minutos.' },
      ],
    },
    {
      id: 'guide-mcp',
      title: 'Extensão de ferramentas MCP',
      kw: ['mcp', 'ferramenta', 'servidor', 'tool', 'protocolo', 'extensão'],
      body: [
        { type: 'p', text: '«Configurações → Gerenciamento de Modelos → Servidores MCP» permite conectar servidores MCP (Model Context Protocol).' },
        {
          type: 'ul',
          items: [
            'Preencha nome, comando de inicialização e argumentos (por exemplo, npx -y @modelcontextprotocol/server-filesystem caminho) e acompanhe em tempo real o estado da conexão e a lista de ferramentas.',
            'As ferramentas só são injetadas em modelos cuja detecção de capacidades confirmou suporte a chamada de ferramentas; requisições não streamings são executadas automaticamente em múltiplas rodadas.',
          ],
        },
      ],
    },
    {
      id: 'guide-skill',
      title: 'Habilidades (Skill)',
      kw: ['habilidade', 'skill', 'pacote de habilidade', 'skill.md', 'frontmatter', 'injeção', 'manual', 'escopo', 'scope', 'global', 'vinculação a personagem', 'vinculação ao chat', 'script', 'não executa', 'integrado', 'habilidade padrão', 'Consultor de Amor', 'goutoujunshi', 'emblema integrado', 'restaurar integrada'],
      body: [
        { type: 'p', text: '**Configurações → Plugins → «Habilidades (Skill)» abaixo** (ou pesquise «habilidade» na busca de Configurações para ir direto). Uma habilidade é um **manual de instruções extra para a IA**: importe um arquivo `.md` no formato `SKILL.md`, e ele entra no prompt do sistema como uma seção «Habilidades disponíveis», que a IA segue quando a situação for compatível.' },
        { type: 'p', text: '**Habilidade integrada padrão: Consultor de Amor (`goutoujunshi`, a partir da v2.3.93, sem importação manual).** O Nianyu já vem de fábrica com essa habilidade padrão — **ela está na lista assim que a instalação termina**, sem que você precise importar nada. A lista exibe um emblema roxo «**Integrado**» e a coluna de origem indica «**Incluído no Nianyu**», deixando claro que não foi importada por você. Ela vem **ativada por padrão** (`scope: global`, válida em qualquer conversa), **pode ser desligada a qualquer momento** (cada habilidade tem interruptor próprio de ativar/desativar; desligada, o bloco deixa de ser injetado e economiza tokens) **e pode ser excluída** — após excluída, reiniciar **não a reinstala por conta própria**; a página de Configurações lista «Habilidades integradas que você excluiu» e um clique restaura (mantendo seu estado anterior de ativação). O conteúdo trata de orientação amorosa e apoio emocional: análise e sugestões de fala para paixão, ambiguidade, cortejo, análise de conversas/capturas de tela, encontros, definição de relacionamento, escolhas entre pessoas, conflitos, frieza, desequilíbrio de investimento, término, reconciliação, traição, casamento ou questões familiares. Fonte: repositório público `shengjidaguai-china/goutoujunshi` (**licença MIT**).' },
        { type: 'p', text: '**Declaração de código aberto:** «Consultor de Amor» tem origem no repositório público `shengjidaguai-china/goutoujunshi`, do autor / detentor dos direitos `powerycy`, publicado sob a **MIT License** (`Copyright (c) 2026 powerycy`). O Nianyu **usa apenas o texto principal do SKILL.md** para injeção no prompt (sem `scripts/` e sem empacotar `references/`), podendo ter feito adaptações e recortes; o Nianyu **não reivindica a autoria original desse conteúdo**. Conforme exigido pela MIT, o aviso de direitos autorais e o texto integral da licença são mantidos junto com o software (veja a seção «Declarações de código aberto e direitos autorais» do Manual de uso).' },
        { type: 'p', text: '**Apenas o SKILL.md principal foi importado; dois pontos precisam ficar claros:**' },
        {
          type: 'ul',
          items: [
            '`SKILL.md` da raiz → ✅ **importado**, é exatamente a habilidade integrada acima (texto principal de 3600 caracteres, sem truncamento).',
            'Diretório `scripts/` (14 scripts) → ❌ **não importado e nunca executado**. As habilidades do Nianyu são injeção pura de prompt: não podem ler nem gravar arquivos, nem executar comandos (veja o limite de segurança abaixo).',
            'Diretório de conhecimento `references/` → ❌ **não empacotado** (volume grande). Os caminhos `references/...` na tabela «carregamento sob demanda» do texto principal são apenas **sugestões de leitura do texto original upstream**; esses arquivos não existem na sua máquina — a habilidade continua funcionando normalmente, só sem esse conjunto de fascículos de conhecimento.',
          ],
        },
        { type: 'p', text: '**Política de atualização das habilidades integradas (suas edições não se perdem)**: quando uma atualização do código traz um novo texto integrado, o tratamento depende de «você alterou ou não o conteúdo» — **se você não editou o texto** (apenas ligou/desligou ou filtrou), ele é **atualizado silenciosamente** para a nova versão, sem interromper você; **se você editou o texto** (ou trocou a origem), **sua versão é preservada** e nunca sobrescrita, e a lista exibe «Há uma versão mais recente desta habilidade integrada; o conteúdo que você editou foi mantido»; só ao clicar em «Restaurar versão integrada» é que a substituição ocorre (mantendo o estado de ativação).' },
        { type: 'p', text: '**⚠️ Limite de segurança: habilidades são injeção pura de prompt e não executam nenhum script (o mesmo vale para as integradas).** Uma habilidade **não pode ler nem gravar arquivos, nem executar comandos, nem acessar a rede**. Se um pacote declarar qualquer um dos 14 campos relacionados a scripts (`scripts` / `exec` / `command` / `run` / `hook` / `bin` etc., sem distinguir maiúsculas), ele é **bloqueado na camada de dados**, a interface exibe «Campos de script ignorados» e **o conteúdo do script nunca entra no registro armazenado nem no prompt**. A camada de habilidades **não tem** interruptor «permitir execução de scripts» e não pretende ter — para dar à IA capacidade real de execução, use a extensão de ferramentas MCP.' },
        { type: 'p', text: '**Barra de estado dentro da conversa removida (v3.0.40)**: as habilidades do Nianyu são **injeção pura de prompt** (o texto entra no prompt do sistema), **sem eventos de «chamada de função» em tempo de execução**, e não executam scripts. A v3.0.1 exibia uma barra de estado de injeção de Skill sob as bolhas da IA; a partir da v3.0.40 essa barra e os textos correspondentes foram removidos por completo, e esse tipo de aviso não aparece mais na conversa. A injeção em si não é afetada: habilidades ativadas e compatíveis com o escopo continuam entrando no prompt do sistema e podem ser consultadas e ligadas/desligadas na lista de habilidades das Configurações.' },
        { type: 'p', text: '**Formato do pacote de habilidade**: um arquivo `.md` ou um diretório que contenha `SKILL.md` (**é necessário selecionar o arquivo manualmente**, a localização não é automática). O cabeçalho é um frontmatter YAML (delimitado por `---`), seguido do corpo com as instruções injetadas na IA:' },
        {
          type: 'ul',
          items: [
            '`name` (obrigatório), `description` (obrigatório, **único critério usado pela IA para decidir quando acionar a habilidade** — descreva claramente «em que situação devo usá-la»), `scope` (`global` / `role` / `chat`, padrão global), `roleId` (obrigatório quando scope=role), `chatKey` (obrigatório quando scope=chat, no formato `Tipo:ID`), `version` (opcional).',
          ],
        },
        {
          type: 'ul',
          items: [
            '**Escopo e prioridade de conflito**: global vale em todo lugar; role vincula a um personagem; chat vincula a uma conversa. Em caso de conflito, **chat > role > global**.',
            '**Posição de injeção (proteção da personalidade)**: o bloco de habilidades é inserido **depois da ficha do personagem e antes das regras do chat em grupo** (injetado tanto no caminho de chat individual quanto em grupo) — evita que o texto da habilidade se sobreponha à personalidade do personagem por estar «mais adiante nas instruções»; as restrições do grupo (falar apenas com determinada identidade, não falar por outros) continuam sendo a última barreira. Quando a lista de habilidades está vazia, nada é injetado (economiza tokens).',
            '**Importação e gestão**: clique em «Importar arquivo de habilidade» para abrir a **caixa de diálogo do sistema** (não aceita caminhos arbitrários como parâmetro); cada habilidade tem interruptor **ativar/desativar** para silenciá-la temporariamente; **reimportar com mesmo nome e mesmo escopo é tratado como atualização de substituição** (a versão pode ser atualizada). Itens com o emblema «Integrado» já vêm na lista com o Nianyu e igualmente podem ser ligados/desligados, excluídos e restaurados com um clique; se você importou manualmente uma habilidade com o mesmo nome de uma integrada, a integrada **cede lugar** à sua versão, sem duplicar a injeção.',
            '**Validação**: ausência de frontmatter / de `name` / de `description` / scope inválido / falta de `roleId` / falta de `chatKey` / corpo vazio / arquivo acima do limite (>60000 caracteres) são rejeitados com mensagem de erro; corpo acima de **20000 caracteres é truncado** com aviso.',
            '**Armazenamento**: arquivo independente `skills.json` (diretório userData do processo principal), **não gravado em store.json**, evitando contaminar os dados principais dos chats com ativos de habilidades; **excluir esse arquivo desinstala completamente a camada de habilidades**.',
            '**Ainda não suportado**: pré-visualização do corpo da habilidade, localização automática de `SKILL.md` em pacotes de diretório, detecção de contradições entre habilidades, backup sobrescrevendo skills.json, alteração de `scope` após a importação (é preciso excluir e reimportar) e os fascículos de conhecimento `references/` das habilidades integradas (**deliberadamente não empacotados**: volume grande e o Nianyu não executa scripts de habilidades).',
          ],
        },
      ],
    },
    {
      id: 'guide-appearance',
      title: 'Temas e aparência',
      kw: ['tema', 'aparência', 'vidro fosco', 'cantos arredondados', 'transparência', 'cursor', 'fonte', 'theme', 'animação', 'efeitos', 'controle avançado de animações', 'três níveis', 'tudo ligado', 'tudo desligado', 'nível personalizado', 'personalizado', 'grupo', 'subgrupo', 'item a item', 'nível', 'realce do tutorial', 'máquina de escrever', 'streaming', 'predefinição', 'tom', 'contraste', 'efeitos sonoros'],
      body: [
        { type: 'p', text: 'Diversos temas (incluindo fundo personalizado em vidro fosco), fonte/tamanho global, raio dos cantos e opacidade das bolhas, e cores da caixa de entrada.' },
        { type: 'p', text: '**Troca de tema mais suave (v3.0.71)**: uma auditoria completa par a par de todos os tokens que diferem entre temas fechou os dois últimos sem caminho de interpolação — os tokens de raio dos cantos `--radius` / `--radius-sm` (o Vibrant usa 18px/12px contra 10px/6px nos demais temas; antes, todos os cantos dos painéis saltavam de uma vez ao trocar de tema). Agora cores, fundos em degradê, desfoque e raio dos cantos são interpolados quadro a quadro; trocas rápidas e consecutivas de tema continuam sem costura a partir do estado intermediário atual, e com as animações desligadas tudo converge instantaneamente.' },
        { type: 'p', text: '**Arrasto de janela totalmente suave (v3.0.71)**: o arrasto de janelas agora é dirigido diretamente pelo processo principal — no instante em que você segura a barra de título, o processo principal consulta a posição real do cursor a cada 8ms e move a janela por conta própria (reutilizando o canal existente de agrupamento de quadros e limitação), sem depender do renderer para repassar eventos do mouse quadro a quadro: a janela não trava nem teleporta por mais ocupada que esteja a interface (renderização de respostas de IA, animações, efeitos de cursor). Ele para ao soltar / perder foco / cancelar o ponteiro, com uma proteção de batimento de 300ms contra sessões desgovernadas; o caminho 1:1 do renderer permanece como reserva. A janela principal e a mini compartilham a mesma correção, sem gravação dupla durante a restauração de maximizado por arrasto.' },
        {
          type: 'ul',
          items: [
            'Cursor dinâmico (refeito na v2.3.126): funciona de forma consistente na interface principal, na minijanela e na bola flutuante. O glifo é renderizado em DOM e **segue exatamente o ponteiro** (a posição visível do glifo é a posição real do clique, com latência zero); rastro e **efeito de partículas ao arrastar** podem ser ligados separadamente; permite **enviar uma imagem personalizada** (PNG transparente ≤128px) no lugar do cursor padrão; o **ponto de clique (hotspot)** é armazenado como proporção (0~1) e pode ser ajustado arrastando o ponto vermelho na pré-visualização; ao sair da janela volta imediatamente ao cursor nativo e ao entrar volta ao dinâmico. Quando o mouse passa sobre a bola flutuante, a janela principal/mini coberta oculta apenas o próprio glifo e **o cursor nativo continua sobreposto**, sem exibir «cursor dinâmico da bola + cursor nativo da camada inferior» ao mesmo tempo (corrigido na v3.0.21).',
          ],
        },
        { type: 'p', text: '**Controle de animações (seleção única em três níveis: Tudo ligado / Tudo desligado / Personalizado, reformulado na v2.3.92)**: o nível de efeitos em «Configurações → Temas e aparência». **A antiga «caixa de total + exclusão mútua entre controle geral e individual» foi removida por completo**, substituída por três opções mutuamente exclusivas.' },
        {
          type: 'ul',
          items: [
            '**Tudo ligado** (padrão): todas as animações e transições da interface são reproduzidas, sem nenhuma restrição por grupo.',
            '**Tudo desligado**: todas as animações são desligadas, melhorando a fluidez em computadores modestos.',
            '**Personalizado**: só reproduz animações dos grupos marcados abaixo; grupos não marcados permanecem completamente imóveis.',
            '**As configurações avançadas de animação só aparecem no nível «Personalizado»** (15 interruptores de grupo, cada um com caixa «Ativar» + velocidade independente); os níveis «Tudo ligado» e «Tudo desligado» não exibem grupos — nesses dois modos as caixas de grupo não teriam efeito e só causariam confusão.',
            'Cada grupo pode ser ligado/desligado e ajustado separadamente — por exemplo, desacelerar ou desligar «Abrir/fechar painel de pesquisa» sem afetar os outros grupos.',
            'Os três níveis são **mutuamente exclusivos**, apenas um vale por vez; não há mais ações ocultas do tipo «mexer em um interruptor muda o modo» nem estado de «subinterruptores acinzentados» da versão antiga.',
          ],
        },
        { type: 'p', text: '**⚠️ A animação de máquina de escrever do streaming permanece sempre ativa em qualquer nível (não pode ser desligada)**: a aparição progressiva palavra por palavra das respostas da IA (streaming / pseudo-streaming) **deliberadamente não é um grupo**, **não sendo desligada em nenhum dos três níveis** — se fosse desligada, o texto apareceria de uma vez e não daria para perceber que «está sendo gerado».' },
        { type: 'p', text: '**15 grupos de animação com interruptor individual (visíveis apenas no nível Personalizado)**:' },
        {
          type: 'ul',
          items: [
            '① Expandir/recolher painéis (barra lateral da história, barra de ações da mensagem, voltar ao fundo)　② Menu de contexto e listas suspensas (inclui menções @, mais opções, gaveta e fade da máscara da minijanela, seletor de modelo do chat)',
            '③ Notificações leves e faixa de atualização (inclui cartões de notificação da área de trabalho e seu botão de fechar)　④ Elementos da bolha de mensagem (três ícones de IA, selo de citação, bolha de erro, barra de recolhimento, seta da cadeia de raciocínio)',
            '⑤ Indicadores de carregamento e pulsação (pontos de «digitando», ponto pulsante da geração de imagem, gravação em andamento, **estados normal e urgente da contagem regressiva de eventos**)　⑥ Barras de progresso　⑦ Painel da fila de solicitações　⑧ Janela da bola flutuante (**inclui arrastar/redimensionar a bola e a transição do progresso circular da geração de vídeo**)',
            '⑨ Mensagem de boas-vindas da tela inicial　⑩ Cursor personalizado (inclui **fade ao perder / ganhar foco**)　⑪ Faixa de nós da história　⑫ Tema e interações gerais (inclui **o próprio controle deslizante do interruptor**, balões de dica, destaque ao saltar para Configurações, máscara de arrastar e importação rápida, **janela de evento aleatório e sua máscara**)　⑬ Barra de rolagem personalizada　⑭ **Abrir/fechar painel de pesquisa** (painel de candidatos de «pesquisas recentes» de Configurações e barra de busca de mensagens; abrir e recolher são ambas animações lineares)　⑮ **Realce do tutorial** (grupo adicionado na v2.3.92): anel de destaque em forma de foco e cartões do tutorial. **O anel de destaque é uma animação em loop infinito** e aparece por padrão no primeiro acesso de novos usuários, tendo forte impacto visual; por isso virou um grupo próprio que pode ser desligado separadamente.',
          ],
        },
        { type: 'p', text: '**Complementos da v2.3.92**: antes, 18 animações ficavam de fora dos grupos (não podiam ser desligadas); esta versão as incluiu nos grupos correspondentes e corrigiu o seletor do grupo da faixa de nós da história (antes registrava o contêiner pai, que não participava da animação).' },
        { type: 'p', text: '**Mapeamento automático após atualização (nada a fazer manualmente)**: antigo «modo de controle individual» → **Personalizado**; antigo interruptor geral desligado → **Tudo desligado**; demais casos → **Tudo ligado**.' },
        {
          type: 'ul',
          items: [
            '**Escopo**: as regras são idênticas nas **quatro janelas** — interface principal, minijanela de chat rápido, bola flutuante e janela de notificação da área de trabalho, cada uma avaliada de forma independente sem interferir nas outras.',
          ],
        },
        { type: 'h', text: 'Tema de vidro e efeitos sonoros' },
        {
          type: 'ul',
          items: [
            '**Predefinições de tom do vidro**: em Configurações → Temas e aparência → Fundo de vidro (Vidro fosco / Ilusão de vidro), à direita de «Tom» há um botão «Redefinir» que volta ao branco original de fábrica; abaixo há uma fileira de paletas predefinidas (Branco neblina / Coral quente / Verde menta / Lavanda / Rosa pêssego / Azul celeste) que trocam a cor com um clique.',
            '**Ajuste automático de contraste do texto**: em temas de vidro, quando o fundo fica claro e o texto perde legibilidade, a cor de base do vidro é escurecida automaticamente e, se ainda não bastar, o texto passa automaticamente para cor escura; o interruptor fica em «Configurações → Aparência → Ajuste automático de contraste» (ativado por padrão) e recalcula ao trocar de tema / fundo, redimensionar a janela ou abrir menus, funcionando mesmo com animações desligadas.',
            '**Tema de efeitos sonoros**: no topo da seção de efeitos sonoros das Configurações é possível escolher o «Tema de efeitos sonoros» (clássico padrão + cinco conjuntos: Aurora / Cristal / Bloco de madeira / Bolha / Sinos de vento, cada um cobrindo todas as 6 categorias de avisos) e «Lingyin» (Lingyin, antes «Personalizado (efeitos locais)», padrão de fábrica e ativado por padrão a partir da v3.0.34; a partir da v3.0.35, 8 arquivos fornecidos pelo usuário cobrem todas as 6 categorias, sem voltar ao clássico padrão); as preferências já salvas de usuários antigos não são sobrescritas. Clicar no nome do tema troca e reproduz uma amostra; cada categoria ainda permite importar arquivos externos (prioridade: personalização do personagem > arquivo externo > pacote do tema > clássico padrão).',
          ],
        },
      ],
    },
    {
      id: 'guide-floatingball',
      title: 'Bola flutuante da área de trabalho',
      kw: ['bola flutuante', 'bola flutuante', 'bola', 'floating', 'não lidas', 'arrastar'],
      body: [
        { type: 'p', text: 'A bola flutuante é uma janela transparente independente e sempre no topo, para voltar ao Nianyu a qualquer momento.' },
        {
          type: 'ul',
          items: [
            'Clique esquerdo: abre a interface principal e limpa as mensagens não lidas; clique direito: sair / fechar nesta sessão / alternar sempre no topo.',
            'Ao passar o mouse, abre o painel de chat rápido (sempre no topo e ordem de arrastar sincronizados com a interface principal).',
            '**Direção de abertura adaptativa**: com a bola à esquerda da tela, o painel abre para a direita; à direita, abre para a esquerda (o mesmo vale para a vertical); há detecção de limites antes de abrir e durante o arraste, para que o painel nunca seja cortado pela borda da tela; recolher e reabrir usam animação linear.',
            '**Recolher reduz a janela**: depois de recolher o painel, a janela encolhe para envolver apenas a bola, sem interferir na sobreposição com outras janelas na antiga área do painel.',
            'Selo de não lidas: até 99 mostra o número; acima de 99 exibe «99+»; o cursor dinâmico é o mesmo da minijanela e da interface principal.',
            '**Menu de clique direito acompanha o arraste**: com o menu da bola aberto, arrastar a bola faz o menu acompanhar no mesmo ritmo (sem saltos), permanecendo na nova posição ao soltar.',
            '**Menu de clique direito não cobre a bola nem fica cortado na borda (corrigido na v3.0.35)**: o posicionamento evita simultaneamente a janela da bola e a janela do painel; quando a bola está encostada na borda da tela, o menu abre preferencialmente do lado oposto; se nenhuma posição evitar sobreposição total, escolhe a de menor sobreposição com a bola, sempre dentro da área visível.',
          ],
        },
      ],
    },
    {
      id: 'guide-characters',
      title: 'Personagens de secretária (mascotes)',
      kw: ['personagem de secretária', 'mascote', 'janela do personagem', 'ilustração', 'live2d', 'vrm', 'glb', '3d', 'pacote de personagem', 'importar personagem', 'bloqueio de passagem', 'fixar personagem', 'bolha', 'comportamento autônomo', 'palco do personagem', 'cubism', 'pet', 'vincular conversa', 'frases de interação', 'gerado por modelo', 'não vinculado', 'bola flutuante', 'camada'],
      body: [
        { type: 'p', text: '«Personagens de secretária» coloca um personagem na sua área de trabalho para fazer companhia: janela transparente sempre no topo, arrastável, com respiração / piscar / animações em repouso e pequenos passeios; **após vincular uma conversa**, ele passa a usar um modelo de IA para soltar frases em bolhas divertidas conforme a ficha do personagem daquela conversa, e todas essas frases também aparecem na conversa vinculada; um clique leva direto à conversa vinculada.' },
        {
          type: 'ul',
          items: [
            '**Já na área de trabalho por padrão (a partir da v3.0.1)**: o programa **vem de fábrica com o recurso ativado** e inclui um personagem placeholder original desenhado geometricamente, «Xiaonian» (não é nenhum personagem comercial e não contém material de terceiros). Após iniciar, você o vê na área de trabalho e pode arrastar, clicar e usar o clique direito. Se você nunca adicionou personagens antes, ao carregar os dados esse «Xiaonian» é adicionado automaticamente e a janela do personagem é ativada — **sem nenhuma ação manual**.',
            '**Ativar / desativar (dois níveis)**: «Exibir na área de trabalho» no topo do painel «🐾 Personagens de secretária» é o **interruptor geral** — desligá-lo recolhe toda a janela do personagem (todos ficam ocultos); alternativamente, use Configurações → «Janelas e sistema» → «Personagens de secretária». No painel, **cada personagem também tem sua própria caixa «Exibir»**, que controla apenas se aquele personagem aparece na área de trabalho, independentemente do interruptor geral. Assim, **é possível exibir vários personagens ao mesmo tempo**: mantenha o geral ligado e marque «Exibir» nos personagens desejados. Usuários que já adicionaram/excluíram personagens ou desligaram explicitamente o interruptor geral não têm suas preferências sobrescritas.',
            '**Adicionar personagens**: «Adicionar personagem placeholder» no painel cria uma figura geométrica original (personagem padrão, não comercial); «Importar pacote de personagem / Importar pasta» importa seus próprios materiais.',
            '**Formatos suportados**: ilustrações estáticas (png / jpg / webp / gif), modelos 3D (`.vrm` / `.glb` / `.gltf`) e Live2D (`.model3.json` do Cubism 4 e `.model.json` do Cubism 2). Também é possível arrastar **diretamente para a janela** um pacote zip, arquivo de modelo ou pasta inteira do personagem, com detecção automática do arquivo de entrada e descompactação.',
            '**Postura natural / acompanhamento visual / amplitude de movimento em VRM (v3.0.8)**: ao carregar um VRM importado, o programa detecta o ângulo real dos braços pelo esqueleto e muda automaticamente da T-pose para uma postura natural com braços caídos cerca de **15°** (compatível com A-pose e VRM0), somando animações em repouso de respiração, balançar da cabeça e dos braços; os olhos e a cabeça acompanham o mouse (a janela do personagem usa o cursor global; o palco usa o mouse da janela principal). **O acompanhamento dos olhos é independente**: mesmo com amplitude de movimento em **0%** e o corpo parado na postura natural, o olhar continua seguindo. Cada cartão traz um **controle deslizante «Amplitude de movimento»** (0~100%, passo de 5%, padrão 100%) que afeta apenas as animações em repouso de modelos 3D, sem mexer em piscar / sincronia labial / expressões; em «Configurações → Temas e aparência → Configurações avançadas → Grupos de animação → Ajustes finos do mascote» há ainda os subinterruptores **«Movimento em repouso» e «Acompanhamento visual do mouse»**, ambos sujeitos ao grupo «Animações de personagens de secretária» e aos três níveis de animação.',
            '**Bibliotecas de execução do Live2D**: o Cubism Core (`live2dcubismcore.min.js`) e o runtime do Cubism 2 (`live2d.min.js`) pertencem à Live2D Inc. e não são distribuídos com o Nianyu. Obtenha-os pelo canal oficial e coloque-os no «Diretório de bibliotecas de execução» (há botão «Abrir diretório» no painel ou nas Configurações). Quando ausentes, aparece o aviso «Falta o Cubism Core» aos pés do personagem, sem tela branca.',
            '**Vincular conversa e frases de interação (a partir da v3.0.1-beta.9)**: selecione uma conversa no cartão para concluir a vinculação. **Sem conversa vinculada, o mascote não gera absolutamente nenhuma frase**: não aparecem bolhas de texto proativo / em repouso / clique / arraste, restando apenas expressões, movimentos, piscar e passeios «sem falar». **Depois de vincular**, o mascote passa a acessar o modelo de IA e **seguindo a ficha do personagem daquela conversa** (cartão, livro do mundo, memórias e clima atual) gera frases curtas e variadas, em vez de poucas frases fixas; a geração reutiliza o fluxo existente de «Mensagens proativas», com intervalo mínimo e limite de concorrência, sem chamar o modelo com frequência. **Todas essas frases podem ser vistas na conversa**: a frase original do modelo é gravada simultaneamente como uma mensagem de «fala proativa do personagem» na conversa vinculada, e o texto original aparece na lista de mensagens da janela principal e da mini (a bolha do mascote apenas trunca a exibição, sem alterar o original). Sem modelo configurado, falha na chamada ou offline, há **degradação silenciosa**: sem bolha, sem aviso de erro e jamais usando texto fixo para fingir saída do modelo. As frases do mascote são um **recurso independente sob a autorização explícita da «conversa vinculada»**, **não sendo afetadas pelo interruptor geral / por chat de «Mensagens proativas» nas Configurações**: mesmo com mensagens proativas desligadas, enquanto houver conversa vinculada o mascote continua gerando frases no ritmo de limitação; para deixá-lo totalmente quieto, desvincule a conversa ou desligue «Comportamento autônomo / Bolhas». Cliques e arrastes são feedback instantâneo de alta frequência, **não disparam requisições ao modelo**, apenas expressões / movimentos / efeitos sonoros. Após vincular, **clicar com o botão esquerdo no personagem** ainda leva àquela conversa; **sem vínculo**, o clique esquerdo só dá feedback e não navega, e o menu de clique direito continua disponível.',
            '**Menu de clique direito**: bloqueio de passagem do mouse, fixar personagem, vincular / voltar à conversa, abrir palco do personagem, gerenciar personagens, ocultar personagem. Todas as cores seguem as variáveis do tema, com legibilidade validada segundo WCAG AA nas 14 paletas e no vidro fosco. «Vincular / voltar à conversa», «Abrir palco do personagem» e «Gerenciar personagens» têm efeito imediato: abrir o palco entra **diretamente na pré-visualização do palco daquele personagem** (com rotação, zoom e leitura em voz alta), sem parar apenas na lista de personagens.',
            '**Menu continua disponível após fechar a interface principal (corrigido na v3.0.2)**: mesmo que você tenha fechado a interface principal do Nianyu (para a bandeja ou fechando a janela), «Vincular / voltar à conversa», «Abrir palco do personagem» e «Gerenciar personagens» no menu de clique direito **reabrem a interface principal** e levam ao destino correspondente — sem mais «clique sem nenhuma resposta». Antes, os comandos de navegação eram descartados quando a interface principal era destruída; agora ela é recriada automaticamente e o comando é reenviado, **funcionando já no primeiro clique** (sem precisar clicar duas vezes).',
            '**«Gerenciar personagens» e «Abrir palco do personagem», cada um no seu lugar (corrigido na v3.0.2)**: «Gerenciar personagens» abre o **painel de personagens de secretária** (página de lista), enquanto «Abrir palco do personagem» abre a pré-visualização do palco daquele personagem. Antes, se você estivesse na pré-visualização do palco, clicar em «Gerenciar personagens» **parecia não sair do palco** porque ele não era fechado; agora o palco é fechado corretamente e a lista reaparece.',
            '**Menu de clique direito com animações de abertura e recolhimento (novidade da v3.0.2)**: abrir e recolher o menu usam animação **linear** (padrão 0,20s linear, ajustável nos ajustes finos de animação a partir da v3.0.3); ao recolher, a animação termina antes de o menu desaparecer, sem sumir de repente. A animação é controlada pelo interruptor «Temas e aparência → Animações» (desligada, o menu abre e fecha instantaneamente, sem resíduos).',
            '**Animação das bolhas do mascote (ajustada na v3.0.2)**: as bolhas de mensagem acima da cabeça do mascote usam animação de abertura **linear** (0,18s linear), controlada pelo interruptor de animações.',
            '**Novas mensagens da conversa vinculada aparecem em tempo real acima do mascote (novidade da v3.0.2)**: após vincular, assim que **chegar uma nova mensagem** nessa conversa (seja resposta da IA ou mensagem sua), o conteúdo **aparece em tempo real na bolha acima da cabeça do mascote** (truncado se for muito longo), sem precisar esperar o mascote falar. As falhas proativas do próprio mascote continuam sendo exibidas separadamente no ritmo de sempre, sem duplicar. Avisos do sistema, mensagens de falha e mensagens apenas com imagem não geram bolha.',
            '**Arrastar permite colar nas quatro bordas da tela (corrigido na v3.0.1)**: ao arrastar o personagem para o topo ou para a borda esquerda/direita da tela, o **corpo do personagem encosta na borda**, sem mais uma «parede invisível» que o prendia no meio do caminho (antes, a janela transparente inteira ficava limitada à área de trabalho e o personagem ficava no centro inferior, impedindo chegar à metade superior e deixando espaço à esquerda). Agora os limites são calculados pelo corpo do personagem, e a parte transparente pode ultrapassar a tela, permitindo posicioná-lo por toda a área de trabalho. Ao soltar, ele para — sem mais «soltar o mouse mas continuar arrastando, com o personagem seguindo o cursor» (há também um watchdog como rede de segurança em casos extremos).',
            '**Ocultar personagem (menu de clique direito)**: remove **este personagem** da área de trabalho e desmarca automaticamente sua caixa «Exibir» no painel (a marcação e o estado na tela ficam sincronizados, sem ficar marcada). O personagem **não é excluído** — basta marcar «Exibir» novamente no painel para que volte na hora. Note que «Ocultar personagem» afeta apenas o personagem atual e **não mexe** no interruptor geral «Exibir na área de trabalho», então os outros personagens marcados permanecem visíveis; vários personagens podem coexistir na tela.',
            '**Bloqueio de passagem do mouse**: com o bloqueio ativado, o personagem deixa passar completamente os cliques do mouse (não bloqueia janelas abaixo) e só pode ser desbloqueado pelo painel ou pelo menu de clique direito — ideal para deixar o personagem permanentemente em um canto da tela.',
            '**Fixar personagem (a partir da v3.0.1-beta.9)**: quando fixado, o mascote fica sempre **abaixo da bola flutuante e acima da minijanela / janelas comuns**. No macOS, o Electron usa níveis de camada «bola flutuante `screen-saver` > mascote `pop-up-menu` > minijanela `floating`»; **no Windows, o nível do Electron não participa do cálculo da ordem Z** (todas as janelas sempre no topo pertencem à mesma faixa topmost, e a ordem depende da criação / foco), por isso o Nianyu usa `moveTop()` explicitamente para elevar as três janelas da bola flutuante ao topo da mesma camada, reafirmando em caminhos críticos (criação / alternar fixação / reabrir) e com verificação de baixa frequência a cada ~1 segundo (cobrindo o caso dinâmico de «clicar no mascote eleva o foco»), sem roubar foco nem afetar o arraste da bola ou o cursor único. Antes, ambos no nível mais alto faziam o «mascote cobrir a bola flutuante»; agora a ordem se mantém correta ao alternar interruptores, reativar o mascote / reabrir pela bandeja e reconstruir a bola. **Corrigido na v3.0.1**: a ordem é reafirmada imediatamente no instante em que o painel da bola flutuante abre / reproduz a animação, ficando acima do mascote durante toda a animação de abertura, sem «pular para cima só depois de abrir». Ao desligar a fixação, o mascote volta à camada comum. **Essa proteção de ordem Z ainda não passou por inspeção visual em GUI real; recomenda-se confirmar em um Windows físico.**',
            '**Palco do personagem**: «Palco do personagem» no cartão abre a janela de pré-visualização, com rotação por arraste e zoom pela roda do mouse; clique em «Dizer algo» para narrar com a configuração atual de TTS e animar a sincronia labial (3D usa a expressão `aa`, Live2D usa `ParamMouthOpenY`).',
            '**Controle deslizante do tamanho do modelo no palco (novidade da v3.0.2, corrigido na v3.0.4)**: a interface do palco traz um **controle deslizante «Tamanho do modelo»**, que ajusta continuamente o tamanho arrastando com o mouse (faixa 0,6~5,0 — ampliada de 2,0 para 500% na v3.0.10 —, passo 0,05, idêntico à roda da área de trabalho a partir da v3.0.3), com a porcentagem atual exibida em tempo real à direita; compartilha faixa e passo com o zoom da roda, e os dois modos podem ser misturados a qualquer momento. **Corrigido na v3.0.4**: antes, arrastar esse controle fazia a janela do palco desaparecer de repente (a difusão de zoom disparava uma atualização de snapshot que executava por engano o ramo de fechar o palco); agora é possível ajustar livremente com a janela aberta.',
            '**Zoom pela roda do mouse (novidade da v3.0.1-beta.2, corrigido na v3.0.2)**: com o mouse sobre o **corpo do mascote**, rolar para cima amplia e para baixo reduz (faixa 0,6~5,0 — ampliada de 2,0 para 500% na v3.0.10 —, passo 0,05), e o tamanho é lembrado após reiniciar. Atenção: precisa estar **sobre o personagem**, e não sobre a bolha ou área vazia, para disparar o zoom. **Corrigido na v3.0.2**: antes, o valor era salvo mas **a imagem não mudava** — a variável de escala era gravada no contêiner interno do personagem, enquanto a transformação real de ampliação ocorria no externo, que sempre lia o valor padrão. A variável foi movida para a camada que realmente aplica a escala, e **o zoom pela roda agora é visivelmente percebido**.',
            '**Janela ajustada ao corpo do personagem e ampliação sem salto (refatoração arquitetural da v3.0.12, correção definitiva da tremulação na v3.0.14)**: o personagem passou a ser **renderizado 1:1 em tamanho real**, **o menu de clique direito aparece à direita do cursor do botão direito e verticalmente centralizado nele** (invertendo automaticamente junto às bordas, sem se mover com o zoom), e a bolha sobe conforme a altura do personagem (sem sobrepor o personagem ampliado). **A partir da v3.0.14 a janela é criada de uma vez com o tamanho máximo (aprox. 1100×1332) e nunca mais muda de tamanho nem de posição** — o zoom altera apenas o tamanho de renderização do corpo, com o ponto dos pés fixado naturalmente por `bottom:10px`, garantindo **zero salto de janela, zero cintilação e zero tranco** durante toda a rolagem; o antigo «mudar a janela a cada nível» e o «salto duplo no início/fim do gesto» da v3.0.13 foram removidos por completo. A posição do menu é definida no instante do clique direito, **fixa à direita do cursor e invertendo junto às bordas**, sem sair correndo com o zoom nem ir para o outro lado da tela. **O salvamento ocorre apenas 180ms após parar de mexer.** Configurações já existentes de posição e tamanho não precisam de migração.',
            {
              text: '**Frequência de fala proativa ajustável (novidade da v3.0.3, aprimorada na v3.0.5)**: a seção «Fala proativa» no cartão do personagem oferece três formas de entrada — **controle deslizante + campo numérico + unidade de tempo**, use a que preferir.',
              sub: [
                '**Unidade**: minutos / horas / dias (não há opção de segundos). Na escala de minutos: 0~60 mensagens/min; de horas: 0~3600 mensagens/hora; de dias: 0~86400 mensagens/dia. **A partir da v3.0.5 a unidade é lembrada por personagem** — se você escolher «dias», fechar e reabrir o painel ou até reiniciar o programa, continua em «dias», sem voltar a «minutos».',
                '**Campo numérico (novidade da v3.0.5)**: para digitar um valor exato, basta escrever no campo; a alteração vale ao perder o foco ou pressionar Enter. **Limpar o campo não zera a frequência** (isso equivaleria a desligar a fala proativa às escondidas), mas reverte ao valor anterior; valores fora da faixa são automaticamente limitados ao máximo da unidade atual.',
                '**Sincronização bidirecional**: arrastar o controle atualiza o campo; digitar um número move o controle; trocar de unidade converte o valor automaticamente (por exemplo, 2 mensagens/min = 120 mensagens/hora).',
                '0 = não falar proativamente de forma alguma (nem o temporizador é criado). O valor do controle **é a taxa-alvo real**, sem redução secreta por algum intervalo fixo. Acima de 20 mensagens/min o valor muda para cor de alerta e exibe um aviso sobre o custo de chamadas ao modelo.',
                'Se uma unidade resultar em menos de 1 mensagem (por exemplo, 1 mensagem/dia com a escala «minutos»), é exibido claramente «**menos de 1 mensagem/minuto**», sem a falsa impressão de «0 mensagem/minuto».',
              ],
            },
            '**Animações do menu de clique direito visíveis e ajustáveis (v3.0.3, correção da animação ineficaz na v3.0.5)**: duração padrão elevada de 0,14s para **0,20s**, com amplitude maior (`scale 0.96→1` + deslocamento). **Corrigido na v3.0.5 (terceiro relato do usuário, confirmado no nível de renderização)**: a causa raiz era `prefers-reduced-motion`, acionado quando o sistema «Configurações → Acessibilidade → Efeitos visuais → Animar controles» estava desligado — a v3.0.4 reduziu a duração para 0,01ms, ainda equivalente a «sem animação» a olho nu. Desta vez, menu e bolhas foram **retirados completamente dessa media query** (mantendo apenas o desligamento das animações infinitas de pulsação / passeio), de modo que a abertura e o recolhimento lineares são visíveis mesmo com «Reduzir animações» ativo no sistema; ao clicar em um item do menu, **a animação de recolhimento termina antes de executar a ação**. Em «Configurações → Temas e aparência → Configurações avançadas → Grupos de animação → Ajustes finos do mascote» é possível ajustar separadamente a duração do menu, a duração da bolha, a permanência base (padrão 3s) / o acréscimo a cada 20 caracteres (padrão 1s) / o limite (padrão 10s), totalizando 5 controles deslizantes, visíveis apenas no nível «Personalizado»; ao desligar o grupo «Animações de personagens de secretária», este bloco fica acinzentado com explicação.',
            '**Bolhas com animação de recolhimento e duração proporcional ao texto (v3.0.3, animação confirmada visível na v3.0.5)**: as bolhas do mascote agora têm animação **de abertura + permanência + recolhimento** (linear). O tempo de permanência é calculado pelo número de caracteres exibidos: até 20 caracteres → 3 segundos, +1 segundo a cada 20 caracteres extras, máximo de 10 segundos (os três parâmetros são ajustáveis). Uma nova mensagem interrompe a bolha anterior e reinicia a animação; textos longos são truncados por ponto de código, sem cortar emojis ao meio.',
            '**Sincronização bidirecional do zoom no palco e ampliação sem borrão (v3.0.3; reescrita em canal único na v3.0.12)**: arrastar «Tamanho do modelo» ou usar a roda no palco faz o personagem na área de trabalho **crescer e diminuir em sincronia** (a partir da v3.0.12 a sincronização ocorre **uma única vez ao soltar / confirmar**, e o mascote deixa de acompanhar em tempo real durante o arraste — preço necessário para eliminar a cintilação de dois canais); inversamente, usar a roda na área de trabalho atualiza o controle do palco. A ampliação no palco não fica mais embaçada — a renderização passou a reamostrar no tamanho final (resolução 3D / Live2D aumenta com a escala), seguindo a mesma via nítida do mascote na área de trabalho. A faixa de escala foi unificada em **0,6~5,0** (ampliada de 2,0 para 500% na v3.0.10). **Correção adicional na v3.0.12**: com o palco ampliado, o topo / a esquerda eram cortados e não havia como rolar até lá — o contêiner de rolagem passou a centralizar com segurança e permite alcançar as bordas até em 5×, sem cintilar ao arrastar. **Correção adicional na v3.0.13**: após ampliar, girar o modelo também permite rolar até a cabeça e os pés, sem desenhar fora dos limites do palco.',
            '**Origem dos materiais**: importe apenas modelos sobre os quais você tenha licença ou uso comercial permitido. O Nianyu não embute nenhum personagem, textura ou áudio de terceiros; os materiais importados são renderizados apenas localmente e não são enviados para fora.',
          ],
        },
      ],
    },
    {
      id: 'guide-sidebar',
      title: 'Recolhimento da barra lateral de chats',
      kw: ['barra lateral', 'recolher', 'ocultar', 'restaurar', 'chat em tela cheia'],
      body: [
        { type: 'p', text: 'O botão ««» no cabeçalho da lista de chats recolhe a lista, deixando a área de conversa ocupar a página inteira.' },
        {
          type: 'ul',
          items: [
            'Após recolher, aparece um botão «›» na parte inferior da coluna de ícones de navegação à esquerda (abaixo do ícone de Configurações) para restaurar.',
          ],
        },
      ],
    },
    {
      id: 'guide-launch',
      title: 'Inicialização automática com o sistema',
      kw: ['iniciar com o sistema', 'autoinício', 'inicialização', 'launch', 'boot'],
      body: [
        { type: 'p', text: 'O interruptor «Iniciar automaticamente com o sistema» em «Configurações → Geral» (ativado por padrão).' },
        {
          type: 'ul',
          items: [
            'Executa o Nianyu automaticamente após o login no sistema; se desligado, é preciso iniciar manualmente.',
          ],
        },
      ],
    },
    {
      id: 'guide-stats',
      title: 'Tela de estatísticas',
      kw: ['estatísticas', 'token', 'consumo', 'stats', 'valor do vínculo', 'gráfico de pizza', 'favorito', 'afeição', 'companhia', 'estimativa', 'ausente', 'arquivado', 'origem', 'estágio do relacionamento', 'diário do grupo'],
      body: [
        { type: 'p', text: '«📊 Estatísticas» à esquerda reúne o consumo de Tokens e as estatísticas dos personagens. As quatro visões — global / personagem / modelo / por mensagem — derivam do mesmo livro-razão de Tokens, com critérios consistentes.' },
        {
          type: 'ul',
          items: [
            'Bloco de personagens: valor do vínculo + rótulo de categoria do relacionamento. O valor do vínculo (0~1000, um nível a cada 100 pontos) entra no Prompt do chat como «estágio de relacionamento de longo prazo», independente da afeição e do humor atuais, sem sobrescrever um ao outro; ao atingir 100, a barra de progresso do aviso enche e sobe para Lv.2.',
            '**Contexto do diário do grupo com limite definido (v3.0.40)**: no chat em grupo são injetadas no máximo 8 mensagens / 1600 caracteres de comentários e resumos do diário por escopo de visibilidade do personagem, até 2 por entrada, ordenados de forma estável por data (mais recentes primeiro); a recuperação sob demanda por menção em chats individuais permanece inalterada.',
            'Ranking de uso de modelos: ordenado pelo total acumulado de Tokens por modelo, **incluindo todos os modelos e o histórico arquivado** (desativar ou excluir um modelo mantém a atribuição histórica, e chamadas internas também contam para o volume realmente usado).',
            '**Decomposição por origem (v3.0.38)**: a página de estatísticas exibe a proporção em cinco categorias — real (`api`) / total do gateway (`gateway_total`) / estimado (`estimated`) / ausente (`missing`) / legado (`legacy`) — e lista separadamente «Não atribuído (chamadas internas, incluídas no total acumulado de Tokens)» e «Arquivado (não entra nas estatísticas atuais)».',
            '**Identificação de origem por mensagem**: após os Tokens de cada mensagem é indicada a origem — real exibido diretamente, estimado `~N (estimado)`, ausente `—`, legado `(legado)`; idêntico na janela principal e na mini.',
            '**Critério de exclusão**: ao apagar um chat, os lançamentos vão para o arquivo e o histórico de chamadas de modelo é preservado (incluindo o arquivado), enquanto o total acumulado de Tokens e as estatísticas por personagem diminuem; o backup exportado inclui os registros de Tokens e as estatísticas podem ser restauradas na importação.',
          ],
        },
        { type: 'h', text: 'Gráfico de pizza de Tokens e seu personagem favorito' },
        {
          type: 'ul',
          items: [
            '**Gráfico de pizza de Tokens**: mostra a proporção de consumo por personagem, agrupando abaixo de 10% em «Outros»; clique no gráfico para abrir a lista completa; as cores acompanham o tema. Ao entrar na tela de estatísticas o gráfico é reproduzido uma vez, voltando a animar somente quando os Tokens mudarem de verdade (houve conversa).',
            '**Seu personagem favorito**: cartão no topo da tela de estatísticas, com maior peso visual; exibe nome, avatar, tempo de companhia, gênero, Tokens e assinatura. Clique em ✎ no canto superior direito para abrir a edição e definir profissão / personalidade / hobbies / nacionalidade / escolaridade / prato favorito (cada um ≤60 caracteres), gênero (masculino / feminino / não informar) e assinatura (multilinha, ≤120 caracteres); só «Salvar» aplica as alterações, e trocar de personagem limpa esses campos. Sem nada definido, aparece um grande sinal de +, que permite escolher diretamente um personagem. O seletor exibe 5 personagens por tela, com roda do mouse ou arraste da barra lateral para ver mais.',
            '**Ranking de afeição / tempo de companhia**: em caso de empate em afeição, prevalece quem acompanhou por mais tempo; persistindo o empate, ordem alfabética; a interface principal mostra apenas os cinco primeiros, e um clique abre a lista completa.',
          ],
        },
      ],
    },
    {
      id: 'guide-search',
      title: 'Pesquisa nas Configurações e navegação em páginas secundárias',
      kw: ['pesquisa', 'buscar', 'configurações', 'search', 'página secundária', 'voltar'],
      body: [
        { type: 'p', text: 'A caixa de pesquisa no topo da página de Configurações cobre todas as opções (inclusive os itens dentro da página secundária de Gerenciamento de Modelos).' },
        {
          type: 'ul',
          items: [
            'Os candidatos são ordenados por relevância com destaque dos acertos; clique ou pressione Enter para entrar automaticamente na página secundária correspondente, rolar até o item e destacá-lo.',
            '**Pesquisas recentes (corrigido na v3.0.35)**: ao focar com o campo vazio, aparecem as 5 pesquisas mais recentes; ao clicar em um item, a palavra-chave entra na caixa e o painel de candidatos permanece estável, com Enter disponível para navegar, sem mais «aparece e recolhe». A causa raiz era o borbulhamento de mousedown no item do histórico, que acionava o fechamento por clique externo no painel recém-montado; agora o borbulhamento é bloqueado, mantendo a defesa anterior de atraso de 150ms cancelável ao perder o foco.',
            'O botão de voltar das páginas secundárias de fonte / cartão de personagem / gerenciamento de modelos fica fixo à direita do nome da página; clicar novamente no ícone «Configurações» à esquerda retorna direto à tela principal de Configurações.',
          ],
        },
      ],
    },
    {
      id: 'guide-model-compat',
      title: 'Compatibilidade de modelos de personagens de secretária (VRM / GLB / Live2D)',
      kw: ['vrm', 'glb', 'gltf', 'modelo', '3d', 'live2d', 'cubism', 'ilustração', 'svg', 'compactado', 'zip', 'nome chinês', 'japonês', 'borrado', 'parado', 'piscar', 'respirar'],
      body: [
        { type: 'p', text: 'A partir da v3.0.6, a compatibilidade dos personagens de secretária com pacotes de modelos comuns foi aprimorada de forma sistemática.' },
        {
          type: 'ul',
          items: [
            '**VRM agora se move**: os VRM importados na área de trabalho apresentam **respiração visível (peito se ergue ao inspirar), rotação e aceno da cabeça, balanço natural dos braços, leve deslocamento do centro de gravidade e piscar natural** (aprimorado na v3.0.7: na v3.0.6 a amplitude era pequena e só se via o piscar) — sem exigir animações embutidas no modelo e sem ser uma imagem fixa. Expressões e sincronia labial são associadas pelos nomes realmente suportados pelo modelo, incluindo denominações não padronizadas de VRM0 antigo como «Blink / Joy / Angry».',
            '**Área de trabalho sem borrão (v3.0.6; passou a renderização 1:1 na v3.0.12)**: versões antigas renderizavam com supersampling ≥1,5×; a partir da v3.0.12 o personagem é desenhado em uma caixa de layout 1:1 e a janela fica fisicamente maior, com multiplicador de resolução constante 1 (pr=dpr, ou seja, 1:1 com a tela), sem realocar framebuffer a cada nível de zoom — ficando nítido e sem cintilar.',
            '**Formatos e codificações**: suporte a VRM 0.x/1.0, GLB/GLTF, Live2D Cubism 4/2 e ilustrações PNG/JPG/WebP/GIF/APNG/AVIF/SVG; nomes de arquivo em chinês (GBK) e japonês (Shift_JIS/CP932) dentro de zip são reconhecidos corretamente, sem perda de texturas. Arrastar um único arquivo `.model3.json`, `.model.json` ou imagem também importa corretamente. GLB com múltiplas animações seleciona automaticamente o trecho em repouso/loop; **a partir da v3.0.34 é possível informar opcionalmente `idleClip`** para especificar com precisão o trecho de animação em repouso, mantendo o fallback anterior se não houver correspondência.',
            '**Anotação de capacidades e melhorias de compatibilidade (v3.0.34 / v3.0.36)**: o painel do personagem identifica pela extensão de entrada — GIF / APNG «reprodução em loop, sem pausa nem controle de quadros» e SVG «scripts desativados, geralmente estático». A partir da v3.0.36 há suporte a sequências de quadros, FBX / OBJ / DAE / USDZ, máquina de estados de múltiplas animações em GLB, motion proativo de Live2D, clips próprios de VRM e um sandbox de scripts autorizado e desativado por padrão (veja a seção 65).',
            '**Ainda não suportado**: FBX / OBJ / DAE / BLEND / USDZ (exibe aviso claro, sem travar nem dar tela branca); Live2D exige Cubism Core/runtime fornecidos por você; limite de 800MB por pacote e até 8 níveis de diretório na varredura.',
          ],
        },
      ],
    },
    {
      id: 'guide-about',
      title: 'Sobre o Nianyu (slogan / versão / GitHub)',
      kw: ['sobre', 'nianyu', 'versão', 'autor', 'Qianfang', 'github', 'slogan', 'tudo pode ser conversado', 'sentimentos encontram eco'],
      body: [
        { type: 'p', text: 'Abre em «Ajuda → Sobre o Nianyu» ou no rodapé da página de Configurações. Após a reformulação da v3.0.4, o texto mantém apenas **«Tudo pode ser conversado; os sentimentos encontram eco»** — a antiga apresentação longa foi removida; **v3.0.5** retirou a borda e o fundo ao redor do slogan e o ponto final.' },
        {
          type: 'ul',
          items: [
            'A página tem como destaque visual o logotipo da marca + linha de ênfase pulsante + cartão do slogan, exibindo abaixo o autor **Qianfang** e o **selo da versão atual**.',
            'Oferece um **botão do GitHub** que abre diretamente a página do projeto https://github.com/qufang888/Nianyu-Chat (se o link externo falhar, degrada silenciosamente sem afetar a janela).',
            'Todas as cores seguem as variáveis do tema e são legíveis nas 14 paletas; a animação da linha de ênfase obedece ao interruptor de animações das Configurações e degrada automaticamente para estática com «Reduzir animações» no sistema.',
            '**Corrigido na v3.0.5**: a janela Sobre é uma máscara que cobre a tela inteira; antes, com ela aberta, usar o menu de clique direito do mascote para «Vincular conversa / Abrir palco do personagem / Gerenciar personagens» não respondia (a interface ficava bloqueada pela máscara); agora essas três ações fecham automaticamente a janela Sobre e navegam normalmente.',
          ],
        },
      ],
    },
    {
      id: 'guide-update',
      title: 'Atualizações do software (verificação automática / download do instalador)',
      kw: ['atualização', 'atualizar', 'versão', 'verificar atualizações', 'atualização automática', 'baixar atualização', 'github', 'update', 'upgrade', 'version', 'release'],
      body: [
        { type: 'p', text: 'O Nianyu verifica automaticamente se há versões novas e pode baixar o instalador diretamente do GitHub.' },
        {
          type: 'ul',
          items: [
            'Verificação automática: uma vez cerca de 8 segundos após iniciar (pode ser desligada nas Configurações) e depois a cada 6 horas; lê apenas o número da versão no GitHub, sem enviar dados locais.',
            'Aviso: ao encontrar uma versão nova, aparece uma faixa no topo do chat (número da versão + Baixar / Abrir página de lançamento / × Ignorar esta versão); clicar em × ignora apenas aquela versão, e uma versão mais nova continua avisando. A partir da v2.3.48 também aparece uma janela de atualização na interface principal (uma vez por versão; a verificação manual não a abre), e é possível desligar definitivamente os avisos nas Configurações (tanto a janela quanto a faixa deixam de aparecer, sem afetar a verificação manual).',
            'Download: o instalador é baixado em streaming para a pasta «Downloads» do sistema (primeiro grava um arquivo temporário .part e depois renomeia), exibindo porcentagem e tamanho recebido; ativar «Baixar automaticamente ao encontrar nova versão» inicia o download sozinho.',
            'Instalação: após concluir o download, é possível «Abrir pasta» ou «Instalar agora e sair» (chama o instalador do sistema e fecha o Nianyu automaticamente para evitar bloqueio de arquivos).',
            'Caminho nas Configurações: Configurações → Geral → «Atualizações do software»; traz a versão atual, verificar atualizações, opções de download/instalação e três interruptores: «Verificar atualizações ao iniciar» (ligado por padrão), «Baixar automaticamente ao encontrar nova versão» (desligado por padrão) e «Desligar avisos de atualização» (desligado por padrão).',
          ],
        },
      ],
    },
    {
      id: 'guide-backup',
      title: 'Backup e restauração de dados',
      kw: ['backup', 'restauração', 'dados', 'backup', 'redefinir', 'caminho', 'log'],
      body: [
        { type: 'p', text: 'Os dados do Nianyu ficam no seu computador e podem ser copiados e restaurados manualmente.' },
        {
          type: 'ul',
          items: [
            '**Novo sistema de backup no v3.0.67**: no topo de Configurações → Backup e restauração, «Formato do novo backup» oferece duas opções — (1) **Backup portátil (padrão, recomendado)**: criptografado com a chave integrada (chave única derivada de sal aleatório por arquivo); crie no PC A, copie para o PC B e solte na janela do Nianyu (ou clique em «Importar backup» no assistente inicial / configurações) e confirme uma vez para restaurar — **sem senha nem arquivo de chave**; (2) **Backup seguro (senha)**: gera uma senha de uso único de 24 caracteres exibida apenas uma vez; restaurar em outro PC exige essa senha. Ambos são cifras AES-256-GCM completas que ferramentas comuns não conseguem abrir. O limite do backup portátil é que qualquer pessoa com o Nianyu e o arquivo pode restaurá-lo; use o backup seguro se precisar evitar isso. As configurações e o assistente inicial têm os botões «Converter para portátil» e «Converter para seguro» — ZIP antigo em texto puro, v2 seguro e v3 portátil **convertem entre si** (salva em arquivo novo, origem intacta; ZIP antigo também restaura direto; v2→v3 pede a senha original, v3→v2 exibe uma nova senha).',
            'Em «Backup» nas Configurações é possível criar/restaurar backups ou exportar um pacote compactado; há suporte a diretório de dados e diretório de backup personalizados.',
            'A partir da v3.0.19, o backup criado é v2 portátil: o programa gera uma senha descartável de 24 caracteres, exibida uma única vez em uma janela própria após a criação, com opção de copiar; depois de fechada não pode mais ser consultada e, se esquecida, não há recuperação. A chave derivada da senha encapsula apenas a chave mestra, e o pacote nunca contém nianyu-master.key em texto aberto; para trocar de computador basta a senha.',
            'O backup v2 é um estado completo: todo o diretório de dados (personagens, conversas e histórico, imagens/vídeos de mensagens, memórias, Momentos, diários e resumos de comentários, nós da história, todas as configurações e chaves de modelos) + userData/skills.json e diretório de habilidades + proactive-nhpp.json + custom-sounds/ + character-runtime/; o contêiner é dividido nas partições data/ e userdata/.',
            'As configurações locais da máquina path-config.json, custom-data-path.txt, nianyu-master.key, tts-cache e .nyenc.tmp não entram no pacote nem são sobrescritas, sendo mantidas por cada máquina após a troca.',
            'Entrada de restauração: escolha o arquivo na página de Configurações ou arraste um .NY diretamente para a janela principal / minijanela (outros tipos de arquivo continuam seguindo a Importação rápida). No v2, lê-se primeiro a versão sem senha; se for superior, aparece uma confirmação própria; em seguida informe a senha descartável para restaurar tudo e reiniciar. Senha incorreta / pacote adulterado gera apenas erro no lugar, sem nenhuma alteração nos dados nem reinício.',
            'Backup v1 .NY (v3.0.18 e anteriores) é restaurado na mesma máquina pelo método antigo com a chave local; entre dispositivos ainda é preciso copiar nianyu-master.key; zips antigos em texto aberto são restaurados diretamente e o produto do conversor continua sendo v1, também exigindo a chave entre máquinas. Somente o v2 garante equivalência total.',
            'O nome do arquivo de backup inclui a versão do programa no momento da criação: NianyuBackup_v3.0.19_20261125_163045_123ab9c.ny; zips antigos em texto aberto também podem ser convertidos com «Converter backup ZIP antigo», gerando _converted.ny no mesmo diretório, sem modificar o ZIP original.',
            'Ao restaurar um backup criado por uma versão mais recente, aparece primeiro um aviso de que «pode ser incompatível» e a recomendação de atualizar o software; só após confirmar é que a restauração prossegue (backups antigos não têm manifesto de versão e não exibem aviso).',
            '«Redefinir configurações» limpa apenas as preferências; «Excluir todos os dados» apaga todos os dados locais — use com cuidado.',
            'O log de erros pode ser consultado e exportado nas Configurações; a sobreposição de erro do modelo informa causa e solução conforme o idioma.',
            '**Exportação de uma única categoria de dados (novidade da v3.0.1-beta.2)**: cartões de personagem / livros do mundo / biblioteca de regras / memórias / histórico de chats podem ser exportados separadamente em JSON compatível com SillyTavern a partir de cada interface — editor de personagem, editor de livro do mundo, editor de regras (item individual) e página «Regras» da biblioteca (todos), painel de memória e menu «⋯» da janela de chat — facilitando levar os dados a outros programas ou arquivá-los localmente.',
          ],
        },
      ],
    },
    {
      id: 'guide-stories',
      title: 'Barra lateral de nós da história (posição no primeiro quadro / abertura ancorada no ícone)',
      kw: ['nós da história', 'linha de história', 'barra lateral', 'linha divisória', 'primeiro quadro', 'salto', 'abrir', 'âncora do ícone', 'memória de posição', 'stories', 'arrastar', 'animação'],
      body: [
        { type: 'p', text: 'Ao ativar «Linha de história» em «Outras ações» do chat, aparece o ícone «Nós da história» à **esquerda** do chat; clique com o botão direito em qualquer mensagem para «Marcar como nó da história» e passe o mouse sobre o ícone para abrir a barra com todos os nós (clique para saltar até a mensagem correspondente).' },
        {
          type: 'ul',
          items: [
            '**No primeiro quadro, já abaixo da linha divisória (v3.0.1-beta.11)**: na inicialização a frio, ao abrir o programa, trocar de chat ou abrir a minijanela, o ícone **já nasce fixamente abaixo da linha divisória** (entre a barra de chats e a janela superior de mensagens proativas / valor do vínculo + barra de TTS); nunca aparece no meio da divisória nem salta para baixo quando o mouse passa ou ao clicar. Antes, como a barra era renderizada condicionalmente a partir de um resultado assíncrono e os limites do primeiro quadro não eram fixados, o ícone era desenhado sobre a divisória e só pulava para a posição correta após interação.',
            '**Abertura a partir do ícone (v3.0.1-beta.11)**: o painel segue o mesmo estilo do painel da fila de solicitações, **ancorado no ícone de nós da história**, com leve escala + fade-in (`transform-origin` fixado no lado do ícone, `scale(0.92) → 1` + `opacity 0 → 1`), em vez de deslizar de longe por trás. O eixo de escala fica no lado do ícone e, ao recolher, o painel se contrai em direção ao ícone + fade-out, **sem jamais travar no meio do ícone**; a amplitude da escala é sutil, não «começa minúsculo e depois cresce».',
            '**Memória de posição**: a posição vertical ajustada ao arrastar o ícone para cima/baixo continua sendo lembrada (`storiesDockTop`), sem reset ao trocar de chat ou abrir um novo; **a posição lembrada participa do posicionamento já no primeiro quadro** (tanto a janela principal quanto a mini leem das Configurações de forma síncrona), eliminando o retorno assíncrono após renderizar e a segunda movimentação nos caminhos normais de inicialização; apenas no caso extremo de as Configurações serem lidas depois de a barra estar pronta, uma única correção ocorre antes do paint entre duas posições válidas (ambas abaixo da divisória), e a posição final é sempre correta, sem voltar ao meio da divisória; os limites superior e inferior são calculados dinamicamente por referências da interface: o topo para abaixo da linha inferior da faixa «Mensagens proativas / Valor do vínculo» e o fundo para acima da linha superior da fileira de ícones sobre a caixa de entrada.',
            '**Intenção ao passar o mouse**: se o painel abrir pelo hover e o cursor nunca entrar nele, ele se recolhe automaticamente após 1,5 segundo; uma vez dentro, permanece aberto e se recolhe imediatamente ao sair da barra; durante o arraste ou a edição de renomeação nunca se recolhe automaticamente.',
            '**Interruptor de animação**: as animações de abrir / recolher são controladas pelo seletor de três níveis «Temas e aparência → Animações», enquadradas no **grupo «① Expandir / recolher painéis»** das configurações avançadas, podendo ser ligadas/desligadas separadamente; o multiplicador «Velocidade das animações» também se aplica (duração multiplicada pelo fator). O comportamento é idêntico na janela principal e na minijanela.',
          ],
        },
      ],
    },
    {
      id: 'guide-queue',
      title: 'Fila de solicitações (visualização do enfileiramento QPS)',
      kw: ['fila', 'enfileirar', 'qps', 'limite de velocidade', 'queue', 'colado na borda', 'reordenar', 'contagem regressiva'],
      body: [
        { type: 'p', text: 'A borda direita da interface principal ganhou um ícone de fila colado à borda, que mostra em tempo real as filas QPS de cada modelo (v2.3.46).' },
        {
          type: 'ul',
          items: [
            'Ícone colado na borda: por padrão junto à borda direita da interface principal, **podendo ser arrastado apenas para cima e para baixo ao longo dessa borda** (posição lembrada automaticamente); exibe 🕒 e o selo com o total na fila, ficando semitransparente quando não há nada pendente.',
            'Clicar no ícone abre o painel completo da fila (**animação linear**); clicar novamente ou em × recolhe; **o painel se retrai automaticamente 1,5 segundo depois de o mouse sair** (voltar sobre ele cancela imediatamente), com animação de transição tanto ao abrir quanto ao recolher.',
            'As filas de modelos diferentes são **exibidas em abas separadas**, sem interferir entre si, com contagem independente.',
            'Reordenação manual: **arraste os itens** ou use ↑↓ para alterar a ordem de envio, e o processo principal libera as solicitações na nova ordem; enquanto o item da frente está em contagem regressiva, aparece «Contagem regressiva» e ele fica travado, sem poder ser movido.',
            'A minijanela e a bola flutuante não oferecem este painel, mas suas solicitações também participam da fila.',
          ],
        },
      ],
    },
    {
      id: 'guide-diary',
      title: 'Diário (identidade atual e visibilidade para a IA)',
      kw: ['diário', 'identidade atual', 'visível', 'comentário', 'resumo', 'pesquisa', 'etiqueta', 'histórico', 'diary', 'journal', 'privacy', 'search'],
      body: [
        {
          type: 'ul',
          items: [
            'Acesse «📔 Diário» na barra lateral. O topo mostra «Identidade atual (nome da identidade)», seguindo por padrão a identidade em uso em «Configurações → Meu cartão de identidade»; também é possível usar o menu suspenso «Identidade do diário» ao lado para alternar temporariamente para qualquer identidade própria nesta página (v3.0.23). A troca vale apenas durante esta sessão na página do diário; ao reiniciar ou sair e voltar, retorna à «Identidade atual», sem alterar as Configurações; a troca limpa rascunhos não salvos para evitar gravar na identidade errada. Diários antigos (inclusive os deixados por identidades excluídas) são automaticamente atribuídos à identidade atual, preservando o corpo, os comentários da IA e os resumos.',
            'Sem nenhuma identidade própria, aparece o aviso «Crie uma identidade antes de escrever um diário», com o botão «Criar identidade nas Configurações» que leva à seção de identidades e a destaca. O fundo da página usa cor de tema opaca e, ao maximizar, o editor e a caixa de texto acompanham a janela (v3.0.23); as cores compartilham a mesma opção «Aparência da caixa de entrada» do chat.',
            'Novos diários nascem com «Permitir comentários de IA» desligado e lista de personagens visíveis vazia: o conteúdo fica apenas no seu computador, sem rede, sem entrar no contexto da IA, em resumos ou na memória — é um diário comum.',
            '«Permitir comentários de IA» e «Personagens visíveis» operam em conjunto: com o interruptor geral desligado, toda a área de seleção fica acinzentada e aparece «🔒 Apenas local · invisível para a IA»; marcar personagens não tem efeito.',
            'Ligado o interruptor geral, é possível marcar por diário quais personagens de IA podem vê-lo (com Selecionar todos / Limpar). Ao salvar com a lista não vazia, gera-se automaticamente um comentário para cada personagem da lista; também é possível clicar em «Regenerar comentários de IA» manualmente. Os comentários seguem a ficha, o humor e a afeição do personagem: afeição alta + humor positivo geram acolhimento e empatia; afeição baixa ou humor negativo podem gerar ausência de comentário ou respostas mais ríspidas, sendo ambos resultados válidos.',
            'Nas Configurações, «Resumo automático de diários pela IA» vem desligado por padrão; é possível clicar manualmente em «Resumir este diário com IA» na página do diário. Os resumos são gravados por personagem em uma coleção independente da memória dos chats.',
            'Conversas posteriores injetam apenas comentários / resumos já gerados e ainda visíveis no momento; o corpo do diário nunca entra no prompt; personagens fora da lista respondem «não sei» sobre aquela entrada. Remover um personagem, desligar o interruptor ou alterar o corpo invalida imediatamente os produtos correspondentes; remarcar não restaura automaticamente, exigindo regeneração manual. O histórico de mensagens não é reescrito, mas não é mais citado nas rodadas seguintes.',
            '(v3.0.24) A lista de personagens visíveis passou a ser uma área rolável independente de 240px de altura, com Selecionar todos / Limpar fixos no topo e nomes longos exibidos por completo ao passar o mouse; mesmo com muitos personagens, o editor não é apertado.',
            '(v3.0.24) O horário dos comentários é configurado por personagem em «Configurações → Diário e privacidade → Horário dos comentários»: no modo normal é possível escolher hora aleatória dentro de uma faixa, alguns minutos após salvar ou hora fixa diária; no modo NHPP há um arquivo de estado de diário independente, sem afetar as mensagens proativas dos chats. Personagens sem configuração continuam comentando logo após salvar.',
            '(v3.0.24) É possível responder diretamente sob um comentário e manter uma conversa de várias rodadas: a IA complementa apenas uma rodada para cada nova resposta sua, sem disparar mensagens em sequência; se a geração falhar, clique no aviso para tentar de novo. «Regenerar comentários de IA» pede confirmação antes e revoga o comentário antigo junto com toda a conversa.',
            '(v3.0.24) No modo silencioso, comentários e respostas continuam sendo gerados e salvos, apenas sem exibir avisos nem tocar som; ativar «Não perturbe» das mensagens proativas afeta apenas o ritmo do NHPP, sendo coisa distinta do modo silencioso.',
            '(v3.0.25) Resumos e comentários não se sobrescrevem: resumir novamente troca apenas o resumo antigo daquele personagem, mantendo intactos os comentários e toda a sequência de respostas; regenerar comentários também troca apenas a sequência correspondente, preservando o resumo.',
            '(v3.0.25) Após enviar uma resposta, a caixa de entrada é limpa imediatamente, sem esperar a IA terminar; se a geração falhar, o texto original volta para a caixa com aviso para tentar novamente. O painel de edição rola internamente em janelas pequenas, mantendo Salvar / Cancelar sempre acessíveis.',
            '(v3.0.25) Ao mencionar um diário no chat comum (pelo título, dizendo «este / aquele diário» ou «no diário…»), a IA recorda principalmente o resumo daquela entrada, usando comentários e respostas como fallback se o resumo não existir; o corpo do diário nunca entra na conversa.',
            '(v3.0.26) Em temas escuros, o texto da barra de pesquisa, dos resultados, do destaque de acerto e das bolhas piscantes atingiu padrão de legibilidade nítida; o piscar ocorre em apenas um lugar por vez, e ao saltar para a mensagem pisca só a bolha, não a linha inteira.',
            '(v3.0.26) Após trocar a identidade do chat, o personagem passa a chamá-lo pela nova identidade nas próximas respostas, sem reescrever mensagens antigas; o novo efeito «Brilho da bolha» pode ser desligado separadamente nas configurações avançadas.',
            '(v3.0.26) Ao mencionar um diário no chat (título, «este / aquele diário», «o diário diz…» etc.), a IA lê sob demanda o resumo ou os comentários visíveis; sem menção, nenhum conteúdo do diário é carregado, sem consumo extra de tokens.',
            '(v3.0.27) O resumo traz apenas os pontos principais do diário, sem incluir a ficha do personagem nem frases como «para facilitar a resposta»; a caixa de texto e o «Permitir comentários de IA» nunca se sobrepõem em nenhuma proporção, com espaçamento mínimo de 8px.',
            '(v3.0.27) Tanto chats individuais quanto em grupo já suportam recuperação sob demanda: ao mencionar explicitamente um diário, são injetados resumos apenas dos membros atualmente visíveis; alterar título / data / personagens visíveis não invalida, só alterar o corpo invalida; continua invisível entre identidades.',
            '(v3.0.25) «Resumo automático de diários pela IA» vem ativado por padrão: salvar um diário gera automaticamente o resumo, sem resumir novamente entradas não alteradas; pode ser desligado nas Configurações. Desmarcar um personagem afeta apenas respostas futuras, e os comentários / respostas / resumos existentes ficam congelados no último estado, ainda citáveis no chat.',
            '(v3.0.25) Regenerar comentários / respostas substitui a sequência antiga, sem acumular. Abaixo de cada cartão de diário aparecem o modo de comentário de cada personagem, o próximo horário previsto e a contagem regressiva em tempo real, com estados claros para Enviado / Aguardando resposta / Avaliação dinâmica NHPP.',
            '(v3.0.30) A pesquisa de diários foi amplamente aprimorada: a caixa permite alternar entre «Tudo / Apenas título / Apenas conteúdo / Apenas etiquetas»; o painel «Pesquisa avançada» vem recolhido por padrão e, ao abrir, permite múltiplas palavras com AND/OR, termos de exclusão, intervalo de datas e atalhos de tempo, filtro por etiqueta e ordenação. A entrada passa por debounce de 280ms e as condições aparecem como chips, removíveis individualmente ou todos de uma vez. A caixa também aceita palavras separadas por espaço, frases exatas entre aspas duplas e termos excluídos com -, sem precisar decorar sintaxe para usar os controles.',
            '(v3.0.30) Os resultados aparecem em cartões com data, título, selo do local do acerto, relevância, trecho correspondente destacado e contexto; acertos no corpo são exibidos ao redor do trecho, não do início; clicar no cartão abre a edição e tenta localizar o parágrafo do acerto, e ao voltar à lista preservam-se as condições de pesquisa e a posição de rolagem. 20 resultados por página, com opção de carregar mais.',
            '(v3.0.30) O editor ganhou entrada de etiquetas: Enter ou vírgula adiciona, até 10 etiquetas de até 24 caracteres cada, e diários antigos sem etiqueta seguem normais. O histórico de pesquisa fica apenas localmente com os 20 termos mais recentes (removíveis um a um / limpos), sem gravar corpo nem resultados e sem upload. Atalhos: Ctrl/Cmd+Shift+F foca a caixa de pesquisa, Ctrl/Cmd+Shift+X limpa todas as condições e Escape fecha primeiro o histórico e depois o painel avançado.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3029',
      title: 'Correções e acabamento da v3.0.29',
      kw: ['teste de conexão', 'sonda', 'detecção de capacidades', 'falso sucesso', 'mensagem de erro', 'ajuda', 'barra de ferramentas', 'hover', 'interruptor', 'cartão de notificação', 'sombra', 'tema', 'v3.0.29', 'probe', 'tooltip', 'notify'],
      body: [
        {
          type: 'ul',
          items: [
            '**Teste de conexão e sondas de capacidade não dão mais falso sucesso**: o teste verifica primeiro os erros estruturados retornados pelo provedor (401 / 403 / 429 / 5xx / falha de rede) e, quando falha, mostra o código de erro, o código de status e os detalhes; respostas vazias ou marcadores como «Desculpe / Erro» também não contam mais como sucesso. As sondas marcam «Indeterminado» em respostas 2xx vazias e «não suportado» quando o corpo traz `error`, sem exibir como disponíveis recursos que não funcionam.',
            '**Ajuda acrescentada para erros desconhecidos**: o diagnóstico «Outros erros» e a sugestão de fallback agora acrescentam, abaixo das etapas de tratamento, uma frase para copiar os detalhes do erro e perguntar a um assistente de IA (como ChatGPT ou DeepSeek) como resolver (a interface em inglês também traz a orientação correspondente).',
            '**Barra de ferramentas mostra o estado ao passar o mouse**: na interface principal e na minijanela, a dica ao passar o mouse sobre «Imagem de cena» e «Pesquisa na internet» exibe «Imagem de cena: ligada/desligada» e «Pesquisa na internet: ligada/desligada»; durante a pesquisa ou em caso de falha, o estado continua tendo prioridade.',
            '**Cartões de notificação sem sombra e adaptados a todos os temas**: os cartões de aviso em segundo plano perderam todas as sombras externas e internas, passando a usar contorno e camadas de cor de fundo; cada tema tem paleta própria (incluindo gradientes aura) e o contraste entre texto e fundo atende a WCAG AA ≥4,5:1.',
          ],
        },
      ],
    },
    {
      id: 'guide-encryption',
      title: 'Criptografia local e limites de segurança do backup',
      kw: ['criptografia', 'backup', 'chave', 'segurança', 'encrypt', 'backup', 'key'],
      body: [
        {
          type: 'ul',
          items: [
            'Dados textuais estruturados locais (store.json, settings.json, diary.json, errors.json, matches/*.json, skills.json, proactive-nhpp.json) e mídia binária (imagens de chat, avatares de personagens/identidades, imagens dos Momentos, imagens/vídeos gerados, materiais de personagens) usam uniformemente criptografia transparente AES-256-GCM, com chave gerada automaticamente pela própria máquina e salva em userData/nianyu-master.key; abrir esses arquivos no Bloco de Notas ou em um visualizador de imagens não mostra texto legível nem imagens.',
            'Na primeira inicialização após atualizar para a 3.0.18, os dados em texto aberto existentes são criptografados atomicamente em disco; se falhar, o original é preservado sem bloquear a inicialização; inicializações repetidas não criptografam novamente.',
            'O backup é um contêiner binário próprio do Nianyu (número mágico NYENC001 + IV + AuthTag + texto cifrado), com extensão .ny em disco (.NY na interface); o primeiro byte é N, não PK, e utilitários genéricos de descompactação não o abrem; backup / restauração com um clique no programa e restauração direta de zips antigos em texto aberto funcionam normalmente, e a pré-visualização de versão lê tanto o formato novo quanto o antigo.',
            'Configurações → Backup e restauração oferece o «Conversor de formato de backup antigo»: escolha um backup .zip antigo em texto aberto para gerar _converted.ny no mesmo diretório, sem modificar o ZIP original; o .ny convertido pode ser restaurado e ter a versão pré-visualizada diretamente.',
            'Limite de segurança: dados locais e backups usam criptografia transparente AES-256-GCM, com chave gerada automaticamente e guardada no diretório de dados do usuário, sem exigir ação do usuário. A criptografia impede a leitura direta em texto aberto, mas não protege contra quem já obteve acesso ao computador inteiro. Backups v2 criados a partir da v3.0.19 encapsulam a chave mestra com uma senha descartável, bastando a senha para restaurar entre dispositivos; backups v1 e produtos do conversor ainda exigem copiar também userData/nianyu-master.key entre dispositivos; guarde com cuidado sua senha / chave e seus backups.',
            'Exceções explicitamente não criptografadas (todas podem ser regeneradas ou não contêm privacidade): dataDir/tts-cache/*.mp3|*.wav (cache derivado de áudio TTS), userData/custom-sounds/* (sons fornecidos pelo usuário), userData/character-runtime/* (scripts de runtime Live2D/VRM); path-config.json / custom-data-path.txt contêm apenas configuração de caminhos. Fora isso, todos os dados locais são criptografados.',
          ],
        },
      ],
    },
    {
      id: 'guide-feature-v3030',
      title: 'Recursos de habilidades, ferramentas de plugins e hora do chat',
      kw: ['habilidade', 'recursos', 'plugin', 'ferramenta', 'hora', 'Consultor de Amor', 'base de conhecimento', 'fluxo de trabalho', 'skill', 'plugin', 'tool', 'chat time', 'goutou'],
      body: [
        { type: 'p', text: 'As habilidades continuam fazendo apenas injeção de prompt, sem executar scripts; recursos de texto puro importados são selecionados em pequenos trechos conforme a conversa atual e injetados junto, com o motivo de falha de carregamento visível. Os estados de chamada se dividem em descoberta, seleção, execução/injeção, resultado e erro.' },
        {
          type: 'ul',
          items: [
            'Modelos com suporte a chamada de ferramentas podem usar simultaneamente ferramentas MCP e ferramentas HTTP controladas de plugins ativados; as ferramentas de plugins precisam corresponder à lista de permissão de URLs e passar pela validação de parâmetros, e o ponto de entrada JS do plugin nunca é executado.',
            'Configurações → Exibição da hora no chat permite escolher limiares de agrupamento de 1, 5, 10, 30 ou 60 minutos: a hora aparece somente quando a diferença em relação à mensagem anterior atinge o limiar, independentemente de quem enviou. A hora continua logo abaixo do avatar, em formato de 24 horas; ao mudar de dia aparece um separador de data. A alteração vale imediatamente para o histórico.',
            'Configurações → Plugins → O plugin completo «Consultor de Amor» oferece base de conhecimento exclusiva (importação txt / md / json, segmentação, etiquetas, recuperação sob demanda, rastreabilidade de fonte, isolamento de escopo), quatro ferramentas reais, fluxos de várias etapas, seleção de modelo e registro de execuções. A habilidade integrada original é mantida; gravar no perfil exige consentimento explícito, e em situações de crise a prioridade é o encaminhamento seguro.',
            'A base de conhecimento e os perfis são salvos separadamente em arquivos criptografados próprios, goutou-knowledge.json e goutou-profiles.json; é possível importar, excluir ou reconstruir o índice a qualquer momento na página de Configurações.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3031',
      title: 'Atualizador, temas, fontes, backup e arraste de janela da v3.0.31',
      kw: ['atualizador', 'verificação', 'sha256', 'tema', 'Névoa Violeta', 'fonte', 'importar', 'backup', 'conversão', 'zip', 'arrastar', 'maximizar', 'histórico de pesquisa', 'configurações', 'Qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            'Atualizador corrigido quanto a falsos alertas de falha ao obter .sha256: distingue tempo limite de conexão, leitura ociosa, status HTTP, arquivo de verificação ausente e divergência de hash; só faz nova tentativa com espera limitada para erros de rede recuperáveis. Com a verificação ausente ou divergente, a instalação nunca é feita — a verificação SHA-256 jamais foi desativada.',
            'A troca de tema passou a ser uma transição suave síncrona de uma única camada em 0,3 segundo, ainda controlada pelo seletor de três níveis de animação; na primeira inicialização o tema padrão passou a «Névoa Violeta», sem sobrescrever preferências já salvas.',
            'Configurações → Estilo da fonte permite trocar a fonte; após importar arquivos TTF / OTF / WOFF / WOFF2 / TTC, aparece o aviso «Fonte adicionada com sucesso; acesse Configurações e atualize as definições de fonte para concluir a alteração.». A importação não muda a fonte atual na hora: é preciso selecionar manualmente a nova fonte nas Configurações para que valha; cada fonte tem no máximo 20MB, com limite de 30 arquivos.',
            'A pesquisa nas Configurações lembra as 5 e até 20 consultas mais recentes; por padrão exibe 5 candidatos e, quando há mais, clique em «Expandir todos os candidatos (há mais N)» para ver tudo, com área expansível de até 70vh.',
            'Backup e restauração: backups .ny novos podem ser importados diretamente; zips antigos podem ser importados com compatibilidade (analisados, convertidos e restaurados) ou convertidos antes com «Converter para backup novo», gerando um arquivo independente e uma senha descartável. O ZIP original não é alterado; o relatório lista explicitamente os dados que o formato antigo nunca incluiu e que não podem ser migrados (habilidades, agendamento de mensagens proativas, sons personalizados, bibliotecas de execução de personagens, configuração local de caminhos), não se tratando de perda na análise. A senha é exibida apenas uma vez — guarde-a bem.',
            'Arrastar a barra de título de uma janela maximizada a restaura automaticamente para janela comum e continua acompanhando o cursor; um limiar de 3px evita conflito com clique simples/duplo, e por 300ms após restaurar o duplo clique é suprimido. Arraste comum, botões da janela e maximizar/restaurar por duplo clique permanecem inalterados; em múltiplos monitores e DPIs diferentes, a posição é limitada à área de trabalho do monitor, sem multiplicar escalas manualmente.',
            'Assinatura desta versão: Qianfang.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3032',
      title: 'Correções de cursor único e gradiente do texto dos temas na v3.0.32',
      kw: ['cursor dinâmico', 'dois cursores', 'bola flutuante', 'cursor nativo', 'cursor único', 'texto do tema', 'gradiente', '0,3s', 'configuração inicial', 'Qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            'Corrigido o aparecimento de dois cursores ao mover com o cursor dinâmico ativado: na fase de fade-in o cursor nativo deixa de ser liberado por engano, e ao entrar na janela o ponteiro permanece estável como cursor único; ao parar, não ocorre mais o salto «primeiro dois, depois um».',
            'Corrigida a oscilação do cursor nativo sobre a bola flutuante junto com a persistência do cursor dinâmico: o ramo de restauração do nível de propriedade da janela da bola volta a estabelecer o bloqueio e a supressão do nativo, mantendo um único cursor por vez em todo o sistema ao entrar e sair.',
            'Alternar de tema ou o interruptor do cursor dinâmico não exige ação extra; não é mais necessário arrastar o mascote para «redefinir» o cursor. A posição segue rigorosamente as coordenadas do evento, sem lerp nem perseguição suavizada.',
            'A troca de tema nas páginas de configuração inicial e de Configurações agora conclui a transição suave de uma camada em 0,3 segundo no mesmo ritmo dos cartões de tema, sem simplificar a animação; continua sujeita ao seletor de três níveis e, com animações desligadas, o texto acompanha imediatamente.',
            'Assinatura desta versão: Qianfang.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3033',
      title: 'Correções de texto dos temas, voltar ao fundo, configuração inicial e Ilusão de vidro na v3.0.33',
      kw: ['texto do tema', 'gradiente', 'voltar ao fundo', 'configuração inicial', 'modelo', 'Ilusão de vidro', 'opacidade', 'contraste', 'Qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            'Todo o texto dos temas passou a usar uniformemente a transição de 0,3 segundo a partir do nó raiz: textos e controles da página de Configurações, do assistente de configuração inicial, da interface principal, das janelas modais, da minijanela e da bola flutuante mudam no mesmo ritmo, sem «atraso meio segundo» nem mistura com mudanças instantâneas; o conteúdo da animação não foi simplificado e continua sob o seletor de três níveis.',
            'O botão «Voltar ao fundo» se oculta imediatamente ao ser clicado durante o período de entrada com desfoque, sem deixar um resíduo semitransparente preso na borda superior da caixa de entrada; quando totalmente visível, não fica mais embaçado.',
            'Página de configuração inicial: é possível fechá-la diretamente quando já houver uma configuração de modelo utilizável; sem modelos utilizáveis, ela ainda alerta e retorna à etapa de modelos. Pressionar Esc segue a mesma regra do botão fechar, e clicar na máscara continua sem fechar por engano.',
            'O tema «Ilusão de vidro» passou a usar uma superfície escura opaca, tornando legíveis os textos da lista de chats, da página de Configurações, da minijanela, das janelas modais e do painel da bola flutuante; ao lado do nome do tema há a anotação «(com bug a corrigir)».',
            'Assinatura desta versão: Qianfang.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3034',
      title: 'Som padrão, correções de pesquisa, adaptação de temas e compatibilidade do mascote na v3.0.34',
      kw: ['Lingyin', 'Lingyin', 'efeito sonoro', 'tema padrão', 'Beta', 'cursor dinâmico', 'pesquisa recente', 'recolhimento de candidatos', 'menu de clique direito', 'vidro fosco', 'WCAG', 'som de erro', 'GIF', 'APNG', 'SVG', 'idleClip', 'Qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            '**Efeito sonoro padrão «Lingyin»**: o tema de áudio local distribuído junto foi renomeado para «Lingyin» (Lingyin), definido como padrão de fábrica e ativado por padrão; as preferências já salvas de usuários antigos não são sobrescritas. «Lingyin» cobre apenas as três categorias erro / clique / aviso de mensagem; som de janela modal / som de abertura da mini / som de envio continuam usando o clássico padrão.',
            '**Anotação (Beta) no título do cursor dinâmico**: a opção «Cursor Canvas dinâmico» recebeu o sufixo « (Beta)» nas dez línguas, sem traduzir o sufixo; a funcionalidade em si não mudou.',
            '**Correção da pesquisa nas Configurações**: ao clicar em um item de «Pesquisas recentes», o painel de candidatos permanece estável, sem «aparecer e recolher» — o fechamento por perda de foco após 150ms agora pode ser cancelado ao focar ou clicar no item do histórico.',
            '**Adaptação de tema do mascote**: nas 14 paletas, menu de clique direito, bolhas e nome acompanham as cores do tema; no estado de vidro fosco, a cor do painel do tema é misturada a 92% para garantir opacidade, com contraste de texto WCAG AA e cadeia de cores de ênfase aura preservada.',
            '**Som de erro complementado**: a sobreposição de erro do modelo agora também toca o som de erro, consistente com a janela global de erro e o limite de erro; a janela de confirmação deixou de tocar o som de modal (removido na v3.0.40).',
            '**Compatibilidade do mascote ampliada**: GIF / APNG são anotados como «reprodução em loop, sem pausa / controle de quadros» e SVG como «scripts desativados, geralmente estático»; GLB aceita o `idleClip` opcional para especificar com exatidão o trecho de animação em repouso. A partir da v3.0.36 há sequências de quadros, FBX / OBJ / DAE / USDZ, máquina de estados de múltiplas animações com cross-fade, motion proativo de Live2D, clips próprios de VRM e sandbox de scripts de terceiros desativado por padrão com autorização confirmada por personagem; `.blend` e similares continuam sem suporte, com aviso claro.',
            '**Infraestrutura de arraste não alterada nesta rodada**: os três sistemas de arraste, a base compartilhada, a ordem das janelas e a arbitragem do cursor permanecem inalterados.',
            'Assinatura desta versão: Qianfang.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3035',
      title: 'Correções de pesquisa e menu da bola flutuante, reforço do cursor único e sons Lingyin completos na v3.0.35',
      kw: ['pesquisa recente', 'Enter', 'recolhimento de candidatos', 'bola flutuante', 'menu de clique direito', 'colado na borda', 'dois cursores', 'backup antigo', 'Lingyin', 'efeito sonoro', 'Qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            '**Pesquisas recentes estáveis**: após clicar em um termo do histórico, o painel de candidatos não recolhe mais de imediato e Enter pode navegar; a causa raiz era o borbulhamento de mousedown no item do histórico, que disparava o fechamento por clique externo no painel recém-montado.',
            '**Menu de clique direito da bola flutuante não cobre a bola**: o menu evita simultaneamente a janela da bola e a do painel; junto às bordas abre preferencialmente do lado oposto à bola, e se todas as posições sobrepuserem, escolhe a de menor sobreposição.',
            '**Possível cursor duplo após importar backup antigo**: reforço da inicialização do bloqueio no lado da renderização, incluindo o glifo desenhável desta janela na condição de supressão do nativo; a infraestrutura compartilhada de arbitragem do cursor único não foi alterada. Este item aguarda verificação em GUI real.',
            '**Lingyin cobre todos os efeitos sonoros**: foram completados os três arquivos fornecidos pelo usuário para envio de mensagem / aviso de modal / abertura da mini, passando a cobrir todas as 6 categorias (8 arquivos mp3).',
            'Assinatura desta versão: Qianfang.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3036',
      title: 'Arraste responsivo, correção do cursor duplo na bola flutuante e compatibilidade ampliada do mascote na v3.0.36',
      kw: ['atraso no arraste', 'mola', 'amortecimento crítico', 'bola flutuante', 'dois cursores', 'cor de perigo', 'contraste', 'mascote', 'sequência de quadros', 'spritesheet', 'FBX', 'OBJ', 'DAE', 'USDZ', 'GLB', 'máquina de estados', 'cross-fade', 'Live2D', 'motion', 'VRM', 'clip', 'sandbox de scripts', 'pet.js', 'Qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            '**Correção do cursor duplo ao passar o mouse sobre a bola flutuante**: apenas no lado da janela da bola, a liberação do GATE passou a ocorrer em conjunto com o estado interativo; a janela principal / mini / mascote e a arbitragem compartilhada do cursor não sofreram alterações.',
            '**Arraste mais responsivo e prevenção de falhas**: a mola do mascote passou a amortecimento crítico (K=1800 / C=80); acrescentado fallback para perda de mouseup na barra de título; o encaixe da minijanela nas bordas foi integrado à gravação do arraste.',
            '**Cor de perigo em AA**: nova variável exclusiva para texto `--color-danger-ink`, garantindo ≥4,5:1 para textos de perigo nas 14 paletas.',
            '**Compatibilidade ampliada do mascote**: sequências de quadros / spritesheets; FBX / OBJ / DAE / USDZ; máquina de estados de múltiplas animações em GLB + cross-fade; motion proativo de Live2D; clips próprios de VRM; `pet.js` não é executado por padrão e só roda em sandbox isolado após autorização confirmada por personagem, com expressões / bolhas acionadas por mensagens da lista de permissão e bloqueio de conexões externas e de acesso à API do programa.',
            'Assinatura desta versão: Qianfang.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3037',
      title: 'Ajustes finais do portão de validação da v3.0.37',
      kw: ['portão de validação', 'bola flutuante', 'dois cursores', 'falso vermelho', 'área de trabalho limpa', 'Qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            '**Correção do portão de validação**: o script de verificação do cursor duplo da bola flutuante passou a validar a existência da correção e a consistência fora da área da bola, de modo que uma área de trabalho limpa após o lançamento não acuse falso vermelho; nenhum código do produto foi alterado.',
            'Assinatura desta versão: Qianfang.',
          ],
        },
      ],
    },

    {
      id: 'guide-v3070',
      title: 'v3.0.70 Arrasto mais estável, animações de recolhimento nas sobreposições e nova tentativa automática em instabilidades de rede',
      kw: ['arrastar', 'teleporte', 'engasgo', 'captura do ponteiro', 'buscar mensagens', 'evento aleatório', 'tutorial', 'importação rápida', 'animação de recolhimento', 'rede', 'repetição', 'ECONNRESET'],
      body: [
        {
          type: 'ul',
          items: [
            '**Arrasto mais estável (sem teleporte em arrastos rápidos)**: arrastar a barra de título das janelas principal/mini agora usa captura de ponteiro em nível de sistema. Durante arrastos rápidos, o fluxo de eventos não é mais interrompido quando o cursor sai brevemente dos limites da janela: a janela segue o cursor o tempo todo, sem travar nem pular. A sensação de arrasto (acompanhamento 1:1, latência zero) e o duplo clique para maximizar/restaurar permanecem inalterados.',
            '**Animações de recolhimento adicionadas às sobreposições (busca de mensagens, eventos aleatórios etc.)**: o painel “Buscar mensagens” da janela principal, a caixa de evento aleatório, o tutorial, a sobreposição de importação rápida de arquivos arrastados e a dica de arrasto de backup/restauração agora reproduzem uma animação de recolhimento linear de cerca de 160 ms antes de desaparecer, simétrica à entrada; todas são controladas pelo seletor mestre de animações (três modos) e pelo multiplicador de velocidade.',
            '**Nova tentativa automática em instabilidades de rede**: quando uma solicitação ao modelo falha antes de receber resposta por um erro de rede transitório (ex.: ECONNRESET, conexão interrompida), ela é repetida automaticamente até 2 vezes (com intervalos de cerca de 0,6 s / 1,2 s); eventos aleatórios e mensagens proativas não falham mais por uma única instabilidade. Após receber a resposta, a solicitação nunca é repetida, e a interrupção do usuário ou o tempo limite não geram novas tentativas.',
          ],
        },
      ],
    },
  ],
};

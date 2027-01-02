# FRANGOLOVE

Sistema de registro de ponto com **foto**, **localização (GPS)**, **relatórios em PDF** e dados no **Google Planilhas**.

| Parte | Onde fica | Para que serve |
|---|---|---|
| **Planilha** (`apps-script/Codigo.gs`) | Google Planilhas + Google Drive | Banco de dados. As fotos ficam numa pasta do Drive |
| **Site** (pasta `docs/`) | https://ermitajunior.github.io/FRANGOLOVE/ | Tela de ícones: bater ponto, funcionários, registros, horas, exportar, configurações |
| **APK** (pasta `app/`) | Celular ou tablet | Abre o site em tela cheia, com câmera e GPS liberados |

## O que acontece em cada batida de ponto
1. O funcionário digita o PIN e toca em OK.
2. O sistema **tira uma foto** pela câmera frontal e **pega a localização** do aparelho.
3. A batida é gravada na planilha com data e hora **do servidor do Google**, latitude, longitude, precisão e o link da foto.
4. A foto vai para a pasta **"Ponto FRANGOLOVE - Fotos"** no Google Drive. Uma miniatura fica na aba **Fotos**, para o site e os PDFs.

Logo após a batida aparece o **comprovante de registro de ponto** (empresa, funcionário, entrada/saída, data, hora, local, foto, nº do registro e **código de autenticação**). Botões:
- **WhatsApp:** abre o WhatsApp com o texto do comprovante para o celular cadastrado do funcionário (ou outro número digitado na hora).
- **Imagem:** gera o comprovante como foto (JPEG) e abre o compartilhamento do aparelho.

No tablet, o comprovante fecha sozinho depois de 1 minuto. O funcionário pode rever os comprovantes depois em **Meu Ponto** (tocando no dia). O código de autenticação é calculado pela planilha com uma chave secreta (aba Config), então serve para conferir se um comprovante é verdadeiro.

Em **Configurações** dá para escolher se a foto e o GPS são **obrigatórios**. Os dois vêm ligados. Com a opção ligada, o ponto não é registrado se a câmera ou a localização falhar.

## Correções com motivo
Toda **inclusão manual, correção ou exclusão** de batida pede um **motivo (observação)** obrigatório.
- Na inclusão e na correção, o motivo fica na coluna **Observação** da batida e aparece em Registros, nos PDFs, no CSV e no **Meu Ponto** do funcionário.
- Na exclusão, a batida sai da aba Registros, mas o motivo e os dados dela ficam guardados na aba **Historico**.
- A aba **Historico** registra todas as alterações feitas pelo administrador: quando, qual ação, de quem era a batida, como estava antes e o motivo.

## Relatórios
- **Registros:** lista de batidas com a miniatura da foto e o link **"Ver no mapa"**. Toque numa batida para ver a foto maior, abrir a original no Drive, corrigir ou excluir.
- **Exportar → Relatórios:** escolha o relatório, o formato (**PDF** ou **JPEG**) e toque em **Baixar** ou **Compartilhar** (abre a lista do aparelho: WhatsApp, e-mail, Google Drive...).
  - **Espelho de ponto:** uma página por funcionário com as batidas de cada dia, total de horas, observações e campos de assinatura.
  - **Batidas com foto e localização:** cada batida com a foto e as coordenadas (no PDF, clique na coordenada para abrir o mapa).
  - Em JPEG, todas as páginas saem numa única imagem, uma embaixo da outra.
- **Exportar → CSV:** planilhas para o Excel, incluindo observação, latitude, longitude, link do mapa e link da foto.

## Atualização automática
- **Site:** qualquer alteração na pasta `docs/` entra no ar sozinha em poucos minutos. O site confere a cada 10 minutos se mudou e recarrega quando ninguém está usando. O app sempre abre a versão mais nova.
- **APK:** qualquer alteração na pasta `app/` faz o GitHub gerar e publicar uma versão nova em **Releases**. Ao abrir, o app confere se existe versão mais nova e mostra **"Nova versão do app → Atualizar"**. O app **baixa a atualização sozinho** e o Android pergunta se deseja **substituir** o app atual. Na primeira vez, o Android pede para "Permitir desta fonte".
- Link fixo da última versão do APK: https://github.com/ermitajunior/FRANGOLOVE/releases/latest/download/FRANGOLOVE.apk

### Versão antiga instalada
As primeiras versões usavam o identificador `com.empresa.ponto`. A partir da versão 6, o app usa `com.frangolove.ponto` e **identifica sozinho a versão antiga**, pedindo para removê-la ("Remover app antigo"). Nenhum dado é perdido, porque os registros ficam na planilha.

### Chave de assinatura (para atualizar sem desinstalar)
O Android só **substitui** um app por uma versão nova se as duas tiverem a mesma assinatura. A chave fica guardada como *segredo* do GitHub, nunca no repositório, em **Settings → Secrets and variables → Actions**:
- `ASSINATURA_BASE64`: a chave (keystore, alias `ponto`) convertida em base64
- `ASSINATURA_SENHA`: a senha da chave

Guarde uma cópia da chave em local seguro: sem ela, não é possível publicar atualizações que instalem por cima.

## Atualizar o código da planilha
Sempre que o arquivo `apps-script/Codigo.gs` mudar:
1. Na planilha: **Extensões → Apps Script**. Apague tudo, cole o arquivo inteiro (a primeira linha precisa ser `/**`) e salve.
2. **Implantar → Gerenciar implantações → ✏️ → Versão: Nova versão → Implantar.** O link `/exec` continua o mesmo.
3. Se o Google pedir autorização (por exemplo, para salvar fotos no Drive), autorize: **Avançado → Acessar → Permitir**.

Planilhas criadas com a versão anterior são atualizadas sozinhas: as colunas novas são adicionadas ao cabeçalho e os registros antigos continuam valendo.

## Tela inicial e ícones
```
Tela inicial
├── Ponto
│   ├── Bater Ponto · Meu Ponto
│   └── Administrador 🔒 (Funcionários, Registros, Horas, Exportar, Configurações)
├── Tarefas
│   ├── Afazer Semanal             formulário ✅ Conferido / ❌ Não conferido por item e parte → WhatsApp
│   ├── Afazer Mensal              idem (listas em docs/modulos/rotinas.js, constante AFAZERES)
│   └── Controle 🔒                histórico: por formulário (quem fez, quando, resultado) e por tarefa
├── Lista de Compras               itens, marcar comprado, WhatsApp, trazer risco/falta do estoque
├── Estoque
│   ├── Check List                 quantidade ou "Falta" de cada item → WhatsApp com emojis
│   ├── Itens do Estoque 🔒        cadastro com política Máximo / Normal / Risco
│   └── Histórico de Check Lists 🔒
├── Caixa
│   ├── Abertura de Caixa          funcionário + senha do Ponto + valor
│   ├── Fechamento de Caixa        gastos (Gasto/Não gasto + valor + Dinheiro/Cartão + foto do comprovante), vendas (maquininha e dinheiro), valor final
│   └── Administração 🔒           histórico, fechar caixa aberto, correção de valores (com motivo) e conferência (check)
├── Equipamento p/ Manutenção
│   ├── Informar Problema          equipamento + problema + foto → WhatsApp
│   └── Controle 🔒                Equipamentos e Histórico (quantas vezes e em quais dias)
└── Delivery                       taxa de entrega por localidade (Cacoal Shopping)
```
🔒 = pede a senha do administrador (a mesma do Ponto). Ao sair da área, a senha é pedida de novo.

**Estoque — política de cores:** quantidade **≥ Máximo = verde**, **≤ Risco = vermelho forte**, entre os dois **= branco**. No WhatsApp (que não aceita cores) vão emojis: 🟢 Máximo · ⚪ Normal · 🔴 Risco · ⛔ Falta · ❓ Não verificado (item sem quantidade).

**Rotinas, Check List e Caixa** usam a lista de funcionários do Ponto: a pessoa se identifica com o próprio código de entrada.

**Meu Ponto:** o funcionário entra com o código de entrada e vê, sem poder alterar nada, horas do mês, total acumulado, meses, dias e comprovantes.

Os módulos ficam em `docs/modulos/` (um arquivo por ícone). Para criar outro ícone, siga o modelo de qualquer arquivo dessa pasta (`registrarModulo`) e inclua o `<script>` no fim do `docs/index.html`.

## iPhone e iPad
O sistema funciona no iPhone e no iPad pelo **Safari**, como um app, sem App Store:
1. Abra **https://ermitajunior.github.io/FRANGOLOVE/** no Safari.
2. Toque em **Compartilhar** (quadrado com seta para cima) → **Adicionar à Tela de Início** → **Adicionar**.
3. Abra pelo ícone da Frango Love. Ele roda em tela cheia e, no primeiro ponto, pede **câmera** e **localização** (permita).

O site mostra essas instruções sozinho quando é aberto num iPhone/iPad. Usa a mesma planilha dos aparelhos Android e se atualiza automaticamente.

## Primeiro uso
1. Abra o site, entre em **Ponto → Administrador** com o PIN **1234**, abra **Configurações** e troque o PIN do administrador.
2. Cadastre os funcionários em **Administrador → Funcionários**. Cada um precisa de um código de entrada (PIN) de 4 a 11 números — pode ser o CPF, por exemplo.
3. No tablet ou celular do ponto, instale o APK e **permita câmera e localização** quando o Android pedir. Deixe a localização do aparelho ligada.

## Estrutura
```
apps-script/Codigo.gs                  Banco de dados (cole no Apps Script da planilha)
docs/index.html                        Site (tela inicial com o ícone Ponto, que abre os 6 ícones)
docs/config.js                         Endereço do Apps Script e da planilha
docs/lib/                              Gerador de PDF (jsPDF, licença MIT)
app/                                   APK Android
app/src/main/res/values/strings.xml    Endereço do site e do repositório
.github/workflows/gerar-apk.yml        Gera e publica o APK automaticamente
index.html + .nojekyll                 Fazem o endereço principal abrir o site
```

## Privacidade e aspectos legais
- As fotos e a localização dos funcionários são dados pessoais (LGPD). Informe a equipe sobre a coleta e a finalidade, que é o controle de jornada.
- Para usar como ponto eletrônico oficial, confira as exigências da Portaria MTP nº 671/2021 (REP-P) com um contador ou advogado trabalhista.


## Escala dos funcionários (Ponto → Administrador → Escala)
- Escolha o funcionário e o mês, defina o horário padrão (1 ou 2 períodos) e o tempo de intervalo e toque nos dias de trabalho; dias sem marcação são folga. Toque num dia marcado para mudar o horário daquele dia.
- **Salvar escala** grava na aba `Escalas` da planilha (substitui a escala daquele mês). **Enviar no WhatsApp** manda a escala para o celular do funcionário.
- O comparativo mostra, dia a dia, cumprido, atraso, saída antecipada, falta, horas extras e dias trabalhados fora da escala.
- A tolerância (padrão 10 min) fica em Configurações.
- No **Meu Ponto**, o funcionário vê a escala do mês anterior, atual e seguinte, com os mesmos indicadores, e pode enviá-la no WhatsApp.
- O intervalo é descontado das horas previstas; se o funcionário fizer intervalo menor que o previsto (ou não bater o intervalo), aparece o aviso ☕.
- **Enviar escala**: escolha texto (WhatsApp), imagem JPEG ou PDF. O botão **Enviar escala de TODOS** gera um único arquivo do mês: JPEG com a tabela de todos, ou PDF com a tabela e o calendário de cada funcionário.
- **Fechamento de caixa salvo no aparelho**: tudo que é preenchido (valores, botões, textos e fotos) fica guardado no celular, por caixa aberto. Se fechar ou minimizar o app, basta escolher o funcionário e digitar a senha para continuar. Só é apagado pelo botão **Limpar tudo** ou quando o caixa é fechado.

## Login no app
- Ao abrir, o app pede o código de entrada. **Senha do administrador** = acesso total (as áreas administrativas não pedem senha de novo). **Código de um funcionário** = Ponto (Bater Ponto e Meu Ponto), Tarefas, Lista de Compras, Estoque (Check List), Caixa (Abertura e Fechamento), Manutenção (Informar Problema) e Delivery; as funções administrativas ficam ocultas.
- Fica logado no aparelho até tocar em **Sair**. Se o administrador trocar o código do funcionário (ou a senha do administrador), a sessão daquele aparelho é encerrada.
- Funcionário logado não digita o código de novo: o ponto vira um botão "Registrar ponto", o Meu Ponto abre direto e o Caixa/Tarefas/Check List já usam quem está logado.
- **Ícone Administrador** (tela inicial, só para o administrador): reúne todas as configurações e controles, separados por área — Geral, Ponto, Tarefas, Estoque, Caixa e Equipamento p/ Manutenção. As funções administrativas não aparecem mais dentro de cada módulo.
- **Vários administradores**: em Funcionários, marque "Administrador" no cadastro da pessoa. Ela entra no app com o próprio código e tem acesso total (e continua batendo ponto como funcionária). Desmarcando, a sessão dela é encerrada.

## Atualização automática da planilha (Apps Script)
No Apps Script fica só o **Carregador.gs** (colado uma única vez, com "Nova versão"). Ele busca o `apps-script/Codigo.gs` deste repositório, guarda uma cópia (cache de 5 min + arquivo no Google Drive) e roda. Toda mudança publicada aqui chega sozinha em até ~10 minutos, sem colar código e sem nova implantação. Se o GitHub estiver fora do ar ou o código novo tiver erro, a planilha continua com a última cópia boa. Em Administrador → Configurações Gerais aparecem o status e o botão **Atualizar planilha agora** (limpa a cópia em cache).
- **Check list → Lista de Compras**: ao finalizar o check list, itens em **risco** ou **falta** entram sozinhos na Lista de Compras com a quantidade sugerida para voltar ao estoque **normal** (normal − quantidade contada). Se o item já estiver pendente na lista, só atualiza a quantidade.
- **Excluir caixa** (Administrador → Administração do Caixa): botão 🗑 Excluir em cada lançamento, com motivo obrigatório. Apaga o caixa e os gastos dele; uma cópia completa fica na aba **CaixaExcluidos** e a exclusão é registrada no Histórico. As fotos dos comprovantes continuam no Drive.
- **Fotos no fechamento de caixa**: até **5 fotos por gasto** (inclusive "Outro"), tirando foto (📷) ou anexando da galeria (📎, várias de uma vez). Fotos da galeria são reduzidas antes do envio. No Drive, cada foto vira um arquivo; na planilha, a célula Comprovante tem um link por linha.
- **Histórico geral** (Administrador → Geral → Histórico): cada ação feita no app (ponto, caixa, estoque, compras, tarefas, escala, funcionários, configurações, entradas no app) fica registrada na aba **Atividades** com quem fez, o que fez, quando e detalhes. Filtros por período, pessoa, área e busca; envio pelo WhatsApp.
- **Horário de Rondônia**: a tela inicial mostra a data e o relógio ao vivo. Todo o app (telas, comprovantes, relatórios e planilha) usa o horário de Rondônia (America/Porto_Velho, UTC−4, sem horário de verão), mesmo que o celular esteja em outro fuso; o relógio é acertado pelo servidor do Google a cada 10 minutos.

## Layout (v29)
- Vermelho Frango Love como cor principal (verde só para "deu certo").
- Tela inicial: topo com logo, "Olá, Nome", data e relógio de Rondônia; cartão **Hoje** (escala do dia, batidas e botão Registrar entrada/saída) e, para o administrador, **Loja hoje** (quem está trabalhando e quem está escalado sem ponto); avisos clicáveis de pendências (caixa aberto, estoque em risco, check list do dia, caixas sem conferência, manutenção, lista de compras).
- Barra fixa embaixo: Início, Ponto, Caixa e Admin (administrador) ou Meu Ponto (funcionário).
- Ícone colorido da área no topo de cada tela; busca de configurações no Administrador; modo escuro (botão 🌙 no topo da tela inicial).
- Fechamento de caixa em 3 etapas (Gastos → Recebimentos → Conferir e fechar) com o dinheiro esperado sempre visível.
- **Painel do Caixa** (Administrador → Caixa): escolha o período (este mês, mês passado, 7/30 dias, este ano, ano passado ou datas) e veja quanto entrou (vendas), quanto saiu (gastos), quanto sobrou, comparação com o mesmo período anterior, onde mais gastou (barras por categoria), como recebeu (maquininha × dinheiro) e o gráfico dia a dia ou mês a mês. Resumo também pelo WhatsApp.

## Vendas (PDV)
- **Nova venda** (também no botão "Vender" da barra de baixo): produtos por categoria e busca, quantidade, observação por item, Balcão ou Delivery (taxa automática pela tabela do Delivery), desconto, pagamento em Dinheiro/Pix/Débito/Crédito (pode dividir) com cálculo de troco. Gera o nº do pedido do dia e o comprovante (não fiscal) pelo WhatsApp.
- **Sem internet**: a venda fica guardada no aparelho e é enviada sozinha quando a conexão volta (aviso no início e nas telas de venda).
- **Vendas do dia**: total, nº de pedidos, ticket médio, por forma de pagamento; detalhe de cada pedido; o administrador pode cancelar (com motivo — fica no Histórico).
- **Produtos** (Admin → Vendas (PDV)): nome, categoria, preço, ordem e ativo.
- **Integração**: no fechamento de caixa aparecem as vendas do PDV daquele caixa com o botão "Usar esses valores"; no Painel do Caixa aparecem os mais vendidos e o ticket médio.
- A nota fiscal (NFC-e) continua sendo emitida no sistema de nota da loja.
- **Imprimir comprovante do pedido** (botão 🖨 ao finalizar e em Vendas do dia): formato de cupom (80 mm ou 58 mm), com dados da loja (Configurações Gerais → Dados do comprovante), itens com código, totais, formas de pagamento e troco — sempre identificado como "não é documento fiscal".
  - **Computador** com a Epson instalada (a mesma da NFC-e): abra o site no Chrome e escolha a Epson na janela de impressão.
  - **Android**: "Impressoras do Android" (serviço de impressão) ou "Enviar PDF para o app da impressora" (Epson TM Print Assistant).
  - Em Vendas do dia → 🖨 Impressora deste aparelho: largura da bobina, imprimir sozinho ao finalizar e impressão de teste.
- **Observações no pedido**: na tela de pagamento cada item tem um campo de observação sempre visível (ex.: "retirar o milho") e há uma observação geral do pedido; ambas saem no comprovante impresso, no WhatsApp e em Vendas do dia.
- **Nova venda**: cada produto escolhido mostra − e + no próprio cartão (para tirar se o cliente desistir) e, abaixo dos produtos, a lista "Itens do pedido" com − e + e o subtotal; tocar na barra escura leva até a lista.
- **Produtos (admin)**: ícone também dentro de Vendas (PDV), visível só para o administrador. Em cada produto: 💲 Alterar valor (rápido), ✏️ Editar (nome, categoria, preço, ordem, ativo) e 🗑 Excluir (com confirmação; vendas antigas continuam no histórico). Busca por nome/categoria. Tudo fica no Histórico.
- **Aba Bebidas** na Nova venda (sempre visível). Vazia, mostra ao administrador o botão "+ Cadastrar em Bebidas" (a categoria já vem preenchida).
- **Nova venda em lista** (padrão): categorias com ícone na coluna lateral, produtos em lista com − quantidade + e código, pedido fixo embaixo com total e "Pagar", busca por nome ou código, "Próximo pedido: nº X". Em tablet/computador vira 3 colunas (categorias | produtos | pedido). Botão "Ver em cartões" volta ao layout anterior (escolha salva por aparelho).
- **Nova venda: modo teste / em operação** (Administrador → Vendas (PDV) → Produtos). Começa em **modo teste**: nada é gravado na planilha nem no caixa, pedidos numerados T-1, T-2… e comprovante marcado "VENDA DE TESTE". **Em operação**: só vende quem está com o caixa aberto, cada venda fica ligada ao caixa de quem vendeu, e o fechamento já vem preenchido com dinheiro, Pix, débito e crédito do PDV (travado). Para alterar: "Editar valores" + justificativa obrigatória, que aparece na Administração do caixa e no Histórico.
- **Comprovante: margem nas bordas** (Vendas do dia → 🖨 Impressora deste aparelho): padrão 6 mm (80 mm) / 4 mm (58 mm), ajustável de 3 a 10 mm, e tamanho da letra (pequena/normal/grande). Mais espaço no fim do cupom para não cortar o rodapé.
- **Via do pedido**: logo após o comprovante do cliente, na mesma impressão, sai a via com o nº do pedido grande, Balcão/Delivery, itens com quantidade e observações (sem preços). Liga/desliga em Vendas do dia → 🖨 Impressora deste aparelho (vem ligada). No PDF vai como 2ª página.
- **Corte entre as vias**: com "Cortar o papel entre as duas vias" ligado (padrão), a via do pedido começa em nova página e a Epson corta entre elas. No computador, nas Preferências de impressão da Epson: Corte do papel = "Cortar cada página" e Redução de papel = "Margem inferior" (para não sair papel em branco).
- **Caixa simplificado**: abrir o caixa na própria Nova venda (troco sugerido = sobra do último fechamento); barra "Caixa aberto" com **+ Gasto** (categoria, valor, dinheiro/cartão, até 5 fotos — grava na hora, aba GastosLancados) e **Fechar caixa** (com confirmação). Fechamento em uma tela: 1) gastos por categoria (lançados aparecem prontos; os outros "Lançar" ou "Não gastei"), 2) o funcionário **digita as vendas** (dinheiro/Pix/débito/crédito) sem ver o PDV, 3) conta a gaveta (justificativa só se faltar dinheiro). Ao fechar: resumo na tela, imprimir na Epson e WhatsApp. **Só o administrador** vê a comparação "funcionário informou × PDV registrou × diferença" na Administração do caixa.
- **Vendas do dia** agora é só do administrador (Administrador → Vendas (PDV)).
- **Fechamento**: botões "Fechar caixa" e "Fechar caixa e enviar no WhatsApp" (sem impressão). Depois de fechar, a funcionária vê "✅ Fechamento concluído" ou "⚠ Divergência de valor" com quanto faltou/passou nas vendas informadas e na gaveta; em seguida, lembrete para bater o ponto de saída.
- **Cupons de desconto** (Administrador → Vendas (PDV) → Cupons): código, % ou valor fixo, válido até (data) e limite de usos (ou sem limite). Na venda, o campo de desconto virou "Cupom de desconto": inválido / vencido ou fora do prazo / limite atingido mostram aviso. O desconto é conferido de novo na planilha, o uso é contado e a venda guarda o cupom (coluna Cupom). Aba Cupons na planilha.
- **Cupons vencidos / limite atingido** continuam na lista até o administrador excluir; botão "📅 Renovar" abre o cupom já na data (vencido) ou no limite (esgotado). Lista ordenada: ativos, limite atingido, vencidos, desativados.
- **Validade do cupom com data e hora** (horário de Rondônia). Cupons antigos só com data valem até 23:59 daquele dia.
- **Excluir venda** (Vendas do dia, só administrador): 🗑 em cada venda (e no detalhe), com justificativa obrigatória; cópia na aba VendasExcluidas, uso do cupom devolvido e registro no Histórico.
- **Vender = Caixa + Vendas**: um ícone só ("Vender", primeiro do Início e na barra de baixo) abre direto a Nova venda; abrir caixa, + Gasto e Fechar caixa ficam na barra do caixa. O ícone "Caixa" e as telas soltas de abertura/fechamento saíram dos menus. No Administrador, grupo único "Caixa e Vendas": Administração do Caixa, Painel do Caixa, Vendas do dia, Produtos e modo teste, Cupons de desconto.
- **Acerto com motoboys** (Delivery → Acerto com motoboys; Delivery agora tem "Taxas de entrega" e "Acerto"): na Nova venda Delivery escolhe-se bairro e motoboy (ou "definir depois"); a entrega entra sozinha com a taxa do bairro (aba Entregas). No acerto: entregas do dia por motoboy, total a pagar, lançar entrega manual (iFood etc.), definir motoboy, excluir com motivo, **Pagar** (dinheiro da gaveta ou Pix) — vira gasto "Taxa de motoboy" no caixa de quem pagou — e extrato no WhatsApp do motoboy. Venda cancelada/excluída cancela a entrega pendente. O fechamento do caixa mostra as entregas do dia (pago / a pagar, aviso se falta acertar) e o resumo do WhatsApp inclui as entregas. Lista de motoboys editável pelo administrador.
- Fechamento e resumo mostram as entregas só pelo total (sem nome do entregador); o gasto do acerto aparece como "Acerto de entregas".
- **Taxa do motoboy paga na hora ou a pagar**: na venda Delivery e no "+ Lançar entrega" é obrigatório escolher. Paga na hora → gasto "Taxa de motoboy" no caixa e a entrega some do acerto. A pagar → fica no Acerto (só pendências, de qualquer dia) e aparece no Início do administrador. Ao fechar o caixa com motoboy pendente: mensagem com os valores e botão "Enviar pendências no WhatsApp".
- **Motoboy digitado + telefone obrigatório**: na venda Delivery, no "+ Lançar entrega" e no "Quem entregou?" digita-se nome e telefone (sugere nomes já usados e preenche o telefone sozinho). Nome e telefone em branco = definir depois. Nome + telefone ficam salvos na lista de motoboys e em cada entrega (coluna "Telefone do motoboy"); o extrato vai para esse WhatsApp.
- **Histórico de corridas** (Delivery → Histórico de corridas): funcionário vê as corridas que lançou hoje; administrador vê de todos, escolhe o dia e filtra por funcionário (status paga / a pagar / cancelada, motoboy, telefone, quem lançou e quem pagou).
- **Acerto com motoboys só com caixa aberto** (funcionário): sem caixa, a tela fica travada com botão para abrir o caixa em Vender; a planilha também recusa lançar, pagar, definir ou excluir entrega sem caixa aberto. O administrador acessa sempre.
- **Pedidos pendentes**: toda venda finalizada entra em "📋 Pendentes" (último quadro da coluna de categorias, com a quantidade). A lista mostra nº, hora, há quantos minutos, Balcão/Delivery, valor, forma de pagamento, itens e observações. "Entregue" tira da lista (registra hora e quem); "Cancelar" exige a forma de devolução (estornado, dinheiro ou Pix) e o motivo — a venda fica cancelada e vai para o Histórico. Devolução em dinheiro de venda paga no Pix/cartão desconta do esperado na gaveta. No modo teste a lista fica só no aparelho. Colunas novas em Vendas: Situação do pedido, Entregue em, Entregue por, Devolução.
- **Pedidos pendentes para o administrador** (sem precisar de caixa): Administrador → Caixa e Vendas → Pedidos pendentes, e aviso "📋 N pedido(s) aguardando entrega" no Início. O administrador também pode marcar entregue ou cancelar.
- "Acerto com motoboys" agora se chama **Solicitação motoboy**. Os nomes de motoboy aparecem como botões (🛵 Samuel, 🛵 Igor…) abaixo do campo — um toque preenche nome e telefone (a lista de sugestões do Android ficava transparente).
- Botões de motoboy mostram só quem fez entrega nos **últimos 7 dias** (no máximo 6, mais recente primeiro). Quem não aparece pode ser digitado: o telefone é preenchido sozinho e ele volta para os botões.
- **Correção de data/hora**: a planilha do Google converte textos como "16:47" em hora (30/12/1899) e "28/12/2026 20:30" em data; o app passou a montar data e hora pelo momento gravado (fuso de Rondônia) em vendas, entregas, gastos, caixa, histórico, cupons, tarefas, compras, estoque e manutenção.
- **Reimprimir via da cozinha**: cada pedido pendente tem "🖨 Imprimir via da cozinha" — imprime só a via do pedido (nº grande, Balcão/Delivery, itens e observações, sem preço) marcada "(reimpressão HH:mm)". No celular, também como PDF de 1 página para o app da impressora.
- **Saída automática diária**: todas as contas (funcionários e administrador) saem sozinhas todo dia às 00:01, horário de Rondônia (confere a cada 30 s, ao abrir e ao voltar para o app). Rascunho do fechamento e caixa aberto não são afetados.
- **Numeração do pedido** contínua de 1 a 999 (não recomeça por dia); depois do 999 volta para o nº 1. Venda excluída não reaproveita o número. Pedidos de teste: T-1 a T-999.
- Número do pedido sempre com **3 dígitos** (001, 002… 999; teste T-001) em tela, comprovante, via da cozinha, pendentes, vendas do dia, entregas, WhatsApp e Histórico. Na planilha continua gravado como número.
- **Layout novo (v74):** Início com cartão "Meu turno" (ponto, caixa, pedidos pendentes, check list) e ícones menores 3 por linha; Pagamento com total e formas no topo, atalhos de troco (Exato/notas), cupom e observação recolhidos e botão "Finalizar venda · R$ X" fixo embaixo.
- **Ícones do início (v75):** ordem pelos mais usados (Vender, Delivery, Ponto, Tarefas, Estoque, Compras, Manutenção), nomes curtos e número em cima do ícone (pedidos pendentes, estoque em risco, tarefas abertas).
- **Pendentes no computador (v76):** em telas largas o botão Pendentes fica no topo da coluna de categorias, sempre à vista.
- **Pendentes no topo (v77):** botão Pendentes ao lado de "Ver em cartões" em todas as telas (saiu da coluna de categorias); no celular o botão de visualização mostra só o ícone.
- **Conexão e atualizar (v78):** ponto verde/amarelo/vermelho no topo mostra a conexão com a planilha (toque explica) e botão ⟳ recarrega a tela sem perder a venda em andamento.
- **Painel de vendas (v79, código 60):** Admin → Caixa e Vendas → Painel de vendas: hoje / 7 dias / 30 dias com comparação, vendas por hora ou por dia, mais vendidos, formas de pagamento, canal e atendente.
- **Bloqueio por aparelho (v80, código 61):** tentativas erradas de código ou senha bloqueiam só o aparelho que errou (10 min); um limite geral 5× maior continua como proteção.
- **Tema discreto (v81):** botão de modo claro/escuro virou um ícone pequeno em linha branca (lua/sol), ao lado do ponto de conexão; ponto, atualizar, tema e Sair ficam numa linha só.

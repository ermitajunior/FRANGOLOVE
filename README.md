# Ponto Empresa: registro de ponto com Google Planilhas

O sistema tem três partes que trabalham juntas:

| Parte | Onde fica | Para que serve |
|---|---|---|
| **Planilha** (`apps-script/Codigo.gs`) | Seu Google Drive | É o banco de dados: cada batida vira uma linha |
| **Site** (pasta `docs/`) | GitHub Pages (grátis) | Tela de ícones: bater ponto, funcionários, registros, horas, exportar |
| **APK** (pasta `app/`) | Celular ou tablet | Abre o site em tela cheia, como um aplicativo |

O ponto batido no tablet aparece **na hora** na planilha e no site, de qualquer lugar.

---

## Passo 1: Criar a planilha (banco de dados)

1. Acesse https://sheets.google.com e crie uma **planilha em branco**. Dê um nome, ex.: "Ponto Empresa".
2. No menu, clique em **Extensões → Apps Script**.
3. Apague tudo o que estiver no editor e **cole todo o conteúdo** do arquivo `apps-script/Codigo.gs`. Clique em 💾 **Salvar**.
4. Clique na ⚙️ engrenagem (Configurações do projeto) e confira o **Fuso horário**. Para Manaus, use `(GMT-04:00) Manaus`.
5. Volte ao editor (ícone `< >`). Na barra de cima, escolha a função **configurar** e clique em **▶ Executar**.
   - O Google vai pedir autorização: **Revisar permissões → escolha sua conta → Avançado → Acessar (não seguro) → Permitir**. O aviso aparece porque o script é seu e não foi publicado na loja do Google.
   - Volte à planilha: as abas **Funcionarios**, **Registros** e **Config** foram criadas.
6. Clique em **Implantar → Nova implantação**.
   - Em "Selecione o tipo", clique na engrenagem e escolha **App da Web**.
   - **Executar como:** Eu
   - **Quem pode acessar:** Qualquer pessoa
   - Clique em **Implantar** e **copie o URL do App da Web** (termina em `/exec`).

> Se um dia você alterar o `Codigo.gs`, use **Implantar → Gerenciar implantações → ✏️ editar → Versão: Nova versão → Implantar**. Assim o endereço continua o mesmo.

## Passo 2: Colocar o site no GitHub

1. Crie uma conta em https://github.com e um **repositório novo**, ex.: `ponto-empresa`. Para usar o GitHub Pages grátis, o repositório precisa ser **público** (os dados continuam protegidos na planilha, não no repositório).
2. Envie todos os arquivos desta pasta (**Add file → Upload files**).
3. No GitHub, abra o arquivo `docs/config.js`, clique no ✏️ lápis e cole o endereço do Apps Script entre as aspas:
   ```js
   scriptUrl: "https://script.google.com/macros/s/AKfy.../exec",
   ```
   Se quiser, cole também o endereço da planilha em `planilhaUrl`. Clique em **Commit changes**.
4. Vá em **Settings → Pages**. Em "Build and deployment", escolha **Deploy from a branch**, branch **main**, pasta **/docs**, e clique em **Save**.
5. Em 1 ou 2 minutos o site estará em: `https://SEU-USUARIO.github.io/ponto-empresa/`

**Primeiro uso:** entre em Configurações com o PIN **1234** e **troque o PIN do administrador**. Depois cadastre os funcionários.

O site já funciona em qualquer celular, tablet ou computador. No celular, use o menu do navegador → **Adicionar à tela inicial** para ter um ícone de app.

## Passo 3 (opcional): Gerar o APK

O APK é só uma "moldura" que abre o site em tela cheia e mantém a tela ligada.

1. No GitHub, edite `app/src/main/res/values/strings.xml` e troque o endereço:
   ```xml
   <string name="site_url" translatable="false">https://SEU-USUARIO.github.io/ponto-empresa/</string>
   ```
2. Ao salvar (Commit), o GitHub gera o APK sozinho. Abra a aba **Actions**, espere o processo "Gerar APK" ficar verde (3 a 5 min), clique nele e baixe **PontoEmpresa-apk** em *Artifacts*.
3. Instale o `app-debug.apk` no aparelho (Android 8.0 ou superior) e permita "instalar apps desconhecidos" quando o Android pedir.

> Se a aba Actions estiver vazia, confira se a pasta `.github/workflows` foi enviada. O upload pelo navegador às vezes esconde pastas que começam com ponto. Nesse caso, crie o arquivo em **Add file → Create new file** com o nome `.github/workflows/gerar-apk.yml` e cole o conteúdo.

---

## Como o sistema funciona

- **Bater ponto:** o funcionário digita o PIN. Entrada e saída se alternam sozinhas, e uma batida até 16 h depois da entrada conta como saída (cobre turnos noturnos). A **hora gravada é a do servidor do Google**, então mudar o relógio do tablet não altera o ponto. Bater duas vezes em menos de 1 minuto não duplica o registro.
- **Área do administrador** (Funcionários, Registros, Horas, Exportar, Configurações): protegida pelo PIN do administrador, conferido na planilha. Depois de 10 tentativas erradas, o acesso fica bloqueado por 10 minutos.
- **Correções** feitas pelo site ficam marcadas como "Ajustado: Sim" na planilha.
- **Funcionários desligados:** desmarque "Ativo" em vez de apagar, para manter o histórico.
- **Precisa de internet** para bater o ponto.

## Pegando os dados na planilha

A aba **Registros** tem uma linha por batida: `ID | Funcionário ID | Funcionário | Tipo | Data | Hora | Ajustado | Momento (ms)`.

- Pode filtrar, ordenar e criar gráficos à vontade.
- Para relatórios próprios, crie **outra aba** com fórmulas que leem a aba Registros. Por exemplo, para contar quantas batidas a Ana teve: `=CONT.SE(Registros!C:C; "Ana Souza")`.
- **Não mude a ordem das colunas nem o nome das abas**, porque o sistema depende delas.
- O Google guarda o histórico de versões da planilha (Arquivo → Histórico de versões), o que funciona como backup automático.

## Estrutura

```
apps-script/Codigo.gs        Banco de dados (cole no Apps Script da planilha)
docs/index.html              O site com os 6 ícones (GitHub Pages)
docs/config.js               Endereço do Apps Script  ← editar
app/                         APK Android (abre o site)
app/src/main/res/values/strings.xml   Endereço do site  ← editar
.github/workflows/gerar-apk.yml       Gera o APK automaticamente no GitHub
```

### Adicionar um novo ícone
No `docs/index.html`, acrescente uma linha na lista `MENU` e crie a `<section id="tela-...">` correspondente.

## Observação legal
Este sistema serve para controle interno. Para usar como ponto eletrônico oficial no Brasil, confira as exigências da Portaria MTP nº 671/2021 (REP-P) com um contador ou advogado trabalhista.

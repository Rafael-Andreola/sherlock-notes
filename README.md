# sherlock-notes

Caderno de detetive para desktop, usado ao lado de um jogo para ajudar a resolver enigmas. Tudo fica no seu computador: pistas, quadro de ligações e anotações.

Está em **alpha**: ainda em desenvolvimento, pode ter falhas. Faça cópias dos casos importantes. O modo de mesa para RPG (mestre e jogadores) é uma funcionalidade à parte, para depois.

## Funcionalidades

**Casos**

- Lista de casos como tela inicial: criar, abrir, reabrir os arquivados, excluir.
- Nome e ícone próprios para cada caso, e modo escuro.
- Backup: exportar um caso com as imagens para um arquivo `.zip` e importá-lo como um caso novo.

**Quadro de investigação**

- Textos, caixas e círculos, criados com um clique ou arrastando para definir o tamanho.
- Alfinetes ligados por linhas, que acompanham os itens presos neles, e desenho livre.
- Molduras nomeadas, que movem o que está dentro delas.
- Formatação nos textos: título, negrito, itálico, listas e tarefas que se marcam com um clique.
- Links entre objetos (`#id` ou `[nome](#id)`), com os textos relacionados no menu do botão direito.
- Busca nos textos, rótulos e legendas.
- Zoom, arrastar o quadro (também com o botão do meio), desfazer e refazer.
- Exportação do quadro inteiro como imagem (PNG) ou PDF.

**Imagens**

- Coladas com `Ctrl+V` ou arrastadas do computador, com moldura, legenda e X vermelho.
- Aba Imagens com todas as imagens do caso, para ampliar ou localizar no quadro.

**Captura**

- Copie um texto ou um print em qualquer programa e aperte `Ctrl+Alt+S`. A captura vai para a caixa de entrada, de onde é arrastada para o quadro. Dá para desligar na engrenagem.

**Atualizações**

- O app instalado baixa as versões novas e oferece reiniciar para atualizar; se preferir, instala ao fechar. Isso só funciona com o repositório público: enquanto for privado, baixe o instalador em Releases.

A lista completa de gestos está dentro do app, na página Funcionalidades.

## Atalhos

| Tecla | Ação |
| --- | --- |
| `S` | Selecionar |
| `T` | Texto |
| `C` / `O` | Forma: caixa ou círculo |
| `F` | Moldura |
| `A` | Alfinete |
| `L` | Linha |
| `D` | Desenho livre |
| `M` | Mover quadro |
| `Esc` | Cancelar e voltar para Selecionar |
| `Ctrl+F` | Buscar no caso |
| `Ctrl+C` / `Ctrl+V` | Copiar e colar objetos ou um print |
| `Delete` | Excluir a seleção |
| `Ctrl+Z` / `Ctrl+Y` | Desfazer e refazer |
| `Ctrl+clique` | Adicionar ou remover da seleção |
| `Shift+arrastar` | Selecionar uma área |
| `Ctrl+Alt+S` | Capturar o que foi copiado, mesmo de outro programa |

## Instalar

Baixe em [Releases](https://github.com/Rafael-Andreola/sherlock-notes/releases). Não é preciso ter Python nem Node.js.

- **Windows 10 ou 11 (64 bits):** execute `SherlockNotes-Setup-<versão>.exe`. O instalador não é assinado; se o Windows avisar, clique em **Mais informações** e em **Executar assim mesmo**.
- **Linux (64 bits):** marque `SherlockNotes-<versão>-x86_64.AppImage` como executável e abra. Essa versão ainda não foi testada em uso, e em sessões Wayland o atalho de captura pode não funcionar fora do app.

Os casos ficam em `%APPDATA%` (Windows) ou `~/.config` (Linux) e são mantidos ao atualizar.

## Desenvolvimento

Tecnologias: Python com FastAPI e SQLite no backend; Vue, TypeScript, Vite e Konva.js na interface; Electron no app desktop.

Pré-requisitos: Python 3.14 e Node.js 22 ou mais novo.

Preparar o ambiente (Windows):

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
npm install
npm install --prefix frontend
```

No Linux, o Python do ambiente é `.venv/bin/python`.

Rodar o app com atualização ao vivo da interface:

```powershell
npm run electron:dev
```

O backend inicia em `http://127.0.0.1:8000`, que precisa estar livre, e a interface vem do Vite em `http://127.0.0.1:5173`. Mudanças no backend exigem reiniciar o comando.

Rodar o app com a interface compilada:

```powershell
npm run electron
```

Nos dois casos, o banco e os arquivos ficam em `data/`, separados dos do app instalado.

Para o modo de mesa, pelo navegador (sem a entrada sem senha, depois de `npm run build:frontend`):

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port 8000 --reload
```

### Gerar os instaladores

```powershell
npm run electron:build
```

Gera o instalador do Windows em `dist-electron/`, com um Python portátil e as dependências do `requirements.txt` dentro. No Linux, `npm run electron:build:linux` gera o AppImage.

### Publicar uma versão

Atualize `version` no `package.json`, faça o commit e envie uma tag com o mesmo número. O GitHub Actions gera os instaladores e os publica em Releases; versões com sufixo, como `-alpha`, saem como pré-lançamento. Rodar o workflow Release à mão gera os arquivos sem publicar.

```powershell
git tag v0.1.0-alpha.4
```

```powershell
git push origin main v0.1.0-alpha.4
```

## APIs de casos

Disponíveis somente para o app desktop:

- `GET /api/cases`: lista os casos, do mais recente para o mais antigo.
- `POST /api/cases`: cria um caso com perfil local.
- `POST /api/cases/{case_id}/open`: abre um caso sem credenciais.
- `POST /api/cases/{case_id}/restore`: reabre um caso arquivado.
- `GET /api/cases/{case_id}/export`: baixa o caso e as imagens em um `.zip`.
- `POST /api/cases/import`: cria um caso novo a partir desse `.zip`.

## APIs de sessão

- `POST /api/sessions`: cria sessão e mestre.
- `POST /api/sessions/join`: entra em uma sessão.
- `POST /api/auth/login`: autentica participante.
- `POST /api/auth/logout`: encerra autenticação local.
- `GET /api/sessions/{session_id}/players`: lista participantes como mestre.
- `DELETE /api/sessions/{session_id}/players/{player_id}`: remove participante.
- `POST /api/sessions/{session_id}/close`: encerra sessão como mestre.

## Testes

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests -v
```

## Estrutura

```text
backend/     Backend FastAPI e testes
electron/    App desktop: janela, captura e atualizações
frontend/    Interface em Vue e TypeScript
  src/board/       Quadro em Konva
  src/components/  Barras, menus e painéis
  src/views/       Lista de casos, caso e entrada do modo de mesa
  src/services/    API, autenticação e diálogos
data/        Banco SQLite e arquivos enviados em desenvolvimento
docs/        Arquitetura e funcionalidades
scripts/     Utilitários de build e documentação
```

## Documentação

- [Especificação](investigation_app_especificacao.md)
- [Modo de mesa (futuro)](docs/features/table-mode/especificacao.md)
- [Arquitetura](docs/architecture/overview.md)
- [Configuração](docs/development/setup.md)
- [Feature de fundação](docs/features/foundation/README.md)
- [Modo solo](docs/features/solo-mode/README.md)
- [Gerenciamento de sessões](docs/features/session-management/README.md)
- [Quadro de investigação](docs/features/investigation-board/README.md)
- [Documento principal](docs/InvestigationApp.docx)

## Próximas etapas

1. Status, etiquetas, perguntas e hipóteses.
2. Extras.

## Licença

[MIT](LICENSE).

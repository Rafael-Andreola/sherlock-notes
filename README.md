# sherlock-notes

Caderno de detetive para desktop, usado ao lado de um jogo para ajudar a resolver enigmas. Tudo fica no seu computador: pistas, quadro de ligações e anotações.

O modo de mesa para RPG (mestre e jogadores) é uma funcionalidade à parte, para depois.

## Estado atual

A etapa 1 da especificação 2.0 (modo solo) está implementada: o app abre na lista de casos e entra em um caso sem pedir credenciais.

Já existe:

- App Electron que inicia o backend FastAPI em `127.0.0.1`.
- Lista de casos como tela inicial, com criar, abrir, arquivar e reabrir.
- Perfil local criado automaticamente em cada caso.
- Quadro Konva.js com texto, formas, alfinetes ligados por linhas, desenho livre, zoom, pan e desfazer.
- Imagens coladas com `Ctrl+V` ou arrastadas do computador, com moldura e legenda.
- Molduras nomeadas, que movem o que está dentro delas.
- Captura por atalho global (`Ctrl+Alt+S`) do que foi copiado, com caixa de entrada para levar ao quadro. Dá para desligar na engrenagem.
- Pistas com mesa própria, copiáveis para o quadro.
- Modo de mesa guardado: sessões, participantes e permissões, acessíveis pelo navegador.
- Persistência em SQLite com conflito por versão.
- Exportação do quadro inteiro como imagem (PNG) ou PDF.
- Backup: exportar um caso com as imagens para um arquivo `.zip` e importá-lo de volta.

Próximas etapas:

1. Status, etiquetas, busca, perguntas e hipóteses.
2. Extras.

## Tecnologias

- Python e FastAPI.
- SQLite.
- HTML, CSS e TypeScript.
- Vite.
- Konva.js.
- Uvicorn.
- pytest.

## Pré-requisitos

- Python 3.14 ou versão compatível.
- Node.js LTS. Uma distribuição portátil foi preparada em `tools/node/node-v26.15.1-win-x64/`.

## Instalação

### Backend

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
```

### Frontend

```powershell
$node = "$PWD\tools\node\node-v26.15.1-win-x64"
$env:PATH = "$node;$env:PATH"
Set-Location frontend
npm install
npm run build
Set-Location ..
```

## Executar

### Navegador local (modo de mesa)

Iniciado assim, o backend não oferece a entrada sem senha.

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port 8000 --reload
```

A aplicação ficará disponível em:

- `http://localhost:8000`
- `http://<IP-DO-HOST>:8000` para dispositivos na rede local.

### Aplicativo Electron

```powershell
$node = "$PWD\tools\node\node-v26.15.1-win-x64"
$env:PATH = "$node;$env:PATH"
npm install
npm run electron
```

O Electron inicia o backend FastAPI em uma porta local livre, espera o endpoint de saúde e abre a interface já compilada em uma janela nativa. Banco e uploads seguem isolados em `data/` durante o modo de desenvolvimento.

Para desenvolvimento com Vue HMR e atualização ao vivo:

```powershell
npm run electron:dev
```

O Electron inicia o backend em `http://127.0.0.1:8000`, que precisa estar livre, abre `http://127.0.0.1:5173` e o Vite encaminha `/api` para o backend. Mudanças no backend exigem reiniciar o comando.

### Instalador Windows

```powershell
npm run electron:build
```

Gera `dist-electron\SherlockNotes-Setup-<versão>.exe`. O comando baixa o Python portátil de python.org, instala nele as dependências do `requirements.txt` e o inclui no instalador, então quem instala não precisa de Python nem Node.js. Exige o Python 3.14 na máquina que gera o instalador. O ícone é `build/icon.png`, gerado por `scripts/generate_icon.py`.

### Publicar uma versão

Atualize `version` no `package.json`, faça o commit e envie uma tag com o mesmo número. O GitHub Actions gera o instalador e o publica em Releases; versões com sufixo, como `-alpha`, saem como pré-lançamento.

```powershell
git tag v0.1.0-alpha
```

```powershell
git push origin main v0.1.0-alpha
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

## Build do frontend

```powershell
$node = "$PWD\tools\node\node-v26.15.1-win-x64"
$env:PATH = "$node;$env:PATH"
Set-Location frontend
npm run build
Set-Location ..
```

O resultado será publicado em `frontend/dist/` e servido pelo FastAPI.

## Estrutura

```text
backend/     Backend FastAPI, configurações e testes
frontend/    Interface TypeScript e compilação Vite
  src/models/   Tipos de sessão, participante e quadro
  src/services/ API HTTP e armazenamento de autenticação
  src/views/    Lista de casos, caso e entrada do modo de mesa
  src/board/    Integração Konva e editor inline de texto
data/        Banco SQLite e arquivos enviados
docs/        Arquitetura, features e documento principal
scripts/     Utilitários de manutenção e documentação
tools/       Ferramentas portáteis locais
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

## Dados locais

- Banco SQLite: `data/database/investigation.db`
- Arquivos enviados: `data/uploads/`

Ambientes virtuais, builds, caches, logs, runtime Node portátil e arquivos persistentes locais são ignorados pelo Git. Mantenha esses itens fora de commits e backups devem ser realizados por fluxo específico da aplicação.

## Limitações atuais

- O atalho global captura o que foi copiado, não a tela.
- O instalador não é assinado, então o Windows avisa antes de executar.

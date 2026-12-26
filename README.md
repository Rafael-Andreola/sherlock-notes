<div align="center">

<img src="build/icon.png" alt="Ícone do Sherlock Notes" width="128">

# Sherlock Notes

**Caderno de detetive para desktop, usado ao lado de um jogo para ajudar a resolver enigmas.**

[![Versão](https://img.shields.io/github/v/release/Rafael-Andreola/sherlock-notes?label=vers%C3%A3o)](https://github.com/Rafael-Andreola/sherlock-notes/releases)
[![Licença](https://img.shields.io/github/license/Rafael-Andreola/sherlock-notes?label=licen%C3%A7a)](LICENSE)
![Plataformas](https://img.shields.io/badge/plataformas-Windows%20%7C%20Linux-blue)

[Baixar](https://github.com/Rafael-Andreola/sherlock-notes/releases) · [Reportar bug](https://github.com/Rafael-Andreola/sherlock-notes/issues/new?template=bug.yml) · [Pedir funcionalidade](https://github.com/Rafael-Andreola/sherlock-notes/issues/new?template=feature.yml) · [Contribuir](CONTRIBUTING.md)

</div>

Pistas, quadro de ligações e anotações em um só lugar, e tudo fica no seu computador.

> [!WARNING]
> O projeto segue em desenvolvimento e pode ter falhas. Faça cópias dos casos importantes.

## Sumário

- [Funcionalidades](#funcionalidades)
- [Instalar](#instalar)
- [Atalhos](#atalhos)
- [Desenvolvimento](#desenvolvimento)
- [Documentação](#documentação)
- [Próximas etapas](#próximas-etapas)
- [Apoie o projeto](#apoie-o-projeto)
- [Como contribuir](#como-contribuir)
- [Licença](#licença)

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

- O app instalado baixa as versões novas e oferece reiniciar para atualizar; se preferir, instala ao fechar.

A lista completa de gestos está dentro do app, na página Funcionalidades.

## Instalar

Baixe em [Releases](https://github.com/Rafael-Andreola/sherlock-notes/releases). Não é preciso ter Python nem Node.js.

- **Windows 10 ou 11 (64 bits):** execute `SherlockNotes-Setup-<versão>.exe`. O instalador não é assinado; se o Windows avisar, clique em **Mais informações** e em **Executar assim mesmo**.
- **Linux (64 bits):** marque `SherlockNotes-<versão>-x86_64.AppImage` como executável e abra. Essa versão ainda não foi testada em uso, e em sessões Wayland o atalho de captura pode não funcionar fora do app.

Os casos ficam em `%APPDATA%` (Windows) ou `~/.config` (Linux) e são mantidos ao atualizar.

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

### Gerar os instaladores

```powershell
npm run electron:build
```

Gera o instalador do Windows em `dist-electron/`, com um Python portátil e as dependências do `requirements.txt` dentro. No Linux, `npm run electron:build:linux` gera o AppImage.

### Publicar uma versão

Atualize `version` no `package.json`, faça o commit e envie uma tag com o mesmo número. O GitHub Actions gera os instaladores e os publica em Releases; versões com sufixo, como `-beta`, saem como pré-lançamento. Rodar o workflow Release à mão gera os arquivos sem publicar.

```powershell
git tag v1.0.0
```

```powershell
git push origin main v1.0.0
```

### Testes

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests -v
```

### Estrutura

```text
backend/     Backend FastAPI e testes
electron/    App desktop: janela, captura e atualizações
frontend/    Interface em Vue e TypeScript
  src/board/       Quadro em Konva
  src/components/  Barras, menus e painéis
  src/views/       Lista de casos, caso e editor de texto
  src/services/    API, diálogos e integração com o app desktop
data/        Banco SQLite e arquivos enviados em desenvolvimento
docs/        Arquitetura e funcionalidades
scripts/     Utilitários de build e documentação
```

<details>
<summary><b>APIs de casos</b></summary>

Disponíveis somente para o app desktop:

- `GET /api/cases`: lista os casos, do mais recente para o mais antigo.
- `POST /api/cases`: cria um caso com perfil local.
- `POST /api/cases/{case_id}/open`: abre um caso sem credenciais.
- `POST /api/cases/{case_id}/restore`: reabre um caso arquivado.
- `GET /api/cases/{case_id}/export`: baixa o caso e as imagens em um `.zip`.
- `POST /api/cases/import`: cria um caso novo a partir desse `.zip`.

</details>

## Documentação

- [Especificação](investigation_app_especificacao.md)
- [Arquitetura](docs/architecture/overview.md)
- [Configuração](docs/development/setup.md)
- [Feature de fundação](docs/features/foundation/README.md)
- [Modo solo](docs/features/solo-mode/README.md)
- [Quadro de investigação](docs/features/investigation-board/README.md)

## Próximas etapas

1. Status, etiquetas, perguntas e hipóteses.
2. Extras.

O modo de mesa para RPG (mestre e jogadores) é uma funcionalidade para depois; o código que já existia está na branch `mesa-rpg`.

## Apoie o projeto

O Sherlock Notes é gratuito. Se quiser ajudar, envie um Pix de qualquer valor, pelo QR Code ou pelo copia e cola:

<img src="frontend/src/assets/pix-qr.svg" alt="QR Code do Pix para apoiar o projeto" width="220">

```text
00020126580014BR.GOV.BCB.PIX0136d9acb96f-7a97-4704-bec5-834a95b710335204000053039865802BR5915Rafael Andreola6009SAO PAULO62140510VRaefaPBb06304B9B8
```

## Como contribuir

Relatos de problemas, ideias e pull requests são bem-vindos. Veja o [guia de contribuição](CONTRIBUTING.md). Dentro do app, o botão de feedback leva às mesmas opções.

## Licença

Copyright (C) 2026 Rafael Andreola. Distribuído sob a licença [GNU AGPL v3.0](LICENSE) (somente a versão 3): quem distribuir uma versão modificada, ou a oferecer como serviço em rede, precisa disponibilizar o código sob a mesma licença.

Versões modificadas precisam manter o aviso de copyright e o crédito ao projeto original, com o link para este repositório. É um termo adicional da seção 7(b) da licença, descrito no arquivo [NOTICE](NOTICE).

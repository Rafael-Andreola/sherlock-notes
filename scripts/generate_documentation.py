from pathlib import Path

from docx import Document

PROJECT_ROOT = Path(__file__).resolve().parents[1]
OUTPUT_PATH = PROJECT_ROOT / "docs" / "InvestigationApp.docx"

document = Document()
document.core_properties.title = "sherlock-notes"
document.core_properties.subject = "Visão consolidada do projeto"

document.add_heading("sherlock-notes", level=0)
document.add_paragraph("Documento principal de visão, arquitetura e estado do desenvolvimento.")

document.add_heading("Objetivos", level=1)
document.add_paragraph("Organizar sessões de RPG e investigação em um quadro compartilhado, cadernos privados e painel administrativo.")

document.add_heading("Escopo atual", level=1)
document.add_paragraph("A Fase 1 estabelece o monólito FastAPI, SQLite local, frontend TypeScript, compilação Vite e documentação inicial. A Fase 2 adiciona sessões, participantes, autenticação, tokens e permissões. A Fase 3 adiciona o quadro persistido com Konva.js, menu contextual, edição inline, seleção por clique, criação por duplo clique e pan por arraste em área vazia. O frontend foi organizado em modelos, serviços, páginas e módulo de quadro.")

document.add_heading("Arquitetura", level=1)
document.add_paragraph("O computador do mestre executa um único processo FastAPI. Navegadores acessam HTTP e futuras conexões WebSocket na rede local. SQLite e arquivos locais ficam no host.")

document.add_heading("Tecnologias", level=1)
for item in ["Python", "FastAPI", "SQLite", "HTML", "CSS", "TypeScript", "Vite", "Konva.js", "WebSockets (implementação futura)", "IndexedDB (implementação futura)"]:
    document.add_paragraph(item, style="List Bullet")

document.add_heading("Estado da implementação", level=1)
document.add_paragraph("Fases 1, 2 e 3 implementadas. Evidências, cadernos, WebSockets e sincronização offline serão implementados nas fases seguintes.")

document.add_heading("Limitações conhecidas", level=1)
document.add_paragraph("HTTP local pode limitar recursos PWA. HTTPS com certificado local deverá ser avaliado antes da implementação de PWA.")

OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
document.save(OUTPUT_PATH)
print(f"Documento gerado em {OUTPUT_PATH}")

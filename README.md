# AGENDA 10X — versão 1

App Android pessoal (100% offline) para dez anos de disciplina, leitura e aprendizagem.
Dezembro 2026 a novembro 2036, fuso Africa/Luanda.

## O que já faz
- **Hoje**: atividade atual, próxima, contagem regressiva, estado de conclusão, livro do mês e botão "Continuar leitura".
- **Agenda**: rotina diária permanente (regra, não 3650 linhas), compromissos extraordinários, editor de rotina, folga ao domingo (só leitura e podcast), ressalvar rotina perdida (Recuperar ou Justificar).
- **Alarmes**: alarmes exatos a cada atividade (próximos 30 dias, renovados sempre que abres a app), com "Adiar 10 min".
- **Biblioteca**: carregar PDF, organizar por ano/mês/categoria/coleção, pesquisar, estados, percentagem lida.
- **Leitor de PDF**: contínuo ou página única, zoom, temas claro/sépia/escuro, pesquisa, retoma na última página, sessões com tempo, marcadores, páginas favoritas, destaques (3 cores), citações e notas.
- **Aprendizagem**: todos os destaques, citações e notas reunidos como Insights, por livro, com pesquisa. Toca e abre o livro na passagem.
- **Evolução**: livros, horas de leitura e estudo, cumprimento da agenda, por mês, por ano e global.
- **Backup**: exportar/importar (agenda, histórico, notas; sem os PDFs) e exportar insights em texto.

Fica para a versão 2: diário de aprendizagem e as 6 perguntas no fim de cada livro.

## Como gerar o APK (GitHub)
1. Cria um repositório **privado** no GitHub (ex.: `agenda10x`).
2. Envia TODOS os ficheiros deste projeto (incluindo as pastas escondidas `.github` e `android-signing`).
3. Vai ao separador **Actions** → "Gerar APK". Corre sozinho a cada envio (ou usa "Run workflow").
4. Quando ficar verde (uns 5 a 10 minutos), abre **Releases** → `latest` → descarrega `agenda10x.apk` e instala no telemóvel (permite "instalar apps desconhecidas").
5. Abre a app → ⚙ → **Ativar alarmes** → **Testar alarme**.

## Importante
- A chave em `android-signing/` garante que as atualizações **mantêm os teus dados**. Não a apagues e mantém o repositório privado.
- Nunca partilhes o teu token do GitHub com ninguém.
- Alarmes: nas definições do Android, põe a bateria da AGENDA 10X em "Sem restrições".
- Isto foi escrito sem possibilidade de compilar/testar no Android. Se o GitHub Actions der erro, copia a mensagem vermelha e corrigimos.

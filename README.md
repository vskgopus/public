# Public
For Public Data

---
Copyright (C) 2026 Gopu Sugumar. Licensed under the GNU General Public License v3.0 (see `LICENSE`).

## NCERTNotezo

[`ncert_prep/`](ncert_prep/README.md) is a desktop app (Ubuntu/Linux and Windows) that makes printable CBSE
exam-preparation PDFs from official NCERT textbooks. Tick what to include: summary notes, explanation
diagrams, the book's own figures with notes, key points, a formula summary, a quick revision table, differences tables, 1, 2/3 and
5-mark questions with answers, case-based questions, and a school-style practice test for each chapter (Sections A to E, step marks in the key; you choose the number of questions), which can also be made on its own. Pick Claude (your Claude login or an API key), Google Gemini (your own key; a free key works), ChatGPT (your own OpenAI key) or
GitHub Copilot (a GitHub token; reads the chapter text only). The ChatGPT and Copilot options have not yet been tried with real keys.

### Download and install

| | Download | Steps |
|---|---|---|
| **Ubuntu / Linux** | [ncert-prep.zip](https://github.com/vskgopus/public/archive/refs/heads/ncert-prep.zip) (or use the one command below) | see below |
| **Windows 10 / 11** | [ncert-prep.zip](https://github.com/vskgopus/public/archive/refs/heads/ncert-prep.zip) (or use the one command below) | see below |

**Ubuntu / Linux**

1. Open a terminal (**Ctrl+Alt+T**).
2. Paste this command and press Enter (your Ubuntu password may be asked, to install Python and Git if they are missing):

   ```bash
   curl -fsSL https://raw.githubusercontent.com/vskgopus/public/ncert-prep/ncert_prep/setup.sh | bash
   ```

3. Open **NCERTNotezo** from your app menu or desktop.
4. To update later, run the same command again. Your login, settings and PDFs are kept.

*Without the command:* download the zip above, unzip it, open a terminal in the `ncert_prep` folder and run `bash install.sh`.

**Windows 10 / 11**

1. Open **PowerShell** (Start menu, type `powershell`, press Enter).
2. Paste this command and press Enter:

   ```powershell
   irm https://raw.githubusercontent.com/vskgopus/public/ncert-prep/ncert_prep/setup.ps1 | iex
   ```

3. If it says Python 3.10 or newer is missing, let it install Python (press Y), then close PowerShell and run the command again.
4. Open **NCERTNotezo** from the desktop or the Start menu.
5. To update later, run the same command again. Your settings and PDFs are kept.

*Without the command:* download the zip above, right-click it and choose **Extract All**, open the `ncert_prep` folder and double-click **`install.bat`**. If Windows shows "Windows protected your PC", click **More info**, then **Run anyway**.

**First start (both):** the card at the top of the page shows which AI is used. Click **Settings** to log in with Claude, or paste your own key for Claude, Google Gemini, ChatGPT (OpenAI) or a GitHub token for Copilot. Keys stay on your computer.

**Browser version (no install, works on phones):** <https://vskgopus.github.io/public/ncert-prep/>

More detail: [`ncert_prep/README.md`](ncert_prep/README.md).

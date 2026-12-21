# NCERTNotezo

A desktop app for CBSE students and teachers (Ubuntu/Linux and Windows). Choose a **class,
subject, book, chapters and (optionally) pages**. The app downloads the chapters from the
official NCERT site (ncert.nic.in), has Claude, Google Gemini, ChatGPT or GitHub Copilot write the exam preparation material, and saves a
**printable A4 PDF**. Tick what you want in it, for each chapter:

| Notes | Questions with answers |
|---|---|
| **Summary notes (detailed)**: every topic explained as short points; **Summary notes (basic)**: only the main ideas, a few brief points per topic, followed by a table of the chapter's important terms and their meanings | **One-mark questions**: MCQ, fill in the blanks, true/false, very short answer, assertion-reason |
| **Explanation diagrams**: flowcharts of processes, cycles and concept maps, drawn by the app from Claude's outline | **2-mark and 3-mark questions**, including the NCERT exercise questions |
| **Figures from the book**: the chapter's numbered figures, cut from the NCERT pages by the app (no AI), each with its caption and short notes from the AI | |
| **Key points** to remember: definitions, formulae, equations, laws | **5-mark questions** |
| **Formula summary**: every formula with its meaning and use, by topic (maths, physics, chemistry; an empty chapter says so) | |
| **Quick revision table**: one row per topic (topic, in short, remember) | **Case-based questions**: a passage with sub-questions |
| **Differences tables**: "difference between X and Y" | **Practice test paper with answer key**: a school-style test for each chapter, Sections A to E in Q.No / Question / Marks tables, with step marks in the key. You choose how many MCQ, assertion-reason, 2-, 3-, 5-mark and case-based questions (default 10/2/6/6/4/2, 70 marks); it can be ticked on its own (the AI then writes the questions for the paper only), and the answer key is on separate pages at the end |

Summary (basic), summary (detailed), key points, formula summary, 1-, 2/3- and 5-mark questions are ticked at first; the app
remembers your choice. Each extra section adds time and AI usage per chapter. The practice
test adds no AI usage when the questions are already written; ticked alone, it asks the AI for the
question kinds whose count is above 0 and prints only the paper and its key.

The diagrams are simple box-and-arrow diagrams. For apparatus, anatomy and other pictures, tick
**Figures from the book**: the app finds each "Fig. X.Y" caption in the chapter pages, cuts out the
figure above it at print quality and places it with its caption, a © NCERT credit and the AI's
notes. NCERT's "not to be republished" watermark stays on the figures; the PDF is for your own
study. A figure the app cannot cut out cleanly (for example one squeezed beside text) is left
out and listed with its notes ("see it in the book"). Chapters without numbered figures get none.

Sample output: [`samples/Class10_Science_Ch1_Chemical_Reactions_and_Equations.pdf`](samples/Class10_Science_Ch1_Chemical_Reactions_and_Equations.pdf)

![Launch page](docs/launch-page.png)

Settings (the **Settings** button at the top; **Quit** is next to it):

![Settings](docs/settings.png)

## Five ways to run the AI (pick in Settings)

| | **Claude login** | **API key** (Claude) | **Google Gemini** |
|---|---|---|---|
| What you need | A Claude **Pro or Max** subscription (Free doesn't include Claude Code) | An API key from console.anthropic.com | A Gemini API key from [aistudio.google.com/apikey](https://aistudio.google.com/apikey); a **free** key works |
| Cost | Included in your plan; uses your plan's usage limits | Pay per use, about $0.30–0.60 per chapter | Free within Google's free-tier limits (per minute and per day; Google changes them) |
| How it works | Through Claude Code, Anthropic's command-line tool, signed in to your account | Direct calls to the Claude API | Direct calls to the Gemini API |
| Setup | Click **Log in with Claude** in Settings | Paste the key in Settings | Press **Get a free Gemini key** in Settings (opens Google AI Studio), copy the key, paste it and press Save; the app lists the models your key can use and picks a Flash model |

Each person uses their own account or key; nothing is shared.

**ChatGPT and GitHub Copilot** (added 2026-12-15, **not yet tried with a real key or token**; check the first PDF):
- **ChatGPT (OpenAI):** paste an OpenAI API key (pay per use). The chapter PDF is sent to the model you choose; the key can also come from `OPENAI_API_KEY`.
- **GitHub Copilot (GitHub Models):** paste a GitHub token with the *Models: Read-only* permission (created at github.com/settings/personal-access-tokens/new); it can also come from `GITHUB_MODELS_TOKEN`. GitHub Models takes text only, so the chapter's extracted text is sent and the AI does not see the book's pictures (the "Figures from the book" section still works, because the app cuts them out itself).
- For both, Settings lists the models your key can use and picks the best guess; if a model is busy or out of quota the app tries up to two others.

About Gemini:
- The prompts were written and checked with Claude. Gemini's notes and answers may differ in
  quality, so check a few PDFs before relying on them.
- Free keys have limits per model (Google reported 20 requests for one Flash model in November
  2026). Each chapter, each part of a split chapter and each retry is a request. If a model fails
  (overloaded, withdrawn, out of quota, or an empty, cut-off or unreadable answer), the app tries
  your key's other models one by one (Flash models first, then Pro) and says so in the console. Each try is a request. When a run
  fails, the app shows a prompt made from your ticked options, to paste into Google AI Mode with
  the chapter PDF attached. If all are out of quota, finished parts are kept; click
  **Prepare** again later.
- Google says it may use free-tier requests to improve its products.
- The key can also come from the `GEMINI_API_KEY` environment variable.
- If Gemini seems slow or silent, run the checker from the app folder. It uses the saved key and
  model, times each step (a one-line answer, a one-page PDF, and with `--chapter` a real chapter)
  and says where it gets stuck: `.venv/bin/python gemini_check.py --chapter`
  (add `--model gemini-2.5-flash-lite` to compare another model).

## Install on Ubuntu / Linux

One command downloads, installs and adds the desktop shortcut (no GitHub login needed):

```bash
curl -fsSL https://raw.githubusercontent.com/vskgopus/public/ncert-prep/ncert_prep/setup.sh | bash
```

Run the same command again any time to update. Your login, settings and PDFs are kept.
After an update, the next start of the app stops a still-running older copy and starts the new
version (unless the older copy is busy preparing a PDF; then it is left to finish).
Or do it by hand:

```bash
git clone -b ncert-prep https://github.com/vskgopus/public.git ~/ncert-app
cd ~/ncert-app/ncert_prep && ASSUME_YES=1 bash install.sh
```

The installer:
- installs the Python packages into `ncert_prep/.venv`
- adds **NCERTNotezo** to the app menu and desktop
- offers to install Claude Code (needed only for Claude login)

Then open **NCERTNotezo** from the app menu, or run `./ncert-prep.sh`. Python 3.10+ is
needed (Ubuntu 22.04 and later have it). If the installer says the `venv` module is missing,
it offers to run `sudo apt install python3-venv` for you.

## Install on Windows 10/11

**One command** (open PowerShell, paste, press Enter; run it again any time to update; not yet run on a real Windows PC by Claude, so tell the owner if it fails):

```powershell
irm https://raw.githubusercontent.com/vskgopus/public/ncert-prep/ncert_prep/setup.ps1 | iex
```

It downloads the app to `%LOCALAPPDATA%\ncert-app` and runs the installer below. Or by hand:

1. Download https://github.com/vskgopus/public/archive/refs/heads/ncert-prep.zip and unzip it.
2. In the `ncert_prep` folder, double-click **`install.bat`**. It checks for Python (offering
   to install it), installs the packages, creates Desktop and Start-menu shortcuts, and offers
   to install Claude Code.
3. Open **NCERTNotezo** from the desktop.

## First start

The card at the top of the page ("AI that writes your material") shows which AI is used, which
model, and whether it is ready. If you are not logged in, click **Log in with Claude** right there:
a browser tab opens; sign in and approve, and the dot turns green. To change the AI, or to enter
an API key or a Gemini key, click **Settings** at the top. **Quit** (next to it) closes the app; it
asks first while a PDF is being prepared.

The terminal (if you started the app from one) and the console on the page say which AI is used,
what the AI writes in this job, and what the app does itself without AI (downloading, cutting
the book's figures, drawing diagrams, building the practice test, laying out the PDF).

Then choose the book and chapters and click **Prepare exam material**. A chapter takes a
few minutes. A console under the button shows each step with the time, and a live line shows
what is happening now (for example "Gemini is reading the chapter and thinking … 2 min" or
"Receiving the answer: 12,000 characters"). **Stop** ends the current job; parts already
finished are kept. If the app was started from a terminal, the same lines are printed there. Click **Open PDF to print** when it's done. PDFs are also kept in:
- Linux: `~/.local/share/ncert-prep/output`
- Windows: `%LOCALAPPDATA%\ncert-prep\output`

### Saving your Claude allowance

- **Settings → Split long chapters** sends a chapter in parts of 8, 12 or 16 pages.
- **Settings → Where to get the chapters**: Automatic (NCERT first, the Internet Archive's saved copy if NCERT does not
  answer), NCERT only, or Internet Archive only. The first page of each PDF says where the chapter came from.
- **Settings → Books on this computer**: save a whole subject or class ahead of time ("Save this subject", "Save the whole
  class"). The app always looks in its saved-chapters folder first and downloads only what is missing.
- Every finished part is saved. If you hit your plan's usage limit, click **Prepare** again
  after it resets; the app reuses the saved parts and continues from where it stopped.
- Saved parts are also reused when you later ask for fewer sections. Asking for a section the
  saved parts don't have sends those chapters to Claude again.
- Leaving out sections you don't need also saves usage.

## Files

| File | Role |
|---|---|
| `launcher.py` | Starts the app on this computer only (127.0.0.1) and opens it in an app window; reuses a running copy of the same version and restarts an older one |
| `app.py`, `templates/index.html` | The page, settings, background jobs |
| `ncert.py` | Reads NCERT's catalogue into `catalog.json`; downloads chapter PDFs (from ncert.nic.in, or the Internet Archive's saved copy if NCERT does not answer; the first page of the PDF says which); cuts page ranges |
| `generator.py` | The selectable sections (prompt and output schema for each), and the API-key engine |
| `claude_cli.py` | The Claude-login engine (Claude Code: status, login, one request per chapter) |
| `gemini.py` | The Google Gemini engine (lists the models a key can use, one request per chapter) |
| `gemini_check.py` | Step-by-step Gemini check with timings, for when Gemini seems slow or silent |
| `figures.py` | Finds the numbered figures in a chapter PDF and cuts them out (pdfium) |
| `settings.py` | Settings in `~/.config/ncert-prep/settings.json` (Windows: `%APPDATA%\ncert-prep`), readable only by you |
| `pdf_render.py`, `fonts/` | Printable PDF layout with the bundled DejaVu font (so H₂O, x², √, → print on any computer); draws the diagrams and tables and builds the practice test |
| `certs/` | Public Let's Encrypt intermediate certificates. ncert.nic.in doesn't send its own, so this lets downloads verify properly |
| `install.sh`, `ncert-prep.sh` | Linux installer and launcher |
| `setup.ps1`, `install.bat`, `install.ps1`, `start.bat` | Windows one-line installer, installer and launcher |
| `pro/index.html` | A no-install page for claude.ai: choose the chapter and sections, download the chapter from NCERT and choose the file; Claude writes the material with the viewer's own claude.ai account (page capability `sample`) and the page lays out the printable document (built by `pro/build_page.py` from `pro/template.html`, `web/data.js`, `web/render.js` and `web/style.css`) |

Notes:
- Only English-medium books are offered for now. Hindi and Urdu need different PDF fonts and text shaping.
- Up to 6 chapters per PDF, in any order (for example 1, 4 and 5). Where a subject has two or more books (Class 9 Maths: Ganita Manjari Part I and Part II), the list shows them all and one PDF can take chapters from each.
- To pick up new NCERT books, run `.venv/bin/python ncert.py` to refresh `catalog.json`.
- The model for the API key engine can be changed with the `NCERT_PREP_MODEL` environment variable.

## Test

```bash
.venv/bin/python tests/test_end_to_end.py
.venv/bin/python tests/test_gemini.py
.venv/bin/python tests/test_launcher.py
.venv/bin/python tests/test_figures.py
```

This tests both engines without spending money. It uses real NCERT downloads, with Claude
replaced by a mock API and a stand-in `claude` command. It also covers chapter splitting,
resuming, and the selectable sections (all of them in one PDF, reuse of saved parts for a
smaller selection, and refusing an empty selection). `test_gemini.py` runs offline: it replaces
the Gemini API and the NCERT download with stand-ins and checks the Gemini engine (key check,
model choice, request format, rate limits and resume, error messages).

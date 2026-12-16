# NCERTNotezo (browser version)

Use it here: https://vskgopus.github.io/public/ncert-prep/

Printable CBSE exam-preparation material from NCERT textbook chapters, made in your browser
(phone, tablet or computer, no install): summary notes, explanation diagrams, key points, a quick
formula summary, revision table, differences tables, 1/2/3/5-mark and case-based questions with
answers, and a school-style practice test for each chapter (Sections A to E) with step marks in the answer key. One chapter or up to
six in a single document, in any order; a subject with two books lists both.

1. Choose the class, subject, book and tick the chapters (any ones, such as 1, 4 and 5).
2. Press **Download chapter N from NCERT** for each and save the official PDFs, then **Next: use
   the downloaded files** and pick them (all at once if you like). (Browsers don't let a web page fetch NCERT's PDF or read your
   Downloads folder by itself, so this one tap is needed.)
3. Tick what to include and press **Prepare exam material**. Then **Save as PDF** (the browser's print window opens; choose "Save as PDF" as the destination).

With several chapters ticked, **Download all N chapters** opens every chapter's NCERT link at once (allow the extra tabs
or downloads and save them in one folder). Later, **Or choose the folder that holds them** (Chrome and Edge on a computer)
attaches every chosen chapter found in that folder in one go.

To use it like an app (its own window, no browser bars), open the page in Chrome or Edge on a computer and press **Install** in the
page header (or the install icon in the address bar).

The AI is your own: a Claude API key (pay per use, from console.anthropic.com), a free Gemini key
(from aistudio.google.com/apikey), an OpenAI key (ChatGPT) or a GitHub token (Copilot, chapter text only; GitHub may not
allow web pages to call it). The ChatGPT and Copilot options have not yet been tried with real keys. Keys stay in your
browser; the chapter goes only to the AI you choose. The page may only talk to `api.anthropic.com`,
`generativelanguage.googleapis.com`, `api.openai.com` and `models.github.ai`. The page also has a "Get the desktop app"
section with the Linux and Windows download links and install steps.
A Claude Pro/Max login can't be used from a web page: for that, and for figures from the book, use
the desktop app (Ubuntu/Linux and Windows):

```bash
curl -fsSL https://raw.githubusercontent.com/vskgopus/public/ncert-prep/ncert_prep/setup.sh | bash
```

Chapters are © NCERT and downloaded by each user from ncert.nic.in; nothing is re-hosted here.
For personal study.

Copyright (C) 2026 Gopu Sugumar. GPL-3.0-or-later (see the repository's `LICENSE`). Third-party
code in `vendor/` keeps its own licence (`vendor/LICENSES.md`).

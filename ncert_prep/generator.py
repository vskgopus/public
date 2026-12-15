"""Generate CBSE exam-preparation material from an NCERT chapter PDF using Claude."""
from __future__ import annotations

import base64
import json
import os
import time

import anthropic

MODEL = os.environ.get("NCERT_PREP_MODEL", "claude-opus-5-5")

# ------------------------------------------------------------------ sections
# Each section the person can tick: its output schema and its instruction to Claude.
# The order here is the order in the prompt and in the PDF.

_STR = {"type": "string"}
_STRS = {"type": "array", "items": _STR}

# A marking scheme, as in school answer keys: the answer in steps with the marks of each, then the final answer.
_STEPS = {"type": "array",
          "description": "Marking-scheme steps in order; their marks add up to the marks of the question",
          "items": {"type": "object", "additionalProperties": False, "required": ["text", "marks"],
                    "properties": {"text": {"type": "string", "description": "One step or point, on its own"},
                                   "marks": {"type": "number", "description": "0.5, 1, 1.5 or 2"}}}}
_FINAL = {"type": "string", "description": "The final answer or one-line conclusion, printed in a box"}
_MARKING = ("Give the answer as a marking scheme: steps (one step or point per item, in order, each with the "
            "marks it earns in halves: 0.5, 1, 1.5 or 2; the step marks add up exactly to the question's marks) "
            "and final (the final answer or a one-line conclusion).")

SECTIONS = {
    "summary_basic": {
        "label": "Summary notes (basic)",
        "schema": {
            "type": "array",
            "description": "Short basic summary of the chapter: one entry per main topic, a few brief points and the terms it defines",
            "items": {"type": "object", "additionalProperties": False, "required": ["topic", "points", "terms"],
                      "properties": {"topic": _STR, "points": _STRS,
                                     "terms": {"type": "array", "items": {
                                         "type": "object", "additionalProperties": False, "required": ["term", "meaning"],
                                         "properties": {"term": _STR, "meaning": _STR}}}}},
        },
        "prompt": "summary_basic - a basic, brief summary of the chapter, written as points in very simple English "
                  "(short sentences, everyday words): one entry per main topic (not every "
                  "sub-topic), each with 2 to 5 very short points (one line each) giving only the main ideas. "
                  "No long explanations or worked examples; it should fit on one or two pages for a quick read. "
                  "Each entry also has terms: the important terms and defined concepts of that topic, each with a "
                  "clear one- or two-sentence definition as the book gives it (term: the word or phrase only; "
                  "meaning: the definition); an empty list if the topic defines none. The app prints all terms "
                  "together as a Definitions of Terms table after the points.",
    },
    "summary": {
        "label": "Summary notes (detailed)",
        "schema": {
            "type": "array",
            "description": "Topic-wise notes covering every topic/sub-topic in the selected pages, in book order",
            "items": {"type": "object", "additionalProperties": False, "required": ["topic", "points"],
                      "properties": {"topic": _STR, "points": _STRS}},
        },
        "prompt": "summary - topic-wise notes that explain every topic and sub-topic in the pages, in book "
                  "order, as short clear points (definitions, explanations, examples, processes, reasons). A "
                  "student who reads only these notes should understand the whole chapter.",
    },
    "diagrams": {
        "label": "Explanation diagrams",
        "schema": {
            "type": "array",
            "description": "Diagrams the app draws: process flows, cycles and concept maps",
            "items": {
                "type": "object", "additionalProperties": False,
                "required": ["title", "kind", "caption", "nodes"],
                "properties": {
                    "title": _STR,
                    "kind": {"type": "string", "enum": ["flow", "cycle", "concept_map"]},
                    "caption": _STR,
                    "nodes": {"type": "array", "items": {
                        "type": "object", "additionalProperties": False, "required": ["label", "details"],
                        "properties": {"label": _STR, "details": _STRS}}},
                },
            },
        },
        "prompt": "diagrams - 2 to 6 diagrams that make the chapter easier to understand, which the app "
                  "draws as labelled boxes and arrows. kind \"flow\": the steps of a process or a sequence "
                  "of events in order (3-8 nodes). kind \"cycle\": a repeating cycle, nodes in order, the "
                  "last leading back to the first (3-8 nodes). kind \"concept_map\": the title is the central "
                  "idea and each node is a branch (2-5 nodes, e.g. types or classes) whose details are its "
                  "sub-points or examples. Labels at most 6 words; details short (up to 4 per node). caption: "
                  "one sentence saying what the diagram shows. Only make diagrams the pages support; do not "
                  "attempt pictures such as apparatus, maps or anatomy.",
    },
    "figures": {
        "label": "Figures from the book",
        "schema": {
            "type": "array",
            "description": "Short notes on the numbered figures in the pages",
            "items": {"type": "object", "additionalProperties": False, "required": ["figure", "points"],
                      "properties": {"figure": {"type": "string", "description": "The figure number exactly as printed, e.g. 1.1 or 6.1(a)"},
                                     "points": _STRS}},
        },
        "prompt": "figures - for each numbered figure in the pages (labelled in the book as Fig. 1.1, Figure 1.1 "
                  "and so on), the figure number exactly as printed (only the number, e.g. 1.1 or 6.1(a)) and "
                  "1-3 short points: what the figure shows and what a student should remember or be able to "
                  "draw or label from it for the exam. Only figures printed in these pages; skip unnumbered "
                  "pictures. The app places the book's own figure next to these notes.",
    },
    "key_points": {
        "label": "Key points to remember",
        "schema": {"type": "array", "items": _STR,
                   "description": "Must-remember facts, definitions, formulae, equations, dates, laws"},
        "prompt": "key_points - the must-remember facts: definitions, laws, formulae, chemical equations, "
                  "dates, names, differences, units.",
    },
    "formulas": {
        "label": "Formula summary",
        "schema": {
            "type": "array",
            "description": "Every formula, identity and rule in the pages, grouped by topic; empty if there are none",
            "items": {
                "type": "object", "additionalProperties": False, "required": ["topic", "formulas"],
                "properties": {
                    "topic": _STR,
                    "formulas": {"type": "array", "items": {
                        "type": "object", "additionalProperties": False, "required": ["name", "formula", "use"],
                        "properties": {"name": _STR,
                                       "formula": {"type": "string",
                                                   "description": "The formula or identity written with Unicode symbols"},
                                       "use": {"type": "string",
                                               "description": "What the symbols mean, units, and when to use it"}}}},
                },
            },
        },
        "prompt": "formulas - a formula sheet: every formula, identity, theorem statement written as an "
                  "equation, and rule of calculation in the pages, grouped by topic in book order. For each: "
                  "name (e.g. \"Area of a circle\"), formula (Unicode symbols, e.g. A = πr²), and use (what "
                  "each symbol means, the unit if any, and when to use it, in one short line). Only formulas "
                  "that appear in or follow directly from these pages. If the pages contain no formulas, "
                  "return an empty list.",
    },
    "revision_table": {
        "label": "Revision table",
        "schema": {
            "type": "array",
            "description": "One row per topic for last-minute revision",
            "items": {"type": "object", "additionalProperties": False,
                      "required": ["topic", "in_short", "remember"],
                      "properties": {"topic": _STR, "in_short": _STR, "remember": _STR}},
        },
        "prompt": "revision_table - a quick revision table with one row per topic in book order: topic, "
                  "in_short (the idea in one or two sentences), remember (the fact, formula, example or "
                  "keyword most likely to be asked). Keep each cell brief.",
    },
    "differences": {
        "label": "Differences tables",
        "schema": {
            "type": "array",
            "description": "'Difference between X and Y' tables",
            "items": {
                "type": "object", "additionalProperties": False, "required": ["a", "b", "rows"],
                "properties": {
                    "a": _STR, "b": _STR,
                    "rows": {"type": "array", "items": {
                        "type": "object", "additionalProperties": False, "required": ["basis", "a", "b"],
                        "properties": {"basis": _STR, "a": _STR, "b": _STR}}},
                },
            },
        },
        "prompt": "differences - \"difference between\" tables for the pairs of terms, processes or things "
                  "in the pages that students are asked to distinguish (as many as the pages support, "
                  "usually 2-6). a and b name the two things; each row gives the basis of comparison and "
                  "how a and b differ on it (3-6 rows).",
    },
    "one_mark": {
        "label": "One-mark questions",
        "schema": {
            "type": "array",
            "items": {
                "type": "object", "additionalProperties": False,
                "required": ["kind", "question", "options", "answer"],
                "properties": {
                    "kind": {"type": "string", "enum": ["MCQ", "Fill in the blank", "True/False",
                                                         "Very short answer", "Assertion-Reason"]},
                    "question": _STR,
                    "options": {"type": "array", "items": _STR,
                                "description": "Four options for MCQ/Assertion-Reason, else empty"},
                    "answer": _STR,
                },
            },
        },
        "prompt": "one_mark - every 1-mark question that could reasonably be asked: MCQs (4 options, answer "
                  "gives the correct option letter and text), fill in the blanks, true/false (with the "
                  "correction when false), very short answers, and assertion-reason (use the standard CBSE "
                  "four options). Aim for wide coverage: roughly 30-50 for a full chapter (at least 15 of them MCQs "
                  "and at least 4 assertion-reason), fewer for a short page range.",
    },
    "short_answer": {
        "label": "2- and 3-mark questions",
        "schema": {
            "type": "array",
            "description": "2-mark and 3-mark questions",
            "items": {"type": "object", "additionalProperties": False,
                      "required": ["marks", "question", "steps", "final"],
                      "properties": {"marks": {"type": "integer", "enum": [2, 3]}, "question": _STR,
                                     "steps": _STEPS, "final": _FINAL}},
        },
        "prompt": "short_answer - 2-mark and 3-mark questions with model answers at the right length "
                  "(2 marks ≈ 2-3 points / 30-50 words, 3 marks ≈ 3-4 points / 50-80 words). Include all "
                  "relevant NCERT in-text and end-of-chapter exercise questions plus other likely questions, "
                  "including numericals with full working where the subject has them. Roughly 15-30, with at least "
                  "8 of each kind for a full chapter. " + _MARKING,
    },
    "long_answer": {
        "label": "5-mark questions",
        "schema": {
            "type": "array",
            "description": "5-mark questions",
            "items": {"type": "object", "additionalProperties": False, "required": ["question", "steps", "final"],
                      "properties": {"question": _STR, "steps": _STEPS, "final": _FINAL}},
        },
        "prompt": "long_answer - 5-mark questions with complete model answers (5+ points / 120-200 words, "
                  "with derivations, worked steps, diagram descriptions or case-based reasoning as the "
                  "subject needs). Include the long NCERT exercise questions. Roughly 6-12. " + _MARKING,
    },
    "case_based": {
        "label": "Case-based questions",
        "schema": {
            "type": "array",
            "description": "Case/source-based questions: a passage followed by sub-questions",
            "items": {
                "type": "object", "additionalProperties": False, "required": ["passage", "questions"],
                "properties": {
                    "passage": _STR,
                    "questions": {"type": "array", "items": {
                        "type": "object", "additionalProperties": False,
                        "required": ["marks", "question", "options", "steps", "final", "alternative"],
                        "properties": {"marks": {"type": "integer", "enum": [1, 2, 3, 4]}, "question": _STR,
                                       "options": {"type": "array", "items": _STR,
                                                   "description": "Four options for an MCQ, else empty"},
                                       "steps": _STEPS, "final": _FINAL,
                                       "alternative": {
                                           "type": "array",
                                           "description": "For the 2-mark part, one OR question of the same marks; "
                                                          "empty for the other parts",
                                           "items": {"type": "object", "additionalProperties": False,
                                                     "required": ["question", "steps", "final"],
                                                     "properties": {"question": _STR, "steps": _STEPS,
                                                                    "final": _FINAL}}}}}},
                },
            },
        },
        "prompt": "case_based - case-based (source-based) questions in the style of recent CBSE papers for "
                  "this subject: a short passage, situation, data or experiment description based on the "
                  "pages (80-150 words), followed by exactly 3 sub-questions worth 4 marks in all: the first "
                  "1 mark, the second 1 mark, the third 2 marks with an alternative (OR) question of 2 marks "
                  "that the student may answer instead. Roughly 3-5 cases for a full chapter. " + _MARKING,
    },
}

COUNT_WORDS = {"summary_basic": "basic summary topics", "summary": "topics", "diagrams": "diagrams", "figures": "figure notes", "key_points": "key points", "formulas": "formula groups",
               "revision_table": "revision-table rows", "differences": "difference tables",
               "one_mark": "one-mark", "short_answer": "2/3-mark", "long_answer": "five-mark questions",
               "case_based": "case-based sets"}

# Built from the generated questions by the app, not by Claude (no extra Claude use).
PRACTICE_TEST = "practice_test"
QUESTION_SECTIONS = ("one_mark", "short_answer", "long_answer", "case_based")
# The practice test is a paper of chosen size: how many questions of each kind (0 leaves the kind out).
# Counts are per chapter. m1: MCQs, ar: assertion-reason (both 1 mark, Section A of the school format).
PRACTICE_COUNTS = {"m1": 10, "ar": 2, "m2": 6, "m3": 6, "m5": 4, "case": 2}
PRACTICE_LIMITS = {"m1": 40, "ar": 10, "m2": 20, "m3": 20, "m5": 15, "case": 6}
_COUNT_SECTION = {"m1": "one_mark", "ar": "one_mark", "m2": "short_answer", "m3": "short_answer", "m5": "long_answer",
                  "case": "case_based"}
DEFAULT_SECTIONS = ["summary_basic", "summary", "key_points", "formulas", "practice_test"]
ALL_OPTIONS = list(SECTIONS) + [PRACTICE_TEST]


def practice_counts(value=None) -> dict:
    """Validate the practice-test sizes (a dict like PRACTICE_COUNTS); missing kinds keep the default."""
    out = dict(PRACTICE_COUNTS)
    if value is None:
        return out
    if not isinstance(value, dict):
        raise ValueError("Practice test counts must be a set of numbers.")
    for k, v in value.items():
        if k not in PRACTICE_COUNTS:
            raise ValueError(f"Unknown practice test count: {k}")
        try:
            n = int(str(v).strip() or 0)
        except ValueError:
            raise ValueError("Practice test counts must be whole numbers.") from None
        if not 0 <= n <= PRACTICE_LIMITS[k]:
            raise ValueError(f"Practice test: use 0 to {PRACTICE_LIMITS[k]} questions of that kind.")
        out[k] = n
    return out


def test_sections(counts: dict) -> list[str]:
    """The question sections the AI must write so the practice test can be built (kinds with a count above 0)."""
    need = {_COUNT_SECTION[k] for k, n in counts.items() if n > 0}
    return [k for k in QUESTION_SECTIONS if k in need]


def ai_sections(selected, counts=None) -> list[str]:
    """What the AI has to write: the ticked sections plus, for a practice test, the questions it is made from
    (they are not printed as sections unless ticked)."""
    chosen = set(selected)
    if PRACTICE_TEST in chosen:
        chosen |= set(test_sections(counts or PRACTICE_COUNTS))
    return [k for k in SECTIONS if k in chosen]


def claude_sections(selected) -> list[str]:
    """The sections Claude has to write, in the standard order."""
    chosen = set(selected)
    return [k for k in SECTIONS if k in chosen]


def build_schema(sections: list[str]) -> dict:
    return {
        "type": "object",
        "additionalProperties": False,
        "required": ["chapter_title", *sections],
        "properties": {"chapter_title": {"type": "string",
                                         "description": "Official chapter title as printed in the book"}}
                      | {k: SECTIONS[k]["schema"] for k in sections},
    }


SCHEMA = build_schema(list(SECTIONS))  # everything; kept for reference

SYSTEM = """You are an experienced CBSE teacher and paper-setter who writes printed revision \
material for students. You work strictly from the NCERT textbook pages you are given: \
everything you write must be supported by those pages and match NCERT wording, terms, \
examples and conventions. Write in clear, simple English suitable for the class level: short \
sentences, everyday words, one idea per point; keep the book's technical terms, and explain a hard \
word the first time you use it.

Formatting rules (the output is printed, not rendered as Markdown):
- Plain text only. No Markdown, no LaTeX, no asterisks or hashes.
- Write formulae and equations with Unicode: H₂O, x², √2, π, ≤, ≥, →, ⇌, Δ, θ, ½, a/b.
- Inside an answer, put each step or point on its own line, starting the line with "- ". Where the \
answer is a list of steps with marks, each item is one step, without "- ".
- Never reference figures by number; describe them in words if needed."""

INTRO = """Prepare exam preparation material for CBSE Class {cls}, {subject}, \
book "{book}", Chapter {chapter}{pages_note}. The NCERT pages are attached. If they are only \
part of the chapter, cover just these pages.

Produce, in this order:
"""

OUTRO = """

Only include questions answerable from these pages. Answers must be correct and complete \
enough to score full marks in a CBSE board-style evaluation."""


def build_prompt(sections: list[str], **fmt) -> str:
    items = "\n".join(f"{i}. {SECTIONS[k]['prompt']}" for i, k in enumerate(sections, 1))
    outro = OUTRO if any(k in QUESTION_SECTIONS for k in sections) else ""
    return INTRO.format(**fmt) + items + outro


# ------------------------------------------------------------------ prompt to copy by hand
# Shown when a run fails (e.g. usage limit): the person attaches the chapter PDF to a chat AI such as
# Google AI Mode and pastes this. It asks for readable text, not the JSON the app uses.
MANUAL = {
    "head": "You are an experienced CBSE teacher. Using ONLY the attached NCERT chapter PDF, prepare printable "
            "exam revision material for CBSE Class {cls}, {subject}, book \"{book}\", {chapter}{pages}. Everything "
            "must be supported by those pages and use NCERT's terms and examples. Use simple English: short "
            "sentences, everyday words, one idea per point.\n\nStart with the title: Class {cls} {subject}, "
            "chapter number and name - Exam Preparation.",
    "rules": "Rules: use headings and tables. Write formulae with Unicode symbols such as H₂O, x², →, not LaTeX. "
             "No introduction, closing remarks, links or offers of more help. If it is too long for one reply, "
             "stop at the end of a part and wait for me to type \"continue\".",
    "answers": "Put all answers in a separate \"Answer Key\" after the last part.",
    "sections": {
        "summary_basic": "Basic Summary Notes\nOne heading for each main topic, with 2 to 5 very short points "
                         "(main ideas only). After all topics, one table \"Definitions of Terms\": Term | Meaning.",
        "summary": "Detailed Summary Notes\nExplain every topic and sub-topic in book order as short clear points "
                   "(definitions, explanations, examples, processes, reasons).",
        "diagrams": "Diagrams\n2 to 6 simple text diagrams (process flows, cycles or concept maps) using boxes in "
                    "words and arrows, each with a one-sentence caption.",
        "figures": "Notes on the Book's Figures\nFor each numbered figure: its number and 1 to 3 points on what it "
                   "shows and what to remember, draw or label.",
        "key_points": "Key Points to Remember\nDefinitions, laws, formulae, chemical equations, dates, names, "
                      "differences, units.",
        "formulas": "Formula Summary\nTables grouped by topic: Name | Formula | Symbols, units and when to use. "
                    "Leave this part out if there are no formulas.",
        "revision_table": "Quick Revision Table\nOne row per topic in book order: Topic | In short (1 or 2 "
                          "sentences) | Remember (what is most likely to be asked).",
        "differences": "Differences Tables\n\"Difference between\" tables (3 to 6 rows each) for the pairs students "
                       "are asked to distinguish.",
        "one_mark": "One Mark Questions\n30 to 50 questions, numbered, mixing MCQ (4 options), fill in the blanks, "
                    "true/false (correct the false ones), very short answer and assertion-reason (standard CBSE "
                    "four options).",
        "short_answer": "2 and 3 Mark Questions\n15 to 30 questions with model answers (2 marks: 30 to 50 words; "
                        "3 marks: 50 to 80 words), including the NCERT in-text and exercise questions. Show the marks "
                        "of each step.",
        "long_answer": "5 Mark Questions\n6 to 12 questions with complete model answers (120 to 200 words), "
                       "including the long NCERT exercise questions. Show the marks of each step.",
        "case_based": "Case-Based Questions\n3 to 5 cases: a passage of 80 to 150 words, then 3 sub-questions "
                      "of 1, 1 and 2 marks, the 2-mark one with an OR choice. Show the marks of each step.",
    },
    "test": "Practice Test\nA question paper for each chapter, with exactly these per chapter: {list}. Set it "
            "as Section A (MCQ and assertion-reason, 1 mark each), then one section for each higher mark, then "
            "case-based; number the questions continuously and lay each section out as a table: Q.No | Question "
            "| Marks. Show the total, and give an answer key after the paper with the marks of each step and the "
            "final answer marked clearly.",
    "testKinds": {"m1": "MCQs", "ar": "assertion-reason questions", "m2": "2-mark questions", "m3": "3-mark questions",
                  "m5": "5-mark questions", "case": "case-based questions"},
}


def chapter_list(chapters) -> str:
    """[1] -> "1"; [1, 2, 3] -> "1 to 3"; [1, 4, 5] -> "1, 4 and 5"."""
    ns = [str(n) for n in chapters]
    if len(ns) > 2 and int(ns[-1]) - int(ns[0]) == len(ns) - 1:
        return f"{ns[0]} to {ns[-1]}"
    return ", ".join(ns[:-1]) + " and " + ns[-1] if len(ns) > 1 else ns[0]


def selection_text(groups) -> str:
    """[("Part I", [1, 2]), ("Part II", [3])] -> "Part I chapters 1 and 2; Part II chapter 3"."""
    return "; ".join(f"{title} chapter{'s' if len(ns) > 1 else ''} {chapter_list(ns)}" for title, ns in groups)


def manual_prompt(selected, counts=None, *, cls, subject, book, chapters, p_from=None, p_to=None,
                  groups=None) -> str:
    """The text to paste into a chat AI for the ticked options. web/app.js builds the same from data.js.
    groups: [(book title, chapter numbers)] when the chapters come from more than one book."""
    one = len(chapters) == 1 and not groups
    chapter = f"Chapter {chapters[0]}" if one else (
        f"the attached chapter (one of {selection_text(groups) if groups else 'Chapters ' + chapter_list(chapters)})")
    pages = ""
    if one and (p_from or p_to):
        pages = f", only pages {p_from or 1} to {p_to or 'the end'} of the PDF"
    parts = [MANUAL["sections"][k] for k in claude_sections(selected)]
    if PRACTICE_TEST in selected:
        counts = counts or PRACTICE_COUNTS
        wanted = ", ".join(f"{counts[k]} {words}" for k, words in MANUAL["testKinds"].items() if counts.get(k))
        parts.append(MANUAL["test"].format(list=wanted))
    rules = MANUAL["rules"]
    if any(k in QUESTION_SECTIONS for k in selected):
        rules += " " + MANUAL["answers"]
    head = MANUAL["head"].format(cls=cls, subject=subject, book=book, chapter=chapter, pages=pages)
    return "\n\n".join([head] + [f"Part {i}. {text}" for i, text in enumerate(parts, 1)] + [rules])


def _client(api_key: str | None = None) -> anthropic.Anthropic:
    return anthropic.Anthropic(api_key=api_key or None, max_retries=4, timeout=1800)


class Cancelled(RuntimeError):
    """The person pressed Stop."""


def _via_api(pdf_bytes: bytes, prompt: str, title: str, api_key: str, schema: dict,
             log=print, progress=None, cancel=None) -> tuple[dict, str]:
    content = [
        {"type": "document",
         "source": {"type": "base64", "media_type": "application/pdf",
                    "data": base64.standard_b64encode(pdf_bytes).decode()},
         "title": title},
        {"type": "text", "text": prompt},
    ]
    try:
        with _client(api_key).beta.messages.stream(
            model=MODEL,
            max_tokens=64000,
            system=SYSTEM,
            thinking={"type": "adaptive"},
            output_config={"effort": "high",
                           "format": {"type": "json_schema", "schema": schema}},
            # If a safety classifier declines, let the API retry on a suitable model.
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            messages=[{"role": "user", "content": content}],
        ) as stream:
            log("Claude accepted the request and is reading the chapter …")
            started, chars, thinking, last = time.time(), 0, 0, 0.0
            for event in stream:
                if cancel is not None and cancel.is_set():
                    raise Cancelled("Stopped.")
                if event.type == "content_block_delta":
                    if event.delta.type == "text_delta":
                        if not chars:
                            log(f"Claude started writing the answer after {int(time.time() - started)} s.")
                        chars += len(event.delta.text)
                    elif event.delta.type == "thinking_delta":
                        thinking += len(event.delta.thinking)
                now = time.time()
                if progress and now - last >= 1:
                    last = now
                    progress(f"Receiving the answer from Claude: {chars:,} characters, {int(now - started)} s so far"
                             if chars else f"Claude is reading and thinking … {int(now - started)} s so far")
            message = stream.get_final_message()
            log(f"Claude finished writing: {chars:,} characters in {int(time.time() - started)} s.")
    except anthropic.AuthenticationError:
        raise RuntimeError("The API key was rejected. Check it in Settings.")
    except anthropic.RateLimitError:
        raise RuntimeError("The API rate limit was reached. Wait a minute and try again.")
    except anthropic.APIConnectionError:
        raise RuntimeError("Could not reach the Claude API. Check your internet connection.")

    if message.stop_reason == "refusal":
        raise RuntimeError(f"Claude declined this request: {message.stop_details}")
    if message.stop_reason == "max_tokens":
        raise RuntimeError("The output was too long; split the chapter into smaller parts in Settings.")
    text = next(b.text for b in message.content if b.type == "text")
    usage = f"{message.usage.input_tokens} in / {message.usage.output_tokens} out tokens"
    return json.loads(text), usage


_GEMINI_STANDIN: dict = {}   # chosen model -> (model that answered instead, when); reused for 30 minutes


def _via_gemini(pdf_bytes, prompt, schema, api_key, model, output_limit, *, log, progress, cancel):
    """Gemini with the chosen model; if it fails (busy, withdrawn, out of quota, cut off or
    unreadable answer, ...), try every other model the key lists, one by one (Flash models first).
    A stand-in that answered in the last 30 minutes is tried first, so later parts don't wait again."""
    import gemini
    queue = [{"id": model, "output_limit": output_limit}]
    standin = _GEMINI_STANDIN.get(model)
    if standin and time.time() - standin[1] < 1800:
        log(f"{model} was busy a few minutes ago; using {standin[0]['id']}, which answered then.")
        queue.insert(0, standin[0])
    tried, looked_up, limits = [], False, 0
    while queue:
        m = queue.pop(0)
        try:
            data, usage = gemini.generate(pdf_bytes, prompt, SYSTEM, schema, api_key=api_key, model=m["id"],
                                          output_limit=m["output_limit"], log=log, progress=progress, cancel=cancel)
        except (gemini.ModelUnavailable, gemini.UsageLimit) as e:
            # Free-tier quotas are counted per model, so another model may still have requests left.
            limited = isinstance(e, gemini.UsageLimit)
            tried.append(f"{m['id']}: usage limit reached ({str(e)[:160]})" if limited else f"{m['id']}: {e}")
            limits += limited
            if standin and m["id"] == standin[0]["id"]:
                _GEMINI_STANDIN.pop(model, None)          # the stand-in is busy now too
            if not looked_up:                              # find the other models to try, once
                looked_up = True
                skip = {m["id"]} | {q["id"] for q in queue}
                try:
                    extra = [c for c in gemini.fallbacks(gemini.list_models(api_key), model) if c["id"] not in skip]
                except Exception:
                    extra = []
                queue += extra
            if queue:
                why = "has reached your key's usage limit" if limited else f"did not give an answer ({e})"
                log(f"Gemini {m['id']} {why}. Trying {queue[0]['id']} instead …")
            continue
        if m["id"] != model:
            _GEMINI_STANDIN[model] = (m, time.time())
            log(f"Tip: {m['id']} answered while {model} did not. You can choose {m['id']} in Settings → Model.")
        return data, usage
    if limits == len(tried):
        raise gemini.UsageLimit("every model tried has reached its limit: " + "; ".join(tried))
    raise RuntimeError("No Gemini model answered. " + " | ".join(tried)
                       + " Try again later, choose another model in Settings, or split the chapter.")


def _via_chat(provider, pdf_bytes, prompt, schema, api_key, model, *, log, progress, cancel):
    """ChatGPT (OpenAI) or GitHub Copilot (GitHub Models) with the chosen model; if it is unavailable or out of
    quota, try up to two other models the key lists."""
    import openai_chat as oc
    queue, tried, looked_up = [model], [], False
    while queue:
        m = queue.pop(0)
        try:
            return oc.generate(provider, pdf_bytes, prompt, SYSTEM, schema, api_key=api_key, model=m,
                               log=log, progress=progress, cancel=cancel)
        except (oc.ModelUnavailable, oc.UsageLimit) as e:
            tried.append(f"{m}: {e}")
            if not looked_up:
                looked_up = True
                try:
                    queue += [x["id"] for x in oc.fallbacks(oc.list_models(provider, api_key), model) if x["id"] not in queue]
                except Exception:
                    pass
            if queue:
                log(f"{oc.PROVIDERS[provider]['name']} model {m} did not give an answer ({str(e)[:160]}). Trying {queue[0]} instead …")
    raise RuntimeError(f"No {oc.PROVIDERS[provider]['name']} model answered. " + " | ".join(tried)
                       + " Try again later, choose another model in Settings, or split the chapter.")


def generate_chapter(pdf_bytes: bytes, *, cls: str, subject: str, book: str, chapter: int,
                     page_note: str = "", engine: str = "api_key", api_key: str = "",
                     sections=None, gemini_model: str = "", gemini_output_limit: int = 0, model: str = "",
                     log=print, progress=None, cancel=None) -> dict:
    """Return the study material (dict matching build_schema(sections)) for one chapter PDF.

    engine="claude_login": the signed-in Claude Pro/Max account via Claude Code.
    engine="api_key":      the Anthropic API with the given key (or ANTHROPIC_API_KEY).
    engine="gemini":       the Google Gemini API with the given key and model.
    engine="openai":       ChatGPT through the OpenAI API (key, `model`); "github": GitHub Copilot through GitHub Models
                           (token, `model`; chapter text only).
    sections: keys of SECTIONS to write (default DEFAULT_SECTIONS).
    """
    sections = claude_sections(DEFAULT_SECTIONS if sections is None else sections)
    if not sections:
        raise RuntimeError("Choose at least one section to prepare.")
    schema = build_schema(sections)
    prompt = build_prompt(sections, cls=cls, subject=subject, book=book, chapter=chapter,
                          pages_note=page_note)
    if engine == "claude_login":
        import claude_cli
        log("Sending the chapter to Claude Code (your Claude login). Claude Code reports nothing "
            "until it finishes; the timer below shows it is still working.")
        data, usage = claude_cli.run_structured(pdf_bytes, prompt, SYSTEM, schema,
                                                progress=progress, cancel=cancel), "Claude login"
    elif engine in ("openai", "github"):
        data, usage = _via_chat(engine, pdf_bytes, prompt, schema, api_key, model, log=log, progress=progress, cancel=cancel)
    elif engine == "gemini":
        data, usage = _via_gemini(pdf_bytes, prompt, schema, api_key, gemini_model, gemini_output_limit,
                                  log=log, progress=progress, cancel=cancel)
    else:
        log(f"Sending the chapter PDF ({len(pdf_bytes) / 1e6:.1f} MB) to the Claude API ({MODEL}) …")
        data, usage = _via_api(pdf_bytes, prompt, f"{book} - Chapter {chapter}", api_key, schema,
                               log=log, progress=progress, cancel=cancel)
    for key in sections:
        data.setdefault(key, [])
    data.setdefault("chapter_title", f"Chapter {chapter}")
    counts = ", ".join(f"{len(data[k])} {COUNT_WORDS[k]}" for k in sections)
    log(f"Chapter {chapter}{page_note}: {counts} ({usage})")
    return data


def merge_parts(parts: list[dict]) -> dict:
    """Join the results of a chapter that was split into page ranges."""
    merged = {"chapter_title": parts[0]["chapter_title"]}
    for key in SECTIONS:
        if not any(key in part for part in parts):
            continue
        seen, items = set(), []
        for part in parts:
            for item in part.get(key, []):
                sig = json.dumps(item, sort_keys=True, ensure_ascii=False).lower()
                if sig not in seen:
                    seen.add(sig)
                    items.append(item)
        merged[key] = items
    return merged

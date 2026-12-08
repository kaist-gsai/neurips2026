#!/usr/bin/env python3
"""Turn the form's responses Sheet (downloaded as CSV) into entries.js for the page.

Usage:
    In the responses Sheet: File > Download > Comma-separated values (.csv)
    python3 scripts/build_entries.py ~/Downloads/responses.csv

Only these columns are published: presenter, title, location, session, links, job interests.
Emails and timestamps are never written out. Rows without consent are skipped.
"""
import csv
import json
import re
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "entries.js"
# A link with or without https://, e.g. "github.com/a/b" or "www.example.org/x".
URL = re.compile(r"(?:https?://)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/?#][^\s,;<>\"']*)?", re.I)


def extract_links(text):
    out = []
    for m in URL.findall(text):
        m = m.rstrip(".)")
        out.append(m if re.match(r"https?://", m, re.I) else "https://" + m)
    return list(dict.fromkeys(out))


# Awards to highlight on the page, keyed by the start of the paper title (any case). These come
# from outside the form, so they live here and survive every rebuild.
AWARDS = {
    "HABIT: Human-Aware Behavior and Interaction Training Dataset":
        "Best Paper Runner-Up · Evaluations & Datasets Track",
}


def award_for(title):
    return next((a for t, a in AWARDS.items() if title.lower().startswith(t.lower())), "")


# ---------- Text clean-up, so entries look consistent whatever people typed ----------

# Words kept lowercase inside a title (articles, conjunctions, prepositions).
SMALL_WORDS = set("""a an the and but or nor for so yet as at by in of off on per to up via vs
    vs. with from into onto over under upon than versus""".split())
# Restored when a whole title was typed in one case, since then the original is unknowable.
ACRONYMS = {w.lower(): w for w in """AI LLM LLMs VLM VLMs MLLM MLLMs RL RLHF NLP CV GNN GNNs MLP RAG MoE
    ViT ViTs GAN GANs VAE CNN RNN SGD KG QA OOD LoRA PEFT MOF MOFs DNA RNA GPT BERT 2D 3D 4D""".split()}
# A plain lowercase word: letters, optionally an apostrophe part and hyphenated parts ("co-folding").
LOWER_WORD = re.compile(r"[a-z]+(?:['’][a-z]+)?(?:-[a-z0-9]+)*")


def _cap_first(word):
    return word[:1].upper() + word[1:]


def _single_case(text):
    letters = [c for c in text if c.isalpha() and c.isascii()]
    return bool(letters) and (all(c.islower() for c in letters) or all(c.isupper() for c in letters))


def normalize_title(title):
    """Title case, changing only what is safe: lowercase words gain a capital (short words
    excepted), words with inner capitals or digits are left alone, in a hyphenated word only the
    first part is capitalized, and common ML acronyms typed in lowercase are restored. A title
    typed all in one case is lowercased first."""
    title = re.sub(r"\s+", " ", title).strip(" \"'“”‘’").rstrip(".").strip()
    one_case = _single_case(title)
    if one_case:
        title = title.lower()
    out, start = [], True  # start: first word of the title or of a subtitle
    for token in title.split(" "):
        m = re.match(r"^([(\[“\"']*)(.*?)([)\]”\"',;:?!.]*)$", token)
        pre, word, post = m.groups()
        bare = word.lower()
        if LOWER_WORD.fullmatch(word):
            segs = [ACRONYMS.get(x, x) for x in word.split("-")]  # "llms" -> "LLMs", "gpt-4" -> "GPT-4"
            if segs[0] not in ACRONYMS.values() and (start or bare not in SMALL_WORDS):
                segs[0] = _cap_first(segs[0])
            word = "-".join(segs)
        elif not start and bare in SMALL_WORDS and word == _cap_first(bare):
            word = bare  # "Learning To Rank" -> "Learning to Rank"
        out.append(pre + word + post)
        start = post.endswith((":", "?", "!")) or word in ("—", "–", "-")
    return " ".join(out)


def normalize_name(name):
    """Capitalize name parts typed all-lowercase or all-caps ("kiyoung seong", "SEONG");
    leave mixed-case parts ("McDonald") and non-Latin names as typed."""
    parts = []
    for token in name.split():
        if _single_case(token) and token.isascii():
            token = re.sub(r"[A-Za-z]+", lambda m: _cap_first(m.group().lower()), token)
        parts.append(token)
    return " ".join(parts)


def normalize_names(text):
    """Presenter list as "A, B, C", whether people used commas, "and", "&" or ";"."""
    names = re.split(r"\s*(?:,|;|&|\band\b)\s*", text.strip(), flags=re.I)
    return ", ".join(normalize_name(n) for n in names if n.strip())


# A session label as the form lists it, e.g. "Wed 9 · 4:30–7:30 PM · Poster Session 2".
LABEL_START = r"(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d{1,2} · "


def split_sessions(text):
    """Split an answer that names several sessions: checkbox answers are joined with ";",
    and people typing into "Other" separate listed labels with commas."""
    parts = []
    for chunk in text.split(";"):
        parts += re.split(r",\s*(?=" + LABEL_START + ")", chunk)
    return [p.strip() for p in parts if p.strip()] or [""]


class MultiRow(list):
    """A response row as (header, value) pairs; headers may repeat."""
    def items(self):
        return iter(self)


def col(row, prefix):
    """Value of the columns whose header starts with prefix. If the form was rebuilt, the Sheet
    can hold several columns with the same name, so take the last one that is filled in."""
    vals = [(v or "").strip() for k, v in row.items() if k and k.strip().lower().startswith(prefix.lower())]
    return next((v for v in reversed(vals) if v), "")


def main(path):
    # csv.DictReader keeps only the last of several same-named columns, so pair headers and
    # values ourselves and keep every column.
    with open(path, newline="", encoding="utf-8-sig") as f:
        reader = csv.reader(f)
        header = next(reader)
        rows = [MultiRow(zip(header, r)) for r in reader]

    entries, skipped = {}, 0
    for row in rows:
        if not col(row, "Consent"):
            skipped += 1
            continue
        title = normalize_title(col(row, "Paper title"))
        if not title:
            skipped += 1
            continue
        base = {
            "presenter": normalize_names(col(row, "Presenter name")),
            "title": title,
            "location": col(row, "NeurIPS location"),
            "links": extract_links(col(row, "Links")),
            "job": [j.strip() for j in re.split(r"[;,]", col(row, "Are any presenters looking")) if j.strip()],
        }
        if award_for(title):
            base["award"] = award_for(title)
        # One entry per session, so a paper with an oral and a poster shows in both slots.
        for session in split_sessions(col(row, "Your session")):
            # A later response for the same paper and session replaces the earlier one.
            entries[(title.lower(), session)] = {**base, "session": session}

    data = json.dumps(list(entries.values()), ensure_ascii=False, indent=1)
    OUT.write_text(f"// Generated by scripts/build_entries.py from the form responses. Do not edit by hand.\nconst ENTRIES = {data};\n", encoding="utf-8")
    print(f"Wrote {len(entries)} entries to {OUT} ({skipped} rows skipped: no consent or no title).")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])

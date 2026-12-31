#!/usr/bin/env python3
"""Build public/data/words.json: 5,000 most common Vietnamese words.

Sources (all open/freely licensed, see README.md for attribution):
- Frequency & compound segmentation: tabidots/vn-freqs (Leipzig Corpora + OpenSubtitles2016)
- Definitions, POS, IPA & examples: Kaikki.org / English Wiktionary (CC BY-SA 4.0)
- Supplementary example sentences: Tatoeba via ManyThings.org (CC BY 2.0 FR)

Usage:
    python3 scripts/build_dataset.py --data-dir /path/to/raw/data
"""

from __future__ import annotations

import argparse
import json
import os
import re
import unicodedata
import zipfile
from collections import defaultdict
from pathlib import Path

TARGET_COUNT = 5000

# Map vn_word_frequencies POS labels to Kaikki POS codes
FREQ_POS_MAP = {
    "adjective": "adj",
    "adverb": "adv",
    "classifier": "classifier",
    "conjunction": "conj",
    "determiner": "det",
    "interjection": "intj",
    "noun": "noun",
    "numeral": "num",
    "particle": "particle",
    "preposition": "prep",
    "pronoun": "pron",
    "verb": "verb",
}

POS_SHORT = {
    "noun": "n",
    "verb": "v",
    "adj": "adj",
    "adv": "adv",
    "pron": "pron",
    "prep": "prep",
    "conj": "conj",
    "det": "det",
    "particle": "part",
    "num": "num",
    "intj": "intj",
    "classifier": "clf",
    "proverb": "prov",
    "phrase": "phr",
    "contraction": "contr",
    "prefix": "pref",
    "suffix": "suff",
    "postp": "postp",
}

SKIP_POS = {"character", "symbol", "punct", "name", "combining_form", "affix", "romanization"}

BAD_SENSE_TAGS = {
    "form-of",
    "alt-of",
    "obsolete",
    "archaic",
    "historical",
    "misspelling",
    "rare",
    "dated",
    "vulgar",
    "offensive",
    "derogatory",
    "pejorative",
    "slang",
    "dialectal",
    "literary",
    "poetic",
    "figurative",
    "humorous",
    "jocular",
    "in-compounds",
    "morpheme",
    "abbreviation",
    "clipping",
    "initialism",
    "acronym",
    "contraction",
    "ellipsis",
}

REJECT_GLOSS_RE = re.compile(
    r"^(alternative (form|spelling)|obsolete|archaic|misspelling|abbreviation|"
    r"short for|clipping of|initialism|acronym|surname|given name|a (male|female) given name|"
    r"a city |a province |a district |a town |a village |a commune |a ward |"
    r"a country |a river |a mountain |a lake |a sea |an island |ellipsis of|"
    r"former name of|historical name of|syncopic form|eye dialect|pronunciation spelling|"
    r"han-nom|chu nom|see |synonym of|contraction of|apocopic|used in |only used in|"
    r"reduplicant of|intensifier of|diminutive of|augmentative of)",
    re.IGNORECASE,
)

# Concise learner-friendly overrides for top ambiguous grammatical words where
# Wiktionary leads with verbose grammatical prose or rare homographs.
TOP_OVERRIDES = {
    "không": ("adv", "not; no", "Negates a verb or adjective; placed at the end of a sentence to form a yes/no question."),
    "là": ("verb", "to be", "Copula linking a subject to a noun phrase (equals / is / am / are)."),
    "tôi": ("pron", "I; me", "Neutral first-person singular pronoun used in polite or everyday speech."),
    "có": ("verb", "to have; there is", "Indicates possession, existence, or forms affirmative answers (yes)."),
    "của": ("prep", "of (belonging to)", "Possessive marker connecting an item to its owner or source."),
    "và": ("conj", "and", "Coordinating conjunction joining words, phrases, or clauses."),
    "anh": ("pron", "you / I (older brother)", "Older brother; also polite pronoun for a slightly older male or husband."),
    "được": ("verb", "to get; can; okay", "To receive, win, or be allowed to do something; marks passive positive outcomes."),
    "đã": ("particle", "already (past marker)", "Aspect marker indicating a completed or past action."),
    "cho": ("verb", "to give; for", "To give something; also used as a preposition meaning 'for' or 'to'."),
    "sẽ": ("particle", "will (future marker)", "Tense marker placed before a verb to indicate a future action."),
    "đó": ("pron", "that; there", "Demonstrative pointing to something farther away or already mentioned."),
    "các": ("det", "the; all (plural)", "Plural marker placed before nouns referring to multiple items or people."),
    "người": ("noun", "person; people", "A human being; also used as a classifier for people."),
    "trong": ("prep", "in; inside; within", "Indicates being inside a space, group, or period of time."),
    "với": ("prep", "with; along with", "Indicates accompaniment, cooperation, or connection."),
    "này": ("det", "this", "Demonstrative placed after a noun to refer to something nearby."),
    "đi": ("verb", "to go", "To move from one place to another; at the end of a sentence, urges action."),
    "phải": ("verb", "must; have to; right", "Modal verb expressing obligation; also means 'correct' or 'right side'."),
    "gì": ("pron", "what; anything", "Interrogative pronoun used to ask 'what?' or express 'anything'."),
    "em": ("pron", "you / I (younger sibling)", "Younger sibling; also affectionate pronoun for a younger person or partner."),
    "nó": ("pron", "it; he; she", "Third-person singular pronoun for animals, objects, children, or close peers."),
    "nhưng": ("conj", "but; however", "Introduces a contrast or exception."),
    "cũng": ("adv", "also; too; as well", "Indicates similarity or addition to what was just stated."),
    "mà": ("conj", "but; that; which", "Relativizer or conjunction linking clauses, often expressing contrast."),
    "ở": ("prep", "at; in; to stay", "Indicates location or living/staying at a place."),
    "một": ("num", "one; a; an", "The numeral 1; also used as an indefinite article before singular nouns."),
    "rất": ("adv", "very", "Intensifier placed before adjectives or stative verbs."),
    "nhiều": ("adj", "many; much; a lot", "Expresses a large quantity or amount."),
    "về": ("verb", "to return; about", "To go back home or to a previous place; also means 'about/regarding'."),
    "ra": ("verb", "to go out; exit", "To move outward or appear; also a directional complement."),
    "làm": ("verb", "to do; to make; to work", "General action verb for performing tasks, creating, or working."),
    "biết": ("verb", "to know", "To have knowledge, awareness, or know how to do something."),
    "thì": ("conj", "then; as for", "Topic marker or conjunction introducing a consequence or result."),
    "như": ("prep", "like; as", "Expresses similarity or comparison."),
    "nói": ("verb", "to speak; to say; to talk", "To communicate using spoken words."),
    "khi": ("conj", "when", "Introduces a time clause or refers to a moment/occasion."),
    "hay": ("conj", "or; good; often", "Means 'or' (in questions), 'interesting/good' (for stories/songs), or 'often'."),
    "nếu": ("conj", "if", "Introduces a conditional clause."),
    "đây": ("pron", "here; this", "Refers to the current location or something right in front of the speaker."),
    "từ": ("prep", "from; word", "Indicates a starting point in time or space; also means 'word'."),
    "còn": ("adv", "still; remaining; and", "Indicates continuation, what is left over, or shifts topic ('as for')."),
    "bạn": ("noun", "friend; you", "A friend or companion; also neutral 'you' among peers."),
    "đến": ("verb", "to arrive; to come; to", "To reach a place or point in time."),
    "chị": ("pron", "older sister; you (older woman)", "Older sister; polite pronoun for a slightly older woman."),
    "ông": ("pron", "grandfather; Mr.; you (older man)", "Grandfather; polite title/pronoun for an older man."),
    "bà": ("pron", "grandmother; Mrs.; you (older woman)", "Grandmother; polite title/pronoun for an older woman."),
    "họ": ("pron", "they; them; family name", "Third-person plural pronoun; also means 'surname/clan'."),
    "chúng": ("pron", "they; we (plural prefix)", "Pluralizer for pronouns such as chúng tôi (we) and chúng ta (we inclusive)."),
    "rồi": ("particle", "already; then", "Sentence-final marker for completed action, or 'then/next'."),
    "lại": ("adv", "again; back", "Indicates repetition, reversal, or moving back toward the speaker."),
    "vào": ("verb", "to enter; into", "To go inside a place; also used as a preposition for dates/times."),
    "lên": ("verb", "to go up; ascend", "To move upward; also a directional complement."),
    "xuống": ("verb", "to go down; descend", "To move downward or get off a vehicle."),
    "con": ("noun", "child; animal classifier", "One's child; pronoun for a younger person; classifier for animals and living things."),
    "cái": ("classifier", "thing; object (general classifier)", "The most common classifier for inanimate objects."),
    "cô": ("pron", "aunt; Miss; female teacher", "Father's younger sister; polite term for a young woman or female teacher."),
    "chỉ": ("adv", "only; just; to point", "Restricts scope ('only'); as a verb means 'to point' or 'to show'."),
    "đều": ("adv", "all; evenly; equally", "Placed before a verb to indicate that every subject does the action."),
    "đang": ("particle", "currently (-ing)", "Progressive aspect marker indicating an ongoing action."),
    "sao": ("pron", "why; how; star", "Informal question word for 'why?' or 'how?'; as a noun means 'star'."),
    "ai": ("pron", "who; anyone", "Interrogative pronoun for people ('who?')."),
    "đâu": ("pron", "where; nowhere", "Interrogative pronoun for place ('where?')."),
    "nào": ("det", "which; what", "Interrogative determiner placed after a noun ('which one?')."),
    "bao giờ": ("pron", "when; ever", "Asks 'when?' or refers to any point in time."),
    "cần": ("verb", "to need; necessary", "Expresses need or necessity."),
    "muốn": ("verb", "to want", "Expresses desire or intention."),
    "thấy": ("verb", "to see; to feel", "To perceive with the eyes or to feel/notice something."),
    "nghe": ("verb", "to hear; to listen", "To perceive sound or listen attentively."),
    "xem": ("verb", "to watch; to look; to see", "To view something intentionally, such as TV or a book."),
    "ăn": ("verb", "to eat", "To consume food."),
    "uống": ("verb", "to drink", "To consume liquid."),
    "ngủ": ("verb", "to sleep", "To rest in sleep."),
    "nhà": ("noun", "house; home; family", "A residential building, home, or household."),
    "nước": ("noun", "water; country", "Liquid water; also means 'nation/country'."),
    "năm": ("noun", "year; five", "A calendar year; also the numeral 5."),
    "ngày": ("noun", "day; date", "A 24-hour period or daytime."),
    "đêm": ("noun", "night", "The period of darkness between evening and morning."),
    "giờ": ("noun", "hour; time; now", "A unit of 60 minutes, time of day, or shortened for 'bây giờ' (now)."),
    "việc": ("noun", "work; matter; task", "A job, duty, affair, or matter to handle."),
    "cách": ("noun", "way; method; to be apart", "A manner or method of doing something; distance between two points."),
    "lần": ("noun", "time; occasion; turn", "A single occurrence or instance of an event."),
    "điều": ("noun", "thing; matter; fact", "An abstract thing, statement, or point."),
    "mình": ("pron", "self; I; we", "Reflexive pronoun ('self'), or intimate pronoun for 'I/me' and 'we'."),
    "ta": ("pron", "we; us; I", "First-person pronoun, often inclusive ('we') or casual."),
    "quá": ("adv", "too; very; excessively", "Intensifier placed after adjectives meaning 'so' or 'too much'."),
    "hơn": ("adv", "more; -er (comparative)", "Forms comparatives: taller, better, more than."),
    "nhất": ("adv", "most; -est (superlative)", "Forms superlatives: the best, the biggest, first."),
    "cả": ("det", "whole; entire; both; all", "Emphasizes completeness or inclusion."),
    "mọi": ("det", "every; all", "Placed before a noun to refer to each member of a group."),
    "những": ("det", "the; some (plural)", "Plural marker typically referring to a specific subset of things."),
    "mỗi": ("det", "each; every", "Refers to items individually within a group."),
    "vẫn": ("adv", "still", "Indicates a state or action continues despite expectations."),
    "chưa": ("adv", "not yet", "Negates whether an action has happened up to the present moment."),
    "đừng": ("adv", "don't (prohibitive)", "Used in commands to tell someone not to do something."),
    "hãy": ("particle", "let's; please (imperative)", "Soft command marker encouraging someone to do something."),
    "luôn": ("adv", "always; right away", "Happening constantly, or done immediately without delay."),
    "chắc": ("adj", "sure; certain; firm", "Confident or physically sturdy; also 'probably'."),
    "thật": ("adj", "real; true; truly", "Genuine, honest, or used before adjectives to mean 'really'."),
    "mới": ("adj", "new; just (recently)", "Recently made or acquired; before a verb means 'just did'."),
    "cũ": ("adj", "old (things)", "Used for objects that are no longer new (not for people's age)."),
    "tốt": ("adj", "good; well", "High quality, kind, or favorable."),
    "đẹp": ("adj", "beautiful; nice; handsome", "Visually pleasing or attractive."),
    "nhỏ": ("adj", "small; little; young", "Little in size, volume, or age."),
    "lớn": ("adj", "big; large; great", "Large in size, degree, or importance."),
    "cao": ("adj", "tall; high", "Having great height or level."),
    "dài": ("adj", "long", "Having great length in space or time."),
    "nhanh": ("adj", "fast; quick", "Moving or happening at high speed."),
    "chậm": ("adj", "slow", "Moving or happening at low speed."),
    "khó": ("adj", "difficult; hard", "Requiring effort or skill to do or understand."),
    "dễ": ("adj", "easy", "Not difficult; simple to do."),
}

# Vietnamese diacritic synthesis helpers for minimal-pair spelling distractors
TONE_GROUPS = [
    ["a", "à", "á", "ả", "ã", "ạ"],
    ["ă", "ằ", "ắ", "ẳ", "ẵ", "ặ"],
    ["â", "ầ", "ấ", "ẩ", "ẫ", "ậ"],
    ["e", "è", "é", "ẻ", "ẽ", "ẹ"],
    ["ê", "ề", "ế", "ể", "ễ", "ệ"],
    ["i", "ì", "í", "ỉ", "ĩ", "ị"],
    ["o", "ò", "ó", "ỏ", "õ", "ọ"],
    ["ô", "ồ", "ố", "ổ", "ỗ", "ộ"],
    ["ơ", "ờ", "ớ", "ở", "ỡ", "ợ"],
    ["u", "ù", "ú", "ủ", "ũ", "ụ"],
    ["ư", "ừ", "ứ", "ử", "ữ", "ự"],
    ["y", "ỳ", "ý", "ỷ", "ỹ", "ỵ"],
]

CHAR_TO_TONE_GROUP = {}
for g_idx, grp in enumerate(TONE_GROUPS):
    for t_idx, ch in enumerate(grp):
        CHAR_TO_TONE_GROUP[ch] = (g_idx, t_idx)

VOWEL_BASE_SWAPS = {
    "a": ["ă", "â"],
    "ă": ["a", "â"],
    "â": ["a", "ă"],
    "e": ["ê"],
    "ê": ["e"],
    "o": ["ô", "ơ"],
    "ô": ["o", "ơ"],
    "ơ": ["o", "ô"],
    "u": ["ư"],
    "ư": ["u"],
    "d": ["đ"],
    "đ": ["d"],
}

# Canonical old -> new tone placement isn't needed for display, only for dedup keys
def strip_diacritics(s: str) -> str:
    nfd = unicodedata.normalize("NFD", s)
    out = "".join(c for c in nfd if unicodedata.category(c) != "Mn")
    return out.replace("đ", "d").replace("Đ", "D").lower()


def strip_tone_only(s: str) -> str:
    # Keep vowel hats/breves/horns and đ, strip tone marks only
    nfd = unicodedata.normalize("NFD", s)
    tone_marks = {"\u0300", "\u0301", "\u0303", "\u0309", "\u0323"}
    return unicodedata.normalize("NFC", "".join(c for c in nfd if c not in tone_marks)).lower()


def canon(s: str) -> str:
    return unicodedata.normalize("NFC", s.strip().lower())


def clean_gloss(text: str) -> str:
    t = re.sub(r"\s+", " ", text.strip())
    # Drop trailing period if short
    if t.endswith(".") and t.count(".") == 1:
        t = t[:-1].strip()
    # Trim extremely long parenthetical notes if result still meaningful
    if len(t) > 110:
        short = re.sub(r"\s*\([^)]{20,}\)", "", t).strip()
        if len(short) >= 6:
            t = short
    if len(t) > 120:
        t = t[:117].rsplit(" ", 1)[0].rstrip(",;:") + "…"
    return t


def pick_meaning_and_def(word: str, raw_gloss: str) -> tuple[str, str]:
    """Return (concise_meaning, fuller_definition)."""
    cleaned = clean_gloss(raw_gloss)
    # Remove leading 'to ' duplication not needed; keep it for verbs
    # If multiple semicolon-separated clauses, use first 1-2 short parts as concise meaning
    parts = [p.strip() for p in re.split(r"[;,]", cleaned) if p.strip()]
    if len(cleaned) <= 42:
        meaning = cleaned
    elif parts:
        meaning = parts[0]
        if len(meaning) < 16 and len(parts) > 1 and len(meaning) + len(parts[1]) + 2 <= 44:
            meaning = f"{meaning}; {parts[1]}"
    else:
        meaning = cleaned[:40].rsplit(" ", 1)[0] + "…"
    meaning = meaning.rstrip(".;:")
    if len(meaning) > 52:
        meaning = meaning[:49].rsplit(" ", 1)[0].rstrip(",;:") + "…"
    definition = cleaned if cleaned.lower() != meaning.lower() else ""
    return meaning, definition


def score_sense(pos: str, sense: dict, hint_pos: set[str], rank: int) -> float:
    tags = {t.lower() for t in sense.get("tags", [])}
    if tags & {"form-of", "alt-of", "obsolete", "archaic", "misspelling", "vulgar", "offensive"}:
        return -1000.0
    glosses = sense.get("glosses", [])
    if not glosses:
        return -1000.0
    g = glosses[0].strip()
    if len(g) < 2 or REJECT_GLOSS_RE.search(g):
        return -1000.0

    score = 0.0
    if pos in hint_pos:
        score += 12.0
    elif hint_pos:
        score -= 4.0

    # For very frequent words, favor grammatical function POS when present in hints
    if rank <= 150 and pos in {"pron", "prep", "conj", "det", "particle", "num"} and pos in hint_pos:
        score += 10.0

    # Penalize rare/dated/literary/slang/dialectal senses
    penalty_tags = tags & BAD_SENSE_TAGS
    score -= 10.0 * len(penalty_tags)

    # Slightly penalize dialect-only senses (unless Northern+Southern both tagged)
    if ("southern" in tags or "central" in tags) and "northern" not in tags:
        score -= 2.5

    # Reward having a clean example sentence
    if sense.get("examples"):
        score += 3.0

    # Reward concise, dictionary-style glosses
    if 3 <= len(g) <= 65:
        score += 4.0
    elif len(g) > 110:
        score -= 4.0

    return score


def extract_ipa(sounds_list: list[list[dict]]) -> str:
    hanoi = ""
    fallback = ""
    for sounds in sounds_list:
        for s in sounds:
            ipa = s.get("ipa", "").strip()
            if not ipa:
                continue
            tags = s.get("tags", [])
            if any("Hà-Nội" in t or "Hanoi" in t for t in tags):
                hanoi = ipa
                break
            if not fallback:
                fallback = ipa
        if hanoi:
            break
    return hanoi or fallback


def is_clean_sentence(vi: str, en: str) -> bool:
    if not vi or not en or "\n" in vi or "\n" in en or "‖" in vi or "→" in vi:
        return False
    if len(vi) < 10 or len(vi) > 95 or len(en) > 110:
        return False
    # Skip rude/slang/dialect examples that confuse beginners
    if re.search(r"\b(tao|mày|ngu như|chửi|đm|địt|lồn|cặc)\b", vi, re.IGNORECASE):
        return False
    return True


def extract_kaikki_example(word: str, sense: dict) -> tuple[str, str] | None:
    pat = make_word_pattern(word)
    best: tuple[int, str, str] | None = None
    for ex in sense.get("examples", []):
        vi = unicodedata.normalize("NFC", ex.get("text", "").strip())
        en = (ex.get("english") or ex.get("translation") or "").strip()
        if not is_clean_sentence(vi, en):
            continue
        if not pat.search(vi):
            continue
        # Avoid matching a word only inside a very common unrelated compound like "cô" in "cô đơn"
        if word.lower() == "cô" and "cô đơn" in vi.lower():
            continue
        # Prefer full sentences ending in punctuation over short fragments
        score = 0
        if vi[-1] in ".?!":
            score += 5
        if 18 <= len(vi) <= 68:
            score += 3
        if best is None or score > best[0]:
            best = (score, vi, en)
    return (best[1], best[2]) if best else None


def make_word_pattern(word: str) -> re.Pattern:
    escaped = re.escape(word)
    # Word boundary tolerant of Vietnamese Unicode letters
    return re.compile(rf"(?<![\wÀ-ỹ]){escaped}(?![\wÀ-ỹ])", re.IGNORECASE | re.UNICODE)


def generate_diacritic_distractors(word: str, real_by_base: dict[str, list[str]], rng_seed: int) -> list[str]:
    """Generate up to 3 plausible diacritic distractors (same base letters, altered tones/vowels)."""
    target = canon(word)
    base = strip_diacritics(target)
    candidates: list[str] = []
    seen = {target}

    # 1. Prefer REAL Vietnamese words from our corpus/dictionary with exact same base letters!
    for w in real_by_base.get(base, []):
        wc = canon(w)
        if wc not in seen and len(wc) == len(target):
            seen.add(wc)
            candidates.append(w)
        if len(candidates) >= 3:
            return candidates[:3]

    # 2. Synthesize tone-shifted variants on the LAST syllable first (most natural Vietnamese minimal pairs)
    syllables = target.split(" ")
    last_idx = len(syllables) - 1
    for syl_i in [last_idx] + list(range(last_idx)):
        syl = syllables[syl_i]
        # Find vowel index carrying a tone mark, or first vowel if ngang (unmarked)
        tone_pos = None
        vowel_pos = None
        for idx, ch in enumerate(syl):
            if ch in CHAR_TO_TONE_GROUP:
                g_idx, t_idx = CHAR_TO_TONE_GROUP[ch]
                if t_idx != 0:
                    tone_pos = idx
                    break
                if vowel_pos is None:
                    vowel_pos = idx
        pos = tone_pos if tone_pos is not None else vowel_pos
        if pos is not None:
            g_idx, t_idx = CHAR_TO_TONE_GROUP[syl[pos]]
            # Deterministic varied order based on seed
            tone_order = [((t_idx + offset + rng_seed) % 6) for offset in (1, 2, 3, 4, 5)]
            for new_t in tone_order:
                if new_t == t_idx:
                    continue
                new_ch = TONE_GROUPS[g_idx][new_t]
                new_syl = syl[:pos] + new_ch + syl[pos + 1 :]
                cand = " ".join(syllables[:syl_i] + [new_syl] + syllables[syl_i + 1 :])
                if cand not in seen:
                    seen.add(cand)
                    candidates.append(cand)
                if len(candidates) >= 3:
                    return candidates[:3]

    # 3. Vowel hat/breve/horn or d/đ swap fallback
    for syl_i in [last_idx] + list(range(last_idx)):
        syl = syllables[syl_i]
        for idx, ch in enumerate(syl):
            if ch in VOWEL_BASE_SWAPS:
                for alt in VOWEL_BASE_SWAPS[ch]:
                    new_syl = syl[:idx] + alt + syl[idx + 1 :]
                    cand = " ".join(syllables[:syl_i] + [new_syl] + syllables[syl_i + 1 :])
                    if cand not in seen:
                        seen.add(cand)
                        candidates.append(cand)
                    if len(candidates) >= 3:
                        return candidates[:3]

    return candidates[:3]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data-dir", required=True, help="Directory containing raw downloaded files")
    parser.add_argument(
        "--out",
        default=str(Path(__file__).resolve().parent.parent / "public" / "data" / "words.json"),
        help="Output JSON path",
    )
    args = parser.parse_args()
    data_dir = Path(args.data_dir)

    print("1/4 Loading Tatoeba Vietnamese-English sentence pairs...")
    tatoeba_pairs: list[tuple[str, str]] = []
    with zipfile.ZipFile(data_dir / "vie.zip") as zf:
        with zf.open("vie.txt") as f:
            for raw_line in f:
                parts = raw_line.decode("utf-8").strip().split("\t")
                if len(parts) < 2:
                    continue
                en, vi = parts[0].strip(), unicodedata.normalize("NFC", parts[1].strip())
                if 6 <= len(vi) <= 90 and len(en) <= 100:
                    tatoeba_pairs.append((vi, en))
    # Sort shortest natural sentences first for better mobile readability
    tatoeba_pairs.sort(key=lambda pair: len(pair[0]))
    # Build inverted index by lowercase token (syllable) for instant lookup
    tatoeba_by_syl: dict[str, list[int]] = defaultdict(list)
    word_syl_re = re.compile(r"[\wÀ-ỹ]+", re.UNICODE)
    for idx, (vi, _en) in enumerate(tatoeba_pairs):
        for tok in set(word_syl_re.findall(vi.lower())):
            tatoeba_by_syl[tok].append(idx)
    print(f"    Loaded {len(tatoeba_pairs)} clean sentence pairs.")

    print("2/4 Loading Kaikki Vietnamese Wiktionary entries...")
    entries: dict[str, list[dict]] = defaultdict(list)
    real_by_base: dict[str, list[str]] = defaultdict(list)
    seen_real_lower: set[str] = set()
    with open(data_dir / "kaikki-vi.jsonl", encoding="utf-8") as f:
        for line in f:
            obj = json.loads(line)
            pos = obj.get("pos", "")
            if pos in SKIP_POS:
                continue
            w = unicodedata.normalize("NFC", obj.get("word", "").strip())
            if not w or len(w) > 36:
                continue
            # Filter proper nouns / multi-word names starting with uppercase unless word is valid lowercase
            if re.search(r"\d", w):
                continue
            entries[canon(w)].append(obj)
            wl = canon(w)
            if wl not in seen_real_lower:
                seen_real_lower.add(wl)
                real_by_base[strip_diacritics(wl)].append(wl)
    print(f"    Indexed {len(entries)} unique Vietnamese headwords.")

    print("3/4 Selecting top 5,000 Vietnamese words from frequency list...")
    selected: list[dict] = []
    seen_words: set[str] = set()
    kaikki_ex_count = 0
    tatoeba_ex_count = 0

    with open(data_dir / "vn_word_frequencies.tsv", encoding="utf-8") as f:
        for line in f:
            parts = line.strip().split("\t")
            if len(parts) < 3:
                continue
            rank = int(parts[0])
            freq = int(parts[1])
            raw_word = unicodedata.normalize("NFC", parts[2].replace("_", " ").strip())
            pos_raw = parts[3] if len(parts) > 3 else ""
            hint_pos = {
                FREQ_POS_MAP[p.strip().lower()]
                for p in pos_raw.split(",")
                if p.strip().lower() in FREQ_POS_MAP
            }

            # Skip junk/punctuation/numbers/single latin consonants
            if not re.search(r"[a-zA-ZÀ-ỹ]", raw_word):
                continue
            if re.search(r"[^a-zA-ZÀ-ỹ\s'-]", raw_word):
                continue
            if len(raw_word) == 1 and raw_word.lower() not in {
                "à", "ạ", "á", "ả", "ã", "ô", "ơ", "ư", "ê", "ý", "ủ", "ờ", "ừ", "ổ", "ử"
            }:
                continue
            if len(raw_word) > 32:
                continue

            wl = canon(raw_word)
            if wl in seen_words:
                continue
            k_entries = entries.get(wl)
            if not k_entries:
                continue

            # Score all (entry, sense) pairs
            best_score = -999.0
            best_entry = None
            best_sense = None
            alt_senses: list[tuple[float, dict, dict]] = []
            sounds_list = []

            for obj in k_entries:
                sounds_list.append(obj.get("sounds", []))
                pos = obj.get("pos", "")
                for s in obj.get("senses", []):
                    sc = score_sense(pos, s, hint_pos, rank)
                    if sc > -500:
                        alt_senses.append((sc, obj, s))
                        if sc > best_score:
                            best_score = sc
                            best_entry = obj
                            best_sense = s

            if best_entry is None or best_sense is None:
                continue

            # Skip vulgar/offensive-only words
            if wl not in TOP_OVERRIDES and best_score < -18:
                continue

            seen_words.add(wl)
            display_word = wl  # vn-freqs is normalized lowercase; proper nouns excluded by SKIP_POS

            if wl in TOP_OVERRIDES:
                ov_pos, ov_mean, ov_def = TOP_OVERRIDES[wl]
                pos_code = POS_SHORT.get(ov_pos, ov_pos)
                meaning = ov_mean
                definition = ov_def
            else:
                pos_code = POS_SHORT.get(best_entry.get("pos", ""), best_entry.get("pos", "")[:4])
                raw_gloss = best_sense["glosses"][0]
                meaning, definition = pick_meaning_and_def(display_word, raw_gloss)

            # Secondary short gloss for extra definition context (if distinct)
            alt_senses.sort(key=lambda x: x[0], reverse=True)
            if not definition:
                for _, _obj, s in alt_senses[1:4]:
                    g = clean_gloss(s["glosses"][0])
                    if g.lower() != meaning.lower() and len(g) <= 85:
                        definition = g
                        break

            # Find best example sentence: prefer full sentence from Kaikki -> Tatoeba -> any clean Kaikki fragment
            ex_pair = extract_kaikki_example(display_word, best_sense)
            if ex_pair is None or ex_pair[0][-1] not in ".?!":
                # Check other senses for a full sentence
                for _, _obj, s in alt_senses:
                    if s is best_sense:
                        continue
                    cand = extract_kaikki_example(display_word, s)
                    if cand and (ex_pair is None or (cand[0][-1] in ".?!" and ex_pair[0][-1] not in ".?!")):
                        ex_pair = cand
                        if cand[0][-1] in ".?!":
                            break
            if ex_pair is not None and ex_pair[0][-1] in ".?!":
                kaikki_ex_count += 1
            else:
                # Try Tatoeba inverted index (intersection of syllables) for a full clean sentence
                syls = word_syl_re.findall(display_word.lower())
                found_tat = None
                if syls:
                    syls_sorted = sorted(syls, key=lambda s: len(tatoeba_by_syl.get(s, [])))
                    cand_ids = tatoeba_by_syl.get(syls_sorted[0], [])
                    if cand_ids:
                        pat = make_word_pattern(display_word)
                        for cid in cand_ids:
                            vi, en = tatoeba_pairs[cid]
                            if not is_clean_sentence(vi, en):
                                continue
                            if display_word == "cô" and "cô đơn" in vi.lower():
                                continue
                            if pat.search(vi):
                                found_tat = (vi, en)
                                break
                if found_tat:
                    ex_pair = found_tat
                    tatoeba_ex_count += 1
                elif ex_pair is not None:
                    kaikki_ex_count += 1

            ipa = extract_ipa(sounds_list)
            word_id = len(selected) + 1
            tier = (
                1
                if word_id <= 500
                else 2
                if word_id <= 1500
                else 3
                if word_id <= 3000
                else 4
            )

            entry_obj: dict = {
                "i": word_id,
                "w": display_word,
                "p": pos_code,
                "m": meaning,
                "t": tier,
            }
            if definition:
                entry_obj["d"] = definition
            if ipa:
                entry_obj["a"] = ipa
            if ex_pair:
                entry_obj["e"] = ex_pair[0]
                entry_obj["ee"] = ex_pair[1]

            selected.append(entry_obj)
            if len(selected) >= TARGET_COUNT:
                break

    print(f"    Selected {len(selected)} words.")
    print(f"    Examples: {kaikki_ex_count} Kaikki + {tatoeba_ex_count} Tatoeba = {kaikki_ex_count + tatoeba_ex_count}/{len(selected)} ({100*(kaikki_ex_count+tatoeba_ex_count)/len(selected):.1f}%)")

    # Add our 5000 words into real_by_base priority map (prioritize common words as distractors!)
    common_by_base: dict[str, list[str]] = defaultdict(list)
    for item in selected:
        common_by_base[strip_diacritics(item["w"])].append(item["w"])
    merged_by_base: dict[str, list[str]] = {}
    for base, words in real_by_base.items():
        merged = list(common_by_base.get(base, []))
        seen_m = set(merged)
        for w in words:
            if w not in seen_m:
                merged.append(w)
                seen_m.add(w)
        merged_by_base[base] = merged

    print("4/4 Generating diacritic minimal-pair distractors & writing JSON...")
    for item in selected:
        distractors = generate_diacritic_distractors(item["w"], merged_by_base, item["i"])
        if distractors:
            item["s"] = distractors

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(selected, f, ensure_ascii=False, separators=(",", ":"))

    size_kb = out_path.stat().st_size / 1024
    print(f"Done! Wrote {len(selected)} words to {out_path} ({size_kb:.1f} KB uncompressed).")

    # Quick sanity preview
    print("\n--- Top 20 words ---")
    for item in selected[:20]:
        ex = f" | ex: {item.get('e', '-')}" if item.get("e") else ""
        print(f"  {item['i']:4d} [{item['p']:4s}] {item['w']:10s} -> {item['m']}{ex}")
    print("\n--- Sample around #1000, #2500, #5000 ---")
    for idx in (999, 2499, 4999):
        item = selected[idx]
        print(f"  {item['i']:4d} [{item['p']:4s}] {item['w']:16s} -> {item['m']} | s={item.get('s')} | ex={item.get('e', '-')}")


if __name__ == "__main__":
    main()

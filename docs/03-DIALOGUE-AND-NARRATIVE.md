# 03 — Hybrid Dialogue & Narrative Architecture (Tram 47)

## 1. Core Narrative Principles

1. **AI-Readable, Plain-Text First:** Every authored scene, storylet, character profile, and dialogue pool is stored in **plain-text `.ink` or schema-validated `.json`** under `story/` and `content/`. No GUI-locked or opaque binary dialogue tools.
2. **Simulation Owns Truth:** Canonical world facts (clock, money, job, apartment items, locations, relationships, event ledger, belief ledger) live exclusively in TypeScript simulation modules (`src/sim/`). Narrative files read projections and emit validated semantic effects — they never mutate canonical state directly.
3. **Offline-First Intelligence + Optional BYOK:** The game feels alive, varied, and reactive **100% offline** via a utility-scored local dialogue pool. If the player is online and opts in with **BYOK (Bring Your Own Key)**, an LLM realization layer adds natural phrasing variety without ever breaking canon.

> **Golden Law:** *Simulation decides truth; Ink & Storylets author meaning; Local Pools or optional BYOK realize wording.*

---

## 2. World Knowledge & Memory Model

Inspired by systemic contextual narrative design:
- **Event Ledger:** Records objective events (`eventId`, `timeSlot`, `day`, `location`, `actors`, `witnesses`, `tags`). Global events never grant omniscient knowledge automatically.
- **Belief Ledger:** Tracks what each character believes (`observerId`, `proposition`, `value`, `source`, `confidence`, `observedAt`). Neighbors only comment on things they actually saw or heard.
- **Directional Relationships:** `A → B` is distinct from `B → A` (tracking `familiarity`, `affection`, `trust`, `respect`, and `tags`).
- **Recent Conversation Memory:** Tracks recent topics, promises, and line IDs used per character to enforce strict anti-repetition cooldowns.

---

## 3. Three-Layer Hybrid Story Director

When a player speaks to an NPC (or an NPC initiates on the staircase, tram, or office), the Director resolves dialogue across three priority layers:

### Layer A — Authored Major Scenes (`Ink` / `inkjs`)
- **Location:** `story/en/*.ink` and `story/ar/*.ink`
- **Used for:** Opening arrival, major romance milestones, key career promotions, neighborhood turning points, and multi-branch dramatic/comedic scenes.
- **Why Ink:** Clean plain-text syntax, effortless branching/recombination, easy for both humans and AI agents to edit, compiles cleanly into JSON for `inkjs`.

### Layer B — Conditional Storylets (`content/dialogue/storylets/*.json`)
- **Used for:** Memorable situational beats triggered by specific world conditions (e.g., *first day at the office*, *power outage in the building*, *rainy evening at the tram stop*, *neighbor notices your new radio*).
- **Features:** Explicit prerequisites, location/time-slot filters, participant rules, priority/urgency, cooldowns, and validated state effects.

### Layer C — Utility-Scored Local Pool (`content/dialogue/pools/*.json`)
- **The "Tiny LLM-Like" Offline Pool:** A rich bank of authored conversational acts (`greet`, `smalltalk`, `comment_weather`, `ask_work`, `tease`, `gossip`, `comfort`, `farewell`) tagged with personality, mood, relationship tier, location, and knowledge prerequisites.
- **Selection Pipeline:**
  1. Build an immutable **Authorized Context Snapshot** (only facts this NPC knows).
  2. **Hard Filter:** Remove any line violating canon, knowledge, privacy/audience, time, location, or cooldown.
  3. **Utility Score:** Rank eligible lines by relevance (context match), emotional/mood fit, memory salience, and novelty.
  4. **Seeded Weighted Pick:** Select deterministically among top candidates so conversations feel fresh and varied without randomness breaking save replayability.

---

## 4. Optional BYOK Governed Realization Layer

When the player enables **Online BYOK** in settings:
1. The Simulation + Director still run **identically** to decide *who speaks*, *what speech act*, *what facts may be mentioned*, and *what canonical effects occur*.
2. Instead of displaying the raw Local Pool line directly, the engine passes a compact **Semantic Realization Brief** to the player's configured LLM provider:
   - Character Voice Bible (1947 Cairo persona, speech tics, formality).
   - Authorized facts & recent turns only (zero hidden state leaks).
   - Target language (`ar` 1940s Egyptian dialect or `en`), emotional tone, and max length.
   - Strict **1947 Royal-Era Lock** (forbids modern references, anachronisms, or inventing unapproved plot outcomes).
3. **Safety & Validation:**
   - Every response is validated with **Zod** (structure, length, expression tag enum, no forbidden meta-labels).
   - Strict timeout + `try/catch` wrapper guarantees **instant fallback to the Local Pool line** if offline, rate-limited, or invalid.

---

## 5. Content Schema Example (EN + AR Parity)

```json
{
  "id": "bawab_morning_newspaper_01",
  "speaker": "amm_hassan",
  "act": "greet",
  "conditions": {
    "locations": ["building_entrance", "staircase"],
    "timeSlots": ["morning"],
    "minFamiliarity": 0,
    "requiresFlag": ["unemployed"]
  },
  "weights": {
    "base": 10,
    "moodBonus": { "warm": 4 }
  },
  "cooldownDays": 3,
  "expression": "smile_warm",
  "text": {
    "ar": "صباح الفل يا أفندي! الأهرام وصلت لسه طازة، إن شاء الله تلاقي فيها الوظيفة اللي تليق بيك النهارده.",
    "en": "Good morning, Effendi! The morning paper just arrived—here's hoping today's classifieds hold a job worthy of you."
  },
  "effects": [
    { "type": "adjust_mood", "target": "player", "delta": "encouraged" }
  ]
}
```

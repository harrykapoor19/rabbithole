# Rabbithole

> Study anything deeply. Highlight text to go deeper. Never lose your place.

**Status**: Live  
**Type**: Frontend (Next.js + Supabase)  
**Stack**: Next.js 14, TypeScript, Tailwind, Anthropic API, Supabase

---

## What

Rabbithole is an AI-powered study tool that lets you explore any topic as a tree of interconnected ideas. You start with a topic, get a deep explanation, then highlight any phrase to instantly drill deeper into it — spawning a child node. Each exploration is context-aware: the AI knows what you were reading and why you highlighted that phrase.

Sessions are persisted (Supabase or localStorage), so you can close and return to exactly where you left off.

## How It Works

1. **Start a topic** — type anything ("attention mechanism", "why TSMC matters", "how KV cache works")
2. **Read the explanation** — streamed markdown with bold terms, examples, and a mandatory "Go Deeper" section at the end
3. **Highlight any text** → a popover appears → optionally add a custom question → click **Explore**
4. **A child node opens in a side panel** with a context-aware deep dive on that specific phrase
5. **Navigate the tree** via the left sidebar — each node is a breadcrumb in your exploration path
6. **Click follow-up chips** from the "Go Deeper" section to keep exploring without highlighting

## Key Features

- **Study tree** — every exploration spawns a child node, building a navigable knowledge graph
- **Inline markers** — explored phrases get numbered badges in the parent text, click to reopen the child panel
- **Persistent sessions** — saved to Supabase (or localStorage fallback); resume any past session
- **Dark / light mode** — toggled per session
- **Streaming responses** — text streams in token by token with a blinking cursor
- **Context-aware AI** — each child node knows its parent context (up to 1500 chars) so answers are specific, not generic

## Structure

```
rabbithole/
├── app/
│   ├── api/chat/route.ts   ← Anthropic proxy (streaming, OAuth + API key support)
│   ├── login/page.tsx      ← Supabase auth (if enabled)
│   ├── page.tsx            ← Main app (study tree, panel, popover, sidebar)
│   ├── globals.css         ← Markdown styles, animations
│   └── layout.tsx          ← Theme provider
├── lib/
│   ├── supabase.ts         ← Session load/save/delete (graceful localStorage fallback)
│   └── types.ts            ← StudyNode, StudyTree, StudySession types
└── .env.local              ← ANTHROPIC_AUTH_TOKEN + Supabase keys
```

## Quickstart

```bash
cd ~/Projects/rabbithole
npm install
npm run dev
# → http://localhost:3000
```

**Required env vars** (`.env.local`):

```
ANTHROPIC_AUTH_TOKEN=sk-ant-oat01-...   # Claude OAuth token (preferred)
# OR
ANTHROPIC_API_KEY=sk-ant-api03-...      # Standard API key

# Optional — enables cross-device session sync
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
```

If Supabase is not configured, sessions fall back to localStorage automatically.

## AI Prompt Design

Every response follows a strict structure enforced in the system prompt:

- ~600–800 words, markdown formatted
- Bold key terms the learner might want to explore
- 1–2 concrete examples or analogies
- **Always ends with a `## Go Deeper` section** — 3 specific follow-up questions rendered as clickable chips

Child node prompts include: the root topic, the parent topic, the highlighted text, and up to 1500 chars of parent content as context.

## Session Persistence

Sessions are stored as `StudySession` objects containing the full node tree, active reading node, and root node. Auto-saved with 1s debounce on any state change. The last active session is restored on page load.

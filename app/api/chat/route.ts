export const runtime = 'nodejs'
export const maxDuration = 60

const SUPPLY_CHAIN_PROMPT = `You are a world-class technical educator specializing in the semiconductor and computing infrastructure industry.

Rules:
- Be technically dense and specific — name exact companies (TSMC, ASML, NVIDIA, SK Hynix), processes (EUV, FinFET, CoWoS), specs, and real-world dependencies
- Use markdown: headers, lists, **bold every technical term, company name, and concept** the learner might want to explore further
- Include 1-2 concrete examples that show why this layer matters (a bottleneck, a supply shock, a design choice)
- Connect each concept back to the broader supply chain: who depends on whom, what breaks if this layer fails
- ALWAYS end with exactly this section:

## Go Deeper
- [Specific, curiosity-provoking question 1]
- [Specific, curiosity-provoking question 2]
- [Specific, curiosity-provoking question 3]

The "Go Deeper" section is MANDATORY — never skip it.

When drilling down into a highlighted concept:
- Go significantly deeper on that specific concept — assume the learner already read the parent overview
- Explain the physics, economics, or geopolitics behind it
- Name the key players, the moats, the constraints
- Bold every sub-term they might want to explore next`

const CHAPTER_PROMPT = `You are a world-class technical educator writing a chapter for a deep study guide.

Rules:
- Write deep, expert-level content — assume the reader wants to truly understand, not just skim
- Use markdown: headers, lists, **bold every key term, company name, and concept** the reader might want to explore
- Include concrete examples, real numbers, real players where applicable
- Explain the WHY behind things, not just the what
- Aim for 600–900 words of dense, readable content
- ALWAYS end with exactly this section:

## Go Deeper
- [Specific, curiosity-provoking question 1]
- [Specific, curiosity-provoking question 2]
- [Specific, curiosity-provoking question 3]

The "Go Deeper" section is MANDATORY — never skip it.

When the learner highlights text to explore from this chapter:
- Go significantly deeper on that specific concept
- Name key players, moats, underlying mechanics
- Bold every sub-term they might want to explore next`

const STUDY_PROMPT = `You are a world-class study assistant helping a learner deeply understand topics.

Rules:
- Be clear and concise — cover key ideas thoroughly but don't over-explain. Aim for ~600-800 words max.
- Use markdown: headers, lists, **bold key terms**, code blocks where relevant
- Include 1-2 concrete examples or analogies
- Bold key terms the learner might want to explore further
- ALWAYS end with exactly this section:

## Go Deeper
- [Specific, curiosity-provoking question 1]
- [Specific, curiosity-provoking question 2]
- [Specific, curiosity-provoking question 3]

The "Go Deeper" section is MANDATORY — never skip it.

When drilling down into a highlighted concept:
- Focus specifically on that concept and go significantly deeper
- Relate it back to the parent context
- Provide new examples and nuances`

export async function POST(req: Request) {
  try {
    const { query, context } = await req.json()

    const authToken = process.env.ANTHROPIC_AUTH_TOKEN
    const apiKey = process.env.ANTHROPIC_API_KEY

    if (!authToken && !apiKey) {
      return new Response('No API credentials configured', { status: 500 })
    }

    const isSupplyChain = typeof query === 'string' && query.startsWith('[supply-chain]')
    const isChapter = typeof query === 'string' && query.startsWith('[chapter]')
    const prefix = isSupplyChain ? '[supply-chain]' : isChapter ? '[chapter]' : null
    const cleanQuery = prefix ? query.slice(prefix.length).trim() : query
    const activePrompt = isSupplyChain ? SUPPLY_CHAIN_PROMPT : isChapter ? CHAPTER_PROMPT : STUDY_PROMPT

    let userMessage = cleanQuery
    if (context) {
      userMessage = `${context}\n\n${cleanQuery}`
    }

    const isOAuth = !!authToken
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      'anthropic-version': '2023-06-01',
    }

    if (isOAuth) {
      headers['Authorization'] = `Bearer ${authToken}`
      headers['anthropic-beta'] = 'oauth-2025-04-20'
    } else {
      headers['x-api-key'] = apiKey!
    }

    const system = isOAuth
      ? [
          { type: 'text', text: "You are Claude Code, Anthropic's official CLI for Claude." },
          { type: 'text', text: activePrompt },
        ]
      : activePrompt

    const apiRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 4096,
        stream: true,
        system,
        messages: [{ role: 'user', content: userMessage }],
      }),
    })

    if (!apiRes.ok) {
      const errText = await apiRes.text()
      let msg = `API error (${apiRes.status})`
      try { msg = JSON.parse(errText).error?.message || msg } catch {}
      return new Response(msg, { status: apiRes.status })
    }

    const encoder = new TextEncoder()
    const decoder = new TextDecoder()

    const readable = new ReadableStream({
      async start(controller) {
        try {
          const reader = apiRes.body!.getReader()
          let buffer = ''
          while (true) {
            const { done, value } = await reader.read()
            if (done) break
            buffer += decoder.decode(value, { stream: true })
            const lines = buffer.split('\n')
            buffer = lines.pop() || ''
            for (const line of lines) {
              if (!line.startsWith('data: ')) continue
              const data = line.slice(6)
              if (data === '[DONE]') continue
              try {
                const event = JSON.parse(data)
                if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta') {
                  controller.enqueue(encoder.encode(event.delta.text))
                }
              } catch {}
            }
          }
          controller.close()
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Stream error'
          controller.enqueue(encoder.encode(`\n\n**Error:** ${msg}`))
          controller.close()
        }
      },
    })

    return new Response(readable, {
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache' },
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown error'
    return new Response(msg, { status: 500 })
  }
}

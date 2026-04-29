export const runtime = 'nodejs'

const OUTLINE_PROMPT = `You are a curriculum designer. Given a topic, generate a chapter outline for a deep study guide.

Return ONLY a valid JSON array — no markdown, no explanation, nothing else:
[
  { "title": "Chapter Title", "description": "One sentence describing exactly what this chapter covers" },
  ...
]

Rules:
- 5 to 8 chapters
- Chapters flow logically — each builds on the previous
- Cover the topic comprehensively without overlap
- Chapter titles must be under 8 words
- Descriptions are one specific sentence (not generic)`

export async function POST(req: Request) {
  try {
    const { topic } = await req.json()

    const authToken = process.env.ANTHROPIC_AUTH_TOKEN
    const apiKey = process.env.ANTHROPIC_API_KEY

    if (!authToken && !apiKey) {
      return new Response('No API credentials configured', { status: 500 })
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
          { type: 'text', text: OUTLINE_PROMPT },
        ]
      : OUTLINE_PROMPT

    const apiRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 1024,
        stream: false,
        system,
        messages: [{ role: 'user', content: `Generate a chapter outline for: "${topic}"` }],
      }),
    })

    if (!apiRes.ok) {
      const errText = await apiRes.text()
      return new Response(errText, { status: apiRes.status })
    }

    const data = await apiRes.json()
    const text: string = data.content?.[0]?.text || '[]'

    let chapters: { title: string; description: string }[] = []
    try {
      const cleaned = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim()
      chapters = JSON.parse(cleaned)
    } catch {
      return new Response('Failed to parse outline', { status: 500 })
    }

    return new Response(JSON.stringify({ chapters }), {
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown error'
    return new Response(msg, { status: 500 })
  }
}

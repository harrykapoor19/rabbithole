'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useTheme } from 'next-themes'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeRaw from 'rehype-raw'
import { nanoid } from 'nanoid'
import type { StudyNode, StudyTree, StudySession } from '@/lib/types'
import { isSupabaseEnabled, loadSessions, saveSession, deleteSessionDb } from '@/lib/supabase'
import { SUPPLY_CHAIN_OVERVIEW } from '@/lib/presets'

export default function Home() {
  const { setTheme, resolvedTheme } = useTheme()
  const [mounted, setMounted] = useState(false)

  const [sessions, setSessions] = useState<StudySession[]>([])
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [showSessionMenu, setShowSessionMenu] = useState(false)
  const isLoadingRef = useRef(true)

  const [nodes, setNodes] = useState<StudyTree>({})
  const [readingNodeId, setReadingNodeId] = useState<string | null>(null)
  const [rootNodeId, setRootNodeId] = useState<string | null>(null)
  const [sessionTitle, setSessionTitle] = useState<string>('')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [topicInput, setTopicInput] = useState('')
  const [isGeneratingOutline, setIsGeneratingOutline] = useState(false)
  const [studyMode, setStudyMode] = useState<'deep' | 'light'>('deep')

  const [selection, setSelection] = useState<{ text: string; x: number; y: number; sourceNodeId: string } | null>(null)
  const [exploreQuestion, setExploreQuestion] = useState('')

  const scrollPositions = useRef<Record<string, number>>({})
  const mainRef = useRef<HTMLDivElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  useEffect(() => setMounted(true), [])

  // ── Load sessions ──
  useEffect(() => {
    isLoadingRef.current = true
    const load = async () => {
      try {
        let list: StudySession[] = []
        let lastActiveId: string | null = null
        if (isSupabaseEnabled) {
          list = await loadSessions()
          lastActiveId = localStorage.getItem('rh-active-session')
        } else {
          const raw = localStorage.getItem('rh-sessions')
          if (raw) {
            const data = JSON.parse(raw)
            list = data.sessions || []
            lastActiveId = data.activeSessionId
          }
        }
        setSessions(list)
        if (lastActiveId) {
          const s = list.find(s => s.id === lastActiveId)
          if (s) {
            setActiveSessionId(s.id)
            setNodes(s.nodes)
            setReadingNodeId(s.readingNodeId)
            setRootNodeId(s.rootNodeId)
            setSessionTitle(s.title)
          }
        }
      } catch (err) { console.error('Load error:', err) }
      setTimeout(() => { isLoadingRef.current = false }, 100)
    }
    load()
  }, [])

  // ── Auto-save ──
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (isLoadingRef.current || !activeSessionId) return
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => {
      setSessions(prev => {
        const updated = prev.map(s =>
          s.id === activeSessionId ? { ...s, nodes, readingNodeId, rootNodeId, updatedAt: Date.now() } : s
        )
        localStorage.setItem('rh-active-session', activeSessionId)
        if (isSupabaseEnabled) {
          const current = updated.find(s => s.id === activeSessionId)
          if (current) saveSession(current)
        } else {
          localStorage.setItem('rh-sessions', JSON.stringify({ sessions: updated, activeSessionId }))
        }
        return updated
      })
    }, 1000)
  }, [nodes, readingNodeId, rootNodeId, activeSessionId])

  // ── Dismiss popover on scroll / outside click ──
  useEffect(() => {
    const dismiss = () => { setSelection(null); setExploreQuestion('') }
    const onClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) dismiss()
    }
    mainRef.current?.addEventListener('scroll', dismiss)
    document.addEventListener('mousedown', onClick)
    return () => {
      mainRef.current?.removeEventListener('scroll', dismiss)
      document.removeEventListener('mousedown', onClick)
    }
  }, [])

  // ── Inline badge click → navigate ──
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (target.classList.contains('rh-badge')) {
        const nodeId = target.dataset.node
        if (nodeId) switchReading(nodeId)
      }
    }
    document.addEventListener('click', handler)
    return () => document.removeEventListener('click', handler)
  }, [])

  // ── Text selection → popover ──
  const handleMouseUp = useCallback((sourceNodeId: string) => {
    setTimeout(() => {
      const sel = window.getSelection()
      if (!sel || sel.isCollapsed) return
      if (!mainRef.current?.contains(sel.anchorNode)) return
      const text = sel.toString().trim()
      if (text.length < 3) return
      const range = sel.getRangeAt(0)
      const rect = range.getBoundingClientRect()
      setSelection({ text, x: rect.left + rect.width / 2, y: rect.top - 12, sourceNodeId })
    }, 10)
  }, [])

  // ── Stream from API ──
  const streamResponse = async (nodeId: string, query: string, context?: string) => {
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, context }),
      })
      if (!res.ok) {
        const err = await res.text()
        setNodes(p => ({ ...p, [nodeId]: { ...p[nodeId], content: `**Error:** ${err}`, isLoading: false } }))
        return
      }
      const reader = res.body!.getReader()
      const decoder = new TextDecoder()
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        setNodes(p => ({ ...p, [nodeId]: { ...p[nodeId], content: p[nodeId].content + decoder.decode(value) } }))
      }
      setNodes(p => ({ ...p, [nodeId]: { ...p[nodeId], isLoading: false } }))
    } catch (err) {
      setNodes(p => ({ ...p, [nodeId]: { ...p[nodeId], content: `**Error:** ${err instanceof Error ? err.message : 'Unknown'}`, isLoading: false } }))
    }
  }

  const persistSession = (session: StudySession, allSessions: StudySession[]) => {
    localStorage.setItem('rh-active-session', session.id)
    if (isSupabaseEnabled) saveSession(session)
    else localStorage.setItem('rh-sessions', JSON.stringify({ sessions: allSessions, activeSessionId: session.id }))
  }

  // ── Start: Light (single page) ──
  const startLight = (topic: string) => {
    if (!topic.trim()) return
    const nodeId = nanoid()
    const sessionId = nanoid()
    const node: StudyNode = { id: nodeId, query: topic.trim(), content: '', parentId: null, childrenIds: [], isLoading: true, nodeType: 'exploration' }
    const session: StudySession = {
      id: sessionId, title: topic.trim(), mode: 'light',
      nodes: { [nodeId]: node }, rootNodeId: nodeId, readingNodeId: nodeId,
      createdAt: Date.now(), updatedAt: Date.now(),
    }
    setNodes({ [nodeId]: node })
    setRootNodeId(nodeId)
    setReadingNodeId(nodeId)
    setSessionTitle(topic.trim())
    setActiveSessionId(sessionId)
    setTopicInput('')
    setSessions(prev => { const u = [...prev, session]; persistSession(session, u); return u })
    streamResponse(nodeId, `Explain "${topic.trim()}" thoroughly. I want to deeply understand this concept.`)
  }

  // ── Start: Deep (chapters, parallel streams) ──
  const startDeep = async (topic: string) => {
    if (!topic.trim()) return
    setIsGeneratingOutline(true)
    setTopicInput('')
    try {
      const res = await fetch('/api/outline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic }),
      })
      if (!res.ok) throw new Error(await res.text())
      const { chapters } = await res.json() as { chapters: { title: string; description: string }[] }

      const sessionId = nanoid()
      const chapterNodes: StudyTree = {}
      const chapterIds: string[] = []

      chapters.forEach((ch, i) => {
        const id = nanoid()
        chapterIds.push(id)
        chapterNodes[id] = {
          id, query: ch.title, description: ch.description, content: '',
          parentId: null, childrenIds: [], isLoading: true,
          nodeType: 'chapter', chapterIndex: i,
        }
      })

      const session: StudySession = {
        id: sessionId, title: topic.trim(), mode: 'deep',
        nodes: chapterNodes, rootNodeId: chapterIds[0], readingNodeId: chapterIds[0],
        createdAt: Date.now(), updatedAt: Date.now(),
      }

      setNodes(chapterNodes)
      setRootNodeId(chapterIds[0])
      setReadingNodeId(chapterIds[0])
      setSessionTitle(topic.trim())
      setActiveSessionId(sessionId)
      setSessions(prev => { const u = [...prev, session]; persistSession(session, u); return u })

      // Fire all chapters simultaneously
      chapters.forEach((ch, i) => {
        const ctx = `This is Chapter ${i + 1} of ${chapters.length} in a deep study guide on "${topic.trim()}".${i > 0 ? ` Previous chapters covered: ${chapters.slice(0, i).map(c => c.title).join(', ')}.` : ''}`
        streamResponse(chapterIds[i], `[chapter] Write full chapter content for "${ch.title}": ${ch.description}`, ctx)
      })
    } catch (err) {
      console.error('Outline error:', err)
    } finally {
      setIsGeneratingOutline(false)
    }
  }

  // ── Preset: pre-written content (supply chain) ──
  const startStudyWithContent = (title: string, content: string, preset?: string) => {
    const nodeId = nanoid()
    const sessionId = nanoid()
    const node: StudyNode = { id: nodeId, query: title, content, parentId: null, childrenIds: [], isLoading: false, preset, nodeType: 'exploration' }
    const session: StudySession = {
      id: sessionId, title, mode: 'light',
      nodes: { [nodeId]: node }, rootNodeId: nodeId, readingNodeId: nodeId,
      createdAt: Date.now(), updatedAt: Date.now(),
    }
    setNodes({ [nodeId]: node })
    setRootNodeId(nodeId)
    setReadingNodeId(nodeId)
    setSessionTitle(title)
    setActiveSessionId(sessionId)
    setTopicInput('')
    setSessions(prev => { const u = [...prev, session]; persistSession(session, u); return u })
  }

  // ── Explore (highlight → sub-node in left sidebar) ──
  const explore = (highlightedText: string, question?: string) => {
    if (!selection || !rootNodeId) return
    const parentId = selection.sourceNodeId
    const parentNode = nodes[parentId]
    const rootNode = nodes[rootNodeId]
    if (!parentNode) return
    const id = nanoid()
    const preset = rootNode.preset
    const baseQ = question ? `Regarding "${highlightedText}": ${question}` : `Explain "${highlightedText}" in much more depth.`
    const q = preset ? `[${preset}] ${baseQ}` : baseQ
    const ctx = `The learner is studying "${sessionTitle || rootNode.query}". They were reading about "${parentNode.query}" and highlighted: "${highlightedText}".\n\n${parentNode.content.slice(0, 1500)}`
    const node: StudyNode = {
      id, query: highlightedText.length > 60 ? highlightedText.slice(0, 60) + '...' : highlightedText,
      highlightedText, content: '', parentId, childrenIds: [], isLoading: true, preset, nodeType: 'exploration',
    }
    setNodes(p => ({ ...p, [id]: node, [parentId]: { ...p[parentId], childrenIds: [...p[parentId].childrenIds, id] } }))
    setSelection(null); setExploreQuestion(''); window.getSelection()?.removeAllRanges()
    switchReading(id)
    streamResponse(id, q, ctx)
  }

  // ── Go Deeper chip → sub-node ──
  const exploreQuestion_direct = (question: string, parentId: string) => {
    if (!rootNodeId) return
    const parentNode = nodes[parentId]
    const rootNode = nodes[rootNodeId]
    if (!parentNode) return
    const id = nanoid()
    const preset = rootNode.preset
    const q = preset ? `[${preset}] ${question}` : question
    const ctx = `The learner is studying "${sessionTitle || rootNode.query}". They were reading about "${parentNode.query}" and want to explore this question.\n\n${parentNode.content.slice(0, 1500)}`
    const node: StudyNode = {
      id, query: question.length > 60 ? question.slice(0, 60) + '...' : question,
      highlightedText: question, content: '', parentId, childrenIds: [], isLoading: true, preset, nodeType: 'exploration',
    }
    setNodes(p => ({ ...p, [id]: node, [parentId]: { ...p[parentId], childrenIds: [...p[parentId].childrenIds, id] } }))
    switchReading(id)
    streamResponse(id, q, ctx)
  }

  const switchReading = (nodeId: string) => {
    if (readingNodeId && mainRef.current) scrollPositions.current[readingNodeId] = mainRef.current.scrollTop
    setReadingNodeId(nodeId)
    requestAnimationFrame(() => { if (mainRef.current) mainRef.current.scrollTop = scrollPositions.current[nodeId] || 0 })
  }

  const loadSession = (session: StudySession) => {
    if (activeSessionId && readingNodeId) {
      setSessions(prev => prev.map(s => s.id === activeSessionId ? { ...s, nodes, readingNodeId, rootNodeId: rootNodeId!, updatedAt: Date.now() } : s))
    }
    setNodes(session.nodes)
    setReadingNodeId(session.readingNodeId)
    setRootNodeId(session.rootNodeId)
    setSessionTitle(session.title)
    setActiveSessionId(session.id)
    setShowSessionMenu(false)
  }

  const deleteSession = (id: string) => {
    if (isSupabaseEnabled) deleteSessionDb(id)
    setSessions(prev => {
      const updated = prev.filter(s => s.id !== id)
      if (id === activeSessionId) {
        setNodes({}); setRootNodeId(null); setReadingNodeId(null); setActiveSessionId(null); setSessionTitle('')
      }
      if (!isSupabaseEnabled) {
        localStorage.setItem('rh-sessions', JSON.stringify({ sessions: updated, activeSessionId: id === activeSessionId ? null : activeSessionId }))
      }
      return updated
    })
  }

  const resetSession = () => {
    setNodes({}); setRootNodeId(null); setReadingNodeId(null); setActiveSessionId(null); setSessionTitle('')
  }

  const readingNode = readingNodeId ? nodes[readingNodeId] : null
  const getChildren = (nid: string) => (nodes[nid]?.childrenIds || []).map(id => nodes[id]).filter(Boolean) as StudyNode[]
  const isDark = resolvedTheme === 'dark'

  // ── Inject inline exploration badges ──
  const getMarkedContent = (content: string, nodeId: string) => {
    let marked = content
    getChildren(nodeId).forEach((child, i) => {
      if (!child.highlightedText) return
      const ht = child.highlightedText
      const escaped = ht.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c))
      const statusClass = child.isLoading ? 'rh-badge-loading' : 'rh-badge-ready'
      const marker = `<mark class="rh-highlight">${escaped}<sup class="rh-badge ${statusClass}" data-node="${child.id}" title="${escaped}">${i + 1}</sup></mark>`
      const idx = marked.indexOf(ht)
      if (idx !== -1) marked = marked.slice(0, idx) + marker + marked.slice(idx + ht.length)
    })
    return marked
  }

  const extractQuestions = (content: string): string[] => {
    const match = content.match(/## Go Deeper[\s\S]*$/)
    if (!match) return []
    const questions: string[] = []
    for (const line of match[0].split('\n')) {
      const cleaned = line.replace(/^[\s-*•]+/, '').replace(/\*\*/g, '').trim()
      if (cleaned.length > 15 && !cleaned.startsWith('#') && (cleaned.includes('?') || cleaned.includes('How') || cleaned.includes('What') || cleaned.includes('Why'))) {
        questions.push(cleaned)
      }
    }
    return questions.slice(0, 5)
  }

  // ── Left sidebar ──
  const renderSidebar = (): React.ReactNode => {
    const chapterNodes = Object.values(nodes)
      .filter((n): n is StudyNode => n?.nodeType === 'chapter')
      .sort((a, b) => (a.chapterIndex ?? 0) - (b.chapterIndex ?? 0))

    if (chapterNodes.length > 0) {
      return chapterNodes.map((chapter, i) => {
        const isReading = chapter.id === readingNodeId
        const children = getChildren(chapter.id)
        return (
          <div key={chapter.id}>
            <button
              onClick={() => switchReading(chapter.id)}
              className={`w-full text-left py-2 pr-3 pl-3 text-[13px] transition-all duration-150 flex items-center gap-2
                ${isReading
                  ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-r-2 border-indigo-500'
                  : 'text-gray-600 dark:text-zinc-400 hover:text-gray-800 dark:hover:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800/50'}`}
              title={chapter.query}
            >
              <span className="text-[11px] font-mono text-gray-300 dark:text-zinc-600 flex-shrink-0 w-5 text-right">{i + 1}</span>
              <span className="truncate flex-1 flex items-center gap-1.5">
                {chapter.isLoading && <span className="text-indigo-400 dark:text-indigo-500 animate-pulse flex-shrink-0 text-[10px]">●</span>}
                {chapter.query}
              </span>
            </button>
            {children.map(child => {
              const isChildReading = child.id === readingNodeId
              return (
                <button
                  key={child.id}
                  onClick={() => switchReading(child.id)}
                  className={`w-full text-left py-1.5 pr-3 text-[12px] truncate transition-all duration-150 flex items-center gap-1.5
                    ${isChildReading
                      ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 border-r-2 border-indigo-400'
                      : 'text-gray-400 dark:text-zinc-500 hover:text-gray-600 dark:hover:text-zinc-300 hover:bg-gray-100 dark:hover:bg-zinc-800/50'}`}
                  style={{ paddingLeft: '28px' }}
                  title={child.query}
                >
                  <span className="text-gray-300 dark:text-zinc-700 flex-shrink-0 text-[11px]">↳</span>
                  {child.isLoading && <span className="text-indigo-400 animate-pulse text-[10px] flex-shrink-0">●</span>}
                  <span className="truncate">{child.query}</span>
                </button>
              )
            })}
          </div>
        )
      })
    }

    // Light mode / legacy sessions — flat tree
    if (!rootNodeId) return null
    const renderTree = (nodeId: string, depth = 0): React.ReactNode => {
      const node = nodes[nodeId]
      if (!node) return null
      const isReading = nodeId === readingNodeId
      return (
        <div key={nodeId}>
          <button
            onClick={() => switchReading(nodeId)}
            className={`w-full text-left py-1.5 pr-3 text-[13px] truncate transition-all duration-150 flex items-center gap-1.5
              ${isReading
                ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-r-2 border-indigo-500'
                : 'text-gray-500 dark:text-zinc-400 hover:text-gray-800 dark:hover:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800/50'}`}
            style={{ paddingLeft: `${depth * 16 + 12}px` }}
            title={node.query}
          >
            {depth > 0 && <span className="text-gray-300 dark:text-zinc-600 flex-shrink-0">{node.childrenIds.length > 0 ? '▸' : '·'}</span>}
            <span className="truncate">
              {node.isLoading && <span className="text-indigo-500 dark:text-indigo-400 mr-1 animate-pulse">●</span>}
              {node.query}
            </span>
          </button>
          {node.childrenIds.map(cid => renderTree(cid, depth + 1))}
        </div>
      )
    }
    return renderTree(rootNodeId)
  }

  // ── Content renderer ──
  const renderContent = (node: StudyNode, nodeId: string) => {
    const markedContent = getMarkedContent(node.content, nodeId)
    const questions = !node.isLoading ? extractQuestions(node.content) : []
    return (
      <div className="flex-1 overflow-y-auto" ref={mainRef} onMouseUp={() => handleMouseUp(nodeId)}>
        <div className="mx-auto px-6 py-6 max-w-3xl">
          {node.highlightedText && (
            <div className="mb-5 p-3 bg-indigo-50 dark:bg-indigo-500/8 border border-indigo-200 dark:border-indigo-500/15 rounded-lg">
              <div className="text-xs text-indigo-500 dark:text-indigo-400/70 mb-1">Exploring</div>
              <div className="text-sm text-indigo-700 dark:text-indigo-300/90 italic">&ldquo;{node.highlightedText}&rdquo;</div>
            </div>
          )}
          <div className="markdown-body">
            <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw]}>
              {markedContent}
            </ReactMarkdown>
            {node.isLoading && <span className="inline-block w-1.5 h-5 bg-indigo-500 cursor-blink ml-0.5 align-middle rounded-sm" />}
          </div>
          {questions.length > 0 && (
            <div className="mt-8 pt-5 border-t border-gray-200 dark:border-zinc-800/60">
              <div className="text-xs text-gray-400 dark:text-zinc-500 uppercase tracking-wider mb-3">Go deeper</div>
              <div className="space-y-2">
                {questions.map((q, i) => (
                  <button
                    key={i}
                    onClick={() => exploreQuestion_direct(q, nodeId)}
                    className="w-full text-left text-sm px-4 py-3 rounded-lg border border-gray-200 dark:border-zinc-800 bg-gray-50/50 dark:bg-zinc-900/50 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 hover:border-indigo-300 dark:hover:border-indigo-500/30 text-gray-700 dark:text-zinc-300 hover:text-indigo-700 dark:hover:text-indigo-300 transition-all"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}
          {!node.isLoading && questions.length === 0 && getChildren(nodeId).length === 0 && (
            <div className="mt-8 text-center text-gray-400 dark:text-zinc-600 text-sm py-4">
              Highlight any text to explore deeper
            </div>
          )}
        </div>
      </div>
    )
  }

  if (!mounted) return null

  return (
    <div className="h-screen flex bg-white dark:bg-zinc-950 text-gray-900 dark:text-zinc-100 overflow-hidden">

      {/* ── Left Sidebar ── */}
      {sidebarOpen && rootNodeId && (
        <aside className="w-64 flex-shrink-0 border-r border-gray-200 dark:border-zinc-800/80 bg-gray-50/50 dark:bg-zinc-950 flex flex-col">
          <div className="h-12 px-3 border-b border-gray-200 dark:border-zinc-800/80 flex items-center justify-between flex-shrink-0">
            <span className="text-xs font-medium text-gray-400 dark:text-zinc-500 uppercase tracking-wider truncate mr-2">
              {sessionTitle || 'Exploration'}
            </span>
            <button
              onClick={() => setSidebarOpen(false)}
              className="text-gray-400 dark:text-zinc-600 hover:text-gray-600 dark:hover:text-zinc-300 transition-colors text-lg leading-none flex-shrink-0"
            >←</button>
          </div>
          <div className="flex-1 overflow-y-auto py-1">{renderSidebar()}</div>
          <div className="px-3 py-2.5 border-t border-gray-200 dark:border-zinc-800/80">
            <button
              onClick={resetSession}
              className="text-xs text-gray-400 dark:text-zinc-500 hover:text-gray-600 dark:hover:text-zinc-300 transition-colors"
            >
              + New topic
            </button>
          </div>
        </aside>
      )}

      {/* ── Main ── */}
      <main className="flex-1 flex flex-col overflow-hidden min-w-0">

        {/* Header */}
        <div className="h-12 px-4 border-b border-gray-200 dark:border-zinc-800/80 flex items-center gap-3 flex-shrink-0">
          {!sidebarOpen && rootNodeId && (
            <button onClick={() => setSidebarOpen(true)} className="text-gray-400 hover:text-gray-600 dark:text-zinc-500 dark:hover:text-zinc-300 transition-colors">→</button>
          )}

          {rootNodeId && (
            <button
              onClick={resetSession}
              className="text-gray-400 dark:text-zinc-600 hover:text-gray-700 dark:hover:text-zinc-300 transition-colors text-base leading-none"
              title="Home — start new topic"
            >🕳</button>
          )}

          <div className="relative">
            <button
              onClick={() => setShowSessionMenu(!showSessionMenu)}
              className="flex items-center gap-1.5 text-sm font-medium text-gray-700 dark:text-zinc-300 hover:text-gray-900 dark:hover:text-zinc-100 transition-colors"
            >
              {readingNode ? readingNode.query : 'Rabbit Hole'}
              {sessions.length > 0 && <span className="text-gray-300 dark:text-zinc-600 text-xs">▾</span>}
            </button>
            {showSessionMenu && (
              <div className="absolute top-full left-0 mt-1 w-72 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 rounded-xl shadow-xl z-50 py-1 max-h-80 overflow-y-auto">
                {sessions.map(s => (
                  <div key={s.id} className={`flex items-center gap-2 px-3 py-2 hover:bg-gray-50 dark:hover:bg-zinc-800 cursor-pointer ${s.id === activeSessionId ? 'bg-indigo-50 dark:bg-indigo-500/10' : ''}`}>
                    <button onClick={() => loadSession(s)} className="flex-1 text-left text-sm text-gray-700 dark:text-zinc-300 truncate">{s.title}</button>
                    <span className="text-[10px] text-gray-300 dark:text-zinc-600 flex-shrink-0">{new Date(s.updatedAt).toLocaleDateString()}</span>
                    <button onClick={(e) => { e.stopPropagation(); deleteSession(s.id) }} className="text-gray-300 dark:text-zinc-600 hover:text-red-500 transition-colors flex-shrink-0 text-xs">×</button>
                  </div>
                ))}
                {sessions.length > 0 && <div className="border-t border-gray-100 dark:border-zinc-800 my-1" />}
                <button
                  onClick={() => { resetSession(); setShowSessionMenu(false) }}
                  className="w-full text-left px-3 py-2 text-sm text-indigo-600 dark:text-indigo-400 hover:bg-gray-50 dark:hover:bg-zinc-800"
                >+ New session</button>
              </div>
            )}
          </div>

          <div className="flex-1" />
          {readingNode?.isLoading && <span className="text-xs text-indigo-500 dark:text-indigo-400">generating...</span>}
          <button
            onClick={() => setTheme(isDark ? 'light' : 'dark')}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 dark:text-zinc-500 hover:bg-gray-100 dark:hover:bg-zinc-800 transition-colors text-sm"
          >
            {isDark ? '☀' : '☾'}
          </button>
        </div>

        {/* Content or Home */}
        {readingNode && readingNodeId ? (
          renderContent(readingNode, readingNodeId)
        ) : (
          <div className="flex-1 flex items-center justify-center px-4">
            <div className="text-center max-w-lg w-full">
              <div className="text-5xl mb-4">🕳</div>
              <h1 className="text-3xl font-bold mb-2 tracking-tight">Rabbit Hole</h1>
              <p className="text-gray-400 dark:text-zinc-500 mb-8 text-sm">Study anything. Highlight to go deeper. Never lose your place.</p>

              {isGeneratingOutline ? (
                <div className="py-8 flex flex-col items-center gap-3">
                  <div className="flex gap-1.5">
                    {[0, 1, 2].map(i => (
                      <span key={i} className="w-2 h-2 rounded-full bg-indigo-500 animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
                    ))}
                  </div>
                  <p className="text-sm text-gray-400 dark:text-zinc-500">Building chapter outline...</p>
                </div>
              ) : (
                <>
                  <div className="mb-3">
                    <input
                      value={topicInput}
                      onChange={e => setTopicInput(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' && topicInput.trim()) {
                          studyMode === 'deep' ? startDeep(topicInput) : startLight(topicInput)
                        }
                      }}
                      placeholder="What do you want to study?"
                      className="w-full bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 focus:border-indigo-400 dark:focus:border-indigo-500/50 rounded-xl px-4 py-3.5 text-base focus:outline-none transition-colors"
                      autoFocus
                    />
                  </div>
                  <div className="flex items-center gap-3 mb-3">
                    <div className="flex rounded-lg border border-gray-200 dark:border-zinc-800 overflow-hidden flex-shrink-0">
                      <button
                        onClick={() => setStudyMode('deep')}
                        className={`px-3.5 py-2 text-xs font-medium transition-colors flex items-center gap-1.5
                          ${studyMode === 'deep'
                            ? 'bg-indigo-600 text-white'
                            : 'bg-white dark:bg-zinc-900 text-gray-500 dark:text-zinc-400 hover:text-gray-700 dark:hover:text-zinc-200'}`}
                      >
                        <span>🗂</span> Deep
                      </button>
                      <button
                        onClick={() => setStudyMode('light')}
                        className={`px-3.5 py-2 text-xs font-medium transition-colors flex items-center gap-1.5 border-l border-gray-200 dark:border-zinc-800
                          ${studyMode === 'light'
                            ? 'bg-indigo-600 text-white'
                            : 'bg-white dark:bg-zinc-900 text-gray-500 dark:text-zinc-400 hover:text-gray-700 dark:hover:text-zinc-200'}`}
                      >
                        <span>⚡</span> Light
                      </button>
                    </div>
                    <button
                      onClick={() => topicInput.trim() && (studyMode === 'deep' ? startDeep(topicInput) : startLight(topicInput))}
                      disabled={!topicInput.trim()}
                      className="flex-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white py-2 rounded-lg text-sm font-medium transition-colors"
                    >
                      Start exploring →
                    </button>
                  </div>
                  <p className="text-xs text-gray-400 dark:text-zinc-600 mb-8">
                    {studyMode === 'deep' ? 'Deep: full chapter breakdown, all loaded at once' : 'Light: one page overview, explore from there'}
                  </p>

                  <div className="text-left mb-8">
                    <div className="text-xs text-gray-400 dark:text-zinc-500 uppercase tracking-wider mb-3">Guided explorations</div>
                    <button
                      onClick={() => startStudyWithContent('Computing Supply Chain', SUPPLY_CHAIN_OVERVIEW, 'supply-chain')}
                      className="w-full text-left px-4 py-3.5 bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 hover:border-indigo-400 dark:hover:border-indigo-500/50 rounded-xl transition-colors group"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-2xl">⛏</span>
                        <div>
                          <div className="text-sm font-medium text-gray-800 dark:text-zinc-200 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">Computing Supply Chain</div>
                          <div className="text-xs text-gray-400 dark:text-zinc-500 mt-0.5">Raw materials → wafers → chips → GPU → datacenter</div>
                        </div>
                      </div>
                    </button>
                  </div>

                  {sessions.length > 0 && (
                    <div className="text-left">
                      <div className="text-xs text-gray-400 dark:text-zinc-500 uppercase tracking-wider mb-3">Previous sessions</div>
                      <div className="space-y-2">
                        {sessions.slice().sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 5).map(s => (
                          <button
                            key={s.id}
                            onClick={() => loadSession(s)}
                            className="w-full text-left px-4 py-3 bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-zinc-700 rounded-lg transition-colors flex items-center justify-between"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {s.mode === 'deep' && <span className="text-[10px] text-indigo-400 dark:text-indigo-500 font-medium flex-shrink-0">🗂</span>}
                              <span className="text-sm text-gray-700 dark:text-zinc-300 truncate">{s.title}</span>
                            </div>
                            <span className="text-xs text-gray-300 dark:text-zinc-600 flex-shrink-0 ml-3">{new Date(s.updatedAt).toLocaleDateString()}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </main>

      {/* ── Highlight Popover ── */}
      {selection && (
        <div
          ref={popoverRef}
          className="fixed z-50 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 rounded-xl shadow-2xl p-3 w-80"
          style={{
            left: `${Math.min(Math.max(selection.x, 170), typeof window !== 'undefined' ? window.innerWidth - 170 : 800)}px`,
            top: `${selection.y}px`,
            transform: 'translate(-50%, -100%)',
          }}
        >
          <div className="text-xs text-gray-400 dark:text-zinc-500 mb-2 truncate">
            &ldquo;{selection.text.slice(0, 80)}{selection.text.length > 80 ? '...' : ''}&rdquo;
          </div>
          <div className="flex gap-2">
            <input
              placeholder="Ask something specific..."
              value={exploreQuestion}
              onChange={e => setExploreQuestion(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') { e.preventDefault(); explore(selection.text, exploreQuestion || undefined) }
                if (e.key === 'Escape') { setSelection(null); setExploreQuestion('') }
              }}
              className="flex-1 bg-gray-50 dark:bg-zinc-950 border border-gray-200 dark:border-zinc-700 focus:border-indigo-400 dark:focus:border-indigo-500/50 rounded-lg px-2.5 py-1.5 text-sm focus:outline-none transition-colors min-w-0"
              autoFocus
            />
            <button
              onClick={() => explore(selection.text, exploreQuestion || undefined)}
              className="bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors flex-shrink-0"
            >
              Explore
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

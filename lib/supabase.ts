import { createClient, SupabaseClient } from '@supabase/supabase-js'
import type { StudySession, StudyTree } from './types'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

export const supabase: SupabaseClient | null =
  supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null

export const isSupabaseEnabled = !!supabase

// ── Storage API ──

interface DbSession {
  id: string
  user_id: string | null
  title: string
  tree_data: StudyTree
  root_node_id: string
  reading_node_id: string | null
  created_at: string
  updated_at: string
}

function toStudySession(row: DbSession): StudySession {
  return {
    id: row.id,
    title: row.title,
    nodes: row.tree_data,
    rootNodeId: row.root_node_id,
    readingNodeId: row.reading_node_id,
    createdAt: new Date(row.created_at).getTime(),
    updatedAt: new Date(row.updated_at).getTime(),
  }
}

const DEVICE_ID_KEY = 'rh-device-id'
function getDeviceId(): string {
  if (typeof window === 'undefined') return 'server'
  let id = localStorage.getItem(DEVICE_ID_KEY)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(DEVICE_ID_KEY, id)
  }
  return id
}

export async function loadSessions(): Promise<StudySession[]> {
  if (!supabase) return []
  const { data, error } = await supabase
    .from('study_sessions')
    .select('*')
    .eq('user_id', getDeviceId())
    .order('updated_at', { ascending: false })
  if (error) { console.error('loadSessions:', error); return [] }
  return (data as DbSession[]).map(toStudySession)
}

export async function saveSession(session: StudySession): Promise<void> {
  if (!supabase) return
  const { error } = await supabase.from('study_sessions').upsert({
    id: session.id,
    user_id: getDeviceId(),
    title: session.title,
    tree_data: session.nodes,
    root_node_id: session.rootNodeId,
    reading_node_id: session.readingNodeId,
    updated_at: new Date().toISOString(),
  })
  if (error) console.error('saveSession:', error)
}

export async function deleteSessionDb(id: string): Promise<void> {
  if (!supabase) return
  const { error } = await supabase.from('study_sessions').delete().eq('id', id)
  if (error) console.error('deleteSession:', error)
}

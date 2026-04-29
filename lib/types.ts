export interface StudyNode {
  id: string
  query: string
  highlightedText?: string
  content: string
  parentId: string | null
  childrenIds: string[]
  isLoading: boolean
  preset?: string
  nodeType?: 'chapter' | 'exploration'
  chapterIndex?: number
  description?: string
}

export type StudyTree = Record<string, StudyNode>

export interface StudySession {
  id: string
  title: string
  nodes: StudyTree
  rootNodeId: string | null
  readingNodeId: string | null
  createdAt: number
  updatedAt: number
  mode?: 'deep' | 'light'
}

import type { DataFreshness } from './freshness'
import type { Milestone, Task } from './types'

export type AgentRunStatus = 'running' | 'completed' | 'needs_user' | 'failed'

export type AgentStepKind = 'plan' | 'tool' | 'answer' | 'error'

export interface AgentStep {
  id: string
  stepNo: number
  kind: AgentStepKind
  toolName?: string
  input?: string
  output?: string
  status: 'ok' | 'error'
  latencyMs?: number
  createdAt: string
}

export interface AgentEvidence {
  id: string
  chunkId: string
  docId: string
  title: string
  url: string
  sectionPath: string
  graduationYear: number
  kind: string
  stale: boolean
  freshness?: DataFreshness
  text?: string
  createdAt: string
}

export type AgentProposalStatus = 'pending' | 'confirmed' | 'rejected' | 'undone'
export type AgentProposalKind = 'task' | 'milestone'
export type AgentProposalOperation = 'create' | 'update' | 'delete'

export interface AgentProposal {
  id: string
  kind: AgentProposalKind
  title: string
  track: 'baoyan' | 'kaoyan' | 'jiuye'
  dueDate: string
  startTime?: string
  endTime?: string
  priority: 'high' | 'medium' | 'low'
  reason: string
  evidence: number[]
  status: AgentProposalStatus
  taskId: string
  /** 缺省视为 create，兼容旧数据。 */
  operation?: AgentProposalOperation
  /** 被修改/删除的任务或长期节点 id。 */
  targetId?: string
  /** 修改/删除前的完整快照，用于撤销。 */
  before?: Task | Milestone
  createdAt: string
  decidedAt: string | null
}

export interface AgentPendingProposal extends AgentProposal {
  runId: string
  runGoal: string
}

export interface AgentRun {
  id: string
  goal: string
  targetYear: number
  status: AgentRunStatus
  answer: string
  stopReason: string
  error: string
  model: string
  createdAt: string
  finishedAt: string | null
  steps: AgentStep[]
  evidence: AgentEvidence[]
  proposals: AgentProposal[]
}

export interface AgentRunInput {
  goal: string
  targetYear: number
  status: AgentRunStatus
  answer: string
  stopReason: string
  error: string
  model: string
  steps: Array<Omit<AgentStep, 'id' | 'createdAt'> & { id?: string; stepNo: number }>
  evidence: Array<Omit<AgentEvidence, 'id' | 'createdAt'> & { id?: string }>
  proposals: Array<Omit<AgentProposal, 'id' | 'createdAt' | 'decidedAt' | 'status' | 'taskId'> & { id?: string }>
}

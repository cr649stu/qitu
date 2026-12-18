import { randomBytes, randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { AuthUser, StudentLedger, StudentProfile } from '../shared/wut'
import type {
  AgentEvidence,
  AgentPendingProposal,
  AgentProposal,
  AgentRun,
  AgentRunInput,
  AgentStep,
} from '../shared/agent'
import { hashPassword, verifyPassword } from './auth'

interface UserRow {
  id: string
  username: string
  password_salt: string
  password_hash: string
  display_name: string
  graduation_year: number | null
  college_id: string | null
  major_id: string | null
  ledger_json: string | null
  primary_track: string | null
  created_at: string
}

export class UsernameTakenError extends Error {
  constructor() {
    super('这个用户名已经被使用，请换一个。')
    this.name = 'UsernameTakenError'
  }
}

function toAuthUser(row: UserRow): AuthUser {
  let profile: StudentProfile | null = null
  if (
    row.graduation_year !== null &&
    row.college_id !== null &&
    row.major_id !== null
  ) {
    profile = {
      graduationYear: Number(row.graduation_year),
      collegeId: row.college_id,
      majorId: row.major_id,
      ...(parseLedger(row.ledger_json) ? { ledger: parseLedger(row.ledger_json) as StudentLedger } : {}),
      ...(row.primary_track ? { primaryTrack: row.primary_track as 'baoyan' | 'kaoyan' | 'jiuye' } : {}),
    }
  }

  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    profile,
    createdAt: row.created_at,
  }
}

function parseLedger(raw: string | null | undefined): StudentLedger | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as unknown
    return value && typeof value === 'object' ? (value as StudentLedger) : null
  } catch {
    return null
  }
}

function loadOrCreateSecret(dataDir: string): string {
  const secretPath = path.join(dataDir, 'api-auth-secret')
  try {
    const existing = fs.readFileSync(secretPath, 'utf8').trim()
    if (existing.length >= 32) return existing
  } catch {
    // 首次生成。
  }
  const secret = randomBytes(48).toString('base64')
  fs.writeFileSync(secretPath, secret, { encoding: 'utf8', mode: 0o600 })
  return secret
}

export class AuthDatabase {
  private readonly db: DatabaseSync
  readonly secret: string

  constructor(dataDir: string) {
    fs.mkdirSync(dataDir, { recursive: true })
    this.secret = loadOrCreateSecret(dataDir)
    this.db = new DatabaseSync(path.join(dataDir, 'qitu-accounts.sqlite'))
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_salt TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        display_name TEXT NOT NULL,
        graduation_year INTEGER,
        college_id TEXT,
        major_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS agent_runs (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        goal TEXT NOT NULL,
        target_year INTEGER NOT NULL,
        status TEXT NOT NULL,
        answer TEXT NOT NULL DEFAULT '',
        stop_reason TEXT NOT NULL DEFAULT '',
        error TEXT NOT NULL DEFAULT '',
        model TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        finished_at TEXT,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
      CREATE TABLE IF NOT EXISTS agent_steps (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        step_no INTEGER NOT NULL,
        kind TEXT NOT NULL,
        tool_name TEXT,
        input_text TEXT,
        output_text TEXT,
        status TEXT NOT NULL,
        latency_ms INTEGER,
        created_at TEXT NOT NULL,
        FOREIGN KEY (run_id) REFERENCES agent_runs(id) ON DELETE CASCADE
      );
      CREATE TABLE IF NOT EXISTS agent_evidence (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        chunk_id TEXT NOT NULL,
        doc_id TEXT NOT NULL,
        title TEXT NOT NULL,
        url TEXT NOT NULL,
        section_path TEXT NOT NULL,
        graduation_year INTEGER NOT NULL,
        kind TEXT NOT NULL,
        stale INTEGER NOT NULL DEFAULT 0,
        freshness_json TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (run_id) REFERENCES agent_runs(id) ON DELETE CASCADE
      );
      CREATE TABLE IF NOT EXISTS agent_proposals (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'task',
        title TEXT NOT NULL,
        track TEXT NOT NULL,
        due_date TEXT NOT NULL,
        start_time TEXT,
        end_time TEXT,
        priority TEXT NOT NULL,
        reason TEXT NOT NULL DEFAULT '',
        evidence_json TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'pending',
        task_id TEXT NOT NULL DEFAULT '',
        operation TEXT NOT NULL DEFAULT 'create',
        target_id TEXT NOT NULL DEFAULT '',
        before_json TEXT,
        created_at TEXT NOT NULL,
        decided_at TEXT,
        FOREIGN KEY (run_id) REFERENCES agent_runs(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_agent_runs_user_created
        ON agent_runs(user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_agent_steps_run
        ON agent_steps(run_id, step_no);
      CREATE INDEX IF NOT EXISTS idx_agent_evidence_run
        ON agent_evidence(run_id);
      CREATE INDEX IF NOT EXISTS idx_agent_proposals_run
        ON agent_proposals(run_id);
    `)
    const columns = this.db.prepare('PRAGMA table_info(users)').all() as unknown as Array<{ name: string }>
    if (!columns.some((column) => column.name === 'ledger_json')) {
      this.db.exec('ALTER TABLE users ADD COLUMN ledger_json TEXT')
    }
    if (!columns.some((column) => column.name === 'primary_track')) {
      this.db.exec('ALTER TABLE users ADD COLUMN primary_track TEXT')
    }
    const proposalColumns = this.db.prepare('PRAGMA table_info(agent_proposals)').all() as unknown as Array<{
      name: string
    }>
    if (!proposalColumns.some((column) => column.name === 'start_time')) {
      this.db.exec('ALTER TABLE agent_proposals ADD COLUMN start_time TEXT')
    }
    if (!proposalColumns.some((column) => column.name === 'end_time')) {
      this.db.exec('ALTER TABLE agent_proposals ADD COLUMN end_time TEXT')
    }
    if (!proposalColumns.some((column) => column.name === 'kind')) {
      this.db.exec("ALTER TABLE agent_proposals ADD COLUMN kind TEXT NOT NULL DEFAULT 'task'")
    }
    if (!proposalColumns.some((column) => column.name === 'operation')) {
      this.db.exec("ALTER TABLE agent_proposals ADD COLUMN operation TEXT NOT NULL DEFAULT 'create'")
    }
    if (!proposalColumns.some((column) => column.name === 'target_id')) {
      this.db.exec("ALTER TABLE agent_proposals ADD COLUMN target_id TEXT NOT NULL DEFAULT ''")
    }
    if (!proposalColumns.some((column) => column.name === 'before_json')) {
      this.db.exec('ALTER TABLE agent_proposals ADD COLUMN before_json TEXT')
    }
    const evidenceColumns = this.db
      .prepare('PRAGMA table_info(agent_evidence)')
      .all() as unknown as Array<{ name: string }>
    if (!evidenceColumns.some((column) => column.name === 'freshness_json')) {
      this.db.exec('ALTER TABLE agent_evidence ADD COLUMN freshness_json TEXT')
    }
  }

  close(): void {
    this.db.close()
  }

  private findByUsername(username: string): UserRow | undefined {
    return this.db
      .prepare('SELECT * FROM users WHERE username = ?')
      .get(username) as unknown as UserRow | undefined
  }

  private findById(id: string): UserRow | undefined {
    return this.db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(id) as unknown as UserRow | undefined
  }

  getUser(id: string): AuthUser | null {
    const row = this.findById(id)
    return row ? toAuthUser(row) : null
  }

  register(username: string, password: string, displayName: string): AuthUser {
    const normalized = username.normalize('NFKC').trim()
    if (this.findByUsername(normalized)) throw new UsernameTakenError()
    const digest = hashPassword(password)
    const id = randomUUID()
    const now = new Date().toISOString()
    try {
      this.db
        .prepare(
          `INSERT INTO users
            (id, username, password_salt, password_hash, display_name, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id,
          normalized,
          digest.salt,
          digest.hash,
          displayName.trim() || normalized,
          now,
          now,
        )
    } catch (error) {
      if ((error as Error).message.includes('UNIQUE constraint failed')) {
        throw new UsernameTakenError()
      }
      throw error
    }
    return this.getUser(id) as AuthUser
  }

  authenticate(username: string, password: string): AuthUser | null {
    const row = this.findByUsername(username.normalize('NFKC').trim())
    if (!row) return null
    const ok = verifyPassword(password, {
      salt: row.password_salt,
      hash: row.password_hash,
    })
    return ok ? toAuthUser(row) : null
  }

  updateProfile(id: string, profile: StudentProfile): AuthUser | null {
    const now = new Date().toISOString()
    const result = this.db
      .prepare(
        `UPDATE users
         SET graduation_year = ?, college_id = ?, major_id = ?, ledger_json = ?, primary_track = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        profile.graduationYear,
        profile.collegeId,
        profile.majorId,
        profile.ledger ? JSON.stringify(profile.ledger) : null,
        profile.primaryTrack ?? null,
        now,
        id,
      )
    if (Number(result.changes) === 0) return null
    return this.getUser(id)
  }

  saveAgentRun(userId: string, input: AgentRunInput): AgentRun {
    if (!this.getUser(userId)) throw new Error('USER_NOT_FOUND')
    const now = new Date().toISOString()
    const runId = randomUUID()
    const steps = (Array.isArray(input.steps) ? input.steps : []).slice(0, 20)
    const evidence = (Array.isArray(input.evidence) ? input.evidence : []).slice(0, 40)
    const proposals = (Array.isArray(input.proposals) ? input.proposals : []).slice(0, 12)
    this.db.exec('BEGIN')
    try {
      this.db
        .prepare(
          `INSERT INTO agent_runs
            (id, user_id, goal, target_year, status, answer, stop_reason, error, model, created_at, finished_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          runId,
          userId,
          input.goal,
          input.targetYear,
          input.status,
          input.answer,
          input.stopReason,
          input.error,
          input.model,
          now,
          input.status === 'running' ? null : now,
        )
      const insertStep = this.db.prepare(
        `INSERT INTO agent_steps
          (id, run_id, step_no, kind, tool_name, input_text, output_text, status, latency_ms, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      for (const step of steps) {
        insertStep.run(
          step.id || randomUUID(),
          runId,
          step.stepNo,
          step.kind,
          step.toolName ?? null,
          step.input ?? null,
          step.output ?? null,
          step.status,
          step.latencyMs ?? null,
          now,
        )
      }
      const insertEvidence = this.db.prepare(
        `INSERT INTO agent_evidence
          (id, run_id, chunk_id, doc_id, title, url, section_path, graduation_year, kind, stale, freshness_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      for (const item of evidence) {
        insertEvidence.run(
          item.id || randomUUID(),
          runId,
          item.chunkId,
          item.docId,
          item.title,
          item.url,
          item.sectionPath,
          item.graduationYear,
          item.kind,
          item.stale ? 1 : 0,
          item.freshness ? JSON.stringify(item.freshness) : null,
          now,
        )
      }
      const insertProposal = this.db.prepare(
        `INSERT INTO agent_proposals
          (id, run_id, kind, title, track, due_date, start_time, end_time, priority, reason, evidence_json, status, task_id, operation, target_id, before_json, created_at, decided_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      for (const item of proposals) {
        insertProposal.run(
          item.id || randomUUID(),
          runId,
          item.kind === 'milestone' ? 'milestone' : 'task',
          item.title,
          item.track,
          item.dueDate,
          item.startTime ?? null,
          item.endTime ?? null,
          item.priority,
          item.reason,
          JSON.stringify(item.evidence),
          'pending',
          '',
          item.operation ?? 'create',
          item.targetId ?? '',
          item.before ? JSON.stringify(item.before) : null,
          now,
          null,
        )
      }
      this.db.exec('COMMIT')
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
    return this.getAgentRun(userId, runId) as AgentRun
  }

  listAgentRuns(userId: string, limit = 30): AgentRun[] {
    const rows = this.db
      .prepare(
        `SELECT id, goal, target_year, status, answer, stop_reason, error, model, created_at, finished_at
         FROM agent_runs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`,
      )
      .all(userId, Math.max(1, Math.min(100, limit))) as unknown as Array<Record<string, unknown>>
    return rows.map((row) => ({
      id: String(row.id),
      goal: String(row.goal),
      targetYear: Number(row.target_year),
      status: String(row.status),
      answer: String(row.answer ?? ''),
      stopReason: String(row.stop_reason ?? ''),
      error: String(row.error ?? ''),
      model: String(row.model ?? ''),
      createdAt: String(row.created_at),
      finishedAt: row.finished_at ? String(row.finished_at) : null,
      steps: [],
      evidence: [],
      proposals: [],
    })) as AgentRun[]
  }

  listPendingProposals(userId: string, limit = 50): AgentPendingProposal[] {
    const rows = this.db
      .prepare(
        `SELECT p.id, p.kind, p.title, p.track, p.due_date, p.start_time, p.end_time,
                p.priority, p.reason, p.evidence_json, p.status, p.task_id, p.operation, p.target_id, p.before_json, p.created_at,
                p.decided_at, p.run_id, r.goal AS run_goal
         FROM agent_proposals p
         JOIN agent_runs r ON r.id = p.run_id
         WHERE r.user_id = ? AND p.status = 'pending'
         ORDER BY p.created_at DESC LIMIT ?`,
      )
      .all(userId, Math.max(1, Math.min(100, limit))) as unknown as Array<Record<string, unknown>>
    return rows.map((item) => ({
      id: String(item.id),
      kind: String(item.kind || 'task') as AgentPendingProposal['kind'],
      title: String(item.title),
      track: String(item.track) as AgentPendingProposal['track'],
      dueDate: String(item.due_date),
      startTime: item.start_time ? String(item.start_time) : undefined,
      endTime: item.end_time ? String(item.end_time) : undefined,
      priority: String(item.priority) as AgentPendingProposal['priority'],
      reason: String(item.reason),
      evidence: JSON.parse(String(item.evidence_json || '[]')),
      status: String(item.status) as AgentPendingProposal['status'],
      taskId: String(item.task_id || ''),
      ...(item.operation && String(item.operation) !== 'create'
        ? { operation: String(item.operation) as AgentPendingProposal['operation'] }
        : {}),
      ...(item.target_id ? { targetId: String(item.target_id) } : {}),
      ...(typeof item.before_json === 'string' ? { before: JSON.parse(item.before_json) } : {}),
      createdAt: String(item.created_at),
      decidedAt: item.decided_at ? String(item.decided_at) : null,
      runId: String(item.run_id),
      runGoal: String(item.run_goal ?? ''),
    }))
  }

  getAgentRun(userId: string, runId: string): AgentRun | null {
    const row = this.db
      .prepare(
        `SELECT id, goal, target_year, status, answer, stop_reason, error, model, created_at, finished_at
         FROM agent_runs WHERE id = ? AND user_id = ?`,
      )
      .get(runId, userId) as unknown as Record<string, unknown> | undefined
    if (!row) return null
    const steps = this.db
      .prepare(
        `SELECT id, step_no, kind, tool_name, input_text, output_text, status, latency_ms, created_at
         FROM agent_steps WHERE run_id = ? ORDER BY step_no ASC, created_at ASC`,
      )
      .all(runId) as unknown as Array<Record<string, unknown>>
    const evidence = this.db
      .prepare(
        `SELECT id, chunk_id, doc_id, title, url, section_path, graduation_year, kind, stale, freshness_json, created_at
         FROM agent_evidence WHERE run_id = ? ORDER BY rowid ASC`,
      )
      .all(runId) as unknown as Array<Record<string, unknown>>
    const proposals = this.db
      .prepare(
        `SELECT id, kind, title, track, due_date, start_time, end_time, priority, reason, evidence_json, status, task_id, operation, target_id, before_json, created_at, decided_at
         FROM agent_proposals WHERE run_id = ? ORDER BY rowid ASC`,
      )
      .all(runId) as unknown as Array<Record<string, unknown>>
    return {
      id: String(row.id),
      goal: String(row.goal),
      targetYear: Number(row.target_year),
      status: String(row.status),
      answer: String(row.answer ?? ''),
      stopReason: String(row.stop_reason ?? ''),
      error: String(row.error ?? ''),
      model: String(row.model ?? ''),
      createdAt: String(row.created_at),
      finishedAt: row.finished_at ? String(row.finished_at) : null,
      steps: steps.map((step) => ({
        id: String(step.id),
        stepNo: Number(step.step_no),
        kind: String(step.kind),
        toolName: step.tool_name ? String(step.tool_name) : undefined,
        input: step.input_text ? String(step.input_text) : undefined,
        output: step.output_text ? String(step.output_text) : undefined,
        status: String(step.status),
        latencyMs: step.latency_ms == null ? undefined : Number(step.latency_ms),
        createdAt: String(step.created_at),
      })) as AgentStep[],
      evidence: evidence.map((item) => ({
        id: String(item.id),
        chunkId: String(item.chunk_id),
        docId: String(item.doc_id),
        title: String(item.title),
        url: String(item.url),
        sectionPath: String(item.section_path),
        graduationYear: Number(item.graduation_year),
        kind: String(item.kind),
        stale: Boolean(item.stale),
        ...(typeof item.freshness_json === 'string'
          ? { freshness: JSON.parse(item.freshness_json) }
          : {}),
        createdAt: String(item.created_at),
      })) as AgentEvidence[],
      proposals: proposals.map((item) => ({
        id: String(item.id),
        kind: String(item.kind || 'task'),
        title: String(item.title),
        track: String(item.track),
        dueDate: String(item.due_date),
        startTime: item.start_time ? String(item.start_time) : undefined,
        endTime: item.end_time ? String(item.end_time) : undefined,
        priority: String(item.priority),
        reason: String(item.reason),
        evidence: JSON.parse(String(item.evidence_json || '[]')),
        status: String(item.status),
        taskId: String(item.task_id || ''),
        ...(item.operation && String(item.operation) !== 'create'
          ? { operation: String(item.operation) as AgentProposal['operation'] }
          : {}),
        ...(item.target_id ? { targetId: String(item.target_id) } : {}),
        ...(typeof item.before_json === 'string' ? { before: JSON.parse(item.before_json) } : {}),
        createdAt: String(item.created_at),
        decidedAt: item.decided_at ? String(item.decided_at) : null,
      })) as AgentProposal[],
    } as AgentRun
  }

  decideAgentProposal(
    userId: string,
    proposalId: string,
    status: 'confirmed' | 'rejected' | 'undone',
    taskId: string,
    patch?: {
      title?: string
      dueDate?: string
      startTime?: string
      endTime?: string
      priority?: 'high' | 'medium' | 'low'
    },
  ): { proposal: AgentProposal | null; conflict: boolean } {
    const row = this.db
      .prepare(
        `SELECT p.run_id, p.status FROM agent_proposals p
         JOIN agent_runs r ON r.id = p.run_id
         WHERE p.id = ? AND r.user_id = ?`,
      )
      .get(proposalId, userId) as unknown as { run_id: string; status: string } | undefined
    if (!row) return { proposal: null, conflict: false }
    const expectedStatus = status === 'undone' ? 'confirmed' : 'pending'
    if (row.status !== expectedStatus) {
      const run = this.getAgentRun(userId, row.run_id)
      return {
        proposal: run?.proposals.find((item) => item.id === proposalId) ?? null,
        conflict: true,
      }
    }
    const result = this.db
      .prepare(
        `UPDATE agent_proposals
         SET status = ?, task_id = ?, decided_at = ?,
             title = COALESCE(?, title),
             due_date = COALESCE(?, due_date),
             start_time = COALESCE(?, start_time),
             end_time = COALESCE(?, end_time),
             priority = COALESCE(?, priority)
         WHERE id = ? AND status = ?`,
      )
      .run(
        status,
        taskId,
        new Date().toISOString(),
        patch?.title ?? null,
        patch?.dueDate ?? null,
        patch?.startTime ?? null,
        patch?.endTime ?? null,
        patch?.priority ?? null,
        proposalId,
        expectedStatus,
      )
    const run = this.getAgentRun(userId, row.run_id)
    if (result.changes === 0) {
      return {
        proposal: run?.proposals.find((item) => item.id === proposalId) ?? null,
        conflict: true,
      }
    }
    return {
      proposal: run?.proposals.find((item) => item.id === proposalId) ?? null,
      conflict: false,
    }
  }
}

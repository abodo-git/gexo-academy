/**
 * التخزين المحلي.
 *
 * SQLite عبر node:sqlite المدمج في Node (لا وحدة أصلية ولا مُصرِّف على ويندوز).
 * وإن كان Node أقدم من 22.5 ولا يعرف node:sqlite، تسقط اللوحة إلى ملف JSON واحد
 * بالواجهة نفسها، حتى لا يتحوّل تشغيل اللوحة إلى ظهيرة ضائعة.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type {
  Board,
  BoardMeta,
  ImportOptions,
  ImportPreview,
  ImportReport,
  LessonDetail,
  LessonPatch,
  OutputKind,
  OutputPatch,
  OutputRow,
  UnitWithLessons,
} from '../shared/types.js';
import { OUTPUT_GATE, OUTPUT_KINDS } from '../shared/labels.js';
import { CURRENCY, type PlansState } from '../shared/plans.js';
import { defaultPlans } from './plans.js';
import {
  buildPreview,
  mergeStatuses,
  type MapSeed,
  type StoredLesson,
  type StoredState,
} from './importer.js';

export interface SeedBody {
  text: string;
  source: string;
}

export class StoreError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export interface Store {
  readonly kind: 'sqlite' | 'json';
  init(): Promise<void>;
  readMeta(): Promise<Record<string, string>>;
  /** يقارن الخريطة بالمحفوظ ولا يغيّر شيئًا. */
  preview(seed: MapSeed): Promise<ImportPreview>;
  /**
   * ينفّذ الاستيراد. الخريطة تحكم ما تكون عليه الدروس (عنوان، إثبات، مسار، فصل)،
   * والحالة تبقى كما في اللوحة إلا للدروس التي اختار المستخدم أخذ حالتها من الخريطة.
   */
  importMap(
    seed: MapSeed,
    seedBodies: Map<string, SeedBody>,
    options?: ImportOptions,
  ): Promise<ImportReport>;
  board(): Promise<Board>;
  lesson(id: string): Promise<LessonDetail | null>;
  saveLesson(id: string, patch: LessonPatch): Promise<LessonDetail>;
  saveOutput(lessonId: string, kind: OutputKind, patch: OutputPatch): Promise<LessonDetail>;
  /** الخطط وقاعدة التجربة. اللوحة مصدر هذه الأرقام. */
  plans(): Promise<PlansState>;
  savePlans(state: PlansState): Promise<PlansState>;
  /** يُسجّل وقت كتابة ملف التصدير، ليُعرف على الموقع أنه قديم. */
  markExported(iso: string): Promise<void>;
  close(): Promise<void>;
}

function nowIso(): string {
  return new Date().toISOString();
}

interface SqliteStatement {
  run(...params: unknown[]): { changes: number };
  all(...params: unknown[]): Record<string, unknown>[];
  get(...params: unknown[]): Record<string, unknown> | undefined;
}

interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

async function openSqlite(file: string): Promise<SqliteDatabase | null> {
  try {
    const specifier = 'node:sqlite';
    const mod = (await import(specifier)) as {
      DatabaseSync: new (dbPath: string) => SqliteDatabase;
    };
    return new mod.DatabaseSync(file);
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* SQLite                                                              */
/* ------------------------------------------------------------------ */

class SqliteStore implements Store {
  readonly kind = 'sqlite' as const;
  private readonly db: SqliteDatabase;

  constructor(db: SqliteDatabase) {
    this.db = db;
  }

  async init(): Promise<void> {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS statuses (
        value TEXT PRIMARY KEY,
        position INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS units (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL,
        title TEXT NOT NULL,
        track TEXT NOT NULL,
        position INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS lessons (
        id TEXT PRIMARY KEY,
        number INTEGER NOT NULL,
        unit_id TEXT NOT NULL,
        track TEXT NOT NULL,
        title TEXT NOT NULL,
        outcome TEXT NOT NULL,
        status TEXT NOT NULL,
        body TEXT NOT NULL DEFAULT '',
        body_source TEXT,
        updated_at TEXT
      );
      CREATE TABLE IF NOT EXISTS plans (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        amount_minor INTEGER NOT NULL,
        currency TEXT NOT NULL,
        billing_period TEXT NOT NULL,
        period_months INTEGER NOT NULL,
        includes TEXT NOT NULL,
        position INTEGER NOT NULL,
        updated_at TEXT
      );
      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS outputs (
        lesson_id TEXT NOT NULL,
        kind TEXT NOT NULL,
        status TEXT NOT NULL,
        gate TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        link TEXT NOT NULL DEFAULT '',
        updated_at TEXT,
        PRIMARY KEY (lesson_id, kind)
      );
    `);
    const seeded = this.db.prepare('SELECT COUNT(*) AS c FROM plans').get();
    if (Number(seeded?.['c'] ?? 0) === 0) {
      const defaults = defaultPlans();
      const st = this.db.prepare(`
        INSERT INTO plans (id, name, amount_minor, currency, billing_period, period_months, includes, position, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)
      `);
      for (const plan of defaults.plans) {
        st.run(
          plan.id,
          plan.name,
          plan.amountMinor,
          plan.currency,
          plan.billingPeriod,
          plan.periodMonths,
          JSON.stringify(plan.includes),
          plan.position,
        );
      }
      this.db
        .prepare("INSERT INTO app_settings (key, value) VALUES ('trial_units', '1') ON CONFLICT(key) DO NOTHING")
        .run();
    }
  }

  private settingValue(key: string): string | null {
    const row = this.db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key);
    return row ? String(row['value']) : null;
  }

  private writeSetting(key: string, value: string): void {
    this.db
      .prepare('INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run(key, value);
  }

  async plans(): Promise<PlansState> {
    const rows = this.db
      .prepare(
        `SELECT id, name, amount_minor, currency, billing_period, period_months, includes, position, updated_at
         FROM plans ORDER BY position`,
      )
      .all();
    const plans = rows.map((row) => {
      let includes: string[] = [];
      try {
        const parsed = JSON.parse(String(row['includes']));
        includes = Array.isArray(parsed) ? parsed.map((item) => String(item)) : [];
      } catch {
        includes = [];
      }
      return {
        id: String(row['id']),
        name: String(row['name']),
        amountMinor: Number(row['amount_minor']),
        currency: String(row['currency']),
        billingPeriod: String(row['billing_period']) as PlansState['plans'][number]['billingPeriod'],
        periodMonths: Number(row['period_months']),
        includes,
        position: Number(row['position']),
        updatedAt: (row['updated_at'] as string | null) ?? null,
      };
    });
    return {
      plans,
      trial: { scope: 'first_unit', units: Number(this.settingValue('trial_units') ?? 1) },
      updatedAt: this.settingValue('plans_updated_at'),
      exportedAt: this.settingValue('plans_exported_at'),
    };
  }

  async savePlans(state: PlansState): Promise<PlansState> {
    const now = nowIso();
    this.db.exec('BEGIN');
    try {
      this.db.exec('DELETE FROM plans');
      const st = this.db.prepare(`
        INSERT INTO plans (id, name, amount_minor, currency, billing_period, period_months, includes, position, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      state.plans.forEach((plan, index) => {
        st.run(
          plan.id,
          plan.name,
          plan.amountMinor,
          plan.currency || CURRENCY,
          plan.billingPeriod,
          plan.periodMonths,
          JSON.stringify(plan.includes),
          Number.isFinite(plan.position) ? plan.position : index,
          now,
        );
      });
      this.writeSetting('trial_units', String(state.trial.units));
      this.writeSetting('plans_updated_at', now);
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
    return this.plans();
  }

  async markExported(iso: string): Promise<void> {
    this.writeSetting('plans_exported_at', iso);
  }

  async readMeta(): Promise<Record<string, string>> {
    const rows = this.db.prepare('SELECT key, value FROM meta').all();
    const out: Record<string, string> = {};
    for (const row of rows) {
      out[String(row['key'])] = String(row['value']);
    }
    return out;
  }

  private writeMeta(entries: Record<string, string>): void {
    const stmt = this.db.prepare(
      'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    );
    for (const [key, value] of Object.entries(entries)) stmt.run(key, value);
  }

  private statusList(): string[] {
    return this.db
      .prepare('SELECT value FROM statuses ORDER BY position')
      .all()
      .map((row) => String(row['value']));
  }

  private assertStatus(status: string): string {
    const allowed = this.statusList();
    if (!allowed.includes(status)) {
      throw new StoreError(
        `الحالة «${status}» ليست في مفردات الخريطة. المتاح: ${allowed.join('، ')}`,
      );
    }
    return status;
  }

  private async storedState(): Promise<StoredState> {
    const raw = await this.readMeta();
    const lessons: StoredLesson[] = this.db
      .prepare('SELECT id, number, title, outcome, track, unit_id, status FROM lessons')
      .all()
      .map((row) => ({
        id: String(row['id']),
        number: Number(row['number']),
        title: String(row['title']),
        outcome: String(row['outcome']),
        track: String(row['track']),
        unitId: String(row['unit_id']),
        status: String(row['status']),
      }));
    const inUse = new Set<string>(this.statusList());
    for (const row of this.db.prepare('SELECT DISTINCT status FROM outputs').all()) {
      inUse.add(String(row['status']));
    }
    for (const lesson of lessons) inUse.add(lesson.status);
    return {
      lessons,
      statuses: [...inUse],
      mapPath: raw['mapPath'] ?? '',
      mapSha: raw['mapSha'] ?? '',
    };
  }

  async preview(seed: MapSeed): Promise<ImportPreview> {
    return buildPreview(seed, await this.storedState());
  }

  async importMap(
    seed: MapSeed,
    seedBodies: Map<string, SeedBody>,
    options: ImportOptions = {},
  ): Promise<ImportReport> {
    const take = new Set(options.takeMapStatus ?? []);
    const stored = await this.storedState();
    const byId = new Map(stored.lessons.map((lesson) => [lesson.id, lesson]));
    const statuses = mergeStatuses(seed.statuses, stored.statuses);
    const newStatuses = seed.statuses.filter((status) => !stored.statuses.includes(status));

    const statusChanges: ImportReport['statusChanges'] = [];
    let keptLocal = 0;
    let added = 0;

    this.db.exec('BEGIN');
    try {
      this.db.exec('DELETE FROM statuses');
      const stStatus = this.db.prepare('INSERT INTO statuses (value, position) VALUES (?, ?)');
      statuses.forEach((value, index) => stStatus.run(value, index));

      const stUnit = this.db.prepare(`
        INSERT INTO units (id, code, title, track, position) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          code = excluded.code, title = excluded.title,
          track = excluded.track, position = excluded.position
      `);
      for (const unit of seed.units) {
        stUnit.run(unit.id, unit.code, unit.title, unit.track, unit.position);
      }

      // الحالة ليست في قائمة التحديث: تبقى حالة اللوحة ما لم يُطلب خلاف ذلك.
      const stLesson = this.db.prepare(`
        INSERT INTO lessons (id, number, unit_id, track, title, outcome, status, body, body_source, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          number = excluded.number, unit_id = excluded.unit_id, track = excluded.track,
          title = excluded.title, outcome = excluded.outcome
      `);
      const stTakeStatus = this.db.prepare('UPDATE lessons SET status = ? WHERE id = ?');
      const stOutput = this.db.prepare(`
        INSERT INTO outputs (lesson_id, kind, status, gate, notes, link, updated_at)
        VALUES (?, ?, ?, ?, '', '', NULL)
        ON CONFLICT(lesson_id, kind) DO NOTHING
      `);

      for (const lesson of seed.lessons) {
        const body = seedBodies.get(lesson.id);
        const existing = byId.get(lesson.id);
        if (!existing) {
          stLesson.run(
            lesson.id,
            lesson.number,
            lesson.unitId,
            lesson.track,
            lesson.title,
            lesson.outcome,
            lesson.status,
            body ? body.text : '',
            body ? body.source : null,
            body ? nowIso() : null,
          );
          added += 1;
        } else {
          stLesson.run(
            lesson.id,
            lesson.number,
            lesson.unitId,
            lesson.track,
            lesson.title,
            lesson.outcome,
            existing.status,
            '',
            null,
            null,
          );
          if (existing.status !== lesson.status) {
            if (take.has(lesson.id)) {
              stTakeStatus.run(lesson.status, lesson.id);
              statusChanges.push({
                id: lesson.id,
                title: lesson.title,
                from: existing.status,
                to: lesson.status,
              });
            } else {
              keptLocal += 1;
            }
          }
        }
        for (const kind of OUTPUT_KINDS) {
          stOutput.run(lesson.id, kind, seed.baselineStatus, OUTPUT_GATE[kind]);
        }
      }

      this.writeMeta({
        mapPath: seed.path,
        mapSha: seed.sha,
        importedAt: nowIso(),
        baselineStatus: seed.baselineStatus,
      });
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    return {
      ok: true,
      mapPath: seed.path,
      mapSha: seed.sha,
      importedAt: nowIso(),
      lessons: seed.lessons.length,
      units: seed.units.length,
      statuses,
      statusChanges,
      keptLocal,
      added,
      newStatuses,
    };
  }

  private async meta(): Promise<BoardMeta> {
    const raw = await this.readMeta();
    const counts: Record<string, number> = {};
    for (const row of this.db.prepare('SELECT status, COUNT(*) AS c FROM lessons GROUP BY status').all()) {
      counts[String(row['status'])] = Number(row['c']);
    }
    const totals = this.db
      .prepare(
        `SELECT (SELECT COUNT(*) FROM lessons) AS lessons,
                (SELECT COUNT(*) FROM units) AS units,
                (SELECT COUNT(DISTINCT track) FROM units) AS tracks`,
      )
      .get();
    return {
      store: 'SQLite',
      mapPath: raw['mapPath'] ?? '',
      mapSha: raw['mapSha'] ?? '',
      importedAt: raw['importedAt'] ?? '',
      statuses: this.statusList(),
      baselineStatus: raw['baselineStatus'] ?? '',
      counts,
      totalLessons: Number(totals?.['lessons'] ?? 0),
      totalUnits: Number(totals?.['units'] ?? 0),
      totalTracks: Number(totals?.['tracks'] ?? 0),
      mapChangedOnDisk: false,
    };
  }

  async board(): Promise<Board> {
    const meta = await this.meta();
    const unitRows = this.db
      .prepare('SELECT id, code, title, track, position FROM units ORDER BY position')
      .all();
    const lessonRows = this.db
      .prepare(
        `SELECT id, number, unit_id, track, title, outcome, status,
                CASE WHEN length(body) > 0 THEN 1 ELSE 0 END AS has_body, updated_at
         FROM lessons ORDER BY number`,
      )
      .all();
    const outputRows = this.db.prepare('SELECT lesson_id, kind, status FROM outputs').all();

    const outputsByLesson = new Map<string, Array<{ kind: OutputKind; status: string }>>();
    for (const row of outputRows) {
      const lessonId = String(row['lesson_id']);
      const list = outputsByLesson.get(lessonId) ?? [];
      list.push({ kind: String(row['kind']) as OutputKind, status: String(row['status']) });
      outputsByLesson.set(lessonId, list);
    }

    const units: UnitWithLessons[] = unitRows.map((row) => ({
      id: String(row['id']),
      code: String(row['code']),
      title: String(row['title']),
      track: String(row['track']),
      position: Number(row['position']),
      lessonCount: 0,
      lessons: [],
    }));
    const unitById = new Map(units.map((u) => [u.id, u]));

    for (const row of lessonRows) {
      const unit = unitById.get(String(row['unit_id']));
      if (!unit) continue;
      const outputs = (outputsByLesson.get(String(row['id'])) ?? []).sort(
        (a, b) => OUTPUT_KINDS.indexOf(a.kind) - OUTPUT_KINDS.indexOf(b.kind),
      );
      unit.lessons.push({
        id: String(row['id']),
        number: Number(row['number']),
        unitId: unit.id,
        track: String(row['track']),
        title: String(row['title']),
        outcome: String(row['outcome']),
        status: String(row['status']),
        hasBody: Number(row['has_body']) === 1,
        updatedAt: (row['updated_at'] as string | null) ?? null,
        outputs,
      });
      unit.lessonCount += 1;
    }

    return { meta, units };
  }

  async lesson(id: string): Promise<LessonDetail | null> {
    const row = this.db
      .prepare(
        `SELECT l.id, l.number, l.unit_id, l.track, l.title, l.outcome, l.status,
                l.body, l.body_source, l.updated_at, u.code AS unit_code, u.title AS unit_title
         FROM lessons l JOIN units u ON u.id = l.unit_id WHERE l.id = ?`,
      )
      .get(id);
    if (!row) return null;

    const outputs: OutputRow[] = OUTPUT_KINDS.map((kind) => {
      const out = this.db
        .prepare('SELECT status, gate, notes, link, updated_at FROM outputs WHERE lesson_id = ? AND kind = ?')
        .get(id, kind);
      return {
        lessonId: id,
        kind,
        status: String(out?.['status'] ?? ''),
        gate: String(out?.['gate'] ?? OUTPUT_GATE[kind]),
        notes: String(out?.['notes'] ?? ''),
        link: String(out?.['link'] ?? ''),
        updatedAt: (out?.['updated_at'] as string | null) ?? null,
      };
    });

    return {
      lesson: {
        id: String(row['id']),
        number: Number(row['number']),
        unitId: String(row['unit_id']),
        unitCode: String(row['unit_code']),
        unitTitle: String(row['unit_title']),
        track: String(row['track']),
        title: String(row['title']),
        outcome: String(row['outcome']),
        status: String(row['status']),
        body: String(row['body'] ?? ''),
        bodySource: (row['body_source'] as string | null) ?? null,
        updatedAt: (row['updated_at'] as string | null) ?? null,
      },
      outputs,
      meta: await this.meta(),
    };
  }

  async saveLesson(id: string, patch: LessonPatch): Promise<LessonDetail> {
    const exists = this.db.prepare('SELECT 1 AS x FROM lessons WHERE id = ?').get(id);
    if (!exists) throw new StoreError(`لا يوجد درس برقم ${id}.`, 404);
    const sets: string[] = [];
    const params: unknown[] = [];
    if (typeof patch.status === 'string') {
      sets.push('status = ?');
      params.push(this.assertStatus(patch.status));
    }
    if (typeof patch.body === 'string') {
      sets.push('body = ?');
      params.push(patch.body);
      sets.push('body_source = NULL');
    }
    if (sets.length === 0) {
      const current = await this.lesson(id);
      if (!current) throw new StoreError(`لا يوجد درس برقم ${id}.`, 404);
      return current;
    }
    sets.push('updated_at = ?');
    params.push(nowIso());
    params.push(id);
    this.db.prepare(`UPDATE lessons SET ${sets.join(', ')} WHERE id = ?`).run(...params);
    const updated = await this.lesson(id);
    if (!updated) throw new StoreError(`لا يوجد درس برقم ${id}.`, 404);
    return updated;
  }

  async saveOutput(lessonId: string, kind: OutputKind, patch: OutputPatch): Promise<LessonDetail> {
    const exists = this.db
      .prepare('SELECT 1 AS x FROM outputs WHERE lesson_id = ? AND kind = ?')
      .get(lessonId, kind);
    if (!exists) throw new StoreError(`لا يوجد مخرج «${kind}» للدرس ${lessonId}.`, 404);
    const sets: string[] = [];
    const params: unknown[] = [];
    if (typeof patch.status === 'string') {
      sets.push('status = ?');
      params.push(this.assertStatus(patch.status));
    }
    if (typeof patch.notes === 'string') {
      sets.push('notes = ?');
      params.push(patch.notes);
    }
    if (typeof patch.link === 'string') {
      sets.push('link = ?');
      params.push(patch.link);
    }
    if (sets.length === 0) {
      const current = await this.lesson(lessonId);
      if (!current) throw new StoreError(`لا يوجد درس برقم ${lessonId}.`, 404);
      return current;
    }
    sets.push('updated_at = ?');
    params.push(nowIso());
    params.push(lessonId, kind);
    this.db
      .prepare(`UPDATE outputs SET ${sets.join(', ')} WHERE lesson_id = ? AND kind = ?`)
      .run(...params);
    const updated = await this.lesson(lessonId);
    if (!updated) throw new StoreError(`لا يوجد درس برقم ${lessonId}.`, 404);
    return updated;
  }

  async close(): Promise<void> {
    this.db.close();
  }
}

/* ------------------------------------------------------------------ */
/* JSON (احتياطي حين لا يعرف Node عقدة node:sqlite)                     */
/* ------------------------------------------------------------------ */

interface JsonLesson {
  id: string;
  number: number;
  unitId: string;
  track: string;
  title: string;
  outcome: string;
  status: string;
  body: string;
  bodySource: string | null;
  updatedAt: string | null;
}

interface JsonState {
  meta: Record<string, string>;
  statuses: string[];
  units: Array<{ id: string; code: string; title: string; track: string; position: number }>;
  lessons: JsonLesson[];
  outputs: OutputRow[];
  plans?: PlansState;
}

class JsonStore implements Store {
  readonly kind = 'json' as const;
  private readonly file: string;
  private state: JsonState = { meta: {}, statuses: [], units: [], lessons: [], outputs: [], plans: undefined };
  private queue: Promise<void> = Promise.resolve();

  constructor(file: string) {
    this.file = file;
  }

  async init(): Promise<void> {
    try {
      const raw = await readFile(this.file, 'utf8');
      const parsed = JSON.parse(raw) as Partial<JsonState>;
      this.state = {
        meta: parsed.meta ?? {},
        statuses: parsed.statuses ?? [],
        units: parsed.units ?? [],
        lessons: parsed.lessons ?? [],
        outputs: parsed.outputs ?? [],
        plans: parsed.plans,
      };
    } catch {
      this.state = { meta: {}, statuses: [], units: [], lessons: [], outputs: [], plans: undefined };
    }
    if (!this.state.plans) {
      this.state.plans = defaultPlans();
      await this.persist();
    }
  }

  async plans(): Promise<PlansState> {
    return JSON.parse(JSON.stringify(this.state.plans ?? defaultPlans())) as PlansState;
  }

  async savePlans(state: PlansState): Promise<PlansState> {
    this.state.plans = {
      plans: state.plans.map((plan) => ({ ...plan, includes: [...plan.includes] })),
      trial: { ...state.trial },
      updatedAt: nowIso(),
      exportedAt: this.state.plans?.exportedAt ?? null,
    };
    await this.persist();
    return this.plans();
  }

  async markExported(iso: string): Promise<void> {
    if (!this.state.plans) this.state.plans = defaultPlans();
    this.state.plans.exportedAt = iso;
    await this.persist();
  }

  private persist(): Promise<void> {
    const snapshot = JSON.stringify(this.state, null, 2);
    this.queue = this.queue.then(async () => {
      const tmp = `${this.file}.tmp`;
      await writeFile(tmp, snapshot, 'utf8');
      await rename(tmp, this.file);
    });
    return this.queue;
  }

  async readMeta(): Promise<Record<string, string>> {
    return { ...this.state.meta };
  }

  private assertStatus(status: string): string {
    if (!this.state.statuses.includes(status)) {
      throw new StoreError(
        `الحالة «${status}» ليست في مفردات الخريطة. المتاح: ${this.state.statuses.join('، ')}`,
      );
    }
    return status;
  }

  private storedState(): StoredState {
    const inUse = new Set<string>(this.state.statuses);
    for (const output of this.state.outputs) inUse.add(output.status);
    for (const lesson of this.state.lessons) inUse.add(lesson.status);
    return {
      lessons: this.state.lessons.map((lesson) => ({
        id: lesson.id,
        number: lesson.number,
        title: lesson.title,
        outcome: lesson.outcome,
        track: lesson.track,
        unitId: lesson.unitId,
        status: lesson.status,
      })),
      statuses: [...inUse],
      mapPath: this.state.meta['mapPath'] ?? '',
      mapSha: this.state.meta['mapSha'] ?? '',
    };
  }

  async preview(seed: MapSeed): Promise<ImportPreview> {
    return buildPreview(seed, this.storedState());
  }

  async importMap(
    seed: MapSeed,
    seedBodies: Map<string, SeedBody>,
    options: ImportOptions = {},
  ): Promise<ImportReport> {
    const take = new Set(options.takeMapStatus ?? []);
    const stored = this.storedState();
    const previous = new Map(this.state.lessons.map((lesson) => [lesson.id, lesson]));
    const statusChanges: ImportReport['statusChanges'] = [];
    const newStatuses = seed.statuses.filter((status) => !stored.statuses.includes(status));
    let keptLocal = 0;
    let added = 0;

    this.state.statuses = mergeStatuses(seed.statuses, stored.statuses);
    this.state.units = seed.units.map((unit) => ({ ...unit }));
    const outputs: OutputRow[] = [];
    const lessons: JsonLesson[] = [];

    for (const lesson of seed.lessons) {
      const old = previous.get(lesson.id);
      if (!old) added += 1;
      let status = old ? old.status : lesson.status;
      if (old && old.status !== lesson.status) {
        if (take.has(lesson.id)) {
          status = lesson.status;
          statusChanges.push({
            id: lesson.id,
            title: lesson.title,
            from: old.status,
            to: lesson.status,
          });
        } else {
          keptLocal += 1;
        }
      }
      const body = seedBodies.get(lesson.id);
      lessons.push({
        id: lesson.id,
        number: lesson.number,
        unitId: lesson.unitId,
        track: lesson.track,
        title: lesson.title,
        outcome: lesson.outcome,
        status,
        body: body ? body.text : (old?.body ?? ''),
        bodySource: body ? body.source : (old?.bodySource ?? null),
        updatedAt: body ? nowIso() : (old?.updatedAt ?? null),
      });
      for (const kind of OUTPUT_KINDS) {
        const existing = this.state.outputs.find((o) => o.lessonId === lesson.id && o.kind === kind);
        outputs.push(
          existing
            ? { ...existing }
            : {
                lessonId: lesson.id,
                kind,
                status: seed.baselineStatus,
                gate: OUTPUT_GATE[kind],
                notes: '',
                link: '',
                updatedAt: null,
              },
        );
      }
    }

    this.state.lessons = lessons;
    this.state.outputs = outputs;
    this.state.meta = {
      mapPath: seed.path,
      mapSha: seed.sha,
      importedAt: nowIso(),
      baselineStatus: seed.baselineStatus,
    };
    await this.persist();

    return {
      ok: true,
      mapPath: seed.path,
      mapSha: seed.sha,
      importedAt: this.state.meta['importedAt'] ?? nowIso(),
      lessons: seed.lessons.length,
      units: seed.units.length,
      statuses: this.state.statuses,
      statusChanges,
      keptLocal,
      added,
      newStatuses,
    };
  }

  private metaView(): BoardMeta {
    const counts: Record<string, number> = {};
    for (const lesson of this.state.lessons) {
      counts[lesson.status] = (counts[lesson.status] ?? 0) + 1;
    }
    return {
      store: 'JSON',
      mapPath: this.state.meta['mapPath'] ?? '',
      mapSha: this.state.meta['mapSha'] ?? '',
      importedAt: this.state.meta['importedAt'] ?? '',
      statuses: [...this.state.statuses],
      baselineStatus: this.state.meta['baselineStatus'] ?? '',
      counts,
      totalLessons: this.state.lessons.length,
      totalUnits: this.state.units.length,
      totalTracks: new Set(this.state.units.map((u) => u.track)).size,
      mapChangedOnDisk: false,
    };
  }

  async board(): Promise<Board> {
    const units: UnitWithLessons[] = this.state.units
      .slice()
      .sort((a, b) => a.position - b.position)
      .map((unit) => {
        const lessons = this.state.lessons
          .filter((l) => l.unitId === unit.id)
          .sort((a, b) => a.number - b.number)
          .map((l) => ({
            id: l.id,
            number: l.number,
            unitId: l.unitId,
            track: l.track,
            title: l.title,
            outcome: l.outcome,
            status: l.status,
            hasBody: l.body.trim().length > 0,
            updatedAt: l.updatedAt,
            outputs: OUTPUT_KINDS.map((kind) => {
              const row = this.state.outputs.find((o) => o.lessonId === l.id && o.kind === kind);
              return { kind, status: row?.status ?? '' };
            }),
          }));
        return { ...unit, lessonCount: lessons.length, lessons };
      });
    return { meta: this.metaView(), units };
  }

  async lesson(id: string): Promise<LessonDetail | null> {
    const l = this.state.lessons.find((x) => x.id === id);
    if (!l) return null;
    const unit = this.state.units.find((u) => u.id === l.unitId);
    return {
      lesson: {
        id: l.id,
        number: l.number,
        unitId: l.unitId,
        unitCode: unit?.code ?? '',
        unitTitle: unit?.title ?? '',
        track: l.track,
        title: l.title,
        outcome: l.outcome,
        status: l.status,
        body: l.body,
        bodySource: l.bodySource,
        updatedAt: l.updatedAt,
      },
      outputs: OUTPUT_KINDS.map((kind) => {
        const row = this.state.outputs.find((o) => o.lessonId === id && o.kind === kind);
        return (
          row ?? {
            lessonId: id,
            kind,
            status: this.state.meta['baselineStatus'] ?? '',
            gate: OUTPUT_GATE[kind],
            notes: '',
            link: '',
            updatedAt: null,
          }
        );
      }),
      meta: this.metaView(),
    };
  }

  async saveLesson(id: string, patch: LessonPatch): Promise<LessonDetail> {
    const lesson = this.state.lessons.find((x) => x.id === id);
    if (!lesson) throw new StoreError(`لا يوجد درس برقم ${id}.`, 404);
    if (typeof patch.status === 'string') lesson.status = this.assertStatus(patch.status);
    if (typeof patch.body === 'string') {
      lesson.body = patch.body;
      lesson.bodySource = null;
    }
    lesson.updatedAt = nowIso();
    await this.persist();
    const view = await this.lesson(id);
    if (!view) throw new StoreError(`لا يوجد درس برقم ${id}.`, 404);
    return view;
  }

  async saveOutput(lessonId: string, kind: OutputKind, patch: OutputPatch): Promise<LessonDetail> {
    const row = this.state.outputs.find((o) => o.lessonId === lessonId && o.kind === kind);
    if (!row) throw new StoreError(`لا يوجد مخرج «${kind}» للدرس ${lessonId}.`, 404);
    if (typeof patch.status === 'string') row.status = this.assertStatus(patch.status);
    if (typeof patch.notes === 'string') row.notes = patch.notes;
    if (typeof patch.link === 'string') row.link = patch.link;
    row.updatedAt = nowIso();
    await this.persist();
    const view = await this.lesson(lessonId);
    if (!view) throw new StoreError(`لا يوجد درس برقم ${lessonId}.`, 404);
    return view;
  }

  async close(): Promise<void> {
    await this.queue;
  }
}

export async function openStore(dataDir: string): Promise<Store> {
  await mkdir(dataDir, { recursive: true });
  const db = await openSqlite(path.join(dataDir, 'panel.sqlite'));
  if (db) {
    const store = new SqliteStore(db);
    await store.init();
    return store;
  }
  const store = new JsonStore(path.join(dataDir, 'panel-db.json'));
  await store.init();
  return store;
}

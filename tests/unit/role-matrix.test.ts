import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROLES, type Role, rolesForAction } from '@/lib/policy';
import { auditWritesOutsideTheWriter, type SourceFile } from '@/modules/admin/audit';
import { roleWritesOutsideTheWriter } from '@/modules/admin/roles';

/**
 * The permissions table in `references/07` is the specification, and `ROLE_MATRIX` in
 * `lib/policy.ts` is the code. This test reads the table and compares the two row by row, so a
 * divergence fails here instead of showing up as a button somebody can or cannot press.
 *
 * It found one on the day it was written: the table gives `editor` the right to review proofs
 * (`مراجعة الإثباتات`), and the matrix did not. The table wins.
 */

const SPEC = 'docs/academy-builder/references/07-admin-dashboard.md';

/** Which row of the table belongs to which action in `policy.ts`. */
const ROWS: Readonly<Record<string, string>> = {
  'مراجعة الإثباتات': 'proof:review',
  'إنشاء/تعديل مسودات الدروس والأسئلة': 'lesson:create',
  'نشر/جدولة/أرشفة الدروس': 'lesson:publish',
  'إنشاء المنتجات والأسعار والكوبونات': 'price:manage',
  'إدارة الأدوار وإعدادات الدفع والنطاقات': 'role:manage',
  'عرض سجلّ التدقيق': 'audit:read',
};

/** Rows the code does not implement yet, and why. Listed rather than skipped silently: a row
 *  that disappears from here has to appear in `ROWS`, and one that is neither fails the test. */
const PENDING: Readonly<Record<string, string>> = {
  'قراءة المحتوى المتاح له': 'lesson:read decides on access and publication, not on the role alone',
  'إشراف Q&A وقراءة التقييمات': 'phase 6: Q&A and ratings do not exist yet',
  'إدارة المسارات والفصول والمهارات': 'no admin surface for tracks yet',
  'عرض المستخدمين والاشتراكات': 'phase 5: subscriptions do not exist yet',
  'منح وصول يدوي / تمديد': 'phase 5: entitlements do not exist yet',
  'الاسترجاع المالي': 'phase 5: payments do not exist yet',
};

interface SpecRow {
  readonly label: string;
  readonly roles: readonly Role[];
}

function specTable(): readonly SpecRow[] {
  const lines = readFileSync(SPEC, 'utf8').split('\n');
  const header = lines.findIndex((line) => line.startsWith('| الصلاحية'));
  if (header < 0) throw new Error(`the permissions table is not in ${SPEC}`);
  // A markdown row splits into ['', label, ...roles, ''], so the label is the first cell after
  // the leading pipe and the roles follow it.
  const columns = (lines[header] ?? '')
    .split('|')
    .slice(1, -1)
    .map((cell) => cell.trim())
    .slice(1);
  const rows: SpecRow[] = [];
  for (const line of lines.slice(header + 2)) {
    if (!line.startsWith('|')) break;
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((cell) => cell.trim());
    if (cells.length !== columns.length + 1) break;
    rows.push({
      label: cells[0] ?? '',
      roles: columns.filter((_, index) => (cells[index + 1] ?? '').includes('✓')) as Role[],
    });
  }
  return rows;
}

type MatrixAction = Parameters<typeof rolesForAction>[0];

describe('the permissions table and the matrix agree', () => {
  const rows = specTable();

  it('reads every row of the table', () => {
    expect(rows.length).toBeGreaterThanOrEqual(12);
    for (const row of rows) {
      expect(ROWS[row.label] ?? PENDING[row.label], `row with no mapping: ${row.label}`).toBeDefined();
    }
  });

  it('matches the roles the table gives each action', () => {
    for (const row of rows) {
      const action = ROWS[row.label];
      if (!action) continue;
      // The real matrix, through the function the app uses: a hand-written copy here would
      // agree with itself and prove nothing.
      const inCode = rolesForAction(action as MatrixAction);
      expect([...row.roles].sort(), row.label).toEqual([...inCode].sort());
    }
  });

  it('uses only roles the app knows', () => {
    for (const row of rows) {
      for (const role of row.roles) expect(ROLES).toContain(role);
    }
  });
});

describe('the roles table has one writer', () => {
  function sourceFiles(dir = 'src'): SourceFile[] {
    const out: SourceFile[] = [];
    for (const entry of readdirSync(dir)) {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) out.push(...sourceFiles(path));
      else if (path.endsWith('.ts') || path.endsWith('.tsx'))
        out.push({ path, text: readFileSync(path, 'utf8') });
    }
    return out;
  }

  it('catches a second writer it did not know about', () => {
    const invented: SourceFile[] = [
      { path: 'src/app/somewhere/quick.ts', text: 'await db.insert(userRoles).values({ userId, role });' },
    ];
    expect(roleWritesOutsideTheWriter(invented)).toEqual(['src/app/somewhere/quick.ts']);
  });

  it('finds no second writer in the real tree', () => {
    expect(roleWritesOutsideTheWriter(sourceFiles())).toEqual([]);
  });

  it('the admin module itself writes nothing', () => {
    // The guard's own file is on its allow list, because its source holds the pattern it searches
    // for. That allowance is only honest if this module writes nothing, so it is asserted here
    // rather than assumed: the write path is the users service.
    const text = readFileSync('src/modules/admin/roles.ts', 'utf8');
    expect(text).not.toMatch(/insert\(userRoles\)/);
    expect(text).not.toMatch(/delete\(userRoles\)/);
    expect(text).not.toMatch(/\.values\(\s*\{[^}]*role:/);
  });
});

describe('the audit log has one writer', () => {
  function sourceFiles(dir = 'src'): SourceFile[] {
    const out: SourceFile[] = [];
    for (const entry of readdirSync(dir)) {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) out.push(...sourceFiles(path));
      else if (path.endsWith('.ts') || path.endsWith('.tsx'))
        out.push({ path, text: readFileSync(path, 'utf8') });
    }
    return out;
  }

  it('catches a second writer it did not know about', () => {
    const invented: SourceFile[] = [
      { path: 'src/app/x/quick.ts', text: "await db.insert(auditLog).values({ action: 'x' });" },
    ];
    expect(auditWritesOutsideTheWriter(invented)).toEqual(['src/app/x/quick.ts']);
  });

  it('finds no second writer in the real tree', () => {
    expect(auditWritesOutsideTheWriter(sourceFiles())).toEqual([]);
  });

  it('records from the writer of each fact, not from a page', () => {
    const publication = readFileSync('src/modules/content/publication.ts', 'utf8');
    expect(publication).toContain("action: 'lesson.publish'");
    expect(publication).toContain("action: 'lesson.unpublish'");
    const users = readFileSync('src/modules/users/service.ts', 'utf8');
    expect(users).toContain("action: 'role.grant'");
    expect(users).toContain("action: 'role.revoke'");
  });
});

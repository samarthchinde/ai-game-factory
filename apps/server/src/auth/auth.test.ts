import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import { loadConfig } from '../config.js';
import { openDatabase, type SqliteDb } from '../db/connection.js';
import { runMigrations } from '../db/migrate.js';
import { SqlitePipelineRepository } from '../repositories/sqlite-pipeline-repository.js';
import { SqliteProjectRepository } from '../repositories/sqlite-project-repository.js';

function extractCookie(setCookieHeader: string | string[] | undefined, name: string): string {
  const list = Array.isArray(setCookieHeader) ? setCookieHeader : setCookieHeader ? [setCookieHeader] : [];
  for (const raw of list) {
    const first = raw.split(';')[0] ?? '';
    if (first.startsWith(`${name}=`)) return first;
  }
  return '';
}

function getSetCookieLines(setCookieHeader: string | string[] | undefined): string[] {
  return Array.isArray(setCookieHeader) ? setCookieHeader : setCookieHeader ? [setCookieHeader] : [];
}

describe('multi-user authentication, RBAC & project isolation', () => {
  const openDbs: SqliteDb[] = [];
  const tempDirs: string[] = [];

  afterEach(() => {
    while (openDbs.length > 0) {
      const db = openDbs.pop();
      if (db && db.open) db.close();
    }
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir && fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  function createTestApp(extraEnv: Record<string, string> = {}) {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gf-auth-test-'));
    tempDirs.push(dataDir);
    const db = openDatabase(':memory:');
    openDbs.push(db);
    const config = loadConfig({
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      DATA_DIR: dataDir,
      ...extraEnv,
    });
    const app = buildApp(config, { db });
    return { app, db, dataDir, config };
  }

  async function setupAdmin(app: ReturnType<typeof buildApp>) {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/setup',
      payload: {
        username: 'admin',
        email: 'admin@studio.local',
        displayName: 'Studio Admin',
        password: 'AdminPassword123!',
      },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json() as { user: { id: string; role: string }; csrfToken: string; migratedProjects: number };
    const cookie = extractCookie(res.headers['set-cookie'], 'gf_session');
    return {
      user: body.user,
      csrfToken: body.csrfToken,
      cookie,
      headers: { cookie, 'x-csrf-token': body.csrfToken },
      migratedProjects: body.migratedProjects,
      setCookieLines: getSetCookieLines(res.headers['set-cookie']),
    };
  }

  async function loginAs(app: ReturnType<typeof buildApp>, identifier: string, password: string) {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { identifier, password },
    });
    if (res.statusCode !== 200) {
      return { res, headers: { cookie: '', 'x-csrf-token': '' }, csrfToken: '', cookie: '' };
    }
    const body = res.json() as { user: { id: string; username: string; role: string }; csrfToken: string };
    const cookie = extractCookie(res.headers['set-cookie'], 'gf_session');
    return {
      res,
      user: body.user,
      csrfToken: body.csrfToken,
      cookie,
      headers: { cookie, 'x-csrf-token': body.csrfToken },
    };
  }

  it('1-4: handles setup, login (username & email), invalid password, unknown user, brute-force lockout, and logout', async () => {
    const { app, db } = createTestApp();

    // Before setup, /api/auth/status reports needsSetup: true
    const preStatus = await app.inject({ method: 'GET', url: '/api/auth/status' });
    expect(preStatus.statusCode).toBe(200);
    expect(preStatus.json()).toMatchObject({ authenticated: false, needsSetup: true });

    // Protected route rejects unauthenticated access
    const unauth = await app.inject({ method: 'GET', url: '/api/projects' });
    expect(unauth.statusCode).toBe(401);

    const admin = await setupAdmin(app);
    const sessionLine = admin.setCookieLines.find((l) => l.startsWith('gf_session=')) ?? '';
    expect(sessionLine).toContain('HttpOnly');
    expect(sessionLine).toContain('SameSite=Lax');

    // Stored password hash is Argon2id (never plaintext)
    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(admin.user.id) as { password_hash: string };
    expect(row.password_hash.startsWith('$argon2id$') || row.password_hash.startsWith('$scrypt$')).toBe(true);
    expect(row.password_hash).not.toContain('AdminPassword123!');

    // Setup cannot be called again once an admin exists
    const secondSetup = await app.inject({
      method: 'POST',
      url: '/api/auth/setup',
      payload: { username: 'hacker', email: 'h@x.com', password: 'Password123!' },
    });
    expect(secondSetup.statusCode).toBe(403);

    // Unknown user
    const unknownRes = await loginAs(app, 'nobody@studio.local', 'AdminPassword123!');
    expect(unknownRes.res.statusCode).toBe(401);

    // Login by email
    const emailLogin = await loginAs(app, 'admin@studio.local', 'AdminPassword123!');
    expect(emailLogin.res.statusCode).toBe(200);

    // Login by username
    const userLogin = await loginAs(app, 'admin', 'AdminPassword123!');
    expect(userLogin.res.statusCode).toBe(200);

    // CSRF required on cookie-authenticated mutations
    const noCsrf = await app.inject({
      method: 'POST',
      url: '/api/projects',
      headers: { cookie: userLogin.cookie },
      payload: { prompt: 'Test game' },
    });
    expect(noCsrf.statusCode).toBe(403);

    // Logout clears cookie and invalidates session
    const logoutRes = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: userLogin.headers,
    });
    expect(logoutRes.statusCode).toBe(200);

    const afterLogout = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie: userLogin.cookie },
    });
    expect(afterLogout.statusCode).toBe(401);

    // Incorrect password & brute-force lockout after 5 failures
    for (let i = 0; i < 5; i++) {
      const bad = await loginAs(app, 'admin', 'WrongPassword!');
      expect(bad.res.statusCode).toBe(401);
    }
    const locked = await loginAs(app, 'admin', 'AdminPassword123!');
    expect(locked.res.statusCode).toBe(429);

    await app.close();
  });

  it('5: rejects expired sessions and cleans them up', async () => {
    const { app, db } = createTestApp();
    const admin = await setupAdmin(app);

    // Force session expiration in DB
    db.prepare('UPDATE sessions SET expires_at = ? WHERE user_id = ?').run(
      '2020-01-01T00:00:00.000Z',
      admin.user.id,
    );

    const meRes = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: admin.headers,
    });
    expect(meRes.statusCode).toBe(401);

    const remaining = db.prepare('SELECT COUNT(*) AS c FROM sessions WHERE user_id = ?').get(admin.user.id) as { c: number };
    expect(remaining.c).toBe(0);

    await app.close();
  });

  it('6-9: admin user CRUD, deactivation, password change/reset, and RBAC enforcement', async () => {
    const { app } = createTestApp();
    const admin = await setupAdmin(app);

    // Admin creates User A
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/admin/users',
      headers: admin.headers,
      payload: {
        username: 'alice',
        email: 'alice@studio.local',
        displayName: 'Alice Creator',
        password: 'AlicePassword123!',
        role: 'user',
      },
    });
    expect(createRes.statusCode).toBe(201);
    const alice = (createRes.json() as { user: { id: string; role: string } }).user;
    expect(alice.role).toBe('user');

    // Login as Alice
    const aliceLogin = await loginAs(app, 'alice', 'AlicePassword123!');
    expect(aliceLogin.res.statusCode).toBe(200);

    // 9: Regular user cannot access admin routes or mutate LLM settings
    const adminListByAlice = await app.inject({
      method: 'GET',
      url: '/api/admin/users',
      headers: aliceLogin.headers,
    });
    expect(adminListByAlice.statusCode).toBe(403);

    const adminCreateByAlice = await app.inject({
      method: 'POST',
      url: '/api/admin/users',
      headers: aliceLogin.headers,
      payload: {
        username: 'rogue',
        email: 'r@studio.local',
        displayName: 'Rogue',
        password: 'Password123!',
        role: 'admin',
      },
    });
    expect(adminCreateByAlice.statusCode).toBe(403);

    const llmMutateByAlice = await app.inject({
      method: 'PUT',
      url: '/api/settings/llm',
      headers: aliceLogin.headers,
      payload: { provider: 'mock', model: 'mock' },
    });
    expect(llmMutateByAlice.statusCode).toBe(403);

    // 8a: Alice changes her own password
    const chgRes = await app.inject({
      method: 'POST',
      url: '/api/auth/change-password',
      headers: aliceLogin.headers,
      payload: { currentPassword: 'AlicePassword123!', newPassword: 'AliceNewPassword123!' },
    });
    expect(chgRes.statusCode).toBe(200);

    const aliceReLogin = await loginAs(app, 'alice', 'AliceNewPassword123!');
    expect(aliceReLogin.res.statusCode).toBe(200);

    // 8b: Admin resets Alice's password -> invalidates Alice's active sessions
    const resetRes = await app.inject({
      method: 'POST',
      url: `/api/admin/users/${alice.id}/reset-password`,
      headers: admin.headers,
      payload: { newPassword: 'AdminResetPassword123!' },
    });
    expect(resetRes.statusCode).toBe(200);

    const aliceOldSession = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: aliceReLogin.headers,
    });
    expect(aliceOldSession.statusCode).toBe(401);

    const aliceAfterReset = await loginAs(app, 'alice', 'AdminResetPassword123!');
    expect(aliceAfterReset.res.statusCode).toBe(200);

    // 7: Admin updates and deactivates Alice -> invalidates active session and blocks login
    const deactivateRes = await app.inject({
      method: 'PATCH',
      url: `/api/admin/users/${alice.id}`,
      headers: admin.headers,
      payload: { displayName: 'Alice Updated', isActive: false },
    });
    expect(deactivateRes.statusCode).toBe(200);

    const aliceAfterDeactivate = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: aliceAfterReset.headers,
    });
    expect(aliceAfterDeactivate.statusCode).toBe(401);

    const disabledLogin = await loginAs(app, 'alice', 'AdminResetPassword123!');
    expect(disabledLogin.res.statusCode).toBe(403);

    // Admin safeguards: cannot deactivate self
    const selfDeactivate = await app.inject({
      method: 'PATCH',
      url: `/api/admin/users/${admin.user.id}`,
      headers: admin.headers,
      payload: { isActive: false },
    });
    expect(selfDeactivate.statusCode).toBe(400);

    await app.close();
  });

  it('10, 11 & 13: isolates projects, versions, assets, exports & jobs between User A and User B, while generation works', async () => {
    const { app } = createTestApp();
    const admin = await setupAdmin(app);

    // Create User A and User B
    await app.inject({
      method: 'POST',
      url: '/api/admin/users',
      headers: admin.headers,
      payload: {
        username: 'usera',
        email: 'a@studio.local',
        displayName: 'User A',
        password: 'PasswordA123!',
        role: 'user',
      },
    });
    await app.inject({
      method: 'POST',
      url: '/api/admin/users',
      headers: admin.headers,
      payload: {
        username: 'userb',
        email: 'b@studio.local',
        displayName: 'User B',
        password: 'PasswordB123!',
        role: 'user',
      },
    });

    const userA = await loginAs(app, 'usera', 'PasswordA123!');
    const userB = await loginAs(app, 'userb', 'PasswordB123!');

    // User A generates a game (tests #13)
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/projects',
      headers: userA.headers,
      payload: { prompt: 'A two-minute quiz about Indian cities' },
    });
    expect(createRes.statusCode).toBe(201);
    const { project: projA, jobId: jobA } = createRes.json() as {
      project: { id: string; ownerId: string; createdBy: string };
      jobId: string;
    };
    expect(projA.createdBy).toBe('usera');

    // Wait for pipeline job to complete
    for (let i = 0; i < 40; i++) {
      const j = await app.inject({ method: 'GET', url: `/api/jobs/${jobA}`, headers: userA.headers });
      if ((j.json() as { job: { status: string } }).job.status === 'completed') break;
      await new Promise((r) => setTimeout(r, 50));
    }

    // Approve & export User A's project
    await app.inject({
      method: 'POST',
      url: `/api/projects/${projA.id}/versions/1/review`,
      headers: userA.headers,
      payload: { decision: 'approve', reviewer: 'usera' },
    });
    const expRes = await app.inject({
      method: 'POST',
      url: `/api/projects/${projA.id}/versions/1/exports`,
      headers: userA.headers,
      payload: { targets: ['portal'], rightsReviewed: true },
    });
    expect(expRes.statusCode).toBe(201);
    const exportId = (expRes.json() as { exports: Array<{ id: string }> }).exports[0]!.id;

    // User B lists projects -> sees 0 projects
    const listB = await app.inject({ method: 'GET', url: '/api/projects', headers: userB.headers });
    expect(listB.statusCode).toBe(200);
    expect((listB.json() as { items: unknown[] }).items).toHaveLength(0);

    // User B tries to access User A's project, version, assets, stats, readiness, revise, job, SSE, export download -> all 403
    const forbiddenChecks = [
      await app.inject({ method: 'GET', url: `/api/projects/${projA.id}`, headers: userB.headers }),
      await app.inject({ method: 'GET', url: `/api/projects/${projA.id}/versions/1`, headers: userB.headers }),
      await app.inject({ method: 'GET', url: `/api/projects/${projA.id}/assets`, headers: userB.headers }),
      await app.inject({ method: 'GET', url: `/api/projects/${projA.id}/stats`, headers: userB.headers }),
      await app.inject({ method: 'GET', url: `/api/projects/${projA.id}/readiness`, headers: userB.headers }),
      await app.inject({ method: 'GET', url: `/api/projects/${projA.id}/versions/1/exports`, headers: userB.headers }),
      await app.inject({ method: 'GET', url: `/api/exports/${exportId}/download`, headers: userB.headers }),
      await app.inject({ method: 'GET', url: `/api/jobs/${jobA}`, headers: userB.headers }),
      await app.inject({ method: 'GET', url: `/api/jobs/${jobA}/events`, headers: userB.headers }),
      await app.inject({
        method: 'POST',
        url: `/api/projects/${projA.id}/revise`,
        headers: userB.headers,
        payload: { instruction: 'Hijack' },
      }),
    ];
    for (const res of forbiddenChecks) {
      expect(res.statusCode).toBe(403);
    }

    await app.close();
  }, 15_000);

  it('12: safely migrates pre-existing local admin projects, jobs, and assets on initial setup', async () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gf-auth-migrate-'));
    tempDirs.push(dataDir);
    const db = openDatabase(':memory:');
    openDbs.push(db);
    runMigrations(db);

    // Simulate pre-existing single-admin project before users existed
    const projRepo = new SqliteProjectRepository(db);
    const pipeRepo = new SqlitePipelineRepository(db);
    const legacyProj = projRepo.create({
      name: 'Legacy Jungle Game',
      prompt: 'Legacy prompt',
      createdBy: 'local',
    });
    const legacyJob = pipeRepo.createJob(legacyProj.id, 'generate');
    expect(legacyProj.ownerId).toBeNull();

    const config = loadConfig({ NODE_ENV: 'test', LOG_LEVEL: 'silent', DATA_DIR: dataDir });
    const app = buildApp(config, { db });

    const statusBefore = await app.inject({ method: 'GET', url: '/api/auth/status' });
    expect(statusBefore.json()).toMatchObject({ needsSetup: true, hasExistingProjects: true });

    const admin = await setupAdmin(app);
    expect(admin.migratedProjects).toBe(1);

    // Admin can see the migrated project via API
    const listRes = await app.inject({ method: 'GET', url: '/api/projects', headers: admin.headers });
    expect(listRes.statusCode).toBe(200);
    const items = (listRes.json() as { items: Array<{ id: string; ownerId: string }> }).items;
    expect(items).toHaveLength(1);
    expect(items[0]!.id).toBe(legacyProj.id);
    expect(items[0]!.ownerId).toBe(admin.user.id);

    const jobRow = db.prepare('SELECT owner_id FROM jobs WHERE id = ?').get(legacyJob.id) as { owner_id: string };
    expect(jobRow.owner_id).toBe(admin.user.id);

    await app.close();
  });

  it('14: supports self-registration, rejects role escalation/duplicates, tracks login activity & counts, and protects primary admin', async () => {
    const { app } = createTestApp();
    const admin = await setupAdmin(app);

    // Reject self-registration attempting to set role: admin
    const escalRes = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        displayName: 'Mallory',
        username: 'mallory',
        email: 'mallory@studio.local',
        password: 'MalloryPassword123!',
        role: 'admin',
      },
    });
    expect(escalRes.statusCode).toBe(400);

    // Valid self-registration assigns 'user' role
    const regRes = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        displayName: 'Bob Designer',
        username: 'bob',
        email: 'bob@studio.local',
        password: 'BobPassword123!',
      },
    });
    expect(regRes.statusCode).toBe(201);
    const bob = (regRes.json() as { user: { id: string; role: string } }).user;
    expect(bob.role).toBe('user');

    // Duplicate username & email rejected
    const dupUser = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        displayName: 'Bob Two',
        username: 'bob',
        email: 'bob2@studio.local',
        password: 'BobPassword123!',
      },
    });
    expect(dupUser.statusCode).toBe(409);

    const dupEmail = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        displayName: 'Bob Three',
        username: 'bob3',
        email: 'bob@studio.local',
        password: 'BobPassword123!',
      },
    });
    expect(dupEmail.statusCode).toBe(409);

    // Failed login + 2 successful logins for Bob
    const badBob = await loginAs(app, 'bob', 'WrongBob123!');
    expect(badBob.res.statusCode).toBe(401);

    const okBob1 = await loginAs(app, 'bob', 'BobPassword123!');
    expect(okBob1.res.statusCode).toBe(200);
    const okBob2 = await loginAs(app, 'bob@studio.local', 'BobPassword123!');
    expect(okBob2.res.statusCode).toBe(200);

    // Admin sees Bob in filtered user list with loginCount === 2 and lastLoginAt populated
    const filteredUsers = await app.inject({
      method: 'GET',
      url: '/api/admin/users?role=user&status=active',
      headers: admin.headers,
    });
    expect(filteredUsers.statusCode).toBe(200);
    const listed = (filteredUsers.json() as { users: Array<{ id: string; loginCount: number; lastLoginAt: string | null }> }).users;
    const listedBob = listed.find((u) => u.id === bob.id);
    expect(listedBob).toBeDefined();
    expect(listedBob!.loginCount).toBe(2);
    expect(listedBob!.lastLoginAt).toBeTruthy();

    // Admin views Bob's login activity (2 success + 1 failed)
    const actRes = await app.inject({
      method: 'GET',
      url: `/api/admin/users/${bob.id}/activity`,
      headers: admin.headers,
    });
    expect(actRes.statusCode).toBe(200);
    const actBody = actRes.json() as {
      activity: Array<{ eventType: string; failureReason: string | null }>;
    };
    expect(actBody.activity.filter((a) => a.eventType === 'login_success')).toHaveLength(2);
    expect(actBody.activity.filter((a) => a.eventType === 'login_failed')).toHaveLength(1);
    expect(actBody.activity.find((a) => a.eventType === 'login_failed')?.failureReason).toBe('invalid_password');

    // Regular user cannot view activity endpoint
    const bobActRes = await app.inject({
      method: 'GET',
      url: `/api/admin/users/${bob.id}/activity`,
      headers: okBob2.headers,
    });
    expect(bobActRes.statusCode).toBe(403);

    // Even when a second admin exists, primary admin cannot be deleted
    const secondAdminRes = await app.inject({
      method: 'POST',
      url: '/api/admin/users',
      headers: admin.headers,
      payload: {
        username: 'admin2',
        email: 'admin2@studio.local',
        displayName: 'Second Admin',
        password: 'Admin2Password123!',
        role: 'admin',
      },
    });
    expect(secondAdminRes.statusCode).toBe(201);
    const admin2Login = await loginAs(app, 'admin2', 'Admin2Password123!');
    const deletePrimary = await app.inject({
      method: 'DELETE',
      url: `/api/admin/users/${admin.user.id}`,
      headers: admin2Login.headers,
    });
    expect(deletePrimary.statusCode).toBe(400);
    expect((deletePrimary.json() as { error: { code: string } }).error.code).toBe('PRIMARY_ADMIN_PROTECTED');

    await app.close();
  });
});


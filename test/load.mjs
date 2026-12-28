// Meet hoeveel databaserijen elke pagina en verzamelronde leest bij een groot archief.
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
const B = 'http://localhost:8798'; rmSync('/tmp/loadstate', { recursive: true, force: true });
const w = spawn('npx', ['wrangler', 'dev', '-c', 'wrangler.test.jsonc', '--port', '8798', '--test-scheduled', '--persist-to', '/tmp/loadstate'], { stdio: 'ignore', detached: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), t = async (c, a = '') => (await fetch(`${B}/__test/${c}?a=${encodeURIComponent(a)}`)).json();
const login = async () => (await fetch(B + '/api/login', { method: 'POST', headers: { 'X-VMI': '1' }, body: '{"password":"lokaal-testwachtwoord"}' })).headers.get('set-cookie').split(';')[0];
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(B + '/')).ok) break; } catch {} await wait(500); }
  await t('fill', process.argv[2] || '20000');
  for (const p of ['status', 'status', 'reports', 'days?from=2026-12-21&to=2026-12-27', 'report', 'stories', 'stories?sort=waarde', 'stories?q=vulling', 'stories?model=golf', 'reports', 'models', 'models', 'model?id=golf', 'analytics']) { const r = await t('read', p); console.log(String(r.read).padStart(8), r.status, p); }
  const c = await login(), sys = async (p) => (await fetch(B + '/api/admin/' + p, { headers: { Cookie: c } })).json();
  await fetch(B + '/api/admin/refresh', { method: 'POST', headers: { Cookie: c, 'X-VMI': '1' }, body: '{}' });
  for (let i = 0; i < 200; i++) { await wait(1000); if ((await sys('system')).jobs[0]?.status === 'klaar') break; }
  await wait(8000); const u1 = (await sys('usage')).today;
  await fetch(B + '/api/admin/refresh', { method: 'POST', headers: { Cookie: c, 'X-VMI': '1' }, body: '{}' });
  for (let i = 0; i < 200; i++) { await wait(1000); if ((await sys('system')).jobs[0]?.status === 'klaar') break; }
  await wait(8000); const u2 = (await sys('usage')).today;
  console.log('eerste ronde gelezen', u1.rows_read, '; herhaalronde', u2.rows_read - u1.rows_read);
} finally { try { process.kill(-w.pid); } catch {} }

const test = require('node:test');
const assert = require('node:assert');
const L = require('../logic.js');

test('requiresApproval: outward actions need approval', () => {
  assert.strictEqual(L.requiresApproval('send_mail'), true);
  assert.strictEqual(L.requiresApproval('delete_event'), true);
  assert.strictEqual(L.requiresApproval('submit_booking'), true);
  assert.strictEqual(L.requiresApproval('remember_fact'), true);
});

test('requiresApproval: reads and drafts do not', () => {
  assert.strictEqual(L.requiresApproval('list_events'), false);
  assert.strictEqual(L.requiresApproval('create_draft'), false);
});

test('requiresApproval: unknown types are gated', () => {
  assert.strictEqual(L.requiresApproval('unknown_x'), true);
});

test('isActiveTime: Shabbat is quiet', () => {
  assert.strictEqual(L.isActiveTime(new Date('2026-12-05T10:00:00+02:00')), false);
});

test('isActiveTime: Friday until 12:00', () => {
  assert.strictEqual(L.isActiveTime(new Date('2026-12-04T11:59:00+02:00')), true);
  assert.strictEqual(L.isActiveTime(new Date('2026-12-04T12:01:00+02:00')), false);
});

test('isActiveTime: Sunday morning is active', () => {
  assert.strictEqual(L.isActiveTime(new Date('2026-12-06T08:00:00+02:00')), true);
});

test('classifyWriteError', () => {
  assert.strictEqual(L.classifyWriteError('server_unavailable'), 'unknown');
  assert.strictEqual(L.classifyWriteError('upstream_error'), 'unknown');
  assert.strictEqual(L.classifyWriteError('tool_error'), 'failed');
  assert.strictEqual(L.classifyWriteError('needs_reauth'), 'failed');
});

test('safeUrl only allows https', () => {
  assert.strictEqual(L.safeUrl('javascript:alert(1)'), null);
  assert.strictEqual(L.safeUrl('http://x.com'), null);
  assert.strictEqual(L.safeUrl('https://mail.google.com/x'), 'https://mail.google.com/x');
  assert.strictEqual(L.safeUrl(undefined), null);
});

test('makeApproval is pending', () => {
  const a = L.makeApproval('send_mail', { to: ['a@b.com'] }, 'שליחה', 'עבודה');
  assert.strictEqual(a.status, 'pending');
  assert.strictEqual(a.type, 'send_mail');
  assert.strictEqual(typeof a.createdAt, 'number');
});

test('ACTIONS map tool targets', () => {
  assert.deepStrictEqual(L.ACTIONS.send_mail.tool, ['Gmail', 'send_message']);
  assert.deepStrictEqual(L.ACTIONS.create_event.tool, ['Google Calendar', 'create_event']);
});

test('classifyWriteError: unrecognised errors are unknown (may have run)', () => {
  assert.strictEqual(L.classifyWriteError(undefined), 'unknown');
  assert.strictEqual(L.classifyWriteError('timeout'), 'unknown');
  assert.strictEqual(L.classifyWriteError('approval_required'), 'failed');
});

test('canExecute: only pending and not already running', () => {
  const running = new Set(['a1']);
  assert.strictEqual(L.canExecute({ id: 'a1', status: 'pending' }, running), false);
  assert.strictEqual(L.canExecute({ id: 'a2', status: 'running' }, running), false);
  assert.strictEqual(L.canExecute({ id: 'a2', status: 'pending' }, running), true);
});

test('isPlainParams', () => {
  assert.strictEqual(L.isPlainParams({ a: 1 }), true);
  assert.strictEqual(L.isPlainParams(null), false);
  assert.strictEqual(L.isPlainParams([1]), false);
});

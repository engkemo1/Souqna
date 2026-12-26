import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readLoginName, safeNext, hasArabic } from '../src/lib/ownerLogin.js';

test('the sign-in name is understood however the shop types it', () => {
  const ok = { 'lulu': 'lulu@twist.com', ' Lulu@Twist.com ': 'lulu@twist.com', 'Me@Gmail.com': 'me@gmail.com', 'me@gmail.com@twist.com': 'me@gmail.com', '01012345678': '01012345678@twist.com', '٠١٠١٢٣٤٥٦٧٨': '01012345678@twist.com', '+20 101 234 5678': '01012345678@twist.com', '01012345678@twist.com': '01012345678@twist.com', '\u200elulu@twist.com': 'lulu@twist.com' };
  for (const [typed, email] of Object.entries(ok)) assert.equal(readLoginName(typed).email, email, typed);
  assert.equal(readLoginName('').problem, 'empty');
  assert.equal(readLoginName('0101234').problem === undefined, true); // short digits can be a shop name
  assert.equal(readLoginName('010123456').problem, 'phone');
  assert.equal(readLoginName('محل لولو').problem, 'format');
  assert.equal(readLoginName('lulu shop').problem, 'format');
});

test('after signing in only a page of the shop panel is opened', () => {
  assert.equal(safeNext('/dashboard/orders?late=1'), '/dashboard/orders?late=1');
  assert.equal(safeNext('/pos'), '/pos');
  for (const bad of ['//evil.com', 'https://evil.com', '/login', '/dashboardx', '', null, '/\\evil.com']) assert.equal(safeNext(bad), '/dashboard');
});

test('an Arabic keyboard is noticed', () => { assert.ok(hasArabic('ش123')); assert.ok(!hasArabic('abc123')); });

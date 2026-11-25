import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  buildTimelineTicks,
  dateToPx,
  daysUntilExpiry,
  diffDays,
  formatAED,
  inclusiveDurationDays,
  isDuplicateEmployeeCode,
  pxToDayOffset,
} from './format';

test('formatAED renders two decimal places and negative values accurately', () => {
  assert.equal(formatAED(12500), 'AED 12,500.00');
  assert.equal(formatAED('432.5'), 'AED 432.50');
  assert.equal(formatAED(-150.25), '-AED 150.25');
  assert.equal(formatAED(0), 'AED 0.00');
  assert.equal(formatAED(null), 'AED 0.00');
});

test('calendar date arithmetic handles offsets and inclusive duration across month boundaries', () => {
  assert.equal(addDays('2026-01-30', 3), '2026-02-02');
  assert.equal(addDays('2026-03-02', -2), '2026-02-28');
  assert.equal(diffDays('2026-04-01', '2026-04-10'), 9);
  assert.equal(inclusiveDurationDays('2026-04-01', '2026-04-01'), 1);
  assert.equal(inclusiveDurationDays('2026-04-01', '2026-04-10'), 10);
  assert.equal(daysUntilExpiry('2026-12-10', '2026-11-25'), 15);
});

test('employee code uniqueness check is case-insensitive and ignores edited record', () => {
  const existing = [
    { id: 'e1', code: 'EMP-001' },
    { id: 'e2', code: 'emp-002' },
  ];
  assert.equal(isDuplicateEmployeeCode('emp-001', existing), true);
  assert.equal(isDuplicateEmployeeCode('EMP-001', existing, 'e1'), false);
  assert.equal(isDuplicateEmployeeCode('EMP-003', existing), false);
});

test('Gantt timeline projection converts dates to pixels and back accurately', () => {
  assert.equal(dateToPx('2026-05-11', '2026-05-01', 'day'), 340);
  assert.equal(pxToDayOffset(102, 'day'), 3);
  assert.equal(pxToDayOffset(-48, 'week'), -3);
  const ticks = buildTimelineTicks('2026-05-01', 14, 'week');
  assert.equal(ticks.length, 2);
  assert.equal(ticks[0].x, 0);
  assert.equal(ticks[1].x, 7 * 16);
});

import assert from 'node:assert/strict';
import { isWithinSetupRange, filterVisibleOccurrences } from '../src/controllers/occurrence.controller.js';
import { ATTENDANCE_STATUS } from '../src/utils/constants.js';

let n = 0;
const test = (name, fn) => {
  fn();
  n += 1;
  console.log('ok', n, name);
};

const d = (text) => new Date(`${text}T00:00:00.000Z`);
const setup = { startDate: d('2026-08-01'), endDate: d('2026-12-15') };

test('isWithinSetupRange respects inclusive start and end dates', () => {
  assert.equal(isWithinSetupRange(d('2026-07-31'), setup), false);
  assert.equal(isWithinSetupRange(d('2026-08-01'), setup), true);
  assert.equal(isWithinSetupRange(d('2026-10-10'), setup), true);
  assert.equal(isWithinSetupRange(d('2026-12-15'), setup), true);
  assert.equal(isWithinSetupRange(d('2026-12-16'), setup), false);
});

test('filterVisibleOccurrences hides out-of-range and not_counted classes by default', () => {
  const occs = [
    { _id: '1', date: d('2026-07-30') }, // before startDate
    { _id: '2', date: d('2026-12-15') }, // on endDate, pending
    { _id: '3', date: d('2026-12-14') }, // inside range, marked not_counted
    { _id: '4', date: d('2026-12-16') }, // after endDate (even without status row)
    { _id: '5', date: d('2026-12-17') }, // after endDate with not_counted row
  ];
  const rows = new Map([
    ['3', { status: ATTENDANCE_STATUS.NOT_COUNTED }],
    ['5', { status: ATTENDANCE_STATUS.NOT_COUNTED }],
  ]);

  const visible = filterVisibleOccurrences(occs, rows, setup);
  assert.deepEqual(
    visible.map((o) => o._id),
    ['2']
  );

  const rawNotCounted = filterVisibleOccurrences(occs, rows, setup, { includeNotCounted: true });
  assert.equal(rawNotCounted.length, 5);
});

console.log(`\nall ${n} passed`);

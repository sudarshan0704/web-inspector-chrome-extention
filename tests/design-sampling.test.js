import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectSample } from '../src/utils/design/sampling.js';

const range = (n, start = 0) => Array.from({ length: n }, (_, i) => start + i);

test('small pages are inspected completely', () => {
  const { picked, sampled } = selectSample(range(3), range(5, 100), 20);
  assert.equal(sampled, false);
  assert.equal(picked.length, 8);
});

test('large pages keep every priority element and thin out the rest evenly', () => {
  const priority = range(10);
  const others = range(1000, 100);
  const { picked, sampled } = selectSample(priority, others, 110);
  assert.equal(sampled, true);
  assert.equal(picked.length, 110);
  assert.deepEqual(picked.slice(0, 10), priority);
  const rest = picked.slice(10);
  assert.equal(rest[0], 100);
  assert.ok(rest[99] > 900, 'sample should reach the end of the document, not just the top');
  assert.equal(new Set(picked).size, picked.length, 'no element picked twice');
});

test('when priority elements alone exceed the budget they are thinned too', () => {
  const { picked, sampled } = selectSample(range(500), range(500, 1000), 100);
  assert.equal(sampled, true);
  assert.equal(picked.length, 100);
  assert.ok(picked.every((n) => n < 500));
});

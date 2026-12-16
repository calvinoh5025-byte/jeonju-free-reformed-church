import assert from 'node:assert/strict';
import test from 'node:test';
import { GET } from '../app/api/clarion-pdf/route.ts';

test('the former Clarion PDF endpoint points to the publisher without fetching a copy', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => {
    throw new Error('Unexpected outbound request');
  });
  const response = await GET();
  assert.equal(response.status, 410);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.match(response.headers.get('Content-Type'), /^text\/plain/);
  assert.equal(response.headers.get('Link'), '<https://www.clarionmagazine.ca/archive>; rel="alternate"');
  assert.equal(fetch.mock.callCount(), 0);
});

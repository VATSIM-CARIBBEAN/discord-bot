const test = require('node:test');
const assert = require('node:assert');
const { fetchJson, UpstreamError } = require('../guilds/zsu/functions/fetchJson');

const HTML = '\n<!doctype html>\n<html lang="en"><title>Server Error (500)</title></html>';
const URL_WITH_KEY = 'https://example.test/user/1?api_key=secret';

function requestReturning(...answers) {
  const request = async () => {
    request.calls++;
    const answer = answers[Math.min(request.calls, answers.length) - 1];
    if (answer instanceof Error) throw answer;
    return new Response(answer.body, { status: answer.status });
  };
  request.calls = 0;
  return request;
}

const run = request => fetchJson(URL_WITH_KEY, 'Test lookup', { request, retryDelays: [0, 0] });

test('retries when a web page comes back instead of JSON', async () => {
  const request = requestReturning({ status: 500, body: HTML }, { status: 200, body: '{"rating":3}' });
  assert.deepStrictEqual(await run(request), { rating: 3 });
  assert.strictEqual(request.calls, 2);
});

test('names the lookup and status, never the URL, when every try fails', async () => {
  const request = requestReturning({ status: 502, body: HTML });
  await assert.rejects(run(request), error => {
    assert.ok(error instanceof UpstreamError);
    assert.strictEqual(error.message, 'Test lookup did not return JSON (HTTP 502) after 3 tries');
    return true;
  });
  assert.strictEqual(request.calls, 3);
});

test('returns a JSON 404 without retrying', async () => {
  const request = requestReturning({ status: 404, body: '{"detail":"Not Found."}' });
  assert.deepStrictEqual(await run(request), { detail: 'Not Found.' });
  assert.strictEqual(request.calls, 1);
});

test('treats a JSON rate limit as a failure, not as missing data', async () => {
  const request = requestReturning({ status: 429, body: '{"error":"Try again in 60 seconds."}' });
  await assert.rejects(run(request), /Test lookup failed \(HTTP 429\) after 3 tries/);
});

test('retries after a network error', async () => {
  const request = requestReturning(new TypeError('fetch failed'), { status: 200, body: '{"ok":true}' });
  assert.deepStrictEqual(await run(request), { ok: true });
});

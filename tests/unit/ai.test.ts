// 생성: 2026-12-10 20:03 (KST)
// Task 11: AI 응답 검사(parseDrafts)와 오픈라우터 호출(requestDrafts). 네트워크는 쓰지 않고 fetch를 바꿔 끼운다
import { afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { AI_TIMEOUT_MS, parseDrafts, requestDrafts } from '../../lib/ai.ts';

const ok = { body: 'Q', choices: ['a', 'b', 'c', 'd'], correct: 2, criterion: '', evidence: 'e' };

describe('parseDrafts', () => {
  test('형식이 맞는 JSON 배열', () => {
    const drafts = parseDrafts(JSON.stringify([ok]));
    assert.equal(drafts.length, 1);
    assert.deepEqual(drafts[0], ok);
  });

  test('코드 블록 울타리(```json)를 벗긴다', () => {
    assert.equal(parseDrafts('```json\n' + JSON.stringify([ok]) + '\n```').length, 1);
    assert.equal(parseDrafts('```\n' + JSON.stringify([ok]) + '\n```').length, 1);
  });

  test('형식이 맞는 문항만 남긴다(선택지 3개, 정답 5는 버림)', () => {
    assert.equal(parseDrafts(JSON.stringify([ok, { ...ok, choices: ['a', 'b', 'c'] }, { ...ok, correct: 5 }])).length, 1);
  });

  test('JSON이 아닌 글은 빈 배열', () => {
    assert.deepEqual(parseDrafts('죄송합니다'), []);
    assert.deepEqual(parseDrafts(''), []);
    assert.deepEqual(parseDrafts('[1, 2'), []);
  });

  test('앞뒤에 설명 글이 붙어도 JSON 배열을 찾는다', () => {
    assert.equal(parseDrafts('문항입니다.\n' + JSON.stringify([ok, ok]) + '\n확인해 주세요.').length, 2);
  });

  test('{ "questions": [...] }처럼 감싼 형태도 읽는다', () => {
    assert.equal(parseDrafts(JSON.stringify({ questions: [ok] })).length, 1);
  });

  test('빈 본문, 빈 선택지, 문자열이 아닌 값, 정수가 아닌 정답은 버린다', () => {
    const bad = [
      { ...ok, body: '  ' },
      { ...ok, choices: ['a', '', 'c', 'd'] },
      { ...ok, choices: ['a', 'b', 'c', 4] },
      { ...ok, correct: 1.5 },
      { ...ok, correct: '2' },
      { ...ok, evidence: 3 },
      null,
      'Q',
    ];
    assert.deepEqual(parseDrafts(JSON.stringify(bad)), []);
  });

  test('판단 기준이 없으면 빈 글, 앞뒤 공백은 지운다', () => {
    const { criterion: _c, ...noCriterion } = ok;
    const [d] = parseDrafts(JSON.stringify([{ ...noCriterion, body: ' Q ', evidence: ' e ' }]));
    assert.equal(d.criterion, '');
    assert.equal(d.body, 'Q');
    assert.equal(d.evidence, 'e');
  });

  test('한 번에 최대 10개만', () => {
    assert.equal(parseDrafts(JSON.stringify(Array.from({ length: 15 }, () => ok))).length, 10);
  });
});

describe('requestDrafts', () => {
  const realFetch = globalThis.fetch;
  const env = { key: process.env.OPENROUTER_API_KEY, model: process.env.OPENROUTER_MODEL };
  afterEach(() => {
    globalThis.fetch = realFetch;
    process.env.OPENROUTER_API_KEY = env.key;
    process.env.OPENROUTER_MODEL = env.model;
    if (env.key === undefined) delete process.env.OPENROUTER_API_KEY;
    if (env.model === undefined) delete process.env.OPENROUTER_MODEL;
  });

  function fakeFetch(status: number, body: unknown) {
    const calls: { url: string; init: RequestInit }[] = [];
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
    }) as typeof fetch;
    return calls;
  }

  test('서버 키와 모델, max_tokens 4096으로 chat/completions를 부르고 본문 글을 돌려준다', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key';
    delete process.env.OPENROUTER_MODEL;
    const calls = fakeFetch(200, { choices: [{ message: { content: '[]' } }] });
    const signal = new AbortController().signal;
    assert.equal(await requestDrafts('자료 글', signal), '[]');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(new Headers(calls[0].init.headers).get('authorization'), 'Bearer test-key');
    assert.equal(calls[0].init.signal, signal);
    const body = JSON.parse(String(calls[0].init.body));
    assert.equal(body.model, 'nvidia/nemotron-3.5-super-vl:free');
    assert.equal(body.max_tokens, 4096);
    assert.ok(JSON.stringify(body.messages).includes('자료 글'));
  });

  test('OPENROUTER_MODEL이 있으면 그 모델', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key';
    process.env.OPENROUTER_MODEL = 'some/model';
    const calls = fakeFetch(200, { choices: [{ message: { content: 'x' } }] });
    await requestDrafts('자료', new AbortController().signal);
    assert.equal(JSON.parse(String(calls[0].init.body)).model, 'some/model');
  });

  test('키가 없으면 부르지 않고 예외', async () => {
    delete process.env.OPENROUTER_API_KEY;
    const calls = fakeFetch(200, {});
    await assert.rejects(requestDrafts('자료', new AbortController().signal));
    assert.equal(calls.length, 0);
  });

  test('HTTP 오류(틀린 키 401 등)는 예외', async () => {
    process.env.OPENROUTER_API_KEY = 'wrong';
    fakeFetch(401, { error: { message: 'No auth credentials found' } });
    await assert.rejects(requestDrafts('자료', new AbortController().signal));
  });

  test('제한 시간은 90초(무료 추론 모델의 응답이 20~46초로 들쭉날쭉함)', () => {
    assert.equal(AI_TIMEOUT_MS, 90_000);
  });

  test('머리말은 왔는데 본문을 읽는 도중 시간 제한에 걸리면 「시간 초과」(JSON 오류로 가리지 않음)', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key';
    globalThis.fetch = (async () => {
      const body = new ReadableStream({
        start(c) {
          c.enqueue(new TextEncoder().encode('\n\n'));
          c.error(new DOMException('The operation was aborted due to timeout', 'TimeoutError'));
        },
      });
      return new Response(body, { status: 200 });
    }) as typeof fetch;
    await assert.rejects(requestDrafts('자료', new AbortController().signal), /시간 초과/);
  });

  test('요청 자체가 시간 제한에 걸려도 「시간 초과」', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key';
    globalThis.fetch = (async () => {
      throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
    }) as typeof fetch;
    await assert.rejects(requestDrafts('자료', new AbortController().signal), /시간 초과/);
  });

  test('본문 글이 비었거나 응답 형식이 다르면 예외', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key';
    fakeFetch(200, { choices: [{ message: { content: null } }] });
    await assert.rejects(requestDrafts('자료', new AbortController().signal));
    fakeFetch(200, '<html>');
    await assert.rejects(requestDrafts('자료', new AbortController().signal));
  });
});

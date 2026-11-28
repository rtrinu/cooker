import assert from 'node:assert/strict'
import { test } from 'node:test'
import { settleSearch } from '../src/lib/searchFeedback.ts'

const waiting = { phase: 'waiting', target: 'ingredients=eggs' } as const

test('leaves idle and success alone', () => {
  for (const progress of [{ phase: 'idle' }, { phase: 'success' }] as const) {
    assert.deepEqual(
      settleSearch(progress, {
        key: 'ingredients=eggs',
        isFetching: false,
        isError: false,
      }),
      { progress, scroll: false },
    )
  }
})

test('waits while the URL has not caught up', () => {
  assert.deepEqual(
    settleSearch(waiting, {
      key: 'ingredients=eggs&mode=most',
      isFetching: false,
      isError: false,
    }),
    { progress: waiting, scroll: false },
  )
})

test('waits while the matching query is fetching', () => {
  assert.deepEqual(
    settleSearch(waiting, {
      key: 'ingredients=eggs',
      isFetching: true,
      isError: false,
    }),
    { progress: waiting, scroll: false },
  )
})

test('settles to success and scrolls when the query is done', () => {
  assert.deepEqual(
    settleSearch(waiting, {
      key: 'ingredients=eggs',
      isFetching: false,
      isError: false,
    }),
    { progress: { phase: 'success' }, scroll: true },
  )
})

test('settles to idle and scrolls on error', () => {
  assert.deepEqual(
    settleSearch(waiting, {
      key: 'ingredients=eggs',
      isFetching: false,
      isError: true,
    }),
    { progress: { phase: 'idle' }, scroll: true },
  )
})

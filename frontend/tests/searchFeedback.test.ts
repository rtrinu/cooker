import assert from 'node:assert/strict'
import { test } from 'node:test'
import { settleSearch } from '../src/lib/searchFeedback.ts'

const waiting = {
  phase: 'waiting',
  target: 'ingredients=eggs',
  reached: false,
} as const
const reached = { ...waiting, reached: true } as const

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

test('notes the URL reaching the target while its query is fetching', () => {
  assert.deepEqual(
    settleSearch(waiting, {
      key: 'ingredients=eggs',
      isFetching: true,
      isError: false,
    }),
    { progress: reached, scroll: false },
  )
})

test('keeps waiting, unchanged, while the reached query is still fetching', () => {
  const result = settleSearch(reached, {
    key: 'ingredients=eggs',
    isFetching: true,
    isError: false,
  })
  assert.equal(result.progress, reached)
  assert.equal(result.scroll, false)
})

test('abandons the search when the URL moves on after reaching the target', () => {
  assert.deepEqual(
    settleSearch(reached, {
      key: 'ingredients=eggs&mode=most',
      isFetching: true,
      isError: false,
    }),
    { progress: { phase: 'idle' }, scroll: false },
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

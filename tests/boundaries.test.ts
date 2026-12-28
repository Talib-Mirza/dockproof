import assert from 'node:assert/strict'
import test from 'node:test'
import { rateDetention } from '../src/model'

// A minute-by-minute meter, independent of the production ceiling formula.
// At the first minute of each new block, add one charge up to the contract cap.
test('contract formula agrees with a running meter over 173,040 term and duration combinations', () => {
  let checked = 0
  for (const freeMinutes of [0, 30, 90, 120]) {
    for (const incrementMinutes of [1, 15, 30, 45, 60]) {
      for (const rateCents of [1, 3755, 6250]) {
        for (const capCents of [0, 6250, 17001, 90000]) {
          const terms = { freeMinutes, incrementMinutes, rateCents, capCents }
          let runningCents = 0
          let nextChargeAt = freeMinutes + 1
          for (let minute = 0; minute <= 720; minute++) {
            if (minute === nextChargeAt) {
              runningCents += rateCents
              if (runningCents > capCents) runningCents = capCents
              nextChargeAt += incrementMinutes
            }
            const { cents } = rateDetention(minute, terms)
            if (cents !== runningCents) {
              assert.fail(JSON.stringify({ minute, terms, runningCents, cents }))
            }
            checked++
          }
        }
      }
    }
  }
  assert.equal(checked, 173040)
})

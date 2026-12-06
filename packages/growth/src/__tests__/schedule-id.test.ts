import { test } from 'vitest';
import assert from 'node:assert/strict';
import { findScheduleId } from '../mlabs/schedule-id';

test('findScheduleId: formas plausíveis da resposta do create_post', () => {
  for (const raw of [
    { scheduleId: 'S1' }, { id: 'S1' }, { schedules: [{ id: 'S1' }] }, { scheduleIds: ['S1'] },
    { schedule: { id: 'S1' } }, { data: { scheduleId: 'S1' } }, { data: { id: 'S1' } }, { result: { schedules: [{ id: 'S1' }] } },
  ]) assert.equal(findScheduleId(raw), 'S1', JSON.stringify(raw));
  assert.equal(findScheduleId({ scheduleLink: { url: 'https://publish.mlabs.io/schedule/373184988/edit' } }), '373184988');
});

test('findScheduleId: sem id plausível devolve null (o chamador recusa)', () => {
  for (const raw of [null, 'ok', [], {}, { scheduleId: 7 }, { scheduleId: '' }, { id: 'x'.repeat(201) }, { schedules: [] }, { scheduleLink: { url: 'https://x/y' } }]) {
    assert.equal(findScheduleId(raw), null, JSON.stringify(raw));
  }
});

import { describe, it, expect } from 'vitest';
import { WriteMutex } from '../utils/write-mutex';

describe('WriteMutex (SNIP-07)', () => {
  it('releases the path after a failed write and propagates the error', async () => {
    const mutex = new WriteMutex();
    const failure = new Error('Write failed');
    const path = '/test/file.json';
    await expect(mutex.runExclusive(path, async () => { throw failure; })).rejects.toBe(failure);
    await expect(mutex.runExclusive(path, async () => 'saved')).resolves.toBe('saved');
  });

  it('serializes concurrent writes on the same path', async () => {
    const m = new WriteMutex();
    const order: number[] = [];

    const p1 = m.runExclusive('/test/file.json', async () => {
      await new Promise(r => setTimeout(r, 20));
      order.push(1);
    });
    const p2 = m.runExclusive('/test/file.json', async () => {
      order.push(2);
    });

    await Promise.all([p1, p2]);
    expect(order).toEqual([1, 2]);
  });
});

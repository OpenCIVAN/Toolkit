// SPDX-License-Identifier: BSD-3-Clause
import { describe, expect, it } from 'vitest';
import { spikeUrl } from '../src/scenarios/webcodecs-spike.ts';

describe('spikeUrl', () => {
  it('adds start=xr for the quest profile so measuring begins inside the session', () => {
    expect(spikeUrl('http://localhost:5173/spike-webcodecs.html?clip=1080p', true)).toBe(
      'http://localhost:5173/spike-webcodecs.html?clip=1080p&start=xr',
    );
    expect(spikeUrl('http://localhost:5173/spike-webcodecs.html', true)).toBe(
      'http://localhost:5173/spike-webcodecs.html?start=xr',
    );
  });

  it('overrides an existing start parameter', () => {
    expect(spikeUrl('http://x/s.html?start=now&loops=2', true)).toBe(
      'http://x/s.html?start=now&loops=2'.replace('start=now', 'start=xr'),
    );
  });

  it('leaves the URL alone for the desktop profile', () => {
    expect(spikeUrl('http://x/s.html?clip=720p', false)).toBe('http://x/s.html?clip=720p');
  });
});

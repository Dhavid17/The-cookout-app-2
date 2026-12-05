import { cardTop, onScreen } from '@/components/Tour';

describe('first-run tour placement', () => {
  const H = 800;

  it('drops the spotlight for a target scrolled below the screen', () => {
    expect(onScreen({ x: 10, y: 1400, w: 300, h: 40 }, H)).toBeNull();
    expect(onScreen({ x: 10, y: -60, w: 300, h: 40 }, H)).toBeNull();
    expect(onScreen({ x: 10, y: 0, w: 0, h: 0 }, H)).toBeNull();
    expect(onScreen({ x: 10, y: 300, w: 300, h: 80 }, H)).toEqual({ x: 10, y: 300, w: 300, h: 80 });
  });

  it('always keeps the step card fully on screen', () => {
    for (const hole of [null, { x: 0, y: 20, w: 300, h: 60 }, { x: 0, y: 300, w: 300, h: 90 }, { x: 0, y: 700, w: 300, h: 80 }, { x: 0, y: 5000, w: 300, h: 80 }]) {
      const top = cardTop(hole, H);
      expect(top).toBeGreaterThanOrEqual(40);
      expect(top + 230).toBeLessThanOrEqual(H);
    }
  });

  it('puts the card under the spotlight when there is room, else above it', () => {
    expect(cardTop({ x: 0, y: 300, w: 300, h: 90 }, H)).toBe(406);
    expect(cardTop({ x: 0, y: 700, w: 300, h: 80 }, H)).toBe(454);
  });
});

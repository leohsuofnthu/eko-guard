import { describe, expect, it } from 'vitest';

import { findNestingCondition } from './contextLayers';

describe('findNestingCondition', () => {
  it('returns null when the text never mentions nesting', () => {
    expect(findNestingCondition('Metsateatis on kooskõlas metsaseadusega. Raie tohib teha kehtivusaja jooksul.')).toBeNull();
  });

  it('reads a named species as a specific condition', () => {
    const c = findNestingCondition('Raielangi lähedal asub kalakotka pesa. Raiet ei tohi teha pesapuu 150 m raadiuses.');
    expect(c?.kind).toBe('specific');
  });

  it('reads a date limit tied to nesting as specific', () => {
    const c = findNestingCondition('Raiet tohib teha ainult väljaspool pesitsusaega, st 1. septembrist 14. märtsini.');
    expect(c?.kind).toBe('specific');
  });

  it('treats the general nest-protection law as standard text, not a condition', () => {
    const c = findNestingCondition(
      'Looduskaitseseaduse (LKS §55 lg 6¹) alusel on keelatud looduslikult esinevate lindude pesade ja munade tahtlik hävitamine.',
    );
    expect(c?.kind).toBe('general');
  });

  it('treats the standard "peak nesting period" sentence as general', () => {
    const c = findNestingCondition('Lindude pesitsuse kõrgperiood on 15. aprillist 15. juulini, sel ajal raietöid ei tehta.');
    expect(c?.kind).toBe('general');
  });

  it('does not split a sentence after a date like "15. märtsist"', () => {
    const c = findNestingCondition('Pesitsusaja piirangu tõttu ei tohi raiuda 15. märtsist 31. augustini.');
    expect(c?.kind).toBe('specific');
    expect(c?.text).toContain('15. märtsist');
  });

  it('shortens very long sentences', () => {
    const long = `Pesitsusaja ${'väga '.repeat(80)}piirang kehtib.`;
    expect(findNestingCondition(long)!.text.length).toBeLessThanOrEqual(220);
  });
});

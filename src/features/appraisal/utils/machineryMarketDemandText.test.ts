import { describe, expect, it } from 'vitest';
import { buildMarketDemandText } from './machineryMarketDemandText';

const first = (text: string) => text.split('\n\n')[0];

describe('buildMarketDemandText', () => {
  it.each([
    ['01', 'สูง'],
    ['02', 'ปานกลาง'],
    ['03', 'ต่ำ'],
  ])('level %s reads %s', (code, word) => {
    expect(first(buildMarketDemandText('ยานยนต์', code, null))).toBe(
      `เครื่องจักรใช้ในอุตสาหกรรมยานยนต์ อยู่ในความต้องการของตลาดของกลุ่มอุตสาหกรรมประเภทเดียวกัน ซึ่งระดับความต้องการของตลาดอยู่ในระดับ${word}`,
    );
  });

  it('99 uses the trimmed other text, and ignores it for the coded levels', () => {
    expect(first(buildMarketDemandText('x', '99', '  สูงมาก  '))).toMatch(/ระดับสูงมาก$/);
    expect(first(buildMarketDemandText('x', '01', 'สูงมาก'))).toMatch(/ระดับสูง$/);
  });

  it('missing values become two ellipsis characters', () => {
    expect(first(buildMarketDemandText(null, null, null))).toBe(
      'เครื่องจักรใช้ในอุตสาหกรรม…… อยู่ในความต้องการของตลาดของกลุ่มอุตสาหกรรมประเภทเดียวกัน ซึ่งระดับความต้องการของตลาดอยู่ในระดับ……',
    );
    expect(first(buildMarketDemandText('  ', '99', '  '))).toContain('อุตสาหกรรม…… ');
    expect(first(buildMarketDemandText('x', '99', '  '))).toMatch(/ระดับ……$/);
    expect(first(buildMarketDemandText('x', 'zz', null))).toMatch(/ระดับ……$/);
  });

  it('has the standard second paragraph after one blank line', () => {
    const parts = buildMarketDemandText('x', '01', null).split('\n\n');
    expect(parts).toHaveLength(2);
    expect(parts[1]).toMatch(/^เครื่องจักรที่เป็นที่ต้องการของตลาดได้อ้างอิง/);
    expect(parts[1]).toMatch(/\(Individual Machinery\)$/);
  });
});

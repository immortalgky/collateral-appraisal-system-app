// Starting text for the machinery summary's market-demand textarea. Always Thai document text (it is
// printed in the book as-is), so it is deliberately not i18n.

const BLANK = '……';

const LEVEL_WORDS: Record<string, string> = { '01': 'สูง', '02': 'ปานกลาง', '03': 'ต่ำ' };

const STANDARD_PARAGRAPH =
  'เครื่องจักรที่เป็นที่ต้องการของตลาดได้อ้างอิงจากร่างมาตรฐานและจรรยาบรรณการประเมินมูลค่าโรงงาน เครื่องจักรและอุปกรณ์ กล่าวคือ โดยทั่วไปเครื่องจักรเป็นที่ต้องการของตลาด หาก ณ วันสำรวจเพื่อประเมินมูลค่าเครื่องจักรนั้น เครื่องจักรยังคงใช้งานในการผลิตอยู่ในโรงงาน (Continued Use) และยังมีการจำหน่ายผลิตภัณฑ์อยู่ หากเครื่องจักรไม่ได้ใช้งานในการผลิตอาจพิจารณามูลค่าลดลง ซึ่งต้องพิจารณาเป็นแต่ละกรณีไป เครื่องจักรสามารถแบ่งตามลักษณะการใช้งานออกเป็น 2 ประเภท คือ เครื่องจักรที่ใช้งานเป็นกระบวนการผลิต (Production Machinery) เป็นเครื่องจักรที่ติดตั้งถาวรตามสายการผลิตต่อเนื่อง ไม่สามารถเคลื่อนย้ายได้ง่าย และเครื่องจักรใช้งานแบบเครื่องเดี่ยว (Individual Machinery)';

/** Level code ('01'/'02'/'03'/'99') to the word the sentence uses; '99' is the appraiser's own text. */
const levelWord = (code?: string | null, other?: string | null) => {
  const word = code === '99' ? other?.trim() : code ? LEVEL_WORDS[code] : undefined;
  return word || BLANK;
};

export const buildMarketDemandText = (
  industry?: string | null,
  levelCode?: string | null,
  levelOther?: string | null,
): string =>
  `เครื่องจักรใช้ในอุตสาหกรรม${industry?.trim() || BLANK} อยู่ในความต้องการของตลาดของกลุ่มอุตสาหกรรมประเภทเดียวกัน ซึ่งระดับความต้องการของตลาดอยู่ในระดับ${levelWord(levelCode, levelOther)}\n\n${STANDARD_PARAGRAPH}`;

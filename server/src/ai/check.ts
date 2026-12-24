// Checks an AI text against the facts it was given. Plain code, so the AI can't talk its way past it.

const UNITS = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const NUMBER_WORDS = new Map<string, number>([
  ...UNITS.map((word, i): [string, number] => [word, i]),
  ...TENS.map((word, i): [string, number] => [word, (i + 2) * 10]),
  ['dozen', 12],
  ['hundred', 100],
  ['century', 100],
]);

/** Every number in a text, written as digits or as words: "45 off thirty-two" → 45 and 32. */
export function numbersIn(text: string): Set<number> {
  const numbers = new Set((text.match(/\d+(\.\d+)?/g) ?? []).map(Number));
  const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
  for (let i = 0; i < words.length; i++) {
    const value = NUMBER_WORDS.get(words[i]!);
    if (value === undefined) continue;
    const next = NUMBER_WORDS.get(words[i + 1] ?? '') ?? 0;
    // "thirty two" is one number, not two.
    if (value >= 20 && value <= 90 && next >= 1 && next <= 9) {
      numbers.add(value + next);
      i++;
    } else numbers.add(value);
  }
  return numbers;
}

/** Words that may start with a capital letter without being a name from the facts. */
const ORDINARY = new Set(
  `a after all also although and are as at batting before both bowling but by currently during each for from four has he his
  however i in innings is it kkr meanwhile mi most no nobody not now of off on only out over overs right run runs she since six so
  that the their there these they this those to today together top two under until up when while wicket wickets with yes yet`.split(/\s+/),
);

const wordsOf = (text: string) => text.match(/[\p{L}\p{M}]+/gu) ?? [];

/** Capitalised words that aren't in the facts, such as the name of a player who isn't playing. */
export function unknownNames(text: string, facts: string): string[] {
  const known = new Set(wordsOf(facts.toLowerCase()));
  // "Sharma's" splits into "Sharma" and "s", so possessives need no special case.
  return wordsOf(text).filter((word) => /^\p{Lu}/u.test(word) && !known.has(word.toLowerCase()) && !ORDINARY.has(word.toLowerCase()));
}

/** True if every number and every name in the text is also in the facts. */
export function isGrounded(text: string, facts: string): boolean {
  const known = numbersIn(facts);
  return [...numbersIn(text)].every((n) => known.has(n)) && unknownNames(text, facts).length === 0;
}

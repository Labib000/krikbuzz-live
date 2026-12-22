// The local filter. It needs no network, so abuse is still blocked when every AI model is unavailable.

/** Always blocked: these are abuse in any context. English and Hinglish. */
const ABUSE = new Set(
  `fuck fucker fucking fucked motherfucker mf bitch bitches bastard bastards asshole assholes cunt dick dickhead
  slut whore nigger nigga faggot fag retard retarded wanker prick shithead bullshit shit
  chutiya chutiye chutiyo chutiyapa chutia madarchod maderchod madarchodh behenchod bhenchod benchod bhosdike bhosadike
  bhosdiwale gandu gaandu lauda laude lawda lodu randi harami haramkhor haramzada kutta kutte kutti kamina kamine
  saala suar jhatu tatti mc bc
  चूतिया मादरचोद बहनचोद भोसडीके गांडू हरामी रंडी कुत्ता कमीना`.split(/\s+/),
);

/** Often fine ("what a stupid shot"), so AI decides. Blocked only when AI is unavailable. */
const DOUBTFUL = new Set('idiot idiots stupid moron morons loser losers dumb pathetic trash scum ugly'.split(' '));
const DOUBTFUL_PHRASES = [/\b(kill|murder|beat|find|hurt) (you|u|him|her|them|your)\b/, /\bshut up\b/, /\bhate (you|u)\b/, /\bgo (die|to hell)\b/];

const LOOKALIKES: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's' };

/** Undoes common tricks: "F.U.C.K", "b1tch", "fuuuck". */
function toWords(text: string): string[] {
  const plain = text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[013457@$]/g, (char) => LOOKALIKES[char] ?? char)
    // Join letters spelled out one by one: "f u c k" → "fuck".
    .replace(/(?<![\p{L}\p{M}])(?:\p{L}[\s.\-_*]+){2,}\p{L}(?![\p{L}\p{M}])/gu, (letters) => letters.replace(/[\s.\-_*]+/g, ''));
  return plain.split(/[^\p{L}\p{M}]+/u).filter(Boolean);
}

function hasWord(words: string[], list: Set<string>) {
  // "fuuuck" → "fuck". The original is checked too, because some words really have double letters.
  return words.some((word) => list.has(word) || list.has(word.replace(/(.)\1+/gu, '$1')));
}

export const isAbusive = (text: string) => hasWord(toWords(text), ABUSE);

export function isDoubtful(text: string) {
  const words = toWords(text);
  return hasWord(words, DOUBTFUL) || DOUBTFUL_PHRASES.some((phrase) => phrase.test(words.join(' ')));
}

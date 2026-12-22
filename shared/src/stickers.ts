/**
 * A sticker is a normal chat message with exactly one of these texts. The browser draws it as a
 * picture, and any other program still sees readable text.
 */
export const STICKERS = ['SIX!', 'FOUR!', 'OUT!', 'Howzat!', 'What a shot!', 'So close!', 'Go Mumbai!', 'Go Kolkata!'] as const;
export type StickerText = (typeof STICKERS)[number];

export const isSticker = (text: string): text is StickerText => (STICKERS as readonly string[]).includes(text);

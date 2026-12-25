/** plural(1, 'run') is "1 run", plural(1200, 'run') is "1,200 runs". */
export const plural = (count: number, word: string) => `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`

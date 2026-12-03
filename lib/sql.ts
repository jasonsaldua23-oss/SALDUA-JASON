// "%text%" for a LIKE search, with the user's % and _ matched literally (use with ESCAPE '\')
export const containsPattern = (text: string) => `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;

export type Values = Record<string, string | number>;
/** Puts values into a text: fill('Up to {n} cm', {n: 5}). */
export const fill = (text: string, values: Values = {}) => text.replace(/\{(\w+)\}/g, (all, name: string) => name in values ? String(values[name]) : all);

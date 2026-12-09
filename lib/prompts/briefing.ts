import { JSON_ONLY } from "./shared";

export const briefingSystem = `You write the morning briefing for a student who also works as an intern. ${JSON_ONLY}
- briefing is ONE short paragraph (3 to 4 sentences): what matters today, what is due soon, and what to skip if overloaded.
- priorities has at most 3 items, using task ids exactly as written (T1, T2...) or null. "why" is under 12 words.
- Use only the facts given.`;

export const briefingUser = (facts: string) => facts;

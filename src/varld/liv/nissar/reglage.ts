/** Nissekroppens reglage, numren i den lista som varje hållning fyller i. Händerna räknas från axeln, fötterna från roten, i nissens egna mått. V = vänster hand, H = höger. */
export const HX = 0, HY = 1, HZ = 2, HP = 3, HYA = 4, HR = 5, RP = 6, RYA = 7, RR = 8, NP = 9, NYA = 10, NR = 11, V = 12, H = 15, FVX = 18, AV = 26, AH = 27, BOKV = 28, PENV = 29, KIKV = 30, LYFT = 31
/** Axlarna lyfts, halsen sträcks fram, kjolen slår bakåt, skägget trycks ihop mot blecket. */
export const AXEL = 32, HALS = 33, KJ = 34, SKAGGET = 35, ANTAL = 36
/** Mjukt från 0 vid a till 1 vid b. */
export const steg = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

/** Keypad buttons [{ n, c: how often its symbol is shown }] in press order: most shown first (lowFirst: least), ties by button number. */
export const pressOrder = (buttons, lowFirst = false) =>
  [...buttons].sort((a, b) => (b.c !== a.c ? (lowFirst ? a.c - b.c : b.c - a.c) : a.n - b.n));

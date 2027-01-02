// A canvas as a PNG, also fast in a hidden tab: there Chrome and Brave finish canvas.toBlob up to a second
// late, and a picture from Discord (core/discord/) is always read in a hidden tab. toDataURL isn't held back.
export function canvasBlob(cv) {
  if (!document.hidden) return new Promise((resolve) => { cv.toBlob(resolve, 'image/png'); });
  const bin = atob(cv.toDataURL('image/png').split(',')[1]), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return Promise.resolve(new Blob([u8], { type: 'image/png' }));
}

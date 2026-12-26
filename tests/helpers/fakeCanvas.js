// Just enough of a canvas for the heist map code in Node: pixels in, pixels out, and copies at the same size.
// (Resizing is the browser's job; a test that would need it fails here instead of passing on wrong pixels.)
import { readPng } from '../pngDecode.js';

export function fakeCanvas(width, height, pixels) {
  let data = pixels || new Uint8ClampedArray(width * height * 4);
  const canvas = {
    get width() { return width; }, set width(w) { width = w; data = new Uint8ClampedArray(width * height * 4); },
    get height() { return height; }, set height(h) { height = h; data = new Uint8ClampedArray(width * height * 4); },
    getContext: () => ctx
  };
  const ctx = {
    getImageData(x, y, w, h) {
      const out = new Uint8ClampedArray(w * h * 4);
      for (let j = 0; j < h; j++) out.set(data.subarray(((y + j) * width + x) * 4, ((y + j) * width + x + w) * 4), j * w * 4);
      return { width: w, height: h, data: out };
    },
    putImageData(img) {
      if (img.width !== width || img.height !== height) throw new Error('fakeCanvas: whole pictures only');
      data = new Uint8ClampedArray(img.data);
    },
    drawImage(src, x, y, w, h) {
      if (x || y || w !== width || h !== height || src.width !== w || src.height !== h) throw new Error('fakeCanvas: no resizing');
      data = new Uint8ClampedArray(src.getContext('2d').getImageData(0, 0, w, h).data);
    }
  };
  return canvas;
}

export function pngCanvas(path) {
  const { width, height, data } = readPng(path);
  return fakeCanvas(width, height, data);
}

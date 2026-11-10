// Stockfish web worker controller & FEN utilities

export const ENGINE_URLS = [
  '/stockfish.js',
  'stockfish.js',
  'https://cdn.jsdelivr.net/npm/stockfish.js@10.0.2/stockfish.js',
  'https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js'
];

let worker = null;
let engineReady = null;
let lastStatus = 'Engine offline';
const statusListeners = new Set();
let searchSeq = 0;

function emitStatus(text) {
  lastStatus = text;
  statusListeners.forEach(fn => { try { fn(text); } catch (e) {} });
}

// Every caller (e.g. several Chess windows in one mission) gets status updates,
// not only the first one that happened to start the engine.
export function startEngine(onStatusChange) {
  if (onStatusChange) {
    statusListeners.add(onStatusChange);
    onStatusChange(lastStatus);
  }
  if (engineReady) return engineReady;
  const onStatus = emitStatus;
  engineReady = (async () => {
    onStatus('Loading Stockfish…');
    for (const url of ENGINE_URLS) {
      try {
        let source = '';
        try {
          source = await (await fetch(url)).text();
        } catch (e) {}

        if (source) {
          const blobUrl = URL.createObjectURL(new Blob([source], { type: 'application/javascript' }));
          worker = new Worker(blobUrl);
        } else {
          worker = new Worker(url);
        }

        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('timeout')), 5000);
          worker.onmessage = event => {
            if (String(event.data).includes('readyok')) {
              clearTimeout(timeout);
              resolve();
            }
          };
          worker.onerror = reject;
          worker.postMessage('uci');
          worker.postMessage('isready');
        });
        onStatus('Stockfish ready ✓');
        return true;
      } catch (error) {
        if (worker) { try { worker.terminate(); } catch (e) {} }
        worker = null;
      }
    }
    onStatus('⚠ Engine load failed (check network/stockfish.js)');
    return false;
  })();
  return engineReady;
}

export function stopEngineListener(onStatusChange) {
  statusListeners.delete(onStatusChange);
}

/**
 * Ask Stockfish for the best move. Only one search runs at a time: starting a new
 * search stops the previous one, whose promise then resolves to SUPERSEDED.
 */
export const SUPERSEDED = Symbol('superseded');
let pendingResolve = null;

export async function askEngine(fen, milliseconds, onInfo) {
  if (!worker && engineReady) await engineReady;
  if (!worker) return null;

  const mySeq = ++searchSeq;
  let stoppedPrevious = false;
  if (pendingResolve) {
    const prev = pendingResolve;
    pendingResolve = null;
    prev(SUPERSEDED);
    worker.postMessage('stop');
    stoppedPrevious = true;
  }

  return new Promise(resolve => {
    // After 'stop' the old search still prints its bestmove; UCI processes commands in
    // order, so everything before the 'readyok' answering our 'isready' belongs to it.
    let waitingForBarrier = stoppedPrevious;
    const finish = (val) => {
      clearTimeout(timer);
      if (pendingResolve === finish) pendingResolve = null;
      resolve(val);
    };
    pendingResolve = finish;
    const timer = setTimeout(() => finish(null), milliseconds + 2000);

    worker.onmessage = event => {
      if (mySeq !== searchSeq) return;
      const line = String(event.data);
      if (waitingForBarrier) {
        if (line.includes('readyok')) waitingForBarrier = false;
        return;
      }
      if (line.startsWith('info') && line.includes(' score ') && onInfo) {
        const depth = (line.match(/ depth (\d+)/) || [])[1] || '';
        const cp = (line.match(/score cp (-?\d+)/) || [])[1] || '';
        const mate = (line.match(/score mate (-?\d+)/) || [])[1] || '';
        onInfo({ depth, cp, mate });
      }
      if (line.startsWith('bestmove')) {
        finish(line.split(' ')[1]);
      }
    };
    if (stoppedPrevious) worker.postMessage('isready');
    worker.postMessage('ucinewgame');
    worker.postMessage('position fen ' + fen);
    worker.postMessage('go movetime ' + milliseconds);
  });
}

export function toFen(boardState) {
  const ranks = [];
  for (let row = 0; row < 8; row++) {
    let text = '';
    let empty = 0;
    for (let col = 0; col < 8; col++) {
      const piece = boardState[row * 8 + col];
      if (!piece) { empty++; continue; }
      if (empty) text += empty;
      empty = 0;
      text += piece;
    }
    if (empty) text += empty;
    ranks.push(text);
  }
  return ranks.join('/') + ' w - - 0 1';
}

export function parseFen(fen) {
  const placement = (fen || '').trim().split(/\s+/)[0] || '';
  const rows = placement.split('/');
  if (rows.length !== 8) return null;

  const newMerged = Array(64).fill('');
  const newWhite = Array(64).fill('');
  const newBlack = Array(64).fill('');
  rows.forEach((text, row) => {
    let col = 0;
    for (const ch of text) {
      if (/\d/.test(ch)) {
        col += Number(ch);
      } else if (col < 8) {
        const idx = row * 8 + col;
        newMerged[idx] = ch;
        if (ch === ch.toUpperCase()) newWhite[idx] = ch;
        else newBlack[idx] = ch;
        col++;
      }
    }
  });
  return { merged: newMerged, white: newWhite, black: newBlack };
}

export const CHESS_SOL_CSV = `Ans, Arangment, color
Bh6+, rn3k1N/p1pn3p/8/3b2B1/3p4/N7/PP4PP/4R1K1,w
Bxb6, 1k1r1r2/2p5/pp3p2/3qn2p/B4np1/1RQ2N2/PP3B2/5R1K,w
Bxd5, r5k1/ppp2pp1/4b2p/3n4/2B5/P3rR1P/NPP3P1/5RK1,w
Bxd5+,r1b2rk1/5p1p/p3pq2/1p1p4/7n/1P5P/P1P1QPB1/1K1R2R1,w
Bxd5+,r4rk1/1pp3pp/p1n5/3q3P/3p1Rb1/P2P2P1/1PPK2B1/RN6,w
Bxe7, 1r1q1rk1/p2bbpp1/2ppp2p/8/3Nn2B/2N3R1/PPP2PPP/R2Q2K1,w
Bxf5, rn3rk1/pp3ppp/4p3/3p1b2/2PP3P/q1PB1N2/P1QB1nP1/1K1R3R,w
Bxf6, 3rr1k1/1pq2pp1/2p2n1p/p1b1n3/4p2B/P1N1N2P/RPP1QPP1/5RK1,w
Bxg7, r1b2rk1/pp3ppp/4p3/3p4/2qB4/2P5/P1PQ1PPP/R4RK1,w
Bxh7+,r4rk1/ppqb2pp/3bpp2/3p2P1/7P/1PnBPQ2/PBP2P2/R3K1NR,w
Nc6,  2k5/2pq1bb1/p2p3p/B1nP1p2/2PNr1p1/5N2/5PPP/1R1Q2K1,w
Ne6+, 3k4/1RR3pp/2p5/p1N1p2n/P7/1P5P/2nr4/3r1NK1,w
Ne7+, 2kr3r/ppp2pp1/3p1n1p/3Np2b/2B1P2q/2PPPP1P/PP2K3/R2Q3R,w
Nh6+, r2q1rk1/1p2n2p/1npBPb2/5Np1/pP1P4/P7/3Q2PP/4RRK1,w
Nxc6, 3r3k/ppp3pp/2n5/5p1b/2QN3q/8/PPP1P1P1/3R1BK1,w
Nxe5, 2r2rk1/pbqn1pbp/1p2p1p1/2p1n3/2P5/1P3NPP/PBQN1PB1/R3R1K1,w
Nxe5, r6k/ppp2Qpp/3b4/4n1B1/8/2P2N2/Pq3PPP/4R1K1,w
Nxf5+,2r2r2/2q2pk1/5n1p/p1p1pp2/1pb1P2N/3PQ3/PP3PPP/5RK1,w
Qb6,  1k1r2r1/1pNq1p2/p7/Q2p3p/4n1p1/1P2P2P/P4PP1/2R2RK1,w
Qc7,  1r4k1/p2Q1ppp/b3r1q1/B1p5/2P1pnB1/P7/3P1PPP/R4RK1,w
Qd7,  4r1kb/Q6p/2p1p3/5ppN/1q6/2NnP3/Pr3PPP/2R2RK1,w
Qd8+, 2r3k1/p4ppp/qp3b2/3Q4/5PN1/P5P1/1Pr4P/3RR1K1,w
Qe7+, r1b2k1r/5pp1/2qP3p/3p4/p7/1B6/PP2Q1PP/5R1K,w
Qe7+, r2k1r2/p2p2p1/7n/1Bp5/6p1/2PP1nqp/PP2Q3/R1B1R2K,w
Qf3,  r1q1r1k1/1b1pnp1p/p2Bp1p1/1p4P1/4B2P/2PQ2P1/P1P5/R4RK1,w
Qf7+, r1b1r3/7k/p2p2p1/1ppP4/4P1pq/1P1N1Q1P/P7/3B1R1K,w
Qg5,  3r1rk1/5ppp/b1p2P2/p7/1p1qP3/4QR2/PP4PP/5R1K,w
Qh3,  r2q1r2/ppp2p2/3p1nk1/4p1p1/2B1P3/2NP2Q1/PPP5/2K4R,w
Qh5+, r2qk2r/1Np3p1/4p2p/3pn3/P7/2P5/1P3nPP/R1BQ2K1,w
Qxc2, 2kr3r/pp1q1p2/1Bn4p/4p1p1/4P1n1/3P2P1/2b2NBP/R2Q1RK1,w
Qxe4, 3rr1k1/ppp2p1p/6p1/7P/4qQ2/P4N2/1bP2PP1/3R1RK1,w
Qxf5+,2rqr3/1p2N1bk/p1b1Q2p/5p2/8/2Pp4/PP3PPP/R3R1K1,w
Rd1,  rn1q1rk1/pp3ppp/8/3b4/4p3/4P3/PP1QNPPP/R3KB1R,w
Rf5,  4rrk1/ppp2ppp/3p2n1/4n1q1/3pP3/1B4BP/PPPNb1P1/R3QRK1,w
Rg3,  6rk/5prn/2n2B1Q/p3pP1P/Pp1pq3/1P1R4/2P3PK/8,w
Rxa6, 2k4r/2q3p1/p2rpn1p/8/1RQP4/2P1P3/1P4PP/R5K1,w
Rxc8+,2r3k1/1b3ppp/8/p1Rp4/n2PpP2/2N1B1P1/5P1P/1r1B2K1,w
Rxd1, 1kb5/rp6/1p3n1P/1Bp5/2P2P2/2B5/1P6/1K1r3R,w
Rxe4, 4rrk1/p4pp1/3q3p/2p5/2Ppb1Q1/1P3N1P/P5P1/4RRK1,w
Rxe5, 5rk1/5p1p/1qp2p2/p2pb2Q/P7/1r5P/4R1P1/4RN1K,w
Rxg6+,r5kr/pp3p1p/2n3pQ/2p5/4B2R/1PP5/P2P1q2/2K3R1,w
Rxg7+,3r1rk1/q3bppp/2p1p3/1p2B3/3P4/3n1P2/PPP2P1P/R5RK,w
Rxg7+,r4rk1/p4pp1/4b2p/2bp4/5B1Q/6R1/PP2qPPP/5RK1,w
b7+,  k2r3r/2B2ppp/pPP2n2/3p4/3q4/8/P4PPP/R3R1K1,w
dxe5, 2kr3r/1p3p2/pb1q3p/3pn1pn/B2Pp3/P3Q2P/1PPBNP1P/2KR3R,w
e5,   r5k1/2p2ppp/1pPp1qn1/2nP4/2N1P3/5PP1/2B1Q2P/r1R2RK1,w
f3,   r2q1rk1/ppb3pp/4p3/2Pp1p2/3Pb3/2N5/PP1Q1PPP/R1B2RK1,w
gxh3, r4rk1/p1p2ppp/2pp4/2b3B1/3Nq3/2P4b/PP3PP1/R2Q1RK1,w`;

const chessSolDb = {};
CHESS_SOL_CSV.split('\n').slice(1).forEach(line => {
  line = line.trim();
  if (!line) return;
  const parts = line.split(',').map(s => s.trim());
  if (parts.length < 2) return;
  const [ans, arr] = parts;
  const wRanks = arr.split('/').map(r => {
    let row = '';
    for (const ch of r) {
      if (ch >= '1' && ch <= '8') row += ' '.repeat(+ch);
      else if (ch >= 'A' && ch <= 'Z') row += ch;
      else row += ' ';
    }
    let res = '', empty = 0;
    for (const c of row) {
      if (c === ' ') empty++;
      else { if (empty) { res += empty; empty = 0; } res += c; }
    }
    if (empty) res += empty;
    return res;
  }).join('/');
  chessSolDb[wRanks] = { ans, arr };
  chessSolDb[arr] = { ans, arr };
});

export function lookupChessSol(fenOrArr) {
  if (!fenOrArr) return null;
  const placement = fenOrArr.split(' ')[0];
  if (chessSolDb[placement]) return chessSolDb[placement].ans;
  // Try white-only matching
  const wOnly = placement.split('/').map(r => {
    let row = '';
    for (const ch of r) {
      if (ch >= '1' && ch <= '8') row += ' '.repeat(+ch);
      else if (ch >= 'A' && ch <= 'Z') row += ch;
      else row += ' ';
    }
    let res = '', empty = 0;
    for (const c of row) {
      if (c === ' ') empty++;
      else { if (empty) { res += empty; empty = 0; } res += c; }
    }
    if (empty) res += empty;
    return res;
  }).join('/');
  if (chessSolDb[wOnly]) return chessSolDb[wOnly].ans;
  return null;
}


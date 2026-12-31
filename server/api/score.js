import { postScore, guard, preflight } from '../lib/board.js';
import { blobStore } from '../lib/store.js';

export const POST = guard((q) => postScore(q, blobStore(q)));
export const OPTIONS = preflight;

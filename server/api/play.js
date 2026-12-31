import { postPlay, guard, preflight } from '../lib/board.js';
import { blobStore } from '../lib/store.js';

export const POST = guard((q) => postPlay(q, blobStore(q)));
export const OPTIONS = preflight;

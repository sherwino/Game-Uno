import { getStats, guard } from '../lib/board.js';
import { blobStore } from '../lib/store.js';

export const GET = guard((q) => getStats(blobStore(q)));

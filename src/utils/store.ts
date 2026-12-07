import fs from 'fs';
import path from 'path';
import { JobPost } from '../types';
import { logger } from '../utils/logger';

const STORE_PATH = path.resolve(process.cwd(), 'data', 'seen-posts.json');

/**
 * Simple file-based store to track seen posts and avoid duplicates
 */
export class PostStore {
  private seenIds: Set<string>;

  constructor() {
    this.seenIds = this.load();
  }

  private load(): Set<string> {
    try {
      const dir = path.dirname(STORE_PATH);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

      if (fs.existsSync(STORE_PATH)) {
        const data = JSON.parse(fs.readFileSync(STORE_PATH, 'utf-8'));
        logger.info(`Loaded ${data.length} seen post IDs`);
        return new Set(data);
      }
    } catch (e) {
      logger.warn('Failed to load post store, starting fresh');
    }
    return new Set();
  }

  private save(): void {
    const dir = path.dirname(STORE_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    const data = Array.from(this.seenIds);
    fs.writeFileSync(STORE_PATH, JSON.stringify(data), 'utf-8');
  }

  /**
   * Filter out already-seen posts, mark new ones as seen
   */
  filterNew(posts: JobPost[]): JobPost[] {
    const newPosts = posts.filter(p => !this.seenIds.has(p.id));
    logger.info(`${newPosts.length} new posts out of ${posts.length} total`);

    // Mark as seen
    for (const post of newPosts) {
      this.seenIds.add(post.id);
    }
    this.save();

    // Prune old entries (keep last 5000)
    if (this.seenIds.size > 5000) {
      const arr = Array.from(this.seenIds);
      this.seenIds = new Set(arr.slice(-5000));
      this.save();
    }

    return newPosts;
  }

  hasSeen(id: string): boolean {
    return this.seenIds.has(id);
  }

  get size(): number {
    return this.seenIds.size;
  }
}

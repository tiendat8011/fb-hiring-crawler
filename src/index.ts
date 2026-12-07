import dotenv from 'dotenv';
dotenv.config();

import { loadConfig } from './config';
import { FacebookScraper } from './scraper';
import { JobMatcher } from './matcher';
import { Reporter } from './reporter';
import { Notifier } from './reporter/notifier';
import { Scheduler } from './scheduler';
import { PostStore } from './utils/store';
import { logger } from './utils/logger';
import { AppConfig } from './types';

export async function runCrawlJob(config: AppConfig): Promise<void> {
  const startTime = Date.now();
  logger.info('=== Starting crawl job ===');

  const scraper = new FacebookScraper(config.crawl);
  const matcher = new JobMatcher(config.match);
  const reporter = new Reporter(config.output.dir, config.output.format);
  const notifier = new Notifier(config.notify);
  const store = new PostStore();

  try {
    // 1. Scrape
    await scraper.init();
    const rawPosts = await scraper.scrapeAll();
    logger.info(`Scraped ${rawPosts.length} raw posts`);

    // 2. Dedupe (only new posts)
    const newPosts = store.filterNew(rawPosts);

    if (newPosts.length === 0) {
      logger.info('No new posts found, skipping matching and reporting');
      return;
    }

    // 3. Match
    const matchedJobs = matcher.matchAll(newPosts);

    if (matchedJobs.length === 0) {
      logger.info('No matching jobs found');
      return;
    }

    // 4. Generate report
    const files = await reporter.generate(matchedJobs);

    // 5. Notify
    await notifier.notify(matchedJobs, files);

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    logger.info(`=== Job complete: ${matchedJobs.length} matches in ${elapsed}s ===`);
  } catch (error) {
    logger.error('Crawl job failed:', error);
  } finally {
    await scraper.close();
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const config = loadConfig();

  if (args.includes('--login')) {
    // Interactive login mode
    const email = process.env.FB_EMAIL;
    const password = process.env.FB_PASSWORD;
    if (!email || !password) {
      logger.error('Set FB_EMAIL and FB_PASSWORD in .env for login');
      process.exit(1);
    }

    const scraper = new FacebookScraper({ ...config.crawl, headless: false });
    await scraper.init();
    await scraper.login(email, password);
    await scraper.close();
    logger.info('Login complete. Cookies saved. You can now run in headless mode.');
    return;
  }

  if (args.includes('--once') || args.includes('--run')) {
    // Single run mode
    await runCrawlJob(config);
    return;
  }

  if (args.includes('--daemon') || args.length === 0) {
    // Daemon mode with scheduler
    logger.info('Starting in daemon mode...');
    const scheduler = new Scheduler(config);
    scheduler.start();

    // Also run immediately on start
    if (args.includes('--run-now')) {
      await runCrawlJob(config);
    }

    // Keep process alive
    process.on('SIGINT', () => {
      logger.info('Shutting down...');
      scheduler.stop();
      process.exit(0);
    });

    process.on('SIGTERM', () => {
      logger.info('Shutting down...');
      scheduler.stop();
      process.exit(0);
    });

    logger.info('Daemon running. Press Ctrl+C to stop.');
  }
}

main().catch((error) => {
  logger.error('Fatal error:', error);
  process.exit(1);
});

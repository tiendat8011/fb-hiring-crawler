import { chromium, Browser, BrowserContext, Page } from 'playwright';
import fs from 'fs';
import crypto from 'crypto';
import { CrawlConfig, GroupConfig, JobPost } from '../types';
import { logger } from '../utils/logger';

export class FacebookScraper {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private config: CrawlConfig;

  constructor(config: CrawlConfig) {
    this.config = config;
  }

  async init(): Promise<void> {
    logger.info('Launching browser...');
    this.browser = await chromium.launch({
      headless: this.config.headless,
      args: [
        '--disable-blink-features=AutomationControlled',
        '--no-sandbox',
      ],
    });

    // Load cookies if available
    const cookies = this.loadCookies();
    this.context = await this.browser.newContext({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      viewport: { width: 1280, height: 800 },
      locale: 'vi-VN',
    });

    if (cookies.length > 0) {
      await this.context.addCookies(cookies);
      logger.info(`Loaded ${cookies.length} cookies`);
    }
  }

  async login(email: string, password: string): Promise<void> {
    if (!this.context) throw new Error('Browser not initialized');

    const page = await this.context.newPage();
    try {
      logger.info('Navigating to Facebook login...');
      await page.goto('https://www.facebook.com/', { waitUntil: 'networkidle' });

      // Check if already logged in
      const isLoggedIn = await page.$('[aria-label="Facebook"]') !== null ||
                          await page.$('[aria-label="Trang chủ"]') !== null;

      if (isLoggedIn) {
        logger.info('Already logged in via cookies');
        return;
      }

      // Fill login form
      await page.fill('#email', email);
      await page.fill('#pass', password);
      await page.click('[name="login"]');

      // Wait for navigation
      await page.waitForNavigation({ waitUntil: 'networkidle', timeout: 30000 });

      // Check for 2FA or checkpoint
      const url = page.url();
      if (url.includes('checkpoint') || url.includes('two_step_verification')) {
        logger.warn('2FA/Checkpoint detected! Please complete manually.');
        logger.warn('Waiting 60 seconds for manual completion...');
        await page.waitForTimeout(60000);
      }

      // Save cookies
      await this.saveCookies();
      logger.info('Login successful, cookies saved');
    } finally {
      await page.close();
    }
  }

  async scrapeGroup(group: GroupConfig): Promise<JobPost[]> {
    if (!this.context) throw new Error('Browser not initialized');

    const page = await this.context.newPage();
    const posts: JobPost[] = [];

    try {
      logger.info(`Scraping group: ${group.name} (${group.url})`);
      await page.goto(group.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForTimeout(3000);

      // Check if we need to login
      if (page.url().includes('login')) {
        logger.error('Not logged in! Please run login first.');
        return [];
      }

      // Scroll and collect posts
      let previousHeight = 0;
      let scrollAttempts = 0;
      const maxScrolls = Math.ceil(this.config.scrollLimit / 3); // ~3 posts per scroll

      while (scrollAttempts < maxScrolls) {
        // Extract visible posts
        const newPosts = await this.extractPosts(page, group);
        for (const post of newPosts) {
          if (!posts.find(p => p.id === post.id)) {
            posts.push(post);
          }
        }

        logger.info(`Collected ${posts.length} posts so far from ${group.name}`);

        if (posts.length >= this.config.scrollLimit) break;

        // Scroll down
        const currentHeight = await page.evaluate(() => document.body.scrollHeight);
        if (currentHeight === previousHeight) {
          scrollAttempts++;
          if (scrollAttempts > 3) break; // No more content
        } else {
          scrollAttempts = 0;
        }
        previousHeight = currentHeight;

        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await page.waitForTimeout(2000 + Math.random() * 2000); // Random delay
      }

      logger.info(`Finished scraping ${group.name}: ${posts.length} posts`);
    } catch (error) {
      logger.error(`Error scraping group ${group.name}:`, error);
    } finally {
      await page.close();
    }

    return posts;
  }

  private async extractPosts(page: Page, group: GroupConfig): Promise<JobPost[]> {
    const posts: JobPost[] = [];

    try {
      // Facebook group posts are typically in div[role="article"] or similar
      const postElements = await page.$$('[role="article"]');

      for (const element of postElements) {
        try {
          // Extract post content
          const content = await element.evaluate((el) => {
            // Get text content from post body
            const textElements = el.querySelectorAll('[data-ad-preview="message"], [data-ad-comet-preview="message"]');
            if (textElements.length > 0) {
              return Array.from(textElements).map(e => e.textContent).join('\n');
            }
            // Fallback: get all visible text
            const allText = (el as HTMLElement).innerText || el.textContent || '';
            return allText;
          });

          if (!content || content.trim().length < 50) continue;

          // Extract post link
          const postLink = await element.evaluate((el) => {
            // Look for permalink/timestamp links
            const links = el.querySelectorAll('a[href*="/groups/"]');
            for (const link of links) {
              const href = (link as HTMLAnchorElement).href;
              if (href.includes('/posts/') || href.includes('/permalink/')) {
                return href;
              }
            }
            // Try aria-label links with timestamps
            const timeLinks = el.querySelectorAll('a[href*="?__cft__"]');
            for (const link of timeLinks) {
              return (link as HTMLAnchorElement).href;
            }
            return '';
          });

          // Extract author
          const author = await element.evaluate((el) => {
            const authorEl = el.querySelector('h2 a, h3 a, strong a, [data-ad-rendering-role="profile_name"] a');
            return authorEl?.textContent?.trim() || 'Unknown';
          });

          // Extract timestamp
          const postedAt = await element.evaluate((el) => {
            const timeEl = el.querySelector('abbr, [data-utime], span[id*="jsc"]');
            return timeEl?.getAttribute('title') || timeEl?.textContent?.trim() || '';
          });

          const id = crypto.createHash('md5')
            .update(content.substring(0, 200) + group.url)
            .digest('hex');

          posts.push({
            id,
            groupUrl: group.url,
            groupName: group.name,
            postUrl: postLink || group.url,
            content: content.trim(),
            author,
            postedAt,
            crawledAt: new Date().toISOString(),
            // These will be filled by the matcher
            companyName: '',
            role: '',
            salary: '',
            experience: '',
            techStack: [],
            location: '',
            contactInfo: '',
            matchScore: 0,
            matchReasons: [],
          });
        } catch (_e) {
          // Skip individual post errors
        }
      }
    } catch (error) {
      logger.error('Error extracting posts:', error);
    }

    return posts;
  }

  async scrapeAll(): Promise<JobPost[]> {
    const allPosts: JobPost[] = [];

    for (const group of this.config.groups) {
      const posts = await this.scrapeGroup(group);
      allPosts.push(...posts);

      // Delay between groups
      await new Promise(r => setTimeout(r, 3000 + Math.random() * 3000));
    }

    // Save cookies after scraping
    await this.saveCookies();

    return allPosts;
  }

  private loadCookies(): any[] {
    try {
      if (fs.existsSync(this.config.cookiesPath)) {
        return JSON.parse(fs.readFileSync(this.config.cookiesPath, 'utf-8'));
      }
    } catch (e) {
      logger.warn('Failed to load cookies');
    }
    return [];
  }

  private async saveCookies(): Promise<void> {
    if (!this.context) return;
    try {
      const cookies = await this.context.cookies();
      fs.writeFileSync(this.config.cookiesPath, JSON.stringify(cookies, null, 2));
      logger.info('Cookies saved');
    } catch (e) {
      logger.warn('Failed to save cookies');
    }
  }

  async close(): Promise<void> {
    if (this.context) await this.context.close();
    if (this.browser) await this.browser.close();
    logger.info('Browser closed');
  }
}

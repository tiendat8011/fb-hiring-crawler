import cron from 'node-cron';
import { AppConfig } from '../types';
import { logger } from '../utils/logger';
import { runCrawlJob } from '../index';

export class Scheduler {
  private config: AppConfig;
  private tasks: ReturnType<typeof cron.schedule>[] = [];

  constructor(config: AppConfig) {
    this.config = config;
  }

  start(): void {
    if (!this.config.schedule.enabled) {
      logger.info('Scheduler disabled');
      return;
    }

    for (const cronExpr of this.config.schedule.crons) {
      if (!cron.validate(cronExpr)) {
        logger.error(`Invalid cron expression: ${cronExpr}`);
        continue;
      }

      const task = cron.schedule(cronExpr, async () => {
        logger.info(`Cron triggered: ${cronExpr}`);
        try {
          await runCrawlJob(this.config);
        } catch (error) {
          logger.error('Cron job failed:', error);
        }
      }, {
        timezone: 'Asia/Ho_Chi_Minh',
      });

      this.tasks.push(task);
      logger.info(`Scheduled: ${cronExpr} (Asia/Ho_Chi_Minh)`);
    }

    logger.info(`${this.tasks.length} cron jobs scheduled`);
  }

  stop(): void {
    for (const task of this.tasks) {
      task.stop();
    }
    this.tasks = [];
    logger.info('All cron jobs stopped');
  }
}

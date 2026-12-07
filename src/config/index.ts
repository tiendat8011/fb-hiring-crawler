import path from 'path';
import fs from 'fs';
import { AppConfig } from '../types';

const CONFIG_PATH = path.resolve(process.cwd(), 'config.json');

const DEFAULT_CONFIG: AppConfig = {
  crawl: {
    groups: [
      {
        url: 'https://www.facebook.com/groups/324510375696370',
        name: 'Group Tuyển Dụng IT 1',
      },
      {
        url: 'https://www.facebook.com/groups/1556846738967719',
        name: 'Group Tuyển Dụng IT 2',
      },
    ],
    scrollLimit: 30,
    headless: true,
    cookiesPath: path.resolve(process.cwd(), 'cookies.json'),
  },
  match: {
    targetRoles: [
      'backend', 'back-end', 'back end',
      'software engineer', 'kỹ sư phần mềm',
      'fullstack', 'full-stack', 'full stack',
      'developer', 'lập trình viên',
      'golang', 'go developer', 'node.js', 'nodejs',
    ],
    targetTechStack: [
      'node', 'nodejs', 'node.js',
      'go', 'golang',
      'typescript', 'javascript',
      'nestjs', 'express', 'fastify',
      'grpc', 'graphql', 'rest api',
      'postgresql', 'mongodb', 'redis', 'kafka',
      'docker', 'kubernetes', 'k8s',
      'microservices', 'micro services',
    ],
    minExperience: 3,
    maxExperience: 7,
    minMatchScore: 30,
    keywords: ['tuyển', 'recruit', 'hiring', 'tuyển dụng', 'cần tuyển', 'looking for'],
    excludeKeywords: ['intern', 'thực tập', 'fresher', 'junior', 'frontend only'],
  },
  notify: {
    email: {
      enabled: true,
      smtp: {
        host: 'smtp.gmail.com',
        port: 587,
        secure: false,
        user: '', // Set via .env
        pass: '', // Set via .env (App Password)
      },
      to: ['ntd8011@gmail.com'],
      subject: '🔔 Job Alert - Backend Developer Opportunities',
    },
    telegram: {
      enabled: false,
      botToken: '', // Set via .env
      chatId: '', // Set via .env
    },
  },
  output: {
    dir: path.resolve(process.cwd(), 'output'),
    format: 'excel',
  },
  schedule: {
    enabled: true,
    crons: [
      '0 9 * * *',  // 9:00 AM daily
      '0 21 * * *', // 9:00 PM daily
    ],
  },
};

export function loadConfig(): AppConfig {
  let config = { ...DEFAULT_CONFIG };

  // Load config.json if exists
  if (fs.existsSync(CONFIG_PATH)) {
    const fileConfig = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
    config = deepMerge(config, fileConfig);
  }

  // Override with env vars
  if (process.env.SMTP_USER) config.notify.email.smtp.user = process.env.SMTP_USER;
  if (process.env.SMTP_PASS) config.notify.email.smtp.pass = process.env.SMTP_PASS;
  if (process.env.EMAIL_TO) config.notify.email.to = process.env.EMAIL_TO.split(',');
  if (process.env.TELEGRAM_BOT_TOKEN) {
    config.notify.telegram!.botToken = process.env.TELEGRAM_BOT_TOKEN;
    config.notify.telegram!.enabled = true;
  }
  if (process.env.TELEGRAM_CHAT_ID) {
    config.notify.telegram!.chatId = process.env.TELEGRAM_CHAT_ID;
  }
  if (process.env.HEADLESS) config.crawl.headless = process.env.HEADLESS === 'true';

  return config;
}

export function saveConfig(config: AppConfig): void {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2), 'utf-8');
}

function deepMerge(target: any, source: any): any {
  const result = { ...target };
  for (const key of Object.keys(source)) {
    if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
      result[key] = deepMerge(target[key] || {}, source[key]);
    } else {
      result[key] = source[key];
    }
  }
  return result;
}

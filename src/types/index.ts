// Types for the fb-job-crawler

export interface JobPost {
  id: string;
  groupUrl: string;
  groupName: string;
  postUrl: string;
  content: string;
  author: string;
  postedAt: string;
  crawledAt: string;
  // Extracted fields
  companyName: string;
  role: string;
  salary: string;
  experience: string;
  techStack: string[];
  location: string;
  contactInfo: string;
  matchScore: number;
  matchReasons: string[];
}

export interface CrawlConfig {
  groups: GroupConfig[];
  scrollLimit: number; // max posts per group
  headless: boolean;
  cookiesPath: string;
}

export interface GroupConfig {
  url: string;
  name: string;
}

export interface MatchConfig {
  targetRoles: string[];
  targetTechStack: string[];
  minExperience: number;
  maxExperience: number;
  minMatchScore: number;
  keywords: string[];
  excludeKeywords: string[];
}

export interface NotifyConfig {
  email: EmailConfig;
  telegram?: TelegramConfig;
}

export interface EmailConfig {
  enabled: boolean;
  smtp: {
    host: string;
    port: number;
    secure: boolean;
    user: string;
    pass: string;
  };
  to: string[];
  subject: string;
}

export interface TelegramConfig {
  enabled: boolean;
  botToken: string;
  chatId: string;
}

export interface AppConfig {
  crawl: CrawlConfig;
  match: MatchConfig;
  notify: NotifyConfig;
  output: {
    dir: string;
    format: 'csv' | 'excel' | 'both';
  };
  schedule: {
    enabled: boolean;
    crons: string[];
  };
}

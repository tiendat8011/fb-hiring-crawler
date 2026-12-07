import nodemailer from 'nodemailer';
import fs from 'fs';
import https from 'https';
import { JobPost, NotifyConfig } from '../types';
import { logger } from '../utils/logger';

export class Notifier {
  private config: NotifyConfig;

  constructor(config: NotifyConfig) {
    this.config = config;
  }

  async notify(posts: JobPost[], attachments: string[]): Promise<void> {
    if (posts.length === 0) {
      logger.info('No matching jobs found, skipping notification');
      return;
    }

    const promises: Promise<void>[] = [];

    if (this.config.email.enabled) {
      promises.push(this.sendEmail(posts, attachments));
    }

    if (this.config.telegram?.enabled) {
      promises.push(this.sendTelegram(posts));
    }

    await Promise.allSettled(promises);
  }

  private async sendEmail(posts: JobPost[], attachments: string[]): Promise<void> {
    const { smtp, to, subject } = this.config.email;

    if (!smtp.user || !smtp.pass) {
      logger.warn('Email SMTP credentials not configured, skipping email');
      return;
    }

    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: {
        user: smtp.user,
        pass: smtp.pass,
      },
    });

    const period = new Date().getHours() < 12 ? 'Sáng' : 'Tối';
    const date = new Date().toLocaleDateString('vi-VN');

    const html = this.buildEmailHTML(posts, period, date);

    const mailAttachments = attachments
      .filter(f => fs.existsSync(f))
      .map(f => ({
        filename: f.split('/').pop()!,
        path: f,
      }));

    try {
      await transporter.sendMail({
        from: `"FB Job Crawler" <${smtp.user}>`,
        to: to.join(','),
        subject: `${subject} - ${period} ${date} (${posts.length} jobs)`,
        html,
        attachments: mailAttachments,
      });
      logger.info(`Email sent to ${to.join(', ')}`);
    } catch (error) {
      logger.error('Failed to send email:', error);
    }
  }

  private buildEmailHTML(posts: JobPost[], period: string, date: string): string {
    const topJobs = posts.slice(0, 10);

    let html = `
    <div style="font-family: Arial, sans-serif; max-width: 700px; margin: 0 auto;">
      <h2 style="color: #1a73e8;">🔔 Job Alert - ${period} ${date}</h2>
      <p>Tìm thấy <strong>${posts.length}</strong> vị trí phù hợp với profile Backend Developer (Node.js/Go, 5 năm KN)</p>
      <hr style="border: 1px solid #e0e0e0;">
    `;

    for (const job of topJobs) {
      const scoreColor = job.matchScore >= 70 ? '#4caf50' : job.matchScore >= 50 ? '#ff9800' : '#9e9e9e';

      html += `
      <div style="margin: 15px 0; padding: 15px; border-left: 4px solid ${scoreColor}; background: #f9f9f9; border-radius: 4px;">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <strong style="font-size: 16px;">${job.role || 'N/A'}</strong>
          <span style="background: ${scoreColor}; color: white; padding: 2px 10px; border-radius: 12px; font-size: 13px;">${job.matchScore}%</span>
        </div>
        <p style="margin: 5px 0; color: #555;">
          🏢 ${job.companyName || job.author} &nbsp;|&nbsp;
          💰 ${job.salary} &nbsp;|&nbsp;
          📍 ${job.location || 'N/A'} &nbsp;|&nbsp;
          📅 ${job.experience || 'N/A'}
        </p>
        <p style="margin: 5px 0; color: #666; font-size: 13px;">
          🔧 ${job.techStack.join(', ') || 'N/A'}
        </p>
        <p style="margin: 5px 0; color: #666; font-size: 13px;">
          ✅ ${job.matchReasons.join(' | ')}
        </p>
        ${job.postUrl ? `<a href="${job.postUrl}" style="color: #1a73e8; text-decoration: none; font-size: 13px;">🔗 Xem bài viết →</a>` : ''}
      </div>
      `;
    }

    if (posts.length > 10) {
      html += `<p style="color: #666; text-align: center;">... và ${posts.length - 10} vị trí khác trong file đính kèm</p>`;
    }

    html += `
      <hr style="border: 1px solid #e0e0e0;">
      <p style="color: #999; font-size: 12px; text-align: center;">
        FB Job Crawler | Crawled at ${new Date().toLocaleString('vi-VN')}
      </p>
    </div>`;

    return html;
  }

  private async sendTelegram(posts: JobPost[]): Promise<void> {
    const { botToken, chatId } = this.config.telegram!;

    if (!botToken || !chatId) {
      logger.warn('Telegram config incomplete, skipping');
      return;
    }

    const period = new Date().getHours() < 12 ? 'Sáng' : 'Tối';
    const date = new Date().toLocaleDateString('vi-VN');

    let message = `🔔 *Job Alert - ${period} ${date}*\n`;
    message += `Tìm thấy *${posts.length}* vị trí phù hợp\n\n`;

    const topJobs = posts.slice(0, 5);
    for (const job of topJobs) {
      message += `*${job.role || 'N/A'}* (${job.matchScore}%)\n`;
      message += `🏢 ${job.companyName || job.author}\n`;
      message += `💰 ${job.salary} | 📍 ${job.location || 'N/A'}\n`;
      message += `🔧 ${job.techStack.join(', ') || 'N/A'}\n`;
      if (job.postUrl) message += `🔗 [Xem bài](${job.postUrl})\n`;
      message += `\n`;
    }

    if (posts.length > 5) {
      message += `... và ${posts.length - 5} vị trí khác`;
    }

    try {
      const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
      const body = JSON.stringify({
        chat_id: chatId,
        text: message,
        parse_mode: 'Markdown',
        disable_web_page_preview: true,
      });

      await new Promise<void>((resolve, reject) => {
        const req = https.request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' } }, (res) => {
          if (res.statusCode === 200) {
            logger.info('Telegram message sent');
            resolve();
          } else {
            reject(new Error(`Telegram API error: ${res.statusCode}`));
          }
        });
        req.on('error', reject);
        req.write(body);
        req.end();
      });
    } catch (error) {
      logger.error('Failed to send Telegram message:', error);
    }
  }
}

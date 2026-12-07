import ExcelJS from 'exceljs';
import fs from 'fs';
import path from 'path';
import { JobPost } from '../types';
import { logger } from '../utils/logger';

export class Reporter {
  private outputDir: string;
  private format: 'csv' | 'excel' | 'both';

  constructor(outputDir: string, format: 'csv' | 'excel' | 'both' = 'excel') {
    this.outputDir = outputDir;
    this.format = format;
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
  }

  async generate(posts: JobPost[]): Promise<string[]> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const period = new Date().getHours() < 12 ? 'morning' : 'evening';
    const files: string[] = [];

    if (this.format === 'excel' || this.format === 'both') {
      const excelPath = path.join(this.outputDir, `jobs-${timestamp}-${period}.xlsx`);
      await this.generateExcel(posts, excelPath);
      files.push(excelPath);
    }

    if (this.format === 'csv' || this.format === 'both') {
      const csvPath = path.join(this.outputDir, `jobs-${timestamp}-${period}.csv`);
      this.generateCSV(posts, csvPath);
      files.push(csvPath);
    }

    return files;
  }

  private async generateExcel(posts: JobPost[], filePath: string): Promise<void> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'FB Job Crawler';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Job Listings', {
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    // Define columns
    sheet.columns = [
      { header: '#', key: 'index', width: 5 },
      { header: 'Score', key: 'matchScore', width: 8 },
      { header: 'Company', key: 'companyName', width: 25 },
      { header: 'Role', key: 'role', width: 30 },
      { header: 'Salary', key: 'salary', width: 20 },
      { header: 'Experience', key: 'experience', width: 15 },
      { header: 'Tech Stack', key: 'techStack', width: 35 },
      { header: 'Location', key: 'location', width: 15 },
      { header: 'Contact', key: 'contactInfo', width: 30 },
      { header: 'Match Reasons', key: 'matchReasons', width: 35 },
      { header: 'Group', key: 'groupName', width: 20 },
      { header: 'Author', key: 'author', width: 20 },
      { header: 'Posted', key: 'postedAt', width: 18 },
      { header: 'Post Link', key: 'postUrl', width: 50 },
      { header: 'Content Preview', key: 'content', width: 60 },
    ];

    // Style header row
    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF4472C4' },
    };
    headerRow.alignment = { vertical: 'middle', horizontal: 'center' };

    // Add data
    posts.forEach((post, idx) => {
      const row = sheet.addRow({
        index: idx + 1,
        matchScore: post.matchScore,
        companyName: post.companyName || post.author,
        role: post.role || 'N/A',
        salary: post.salary,
        experience: post.experience || 'N/A',
        techStack: post.techStack.join(', '),
        location: post.location || 'N/A',
        contactInfo: post.contactInfo,
        matchReasons: post.matchReasons.join(' | '),
        groupName: post.groupName,
        author: post.author,
        postedAt: post.postedAt,
        postUrl: post.postUrl,
        content: post.content.substring(0, 300) + (post.content.length > 300 ? '...' : ''),
      });

      // Color score cells
      const scoreCell = row.getCell('matchScore');
      if (post.matchScore >= 70) {
        scoreCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF92D050' } };
      } else if (post.matchScore >= 50) {
        scoreCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFC000' } };
      }

      // Make post URL a hyperlink
      const urlCell = row.getCell('postUrl');
      if (post.postUrl) {
        urlCell.value = { text: 'Open Post', hyperlink: post.postUrl };
        urlCell.font = { color: { argb: 'FF0563C1' }, underline: true };
      }

      row.alignment = { vertical: 'top', wrapText: true };
    });

    // Auto-filter
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: posts.length + 1, column: 15 },
    };

    await workbook.xlsx.writeFile(filePath);
    logger.info(`Excel report saved: ${filePath}`);
  }

  private generateCSV(posts: JobPost[], filePath: string): void {
    const headers = [
      'Score', 'Company', 'Role', 'Salary', 'Experience',
      'Tech Stack', 'Location', 'Contact', 'Match Reasons',
      'Group', 'Author', 'Posted', 'Post Link',
    ];

    const rows = posts.map(post => [
      post.matchScore,
      this.csvEscape(post.companyName || post.author),
      this.csvEscape(post.role),
      this.csvEscape(post.salary),
      this.csvEscape(post.experience),
      this.csvEscape(post.techStack.join(', ')),
      this.csvEscape(post.location),
      this.csvEscape(post.contactInfo),
      this.csvEscape(post.matchReasons.join(' | ')),
      this.csvEscape(post.groupName),
      this.csvEscape(post.author),
      this.csvEscape(post.postedAt),
      this.csvEscape(post.postUrl),
    ].join(','));

    const csv = [headers.join(','), ...rows].join('\n');
    // Add BOM for Excel to handle Vietnamese chars properly
    fs.writeFileSync(filePath, '\uFEFF' + csv, 'utf-8');
    logger.info(`CSV report saved: ${filePath}`);
  }

  private csvEscape(value: string): string {
    if (!value) return '';
    if (value.includes(',') || value.includes('"') || value.includes('\n')) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  }
}

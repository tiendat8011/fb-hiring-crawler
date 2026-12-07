import { JobPost, MatchConfig } from '../types';
import { logger } from '../utils/logger';

export class JobMatcher {
  private config: MatchConfig;

  constructor(config: MatchConfig) {
    this.config = config;
  }

  /**
   * Process all posts: filter recruitment posts, extract info, score match
   */
  matchAll(posts: JobPost[]): JobPost[] {
    logger.info(`Matching ${posts.length} posts against profile...`);

    const matched: JobPost[] = [];

    for (const post of posts) {
      // Step 1: Is this a job posting?
      if (!this.isJobPosting(post.content)) continue;

      // Step 2: Extract structured info
      this.extractJobInfo(post);

      // Step 3: Check exclusions
      if (this.isExcluded(post.content)) continue;

      // Step 4: Score match
      post.matchScore = this.calculateScore(post);
      post.matchReasons = this.getMatchReasons(post);

      if (post.matchScore >= this.config.minMatchScore) {
        matched.push(post);
      }
    }

    // Sort by match score descending
    matched.sort((a, b) => b.matchScore - a.matchScore);

    logger.info(`Found ${matched.length} matching jobs out of ${posts.length} posts`);
    return matched;
  }

  private isJobPosting(content: string): boolean {
    const lower = content.toLowerCase();
    return this.config.keywords.some(kw => lower.includes(kw.toLowerCase()));
  }

  private isExcluded(content: string): boolean {
    const lower = content.toLowerCase();
    return this.config.excludeKeywords.some(kw => lower.includes(kw.toLowerCase()));
  }

  private extractJobInfo(post: JobPost): void {
    const content = post.content;
    const lower = content.toLowerCase();

    // Extract company name
    post.companyName = this.extractCompany(content);

    // Extract role
    post.role = this.extractRole(content);

    // Extract salary
    post.salary = this.extractSalary(content);

    // Extract experience requirement
    post.experience = this.extractExperience(content);

    // Extract tech stack
    post.techStack = this.extractTechStack(lower);

    // Extract location
    post.location = this.extractLocation(content);

    // Extract contact info
    post.contactInfo = this.extractContact(content);
  }

  private extractCompany(content: string): string {
    // Common patterns in Vietnamese job posts
    const patterns = [
      /(?:công ty|company|cty)[:\s]+([^\n,.]{3,50})/i,
      /(?:tại|at)\s+(?:công ty|company)?\s*([^\n,.]{3,50})/i,
      /(?:^|\n)\s*([A-Z][A-Za-z\s&.]+(?:Co\.|Corp|Inc|Ltd|Technology|Software|Solutions|Tech|Group|Vietnam))/m,
      /(?:^|\n)\s*((?:Công ty|CTY)\s+[^\n]{3,60})/m,
    ];

    for (const pattern of patterns) {
      const match = content.match(pattern);
      if (match) return match[1].trim();
    }

    // Use author as fallback
    return '';
  }

  private extractRole(content: string): string {
    const patterns = [
      /(?:vị trí|position|role|chức danh|tuyển|recruit)[:\s]+([^\n]{3,80})/i,
      /(?:tuyển dụng|cần tuyển|looking for|hiring)[:\s]+([^\n]{3,80})/i,
      /(?:^|\n)\s*(?:[\d.]+\s*)?(?:vị trí|position)[:\s]*([^\n]{3,80})/im,
      /((?:senior|junior|mid|lead|principal)?\s*(?:backend|back-end|fullstack|full-stack|software)\s*(?:developer|engineer|dev))/i,
      /((?:lập trình viên|kỹ sư)\s+[^\n,.]{3,50})/i,
    ];

    for (const pattern of patterns) {
      const match = content.match(pattern);
      if (match) return match[1].trim();
    }
    return '';
  }

  private extractSalary(content: string): string {
    const patterns = [
      /(?:lương|salary|mức lương|thu nhập|income|offer)[:\s]*([^\n]{3,80})/i,
      /(\d+[\s]*[-–~]\s*\d+\s*(?:triệu|tr|million|M|USD|\$))/i,
      /((?:up to|từ|from|tới|to)\s*\$?\d+[,.]?\d*\s*(?:k|K|USD|\$|triệu|tr|M)?(?:\s*[-–~]\s*\$?\d+[,.]?\d*\s*(?:k|K|USD|\$|triệu|tr|M)?)?)/i,
      /(\$\d+[,.]?\d*\s*[-–~]\s*\$?\d+[,.]?\d*)/i,
    ];

    for (const pattern of patterns) {
      const match = content.match(pattern);
      if (match) return match[1].trim();
    }
    return 'Không rõ';
  }

  private extractExperience(content: string): string {
    const patterns = [
      /(\d+\+?\s*(?:năm|year|yr)s?\s*(?:kinh nghiệm|experience|exp)?)/i,
      /(?:kinh nghiệm|experience|exp)[:\s]*(\d+\+?\s*(?:năm|year|yr)s?)/i,
      /(?:yêu cầu|require)[:\s]*.*?(\d+\+?\s*(?:năm|year))/i,
    ];

    for (const pattern of patterns) {
      const match = content.match(pattern);
      if (match) return match[1].trim();
    }
    return '';
  }

  private extractTechStack(lower: string): string[] {
    const allTech = [
      'node.js', 'nodejs', 'node', 'go', 'golang', 'python', 'java', 'rust', 'c#', '.net',
      'typescript', 'javascript', 'react', 'vue', 'angular', 'nextjs', 'next.js',
      'nestjs', 'express', 'fastify', 'koa', 'gin', 'fiber', 'echo',
      'postgresql', 'postgres', 'mysql', 'mongodb', 'redis', 'elasticsearch',
      'kafka', 'rabbitmq', 'grpc', 'graphql', 'rest api', 'restful',
      'docker', 'kubernetes', 'k8s', 'aws', 'gcp', 'azure',
      'microservices', 'ci/cd', 'jenkins', 'github actions',
      'solidity', 'blockchain', 'web3',
    ];

    return allTech.filter(tech => lower.includes(tech));
  }

  private extractLocation(content: string): string {
    const patterns = [
      /(?:địa điểm|location|nơi làm việc|office|văn phòng)[:\s]*([^\n]{3,60})/i,
      /((?:hà nội|hanoi|hcm|tp\.?\s*hcm|hồ chí minh|đà nẵng|da nang|remote|onsite|hybrid))/i,
    ];

    for (const pattern of patterns) {
      const match = content.match(pattern);
      if (match) return match[1].trim();
    }
    return '';
  }

  private extractContact(content: string): string {
    const patterns = [
      /(?:liên hệ|contact|cv|ứng tuyển|apply)[:\s]*([^\n]{3,100})/i,
      /([\w.+-]+@[\w-]+\.[\w.]+)/i,
      /(?:zalo|telegram|phone|sdt|số điện thoại)[:\s]*([\d\s.+-]{8,15})/i,
    ];

    const contacts: string[] = [];
    for (const pattern of patterns) {
      const match = content.match(pattern);
      if (match) contacts.push(match[1].trim());
    }
    return contacts.join(' | ');
  }

  private calculateScore(post: JobPost): number {
    let score = 0;

    // Role match (0-40 points)
    const roleLower = (post.role + ' ' + post.content).toLowerCase();
    const roleMatches = this.config.targetRoles.filter(r => roleLower.includes(r));
    score += Math.min(roleMatches.length * 10, 40);

    // Tech stack match (0-40 points)
    const techMatches = post.techStack.filter(t =>
      this.config.targetTechStack.some(target => t.includes(target) || target.includes(t))
    );
    score += Math.min(techMatches.length * 8, 40);

    // Experience match (0-20 points)
    if (post.experience) {
      const expMatch = post.experience.match(/(\d+)/);
      if (expMatch) {
        const reqExp = parseInt(expMatch[1]);
        if (reqExp >= this.config.minExperience && reqExp <= this.config.maxExperience) {
          score += 20;
        } else if (reqExp < this.config.minExperience) {
          score += 10; // Still okay, overqualified
        }
      }
    } else {
      score += 5; // No exp requirement stated, could be open
    }

    return Math.min(score, 100);
  }

  private getMatchReasons(post: JobPost): string[] {
    const reasons: string[] = [];
    const contentLower = (post.role + ' ' + post.content).toLowerCase();

    const roleMatches = this.config.targetRoles.filter(r => contentLower.includes(r));
    if (roleMatches.length > 0) reasons.push(`Role: ${roleMatches.join(', ')}`);

    const techMatches = post.techStack.filter(t =>
      this.config.targetTechStack.some(target => t.includes(target) || target.includes(t))
    );
    if (techMatches.length > 0) reasons.push(`Tech: ${techMatches.join(', ')}`);

    if (post.experience) reasons.push(`Exp: ${post.experience}`);

    return reasons;
  }
}

# FB Job Crawler

Thu thập bài đăng tuyển từ Facebook Groups, lọc vị trí Backend Developer (Node.js/Go, 5 năm KN), xuất Excel và gửi email thông báo.

## Setup

```bash
# 1. Install dependencies
npm install

# 2. Config environment
cp .env.example .env
# Edit .env with your credentials
```

### Cấu hình .env

| Variable | Mô tả |
|----------|--------|
| `FB_EMAIL` | Email Facebook (dùng cho lần login đầu) |
| `FB_PASSWORD` | Password Facebook |
| `SMTP_USER` | Gmail address |
| `SMTP_PASS` | Gmail App Password ([tạo tại đây](https://myaccount.google.com/apppasswords)) |
| `EMAIL_TO` | Email nhận thông báo (phân cách bằng dấu phẩy) |
| `TELEGRAM_BOT_TOKEN` | (Optional) Telegram Bot Token |
| `TELEGRAM_CHAT_ID` | (Optional) Telegram Chat ID |

## Usage

```bash
# Login Facebook lần đầu (mở browser, lưu cookies)
npm run login

# Chạy 1 lần (scrape + match + report + email)
npm run run

# Chạy daemon (cron 9h sáng + 9h tối)
npm run daemon

# Daemon + chạy ngay lần đầu
npm run daemon:now
```

## Output

- Excel files: `output/jobs-YYYY-MM-DDTHH-mm-ss-{morning|evening}.xlsx`
- Logs: `logs/combined.log`, `logs/error.log`
- Cookies: `cookies.json` (auto-saved after login)

## Cấu trúc Excel

| Cột | Mô tả |
|-----|--------|
| Score | Điểm match (0-100) với profile |
| Company | Tên công ty |
| Role | Vị trí tuyển |
| Salary | Mức lương |
| Experience | Yêu cầu kinh nghiệm |
| Tech Stack | Công nghệ yêu cầu |
| Location | Địa điểm |
| Contact | Thông tin liên hệ |
| Post Link | Link bài viết gốc |

## Custom Config

Tạo `config.json` tại root để override cấu hình mặc định:

```json
{
  "crawl": {
    "groups": [
      { "url": "https://www.facebook.com/groups/xxx", "name": "My Group" }
    ],
    "scrollLimit": 50
  },
  "match": {
    "targetRoles": ["backend", "golang", "node.js"],
    "minMatchScore": 40
  },
  "schedule": {
    "crons": ["0 9 * * *", "0 21 * * *"]
  }
}
```

## Architecture

```
src/
├── config/       # Config loader (config.json + .env)
├── scraper/      # Facebook Playwright scraper
├── matcher/      # Job matching & scoring engine
├── reporter/     # Excel/CSV generator + Email/Telegram notifier
├── scheduler/    # Cron scheduler
├── types/        # TypeScript types
├── utils/        # Logger, post store (dedup)
└── index.ts      # Main entry point
```

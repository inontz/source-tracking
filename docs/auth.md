# Authentication

หน้าlogin มีจุดเริ่มต้นเดียว: ปุ่ม **เข้าสู่ระบบ** บนหน้าแรกจะพาไป `/login` ทั้งฟอร์ม username/password และปุ่ม GitLab OAuth อยู่ในหน้านั้น (ไม่มีปุ่ม login ซ้ำที่ header หรือ hero)

## username / password

Better Auth เปิด `emailAndPassword` โดยเก็บ user และ account ใน SQLite ตารางเดิมที่แอปใช้ (`user`, `session`, `account`, `verification`) รหัสผ่านถูก hash ก่อนบันทึก

บัญชีทดลอง (mock) สำหรับใช้งานในเครื่อง:

```
email:    demo@source.local
password: demo12345
```

สร้างหรือเช็คบัญชีซ้ำได้ด้วยคำสั่งที่รันได้หลายรอบโดยไม่ซ้ำข้อมูล:

```bash
bun scripts/seed-demo.ts
```

ค่าเริ่มต้นอ่านจาก `DEMO_EMAIL` / `DEMO_PASSWORD` ได้ (ดู `.env.example`)

## GitLab OAuth

- ตั้ง `GITLAB_CLIENT_ID` และ `GITLAB_CLIENT_SECRET` ใน `.env` ( credential อยู่ที่นี่ ไม่ต้องใส่ในโค้ด )
- ลงทะเบียน redirect URI: `<BETTER_AUTH_URL>/api/auth/callback/gitlab`
- ปุ่ม **เข้าสู่ระบบด้วย GitLab** จะแสดงในหน้า `/login` ก็ต่อเมื่อ env ทั้งสองตัวมีค่า
- scope ที่ขอ: `read_api`, `read_repository` และ token ที่ได้จะถูกเก็บในตาราง `account` เพื่อใช้ clone repository ไม่ต้องวาง PAT ซ้ำ

`GITLAB_BASE_URL` หรือ entry เดียวใน `OAUTH_CLIENTS` ใช้ชี้ไปยัง self-hosted GitLab ได้ (ดู README หัวข้อ *self-hosted GitLab*)

ถ้าไม่ได้ล็อกอินด้วย OAuth แต่กรอก URL ของ self-hosted GitLab มาหน้าเตรียมสแกนจะใช้ **host จาก URL นั้นเป็น OAuth base URL** (`/api/connect/gitlab/start?instance=<host>`) และใช้ credential จาก `.env` / `OAUTH_CLIENTS` ของ host นั้น

Better Auth ยอมรับ origin จาก `PUBLIC_BASE_URL`, `BETTER_AUTH_URL` และ `localhost:<PORT>` (รวม origin จาก request) จึงล็อกอินได้ทั้งผ่าน domain สาธารณะและ LAN/IP ในเครื่องพัฒนา

## Session

- middleware กัน `/dashboard`, `/new`, `/scans` สำหรับคนยังไม่ล็อกอิน แล้ว redirect กลับ `/`
- ทุก page/API เรียก `getSession()` ตรวจซ้ำฝั่ง server อีกครั้ง
- ออกจากระบบได้จากเมนูผู้ใช้มุมล่างซ้ายของ sidebar (`signOut()` จาก `authClient`)

## ตั้งค่าสำคัญ

| ตัวแปร | ความหมาย |
| --- | --- |
| `BETTER_AUTH_SECRET` | ใช้เซ็น session และเข้ารหัสข้อมูล login — ตั้งค่าจริงก่อน production (ถ้าไม่ตั้งจะใช้ค่า fallback สำหรับ development) |
| `BETTER_AUTH_URL` | base URL สำหรับ OAuth callback (default `PUBLIC_BASE_URL` หรือ `http://localhost:4173`) |
| `GITLAB_CLIENT_ID` / `GITLAB_CLIENT_SECRET` | เปิดปุ่ม GitLab OAuth |
| `SESSION_TTL_MS` | อายุ session (default 30 วัน) |

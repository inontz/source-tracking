# Source Tracking

เว็บแอปสำหรับตรวจสอบความปลอดภัยของ source code จาก GitHub / GitLab — ตั้งแต่สแกนโค้ดเบื้องต้น ไปจนถึงจำลองการ build container บน Docker host ระยะไกล แล้วสแกนช่องโหว่ใน image นั้น พร้อมแดชบอร์ดและรายงานที่ดาวน์โหลดได้

![dashboard](docs/dashboard.png)

## ความสามารถ

| ขั้นตอน | เครื่องมือ | สิ่งที่ตรวจ |
| --- | --- | --- |
| Repository checkout | `git` | clone แบบ shallow ตาม branch/tag ที่เลือก |
| Secret detection | `gitleaks` | API key, token, รหัสผ่านที่ commit ลง repo |
| Static analysis (SAST) | `semgrep` (`p/default`, `p/secrets`) | ช่องโหว่ในโค้ด เช่น injection, auth bypass |
| Dependency scan | `trivy fs` | CVE ใน dependency (lockfile ที่ถูกต้อง) |
| Misconfiguration | `trivy config` | Dockerfile, Terraform, Kubernetes, GitHub Actions |
| Container build | `docker` (remote) | build image จาก Dockerfile จริง |
| Container image scan | `trivy image` | CVE ใน OS packages และ libraries ภายใน image |

### ระดับการสแกน

- **เร็ว (quick)** — secrets + SAST
- **มาตรฐาน (standard)** — เพิ่ม dependency + misconfiguration
- **เต็มรูปแบบ (full)** — เพิ่ม build container และสแกน image

## เริ่มใช้งาน

### สแตกที่ใช้

- **Next.js 15** (App Router, React 19) — UI และ API routes อยู่ในโปรเจกต์เดียว
- **Bun** — runtime, package manager และตัวรัน production
- **shadcn/ui (Base UI) + Tailwind CSS 4** — คอมโพเนนต์ UI ใช้ preset `b3lEPbc7F` (`base-lyra`, `taupe`, `remixicon`, `jetbrains-mono`)
- **Confluence UI registry** — เพิ่ม `@confluence` ใน `components.json` และติดตั้งชุด UI หลักไว้ที่ `components/ui/confluence/` (button, card, badge, dialog, dropdown-menu, checkbox, avatar, breadcrumb, empty-state, form-field, progress-tracker, code-block, pagination) ใช้ได้ด้วย `npx shadcn@latest add @confluence/<name>`
- **StatusBadge** — port มาจาก Badge ของ [Confluence UI / Affect UI](https://confluence-ui.vercel.app/components/badge) (MIT) ปรับสีให้ใช้ token ของธีมนี้
- **node:sqlite** — ฐานข้อมูลในตัว ไม่ต้องมี service แยก

### สิ่งที่ต้องมี

- Bun **1.4+**
- `git`, `trivy`, `semgrep`, `gitleaks` ใน `PATH`
- Docker CLI ที่เชื่อมต่อ Docker engine ได้ (ดูหัวข้อ Remote Docker)

ติดตั้งเครื่องมือสแกน (ตัวอย่าง Linux):

```bash
# trivy
curl -sSL https://github.com/aquasecurity/trivy/releases/latest/download/trivy_*_Linux-64bit.tar.gz | tar xz trivy
sudo install -m755 trivy /usr/local/bin/

# gitleaks
curl -sSL https://github.com/gitleaks/gitleaks/releases/latest/download/gitleaks_*_linux_x64.tar.gz | tar xz gitleaks
sudo install -m755 gitleaks /usr/local/bin/

# semgrep
pip install semgrep
```

### รันเซิร์ฟเวอร์

```bash
bun install
bun run dev        # โหมดพัฒนา http://localhost:4173
```

โปรดักชัน:

```bash
bun run build
bun run start      # หรือรัน standalone: bun .next/standalone/server.js
```

> ถ้ารัน `bun run build` ขณะที่ `bun run dev` ยังเปิดอยู่ ต้อง restart dev อีกครั้ง เพราะ build เขียนทับ `.next`

## เข้าสู่ระบบ

หน้าแรกมีปุ่ม **เข้าสู่ระบบ** เพียงจุดเดียว จะไปที่ `/login` ซึ่งรวมทั้งฟอร์ม username/password และปุ่ม GitLab OAuth ไว้ในหน้าเดียว (ปุ่ม GitLab แสดงก็ต่อเมื่อตั้ง credential ใน `.env`)

- **username/password** — Better Auth เก็บรหัสผ่านแบบ hash ใน SQLite ตาราง `user`/`account`
- **GitLab OAuth** — ใช้ `GITLAB_CLIENT_ID` / `GITLAB_CLIENT_SECRET` จาก `.env`  callback คือ `<BETTER_AUTH_URL>/api/auth/callback/gitlab`
- **บัญชีทดลอง** (mock): `demo@source.local` / `demo12345` — สร้างหรือเช็คซ้ำได้ด้วย `bun scripts/seed-demo.ts` (idempotent)

รายละเอียดเพิ่มเติมดูที่ [docs/auth.md](docs/auth.md)

## สแกน repository

หน้า **สแกนใหม่** ใช้ combobox ช่องเดียวสำหรับ repository: เลือกจากรายการที่แบ่งกลุ่มตาม provider (GitHub / GitLab) หรือพิมพ์ URL ของ repo อื่นลงช่องเดียวกันได้เลย

กด **ตรวจสอบและเริ่มสแกน** จะมี Dialog ขึ้นมาเช็คความพร้อมก่อนเริ่มจริง:

- แต่ละขั้นตอน (ติดต่อ provider → การยืนยันตัวตน → สิทธิ์เข้าถึง → visibility) แสดง spinner ขณะเช็ค แล้วเปลี่ยนเป็น Badge ผ่าน/ไม่ผ่านตามผล
- ถ้าไม่ได้เข้าสู่ระบบด้วย OAuth ระบบจะใช้ **OAuth base URL จาก host ของ repository ที่กรอก** เช่น `https://gitlab.nhealth-asia.com` — ปุ่ม OAuth จะพาไป `/api/connect/<provider>/start?instance=<host>`
- หรือเลือกใส่ Personal Access Token แล้วกด "ตรวจใหม่"
- ปุ่ม **เริ่มสแกน** จะเปิดก็ต่อเมื่อผ่านการตรวจสอบ
- ขณะโหลดรายการ repository จะแสดง skeleton และระหว่างรอผลจะแสดง spinner

ระหว่างที่สแกนอยู่ หน้ารายงานจะอัปเดต progress แบบ realtime ผ่าน SSE (และมี polling สำรอง) หลังเสร็จจะแสดงสถานะ (เสร็จ/ล้มเหลว/ยกเลิก), ข้อความ error ถ้ามี และลำดับเหตุการณ์ของการสแกน — ไม่ปล่อยหน้าว่างเปล่าเมื่อสแกนไม่สำเร็จ

## รันบน Docker

```bash
cp .env.example .env    # หรือสร้าง .env เองตามหัวข้อ Private repositories
docker compose up -d --build
docker compose logs -f
```

เปิดที่ `http://<host>:4173`

### สิ่งที่ compose จัดการให้

- mount `/var/run/docker.sock` เพื่อให้แอป build/save image บนเครื่องนั้นได้
- volume `scan-data` เก็บฐานข้อมูลและ workspace ไว้ถาวร
- `restart: unless-stopped` + healthcheck ที่ยิง `/api/health`
- build แบบ multi-stage ด้วย Bun: `bun install` → `next build` → standalone
- entrypoint จะพา user `bun` เข้ากลุ่มของ docker socket ก่อนเริ่มทำงาน — แอปจึง**ไม่รันเป็น root** (ตรวจได้จาก process `bun server.js` เป็น uid 1000)

### ตัวแปรใน `.env`

```env
APP_PORT=4173
PUBLIC_BASE_URL=https://your-domain

GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GITLAB_CLIENT_ID=
GITLAB_CLIENT_SECRET=

# ทางเลือกสำรอง
GITHUB_TOKEN=
GITLAB_TOKEN=

# ตั้งครั้งเดียวแล้วเก็บไว้ — ใช้เข้ารหัส token ในฐานข้อมูล
TOKEN_SECRET=

# Better Auth (login แบบ username/password + OAuth)
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=https://your-domain
```

> เข้ารหัสคีย์: ถ้าไม่ตั้ง `TOKEN_SECRET` ระบบจะสร้างไฟล์ `data/.token-key` ให้อัตโนมัติ
> ถ้า volume หาย คีย์จะหายตาม ทำให้ token ที่เก็บไว้ใช้ไม่ได้ (ต้องเชื่อมต่อใหม่)

### คำสั่งที่มีประโยชน์

```bash
docker compose ps                 # สถานะ + health
docker compose logs -f            # ดู log
docker compose restart            # รีสตาร์ท
docker compose down               # หยุด (ข้อมูลยังอยู่)
docker compose down -v            # หยุดและลบข้อมูลทั้งหมด
docker compose up -d --build      # build ใหม่หลังแก้โค้ด
```

## Remote Docker

แอปไม่ได้ build บนเครื่องที่รันเซิร์ฟเวอร์ แต่ส่งงาน build/save ไปยัง Docker host ที่กำหนดผ่าน `DOCKER_HOST`

```bash
DOCKER_HOST=ssh://root@192.168.1.14 bun run start   # build บนเครื่องอื่นผ่าน ssh
DOCKER_HOST=tcp://192.168.1.14:2376 bun run start   # หรือ TCP + TLS
```

- ต้องตั้ง SSH key ให้ `root@192.168.1.14` แบบไม่ต้องใส่รหัสผ่าน (หรือใช้ `tcp://` ถ้าเปิด Docker API)
- ตรวจสอบว่าพร้อมใช้งานได้ที่ endpoint `GET /api/health` หรือ badge มุมล่างซ้ายของ UI
- `full` mode ใช้ legacy builder (`DOCKER_BUILDKIT=0`) เพื่อให้ทำงานได้กับ host ที่ไม่มี buildx

## Private repositories

มี 3 วิธี เรียงตามความสะดวก:

### 1. OAuth (แนะนำ) — ผู้ใช้ไม่ต้องสร้าง token เอง

ลงทะเบียน OAuth App **ครั้งเดียวต่อ provider** แล้วผู้ใช้แค่กด "เชื่อมต่อ"

**GitHub** → Settings → Developer settings → OAuth Apps → New OAuth App
- Homepage URL: `https://your-host`
- Authorization callback URL: `https://your-host/auth/github/callback`

**GitLab** → Preferences → Applications → New application
- Redirect URI: `https://your-host/auth/gitlab/callback`
- Scopes: `read_api`, `read_repository`
- ต้องเปิด Confidential + PKCE

```bash
PUBLIC_BASE_URL=https://your-host \
GITHUB_CLIENT_ID=xxx GITHUB_CLIENT_SECRET=xxx \
GITLAB_CLIENT_ID=yyy GITLAB_CLIENT_SECRET=yyy \
bun run start
```

จากนั้นในหน้า "สแกนใหม่" จะมีปุ่ม **เชื่อมต่อ** ต่อ provider — พอกดแล้วกลับมาหน้าเดิม บัญชีจะผูกกับเบราว์เซอร์นั้นและใช้ซ้ำได้

### self-hosted GitLab / GitHub Enterprise

endpoint ของ OAuth **derive จาก host ของ repo ที่จะสแกน** — ไม่ได้ hardcode เป็น gitlab.com
ถ้าใส่ `https://gitlab.acme.com/team/proj` ระบบจะคุยกับ `gitlab.acme.com` เอง

ตัวแปร `GITLAB_CLIENT_ID/SECRET` ใช้กับ gitlab.com เท่านั้น (กันการส่ง client id ข้ามเครื่อง)
เครื่อง self-hosted ลงทะเบียน OAuth App ของตัวเอง แล้วตั้ง **อย่างใดอย่างหนึ่ง**:

```bash
# วิธีที่ 1 (ชัดเจนที่สุด): ระบุ host ตรง ๆ
GITLAB_BASE_URL=https://gitlab.acme.com

# วิธีที่ 2: ใส่ใน OAUTH_CLIENTS — ถ้ามี entry เดียว ระบบจะใช้ host นั้นเป็น
# instance หลักให้อัตโนมัติ (ทั้ง login และการสแกน)
OAUTH_CLIENTS='{"gitlab.acme.com":{"clientId":"xxx","clientSecret":"yyy"}}'

# internal HTTP instance
OAUTH_CLIENTS='{"gitlab.internal:8080":{"clientId":"xxx","clientSecret":"yyy","baseUrl":"http://gitlab.internal:8080"}}'
```

> ถ้าตั้งทั้งสองอย่าง `GITLAB_BASE_URL` มีสิทธิ์เหนือกว่า
> `clientId`/`clientSecret` ใน `OAUTH_CLIENTS` จะถูกใช้เป็น credential ของ instance นั้น
> แม้ไม่ได้ตั้ง `GITLAB_CLIENT_ID/SECRET` ก็ตาม

หรือจะกด **เชื่อมต่อ self-hosted GitLab / GitHub Enterprise** ในหน้า "สแกนใหม่" แล้วกรอก host ก็ได้
(repository ต้องเป็น http/https ตามที่เครื่องนั้นให้บริการ)

> GitLab ออก token อายุ 2 ชั่วโมง แอปจะ refresh ให้อัตโนมัติก่อนหมดอายุ และหมุน refresh token ตามที่ GitLab กำหนด
> ถ้า refresh ไม่ได้ (ถูกเพิกถอน) ระบบจะแจ้งให้เชื่อมต่อใหม่

### 2. Personal Access Token ต่อครั้ง

ในหน้า "สแกนใหม่" เปิดหัวข้อ *หรือใช้ Personal Access Token ด้วยตัวเอง* แล้ววาง token
- GitHub: scope `repo`
- GitLab: scope `read_repository`

token จะอยู่ในหน่วยความจำจน clone เสร็จ แล้วถูกทิ้ง — ไม่ลงฐานข้อมูล ไม่โผล่ใน log

### 3. Token ระดับเซิร์ฟเวอร์

```bash
GITHUB_TOKEN=ghp_xxx GITLAB_TOKEN=glpat_yyy bun run start
```

ใช้เป็นค่าเริ่มต้นของทุกคนบนเซิร์ฟเวอร์ เหมาะกับ setup ที่มี service account

### ลำดับความสำคัญ

token ที่กรอกมากับคำขอ → OAuth ที่เชื่อมไว้ในเบราว์เซอร์ → token ของเซิร์ฟเวอร์

## การเก็บ token อย่างปลอดภัย

- token ของ OAuth ถูกเข้ารหัสด้วย **AES-256-GCM** ก่อนลงฐานข้อมูล
- คีย์ derive จาก `TOKEN_SECRET` (ถ้าไม่ตั้ง จะสร้างครั้งเดียวเก็บที่ `data/.token-key` สิทธิ์ `0600`)
- token ถูกส่งเข้า git ผ่าน credential helper ที่อ่านจาก environment variable — ไม่อยู่ใน command line และไม่ถูกเขียนลง `.git/config`
- ทุกข้อความ error และ log ถูก scrub token ออกก่อนบันทึก
- OAuth ใช้ `state` กัน CSRF, GitLab ใช้ PKCE (S256), และ state ใช้ได้ครั้งเดียว


## การตั้งค่า

ตั้งค่าผ่าน environment variable:

| ตัวแปร | ค่าเริ่มต้น | ความหมาย |
| --- | --- | --- |
| `PORT` | `4173` | พอร์ตของเว็บ |
| `HOST` | `0.0.0.0` | interface ที่ bind |
| `DOCKER_HOST` | `unix:///var/run/docker.sock` | Docker host สำหรับ build (`unix://`, `ssh://`, `tcp://`) |
| `SCAN_DATA_DIR` | `./data` | ที่เก็บ SQLite และ workspace ชั่วคราว |
| `MAX_CONCURRENT_SCANS` | `2` | จำนวน scan ที่รันพร้อมกัน |
| `CLONE_TIMEOUT_MS` | `600000` | timeout ของการ clone |
| `SCAN_TIMEOUT_MS` | `1800000` | timeout ต่อขั้นตอนสแกน |
| `BUILD_TIMEOUT_MS` | `2700000` | timeout ของ docker build |
| `TRIVY_BIN` / `SEMGREP_BIN` / `GITLEAKS_BIN` / `DOCKER_BIN` | ชื่อคำสั่ง | path ของเครื่องมือ |
| `PUBLIC_BASE_URL` | จาก request | URL สาธารณะ ใช้สร้าง OAuth redirect URI |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | — | OAuth App ของ GitHub |
| `GITLAB_CLIENT_ID` / `GITLAB_CLIENT_SECRET` | — | OAuth App ของ GitLab |
| `GITHUB_BASE_URL` / `GITLAB_BASE_URL` | `https://github.com` / `https://gitlab.com` | สำหรับ self-hosted |
| `TOKEN_SECRET` | สร้างอัตโนมัติ | คีย์เข้ารหัส token ที่เก็บในฐานข้อมูล |
| `BETTER_AUTH_SECRET` | development fallback | คีย์เซ็น session / เข้ารหัสข้อมูล login (ตั้งจริงก่อน production) |
| `BETTER_AUTH_URL` | `PUBLIC_BASE_URL` หรือ `http://localhost:4173` | base URL สำหรับ callback ของ Better Auth |
| `DEMO_EMAIL` / `DEMO_PASSWORD` | `demo@source.local` / `demo12345` | บัญชีทดลองที่ `scripts/seed-demo.ts` สร้าง |
| `SESSION_TTL_MS` | 30 วัน | อายุของ session ที่ผูกบัญชี OAuth |
| `GITHUB_TOKEN` / `GITLAB_TOKEN` | — | token ระดับเซิร์ฟเวอร์ (สำรอง) |

## API

| Method | Path | คำอธิบาย |
| --- | --- | --- |
| `GET` | `/api/health` | สถานะเซิร์ฟเวอร์ + Docker host + OAuth ที่ตั้งไว้ |
| `GET` | `/api/repos` | repository ที่บัญชีที่ล็อกอินเข้าถึงได้ (แบ่งตาม provider) |
| `POST` | `/api/repos/check` | ตรวจสอบความพร้อมก่อนสแกน `{ repoUrl, token? }` |
| `GET` | `/api/connections` | บัญชีที่เชื่อมไว้ใน session นี้ |
| `DELETE` | `/api/connections/:provider` | ยกเลิกการเชื่อมต่อ |
| `POST` | `/api/logout` | ลบ session และทุก connection |
| `GET` | `/api/connect/:provider/start` | เริ่ม OAuth flow สำหรับเชื่อมบัญชี Git |
| `GET` | `/api/connect/:provider/callback` | รับ callback จาก provider |
| `POST` | `/api/auth/sign-in/email` | login ด้วย username/password (Better Auth) |
| `POST` | `/api/auth/sign-in/social` | login ด้วย GitLab OAuth (Better Auth) |
| `POST` | `/api/auth/sign-out` | ออกจากระบบ |
| `GET` | `/api/dashboard` | สถิติภาพรวมสำหรับแดชบอร์ด |
| `GET` | `/api/scans` | รายการ scan ทั้งหมด |
| `POST` | `/api/scans` | สร้าง scan ใหม่ `{ repoUrl, ref?, mode?, dockerfile?, token? }` |
| `GET` | `/api/scans/:id` | รายละเอียด + สถานะแต่ละขั้นตอน |
| `POST` | `/api/scans/:id/cancel` | ยกเลิก scan |
| `DELETE` | `/api/scans/:id` | ลบ scan |
| `GET` | `/api/scans/:id/findings` | ข้อพบ (กรอง `severity`, `category`, แบ่งหน้า `limit`/`offset`) |
| `GET` | `/api/scans/:id/events` | log ของ scan |
| `GET` | `/api/scans/:id/stream` | SSE ความคืบหน้าแบบเรียลไทม์ |
| `GET` | `/api/scans/:id/report` | รายงาน `?format=html\|md\|json` |

## โครงสร้างโปรเจกต์

```
app/                        Next.js App Router
  page.tsx                  หน้าแรก (วิธีใช้ + ปุ่มเข้าสู่ระบบ)
  login/page.tsx            หน้า login (password + GitLab OAuth)
  (app)/layout.tsx          sidebar/header สำหรับหน้าที่ล็อกอินแล้ว
  (app)/dashboard/page.tsx  ภาพรวม repository + สถิติ
  (app)/new/page.tsx        หน้าสแกนใหม่
  (app)/scans/page.tsx      ประวัติการสแกน
  (app)/scans/[id]/page.tsx รายงานผล + สถานะแบบ SSE
  api/                      REST + SSE + OAuth + Better Auth routes
components/
  login-form.tsx            ฟอร์ม login
  app-sidebar.tsx           sidebar + สถานะ Docker + user menu
  new-scan-form.tsx         ฟอร์มสแกนใหม่
  severity.tsx              severity badge/bar
  ui/                       shadcn/ui components (Base UI, preset base-lyra)
lib/
  better-auth.ts            Better Auth + email/password + social providers
  auth.ts                   token ชั่วคราวสำหรับแต่ละ scan
  config.ts                 ค่าตั้งต้นทั้งหมด
  db.ts                     สคีมา SQLite (node:sqlite)
  store.ts                  query layer
  pipeline.ts               orchestrator (queue เป็น globalThis singleton)
  scanners.ts               adapter แปลงผลจาก trivy/semgrep/gitleaks
  docker.ts                 build, save, image scan
  repo.ts                   ตรวจสอบและ normalize URL ของ repo
  oauth.ts / connections.ts OAuth flow + token ที่เข้ารหัส
  report.ts                 เทมเพลต HTML/Markdown report
scripts/
  seed-demo.ts              สร้างบัญชีทดลอง (idempotent)
.migration/                 บันทึกการย้าย Radix → Base UI
```

> หมายเหตุสถาปัตยกรรม: Next.js แยก module ต่อ route queue ของ scan และ event bus
> จึงถูกเก็บบน `globalThis` เพื่อให้ route ที่เริ่มสแกนและ route ที่รับ SSE
> เห็นข้อมูลชุดเดียวกัน

## ความปลอดภัย

- คำสั่งภายนอกทั้งหมดรันผ่าน `spawn` แบบไม่ใช้ shell — URL ของผู้ใช้ไม่สามารถ inject คำสั่งได้
- ตรวจ URL และ branch/ref ด้วย allowlist ก่อนใช้งาน
- secret ที่ตรวจพบถูก redact ก่อนแสดงในผลลัพธ์
- repository ถูก clone แบบ public และลบ workspace ทิ้งเมื่อสแกนจบ

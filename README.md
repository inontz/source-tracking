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

### สิ่งที่ต้องมี

- Node.js **22.5+** (ใช้ `node:sqlite` ที่มีมาในตัว — ไม่ต้องติดตั้ง dependency)
- `git`, `trivy`, `semgrep`, `gitleaks` ใน `PATH`
- Docker CLI ที่เชื่อมต่อ Docker host ได้ (ดูหัวข้อRemote Docker)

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
npm start
# เปิด http://localhost:4173
```

ไม่ต้อง `npm install` — โปรเจกต์ใช้เฉพาะ module ที่มีใน Node.js

## Remote Docker

แอปไม่ได้ build บนเครื่องที่รันเซิร์ฟเวอร์ แต่ส่งงาน build/save ไปยัง Docker host ที่กำหนดผ่าน `DOCKER_HOST`

```bash
DOCKER_HOST=ssh://root@192.168.1.14 npm start     # ค่าเริ่มต้นในโปรเจกต์นี้
DOCKER_HOST=tcp://192.168.1.14:2376 npm start     # หรือ TCP + TLS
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
npm start
```

จากนั้นในหน้า "สแกนใหม่" จะมีปุ่ม **เชื่อมต่อ** ต่อ provider — พอกดแล้วกลับมาหน้าเดิม บัญชีจะผูกกับเบราว์เซอร์นั้นและใช้ซ้ำได้

> GitLab ออก token อายุ 2 ชั่วโมง แอปจะ refresh ให้อัตโนมัติก่อนหมดอายุ และหมุน refresh token ตามที่ GitLab กำหนด
> ถ้า refresh ไม่ได้ (ถูกเพิกถอน) ระบบจะแจ้งให้เชื่อมต่อใหม่

### 2. Personal Access Token ต่อครั้ง

ในหน้า "สแกนใหม่" เปิดหัวข้อ *หรือใช้ Personal Access Token ด้วยตัวเอง* แล้ววาง token
- GitHub: scope `repo`
- GitLab: scope `read_repository`

token จะอยู่ในหน่วยความจำจน clone เสร็จ แล้วถูกทิ้ง — ไม่ลงฐานข้อมูล ไม่โผล่ใน log

### 3. Token ระดับเซิร์ฟเวอร์

```bash
GITHUB_TOKEN=ghp_xxx GITLAB_TOKEN=glpat_yyy npm start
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
| `DOCKER_HOST` | `ssh://root@192.168.1.14` | Docker host สำหรับ build |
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
| `SESSION_TTL_MS` | 30 วัน | อายุของ session ที่ผูกบัญชี OAuth |
| `GITHUB_TOKEN` / `GITLAB_TOKEN` | — | token ระดับเซิร์ฟเวอร์ (สำรอง) |

## API

| Method | Path | คำอธิบาย |
| --- | --- | --- |
| `GET` | `/api/health` | สถานะเซิร์ฟเวอร์ + Docker host + OAuth ที่ตั้งไว้ |
| `GET` | `/api/connections` | บัญชีที่เชื่อมไว้ใน session นี้ |
| `DELETE` | `/api/connections/:provider` | ยกเลิกการเชื่อมต่อ |
| `POST` | `/api/logout` | ลบ session และทุก connection |
| `GET` | `/auth/:provider/start` | เริ่ม OAuth flow |
| `GET` | `/auth/:provider/callback` | รับ callback จาก provider |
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
server.js            HTTP server, API, SSE, static
lib/config.js        ค่าตั้งต้นทั้งหมด
lib/db.js            สคีมา SQLite (node:sqlite)
lib/store.js         query layer
lib/pipeline.js      orchestrator ของ scan pipeline
lib/scanners.js      adapter แปลงผลจาก trivy/semgrep/gitleaks
lib/docker.js        remote build, save, image scan
lib/repo.js          ตรวจสอบและ normalize URL ของ repo
lib/report.js        เทมเพลต HTML report
public/              frontend (vanilla ES modules, ไม่มี build step)
```

## ความปลอดภัย

- คำสั่งภายนอกทั้งหมดรันผ่าน `spawn` แบบไม่ใช้ shell — URL ของผู้ใช้ไม่สามารถ inject คำสั่งได้
- ตรวจ URL และ branch/ref ด้วย allowlist ก่อนใช้งาน
- secret ที่ตรวจพบถูก redact ก่อนแสดงในผลลัพธ์
- repository ถูก clone แบบ public และลบ workspace ทิ้งเมื่อสแกนจบ

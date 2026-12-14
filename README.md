# Git Shit

**GitHub, but ridiculously easy.** A complete, real GitHub client that runs entirely in your browser — no mock data, no fake buttons, every action hits the live GitHub REST API as you.

- 🌐 **Live app (GitHub Pages):** https://yousefrashadeltoor-svg.github.io/git-shit/
- 📦 **Source:** this repository (`main` branch)
- 🚀 **Full version with the OAuth/Device proxies:** run `npm run dev` / deploy anywhere Node runs (Vercel, Cloudflare, a VPS…)

## What it does

| Area | Details |
| --- | --- |
| **Auth (4 real flows)** | ① Personal Access Token (pure client-side) ② OAuth Web Flow (stateless code→token proxy, your own OAuth app or server env vars) ③ Device Flow with live polling (`github.com/login/device`) ④ Managed auth with Supabase (`provider_token` from the GitHub provider) |
| **Project editor** (`/workspace`) | Local project in IndexedDB, Monaco (the real VS Code editor), tabs, file tree, previews, ZIP import/export, then push everything to GitHub |
| **Repository editor** (`/repo/editor`) | Same editor, bound to a real branch: stage changes, create files/folders, rename/move, upload, then commit everything in **one commit** (Git Data API) |
| **Folder & big-file upload** | `<input webkitdirectory>` + drag & drop (walks nested entries) + ZIP extraction. Files up to 100 MB per blob are supported by the GitHub API |
| **File surgery** | New file, new folder (`.gitkeep`), rename/change extension, move anywhere, delete file/folder, unzip inside the repo, download files, download the whole repo as ZIP |
| **Preview everything** | Images, SVG, PDF, video, audio, Markdown (GFM), HTML (sandboxed), CSV/TSV tables, notebooks, and any code/text file with Monaco |
| **Official file logos** | Bundled subset of the official **VS Code Icons** set (125 icons → 143 extensions, 41 filenames, 31 folder names) |
| **GitHub parity** | Repositories list + create wizard (visibility, README, .gitignore, license, features, org owners), repo browser with branches, README, languages, commits, About panel, stars, issues/PRs (create, comment, close/reopen, labels), notifications with unread counters, profiles (edit, repos, starred, activity), global search, explore |
| **Extras GitHub doesn't give you** | Two editors (project + repo), folder-level move/rename, in-repo unzip, single-commit multi-file writes, bilingual UI (EN/AR with full RTL), command palette (`⌘K` / `Ctrl+K`), dark/light themes, live rate-limit meter |

## Authentication notes

- **PAT** — create one at <https://github.com/settings/tokens/new?scopes=repo,read:user,user,notifications,delete_repo>. Stored only in `localStorage` and sent only to `api.github.com`.
- **OAuth Web Flow / Device Flow** — `github.com` does not send CORS headers on its token endpoints, so this app ships a *stateless* proxy (`/api/auth/*`) that forwards the request and returns the token straight to the browser. Nothing is stored server-side.
  - Optional server env: `GITHUB_OAUTH_CLIENT_ID`, `GITHUB_OAUTH_CLIENT_SECRET`, `GITHUB_DEVICE_CLIENT_ID`.
  - Without env vars, paste your own OAuth app credentials in the login form or in **Settings → Connection methods**.
  - On the static GitHub Pages build the proxy is not available: use PAT (recommended) or point **Settings → Auth proxy base URL** at your own deployment.
- **Supabase** — set `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or paste them in the login form). Enable the GitHub provider in Supabase and allow-list the page URL.

## Routes

`/` dashboard · `/login` · `/repos` · `/repo` (`?o=&r=&ref=&path=`) · `/repo/editor` · `/repo/issues` · `/repo/settings` · `/workspace` · `/explore` · `/notifications` · `/profile` (`?u=`) · `/settings`

## Tech

Next.js 16 (App Router, React 19) · TypeScript · Tailwind CSS v4 · Monaco Editor (`@monaco-editor/react`) · framer-motion · Zustand · fflate (ZIP) · idb-keyval (IndexedDB) · react-markdown + remark-gfm · @iconify/react + official VS Code Icons subset · sonner · lucide-react.

## Development

```bash
npm install
npm run dev      # http://localhost:3000
npm run build && npm start
```

Static build for GitHub Pages (no server, no `/api`):

```bash
# temporarily move src/app/api out of the way, then:
NEXT_EXPORT=1 NEXT_PAGES_BASE=/git-shit npx next build   # → ./out
```

The `gh-pages` branch of this repository contains that build and is served at
<https://yousefrashadeltoor-svg.github.io/git-shit/>.

---

## بالعربي

**Git Shit** هو عميل جيتهب كامل يعمل من المتصفح مباشرةً بدون أي بيانات وهمية: كل زر يتصل بـ GitHub API الحقيقي بحسابك.

- **تسجيل الدخول بأربع طرق حقيقية:** رمز الوصول الشخصي (PAT)، مسار OAuth القياسي، تدفق الأجهزة (Device Flow)، و Supabase للمصادقة الجاهزة.
- **محرران:** «محرر المشروع» محلي داخل المتصفح (IndexedDB) و«محرر المستودع» يثبّت كل ما تفعله مباشرةً في المستودع، بمحرر Monaco نفسه المستخدم في VS Code.
- **رفع المجلدات والملفات الكبيرة:** اسحب مجلداً أو استخدم زر رفع المجلد أو فك ضغط ZIP داخل المستودع، مع الحفاظ على البنية كما هي، وكل ذلك في التزام واحد.
- **معاينة كل شيء:** صور، SVG، PDF، فيديو، صوت، Markdown، HTML، CSV، وأكواد، مع شعارات الامتدادات الرسمية من مجموعة VS Code Icons.
- **العمليات على الملفات:** إنشاء، إعادة تسمية، تغيير الامتداد، نقل، حذف، وفك ضغط — للملفات والمجلدات.
- **كل ما في جيتهب:** المستودعات وإنشاؤها مع صفحة التخصيص، الفروع، الالتزامات، المشكلات وطلبات الدمج، الإشعارات مع عدّاد غير المقروء، الملف الشخصي وتعديله، والبحث الشامل.
- **مزايا إضافية:** واجهة عربية/إنجليزية بالكامل مع دعم RTL، وضع داكن/فاتح، لوحة أوامر سريعة (⌘K)، ومؤشر لحظي لحد استخدام الـ API.

الموقع المنشور على GitHub Pages: <https://yousefrashadeltoor-svg.github.io/git-shit/>

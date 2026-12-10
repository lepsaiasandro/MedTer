# MedTer

Medical training platform — training centers and doctors register, browse trainings, and chat in real time.

## Stack
- **Backend:** .NET 10 Web API + EF Core (SQLite locally / Postgres or SQL Server in cloud) + ASP.NET Identity + JWT + SignalR
- **Frontend:** React + Vite + TypeScript + Tailwind (built into backend `wwwroot` on publish)

## Run locally

### Backend
```bash
cd MedTer-main/backend
dotnet run
```
API: `http://localhost:5234`

With an empty `ConnectionStrings:Default`, the API uses a local SQLite file (`medter.db`). Demo users are seeded in Development.

### Frontend (dev)
```bash
cd MedTer-main/medter.client
npm install
npm run dev
```
UI: `http://localhost:5173` (proxies API to local backend)

### Center Pro subscription (test)

Training centers need an active **Center Pro** plan to **publish** trainings (drafts stay free).

1. Sign in as a center (e.g. `promed@medter.ge` / `pass123`)
2. Open **Pro** (`/subscriptions`)
3. Click **Test activate** — works in Development without Stripe keys
4. Or configure Stripe Test Mode via env / user secrets:

| Setting | Example |
|---------|---------|
| `Stripe__SecretKey` | `sk_test_…` |
| `Stripe__PublishableKey` | `pk_test_…` |
| `Stripe__WebhookSecret` | `whsec_…` |
| `Stripe__CenterProPriceId` | `price_…` (monthly product price) |
| `Stripe__DoctorProPriceId` | `price_…` |
| `Stripe__PublicAppUrl` | `http://localhost:5173` |
| `Stripe__AllowFakeSubscribe` | `true` (dev only) |

Webhook URL: `POST /api/billing/webhook`  
Test card: `4242 4242 4242 4242`

### Demo accounts (Development, or Production when `Seed__Demo=true`)
Password for **all**: `pass123`

| Role | Email |
|------|--------|
| Admin | `admin@medter.ge` |
| Center | `promed@medter.ge` |
| Center | `medlearn@medter.ge` |
| Center | `vitamed@medter.ge` |
| Center | `neuroedu@medter.ge` |
| Doctor | `nino@medter.ge` |
| Doctor | `giorgi@medter.ge` |
| Doctor | `mariam@medter.ge` |

## Deploy to Azure App Service

SPA + API publish as **one** site. `dotnet publish` builds React and copies it into `wwwroot`.

### 1. Create Azure resources
- **App Service** (Windows or Linux, .NET 10)
- **Azure Database for PostgreSQL** or **Azure SQL Database**

### 2. App Settings (required or the site returns 503)

**Connection strings** tab → name `Default`:

Postgres example:
```
Server=YOUR_SERVER.postgres.database.azure.com;Database=postgres;Port=5432;User Id=YOUR_USER;Password=YOUR_PASSWORD;Ssl Mode=Require;
```

SQL Azure example (SQL login, not Active Directory):
```
Server=tcp:YOUR_SERVER.database.windows.net,1433;Initial Catalog=YOUR_DB;User ID=YOUR_SQL_ADMIN;Password=YOUR_PASSWORD;Encrypt=True;TrustServerCertificate=False;Connection Timeout=30;
```

**Application settings:**
| Name | Value |
|------|--------|
| `ASPNETCORE_ENVIRONMENT` | `Production` |
| `Jwt__Key` | Long random secret (32+ chars) |
| `Jwt__Issuer` | `medter` |
| `Jwt__Audience` | `medter` |
| `Seed__AdminPassword` | Initial admin password (first boot only) |
| `Seed__Demo` | `false` in production (set `true` only for staged demos) |
| `Stripe__AllowFakeSubscribe` | `false` |

**SMTP (required for registration codes in Production):** without these, new users never receive the 6-digit email code.

| Name | Example |
|------|---------|
| `Email__Smtp__Host` | `smtp.gmail.com` |
| `Email__Smtp__Port` | `587` |
| `Email__Smtp__Username` | your SMTP login |
| `Email__Smtp__Password` | app password / SMTP password |
| `Email__Smtp__From` | `noreply@yourdomain.com` |
| `Email__AppealTo` | `info.medter@gmail.com` |

Local Development can skip SMTP — the API returns a test `devCode` on the register screen.

Optional Stripe: `Stripe__SecretKey`, `Stripe__PublishableKey`, `Stripe__WebhookSecret`, `Stripe__CenterProPriceId`, `Stripe__DoctorProPriceId`, `Stripe__PublicAppUrl`

GitHub Actions can set these from secrets: `MEDTER_SQL_CONNECTION_STRING`, `MEDTER_JWT_KEY`, `MEDTER_SEED_ADMIN_PASSWORD`.

Also: database firewall → allow **Azure services**; then **Restart** the web app.

### 3. Publish

**CLI:**
```bash
cd MedTer-main/backend
dotnet publish -c Release -o ./publish
# Zip publish/ and deploy via Azure Portal / az webapp deploy / VS Publish
```

**Visual Studio:** right-click `backend` → Publish → Azure App Service  
(or edit `Properties/PublishProfiles/Azure-AppService.pubxml` with your profile)

### Notes
- Production serves the SPA from the same origin (`/api`, `/hubs/chat`) — no CORS needed
- Swagger is **Development only**
- Demo users / partner ads are **not** seeded in Production unless `Seed__Demo=true`
- Do not commit real DB passwords, SMTP app passwords, or JWT keys — use App Settings / Key Vault

## Project layout
```
MedTer-main/
  backend/          .NET API + SignalR + wwwroot (SPA on publish)
  medter.client/    React source
  MedTer.sln
```

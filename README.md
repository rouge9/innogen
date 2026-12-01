# Innogen

Innogen is an AI image editing SaaS built with Next.js 14 (App Router). Signed-in users upload an image, apply an AI transformation powered by Cloudinary, and save the result to their collection. Each transformation costs credits, and users buy more credits through Stripe Checkout.

The app runs on **Cloudflare Workers** through the [OpenNext Cloudflare adapter](https://opennext.js.org/cloudflare).

## Features

- **Image transformations** (defined in `app/(const)/index.ts`):
  - Restore Image: removes noise and imperfections
  - Background Remove: removes the background with AI
  - Generative Fill: extends the image to a new aspect ratio with AI outpainting
  - Object Remove: removes objects described by a text prompt
  - Object Recolor: recolors objects described by a text prompt
- **Authentication** with Clerk (sign-in, sign-up, protected `/dashboard` routes)
- **Credits system**: new users start with 10 credits, and each transformation costs 1 credit (`creditFee` in `constant/index.ts`)
- **Payments** with Stripe Checkout. A Stripe webhook adds the purchased credits to the user.
- **Collection** of saved images with search and pagination
- Light and dark theme

## Tech stack

| Area | Technology |
| --- | --- |
| Framework | Next.js 14.2.2 (App Router, Server Actions), React 18, TypeScript |
| Styling | Tailwind CSS, shadcn/ui (Radix UI), lucide-react icons |
| Forms | react-hook-form + zod |
| Auth | Clerk (`@clerk/nextjs` v4) |
| Database | MongoDB with Mongoose |
| Images / AI | Cloudinary (`cloudinary`, `next-cloudinary`) |
| Payments | Stripe |
| Webhook verification | Svix (Clerk webhooks) |
| Hosting | Cloudflare Workers via `@opennextjs/cloudflare` and `wrangler` |
| CI/CD | GitHub Actions (`.github/workflows/deploy.yml`) |

## Project structure

```text
innogen/
├── .github/workflows/deploy.yml   # CI: lint + build on PRs, deploy to Cloudflare on push to main
├── app/                           # Next.js App Router
│   ├── layout.tsx                 # Root layout (ClerkProvider, theme provider, fonts)
│   ├── page.tsx                   # Public landing page
│   ├── globals.css
│   ├── (auth)/                    # Clerk sign-in / sign-up pages
│   │   ├── sign-in/[[...sign-in]]/page.tsx
│   │   └── sign-up/[[...sign-up]]/page.tsx
│   ├── (const)/index.ts           # Transformation type definitions (title, config, icon)
│   ├── api/webhooks/
│   │   ├── clerk/route.ts         # Syncs Clerk users (create/update/delete) to MongoDB
│   │   └── stripe/route.ts        # Records purchases and adds credits on checkout.session.completed
│   └── dashboard/                 # Protected area
│       ├── page.tsx               # Image collection (search + pagination)
│       ├── credits/page.tsx       # Credit plans / Stripe checkout
│       ├── profile/page.tsx       # User profile, credit balance, own images
│       └── transformations/
│           ├── add/[type]/page.tsx    # Create a new transformation of a given type
│           ├── [id]/page.tsx          # View a saved transformation
│           └── [id]/update/page.tsx   # Edit a saved transformation
├── components/
│   ├── sections/home/             # Landing page sections (Hero, Feature, Pricing, FAQ, ...)
│   ├── shared/                    # App components (TransformationForm, MediaUploader,
│   │                              #   TransformedImage, Collection, Checkout, SideBar, ...)
│   ├── ui/                        # shadcn/ui primitives
│   └── theme-provider.tsx
├── constant/index.ts              # Aspect ratios, form defaults, pricing plans, credit fee
├── lib/
│   ├── actions/                   # Server Actions
│   │   ├── image.actions.ts       # Add / update / delete / fetch images, Cloudinary search
│   │   ├── transaction.action.ts  # Stripe checkout session + transaction records
│   │   └── user.actions.ts        # User CRUD + credit updates
│   ├── database/
│   │   ├── mongoose.ts            # MongoDB connection helper
│   │   └── models/                # Mongoose models: User, Image, Transaction
│   └── utils.ts                   # Helpers (class merging, URL query helpers, error handling)
├── public/assets/                 # Static icons and images
├── types/index.d.ts               # Shared TypeScript types
├── middleware.ts                  # Clerk auth middleware (public: /, /api/webhooks/*)
├── next.config.mjs                # Next config + OpenNext dev integration
├── open-next.config.ts            # OpenNext Cloudflare adapter config
├── wrangler.jsonc                 # Cloudflare Worker config (name: innogen)
├── .env.example / .env.local      # Env vars for `next dev` / `next build`
└── .dev.vars.example / .dev.vars  # Env vars for the local Workers runtime (`npm run preview`)
```

## How it works

1. **Sign-up.** A user signs up with Clerk. Clerk sends a `user.created` webhook to `/api/webhooks/clerk`. The route verifies it with Svix, creates the user in MongoDB, and stores the MongoDB `_id` in the Clerk user's `publicMetadata.userId`.
2. **Transform.** On `/dashboard/transformations/add/[type]` the user uploads an image to Cloudinary (upload preset `innogen`). Cloudinary applies the selected AI transformation. Saving calls a Server Action that stores the image in MongoDB and deducts credits.
3. **Buy credits.** On `/dashboard/credits` the user picks a plan, and a Server Action creates a Stripe Checkout session. After payment, Stripe sends `checkout.session.completed` to `/api/webhooks/stripe`. The route creates a `Transaction` and increments the user's `creditBalance`.

The webhooks are the only way users and credits reach the database. If a webhook is not configured, sign-up and purchases will appear to work but nothing will be saved.

## Prerequisites

- **Node.js 22** (CI uses 22) and npm
- Accounts for these services:
  - [MongoDB Atlas](https://www.mongodb.com/atlas) (or any MongoDB instance)
  - [Clerk](https://clerk.com)
  - [Cloudinary](https://cloudinary.com). Create an **unsigned upload preset named `innogen`** and enable the AI add-ons used by the transformations (Generative Fill, Generative Remove/Recolor, Background Removal).
  - [Stripe](https://stripe.com) (test mode is fine for development)
  - [Cloudflare](https://dash.cloudflare.com) (only needed for deployment)
- Optional for local webhook testing: [Stripe CLI](https://stripe.com/docs/stripe-cli) and a tunnel such as [ngrok](https://ngrok.com)

## Environment variables

Create `.env.local` in the project root. `.env.example` is currently empty, so use this list:

```bash
# MongoDB
MONGODB_URL=mongodb+srv://<user>:<password>@<cluster>/?retryWrites=true&w=majority

# Clerk
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
WEBHOOK_SECRET=whsec_...            # Signing secret of the Clerk webhook endpoint
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL=/dashboard
NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL=/dashboard

# Cloudinary
NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=...
NEXT_PUBLIC_CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...

# Stripe
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...     # Signing secret of the Stripe webhook endpoint

# App URL, used for Stripe success/cancel redirects
NEXT_PUBLIC_SERVER_URL=http://localhost:3000
```

| Variable | Used by | Exposed to browser |
| --- | --- | --- |
| `MONGODB_URL` | `lib/database/mongoose.ts` | No |
| `CLERK_SECRET_KEY` | Clerk SDK (server) | No |
| `WEBHOOK_SECRET` | `app/api/webhooks/clerk/route.ts` | No |
| `CLOUDINARY_API_SECRET` | `lib/actions/image.actions.ts` | No |
| `STRIPE_SECRET_KEY` | `lib/actions/transaction.action.ts` | No |
| `STRIPE_WEBHOOK_SECRET` | `app/api/webhooks/stripe/route.ts` | No |
| `NEXT_PUBLIC_*` | Client and server code | Yes, inlined at build time |

Never commit `.env.local` or `.dev.vars`. Both are listed in `.gitignore`.

## Running locally

### 1. Install dependencies

```bash
npm install --legacy-peer-deps
```

`--legacy-peer-deps` is required. `@clerk/nextjs@4.31.x` declares a peer dependency on `next@^14.2.25`, but this project pins `next@14.2.2`, so a plain `npm install` fails with `ERESOLVE`.

### 2. Add environment variables

Create `.env.local` as described above.

### 3. Start the dev server

```bash
npm run dev
```

Open <http://localhost:3000>.

### 4. Test webhooks locally (optional but needed for sign-up and payments)

**Stripe:**

```bash
stripe login
stripe listen --forward-to localhost:3000/api/webhooks/stripe
```

Copy the `whsec_...` secret printed by the CLI into `STRIPE_WEBHOOK_SECRET` and restart `npm run dev`.

**Clerk:** Clerk needs a public URL.

```bash
ngrok http 3000
```

In the Clerk Dashboard, go to **Webhooks → Add Endpoint**, use `https://<ngrok-id>.ngrok-free.app/api/webhooks/clerk`, and subscribe to `user.created`, `user.updated` and `user.deleted`. Copy the endpoint's signing secret into `WEBHOOK_SECRET`.

### 5. Preview in the Cloudflare Workers runtime (optional)

`npm run dev` uses Node.js. To test the app the way it runs in production, build it with OpenNext and run it in the local Workers runtime:

```bash
cp .dev.vars.example .dev.vars   # then fill in the same values as .env.local
npm run preview
```

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Next.js dev server on port 3000 |
| `npm run build` | Standard Next.js production build (also runs lint and type checks) |
| `npm run start` | Serves the `next build` output with Node.js |
| `npm run lint` | ESLint (`next lint`) |
| `npm run cloudflare-build` | Builds the Worker bundle into `.open-next/` |
| `npm run preview` | `cloudflare-build`, then runs the Worker locally |
| `npm run deploy` | `cloudflare-build`, then `wrangler deploy` to Cloudflare |
| `npm run upload` | `cloudflare-build`, then uploads a new version without promoting it |
| `npm run cf-typegen` | Generates `cloudflare-env.d.ts` types for Worker bindings |

All Cloudflare scripts pass `--dangerouslyUseUnsupportedNextVersion` because OpenNext no longer officially supports Next.js 14.2.2.

## Deployment (Cloudflare Workers)

The Worker is named `innogen` (see `wrangler.jsonc`) and is served at `https://innogen.<your-subdomain>.workers.dev` unless you attach a custom domain.

### How the build works

1. `opennextjs-cloudflare build` runs `next build`.
2. OpenNext converts the output into a Worker at `.open-next/worker.js` and static files in `.open-next/assets`.
3. `wrangler deploy` uploads both to Cloudflare.

Environment variables are handled in two different places:

- `NEXT_PUBLIC_*` variables are **inlined at build time**. They must be present in the shell (or `.env.local`) when you run the build.
- Server secrets are read **at runtime**. They must be stored on the Worker as Cloudflare secrets. The GitHub workflow does not set them.

### First-time setup

1. Log in to Cloudflare:

   ```bash
   npx wrangler login
   ```

2. Store the runtime secrets on the Worker (run each command and paste the value when prompted):

   ```bash
   npx wrangler secret put MONGODB_URL
   npx wrangler secret put CLERK_SECRET_KEY
   npx wrangler secret put WEBHOOK_SECRET
   npx wrangler secret put CLOUDINARY_API_SECRET
   npx wrangler secret put STRIPE_SECRET_KEY
   npx wrangler secret put STRIPE_WEBHOOK_SECRET
   ```

   You can also add them in the Cloudflare Dashboard under **Workers & Pages → innogen → Settings → Variables and Secrets**.

3. Set `NEXT_PUBLIC_SERVER_URL` to your production URL (for example `https://innogen.<your-subdomain>.workers.dev`) before building.

4. In MongoDB Atlas, allow connections from Cloudflare under **Network Access**. Workers have no fixed IP, so this usually means `0.0.0.0/0`.

### Manual deploy

```bash
npm run deploy
```

### Automatic deploy with GitHub Actions

`.github/workflows/deploy.yml` runs on every pull request and push to `main`:

- **verify** job: `npm ci --legacy-peer-deps`, `npm run lint`, `npm run build`
- **deploy** job (push to `main` only, after verify passes): `npm run deploy`

Add these repository secrets under **GitHub → Settings → Secrets and variables → Actions**:

| Secret | Purpose |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | API token with the "Edit Cloudflare Workers" permission |
| `CLOUDFLARE_ACCOUNT_ID` | Your Cloudflare account ID |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Inlined into the build |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | Inlined into the build |
| `NEXT_PUBLIC_CLOUDINARY_API_KEY` | Inlined into the build |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Inlined into the build |
| `NEXT_PUBLIC_SERVER_URL` | Production URL, inlined into the build |

The Clerk sign-in/sign-up URLs are hardcoded in the workflow. Runtime secrets still come from the Worker (see First-time setup).

### After the first deploy

Point the webhooks at production:

- **Clerk Dashboard → Webhooks:** `https://<your-domain>/api/webhooks/clerk` with events `user.created`, `user.updated`, `user.deleted`. Update the `WEBHOOK_SECRET` Worker secret with this endpoint's signing secret.
- **Stripe Dashboard → Developers → Webhooks:** `https://<your-domain>/api/webhooks/stripe` with event `checkout.session.completed`. Update the `STRIPE_WEBHOOK_SECRET` Worker secret with this endpoint's signing secret.
- **Clerk Dashboard → Domains:** add the production domain if you use a Clerk production instance.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `npm install` fails with `ERESOLVE` (Clerk peer dependency on `next`) | Use `npm install --legacy-peer-deps`. |
| `Failed to load SWC binary for win32/x64` or `next-swc.win32-x64-msvc.node is not a valid Win32 application` | The native SWC binary is corrupted, usually from an interrupted install. Delete `node_modules` (and `package-lock.json` if it persists), then run `npm install --legacy-peer-deps` again. |
| `Cannot find package 'wrangler'` during `cloudflare-build` | `npm install --save-dev wrangler --legacy-peer-deps` |
| `OpenNext is not fully compatible with Windows` warning | The build works on Windows, but WSL is recommended for reliable builds and deploys. |
| `Type 'ObjectId' is not assignable to type 'Key'` | Convert Mongoose IDs to strings when used as React keys: `key={image._id.toString()}`. |
| New users have no credits or don't appear in MongoDB | The Clerk webhook is not reaching `/api/webhooks/clerk`, or `WEBHOOK_SECRET` is wrong. |
| Payment succeeds but credits don't increase | The Stripe webhook is not reaching `/api/webhooks/stripe`, or `STRIPE_WEBHOOK_SECRET` is wrong. |
| `MONGODB_URL is not defined` | The variable is missing from `.env.local` (local) or from the Worker secrets (production). |

## Known issues

- Next.js 14.2.2 is outside the Next.js support window and needs the `--dangerouslyUseUnsupportedNextVersion` flag for OpenNext. Upgrading to `next@^14.2.25` would also remove the Clerk peer dependency conflict.
- `npm audit` reports open vulnerabilities in the dependency tree.
- `components/shared/Checkout.tsx` has a `react-hooks/exhaustive-deps` lint warning (missing `toast` dependency). It does not block the build.

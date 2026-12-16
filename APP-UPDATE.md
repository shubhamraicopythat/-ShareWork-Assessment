# ShareWork app-style update

This is a source update to the supplied three-application repository, not a verified production release. Existing authenticated workspace, admin, chat, payments and project flows are retained. The public homepage has been replaced with a responsive app-style screen using GET /api/categories and GET /api/search; no promotional footer or reviews on the new home. Existing other routes are not comprehensively redesigned.

The existing W mentor now receives static platform guidance and live public catalog data, can search by selected category and simple budget expressions, and returns linked public provider cards. It uses the existing Gemini configuration and a limited template fallback. No model weights were trained. It does not access private projects or payments, execute transactions, or guarantee geographic proximity. Existing contact restrictions remain. The model can still make mistakes.

## Run locally
Use Node 20+ and MongoDB. In backend-sharework copy .env.example to .env and configure the database, JWT secrets, allowed frontend origins, and optional email, storage and payment credentials. Set MENTOR_AI_ENABLED=true and GEMINI_API_KEY with a valid Gemini model in MENTOR_AI_MODEL for live generation. Run npm ci then npm run dev. In customer-and-provider-frontend-sharework run npm ci and npm run dev; set NEXT_PUBLIC_API_BASE_URL to the backend origin (local default http://localhost:5000). In admin-frontend-sharework follow its README and configure its backend URL. See original README files for deployment and payment setup. Never commit actual secrets.

## Verification before release
Run npm ci and npm run build in each frontend, backend tests listed in package.json, then test on mobile and desktop: login/OTP, categories, search, provider links, chat, project lifecycle, payment sandbox, provider/admin workflows, AI live and fallback modes. Confirm real backend connectivity and correct permissions. Only the modified backend JavaScript syntax was checked in this environment; no dependencies installed, build, live API or end-to-end testing performed.

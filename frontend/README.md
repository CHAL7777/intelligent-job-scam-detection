# Frontend

Next.js, TypeScript, Tailwind CSS and Recharts. Start the backend first (see the root README), then:

```bash
npm install
npm run dev      # http://localhost:3000
npm run lint
npm run build
```

`proxy.ts` forwards `/api/*` to FastAPI. Set `BACKEND_URL` when starting the app if it is not on `http://127.0.0.1:8000`.

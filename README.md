# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Supabase setup

This app uses Supabase for backend storage. Before using the organisation, business, branch, and user management screens, you must create the database tables in Supabase.

1. Copy `db/schema.sql`.
2. Open your Supabase project.
3. Go to the SQL editor and run the SQL file.
4. Add your Supabase project URL and anon key to a `.env` file at the project root:

```env
VITE_SUPABASE_URL=https://fcjrulqklcifwipbpzqx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZjanJ1bHFrbGNpZndpcGJwenF4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk3NzkyMzgsImV4cCI6MjA5NTM1NTIzOH0.j23YHcuveN3FNVbXVceJLw3BHlkQvpJON0UXdnlqBVY
```

### Demo login emails

- platform@hms.com — Platform Admin
- admin@hms.com — Admin
- accountant@hms.com — Accountant

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

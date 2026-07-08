import { useState } from 'react'
import { FiEye, FiEyeOff, FiLock, FiMail } from 'react-icons/fi'
import { useNavigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext'

function Login() {
  const navigate = useNavigate()
  const { login, isSupabaseEnabled } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [loginError, setLoginError] = useState('')

  const handleSubmit = async (event) => {
    event.preventDefault()
    setIsSubmitting(true)
    setLoginError('')

    const result = (await login(email, password)) || { success: false }

    if (result.success) {
      console.log({ email, password, rememberMe, role: result.role })
      setIsSubmitting(false)
      navigate('/dashboard')
      return
    }

    setLoginError(result.message || 'Invalid credentials. Use demo emails shown below.')
    setIsSubmitting(false)
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-slate-950 px-4 py-8 sm:px-8">
      <div className="pointer-events-none absolute left-[-8rem] top-[-6rem] h-72 w-72 rounded-full bg-blue-500/30 blur-3xl" />
      <div className="pointer-events-none absolute bottom-[-8rem] right-[-6rem] h-80 w-80 rounded-full bg-cyan-400/20 blur-3xl" />

      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-6xl items-center justify-center">
        <div className="grid w-full overflow-hidden rounded-3xl border border-white/10 bg-slate-900/70 shadow-2xl shadow-blue-900/20 backdrop-blur sm:min-h-[620px] lg:grid-cols-[1.05fr_1fr]">
          <section className="relative hidden bg-gradient-to-br from-blue-700 via-blue-600 to-cyan-500 p-10 text-white lg:flex lg:flex-col lg:justify-between">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,0.24),transparent_45%)]" />
            <div className="relative z-10">
              <p className="inline-flex rounded-full border border-white/30 bg-white/15 px-3 py-1 text-xs font-semibold tracking-[0.16em]">
                HOSPITAL MANAGEMENT SYSTEM
              </p>
              <h1 className="mt-7 text-4xl font-bold leading-tight">
                Healthcare operations, one secure dashboard.
              </h1>
              <p className="mt-5 max-w-md text-sm leading-relaxed text-blue-100">
                Manage patient flow, schedules, and hospital records with a smooth and reliable
                platform experience.
              </p>
            </div>
            <p className="relative z-10 rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-sm text-blue-50">
              {isSupabaseEnabled
                ? 'Connected with Supabase for user authentication and data storage.'
                : 'Supabase is not configured. Use the demo login credentials below.'}
            </p>
          </section>

          <section className="flex items-center p-5 sm:p-8 lg:p-12">
            <div className="mx-auto w-full max-w-md">
              <div className="mb-8">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-400 lg:hidden">
                  HMS Login
                </p>
                <h2 className="mt-2 text-3xl font-bold text-white">Welcome back</h2>
                <p className="mt-2 text-sm text-slate-300">
                  Enter your credentials to continue to the hospital portal.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="space-y-2">
                  <label htmlFor="email" className="text-sm font-semibold text-slate-200">
                    Email Address
                  </label>
                  <div className="group relative">
                    <FiMail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 transition-all duration-200 group-focus-within:text-blue-400" />
                    <input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="you@hospital.com"
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 py-3 pl-11 pr-4 text-sm font-medium text-white outline-none transition-all duration-200 placeholder:font-normal placeholder:text-slate-400 hover:border-blue-500 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/20"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor="password" className="text-sm font-semibold text-slate-200">
                    Password
                  </label>
                  <div className="group relative">
                    <FiLock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 transition-all duration-200 group-focus-within:text-blue-400" />
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 py-3 pl-11 pr-11 text-sm font-medium text-white outline-none transition-all duration-200 placeholder:font-normal placeholder:text-slate-400 hover:border-blue-500 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/20"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition-all duration-200 hover:bg-blue-500/10 hover:text-blue-400"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <FiEyeOff size={18} /> : <FiEye size={18} />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-300">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(event) => setRememberMe(event.target.checked)}
                      className="h-4 w-4 rounded border-slate-600 bg-slate-800 text-blue-500 transition-colors focus:ring-blue-500"
                    />
                    Remember me
                  </label>
                </div>

                {loginError && (
                  <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                    {loginError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition-all duration-200 hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-xl hover:shadow-blue-700/30 disabled:translate-y-0 disabled:cursor-not-allowed disabled:bg-blue-400 disabled:shadow-none"
                >
                  {isSubmitting ? 'Signing in...' : 'Login'}
                </button>

                <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-3 text-xs text-slate-400">
                  <p className="mb-1 font-semibold text-slate-300">
                    {isSupabaseEnabled
                      ? 'Supabase auth enabled. If login fails, demo accounts are still accepted locally.'
                      : 'Demo logins (any password):'}
                  </p>
                  {!isSupabaseEnabled && (
                    <>
                      <p>platform@hms.com → Platform Admin</p>
                      <p>admin@hms.com → Admin</p>
                      <p>accountant@hms.com → Accountant</p>
                    </>
                  )}
                </div>
              </form>
            </div>
          </section>
        </div>
      </div>
    </main>
  )
}

export default Login

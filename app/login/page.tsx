'use client';

import React, { useState, useEffect, FormEvent, ChangeEvent } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import { useLanguage } from '@/lib/i18n/LanguageContext';

export default function LoginPage() {
  const router = useRouter();
  const { t, language, setLanguage } = useLanguage();
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [successMessage, setSuccessMessage] = useState<string>('');
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [loginAttempts, setLoginAttempts] = useState<number>(0);
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [isPermanentlyBlocked, setIsPermanentlyBlocked] = useState<boolean>(false);
  const [countdown, setCountdown] = useState<number>(0);
  const [greetingPeriod] = useState<'morning' | 'afternoon' | 'evening'>(() => {
    const hour = new Date().getHours();
    return hour >= 3 && hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
  });

  const greetingText =
    greetingPeriod === 'morning'
      ? t('auth.greetingMorning', 'Good Morning')
      : greetingPeriod === 'afternoon'
        ? t('auth.greetingAfternoon', 'Good Afternoon')
        : t('auth.greetingEvening', 'Good Evening');

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    if (isLocked && countdown > 0) {
      timer = setInterval(() => setCountdown((prev) => prev - 1), 1000);
    } else if (countdown === 0 && isLocked && !isPermanentlyBlocked) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIsLocked(false);
      setErrorMessage('');
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isLocked, countdown, isPermanentlyBlocked]);

  const validateEmailFormat = (emailVal: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(emailVal);
  };

  const handleFailedAttempt = (customMessage: string) => {
    const newAttempts = loginAttempts + 1;
    setLoginAttempts(newAttempts);

    if (newAttempts >= 5) {
      setIsLocked(true);
      setIsPermanentlyBlocked(true);
      setErrorMessage(
        t('auth.accountBlockedContactIt', 'Your account has been blocked. Please contact the IT administrator.')
      );
    } else if (newAttempts === 4) {
      setErrorMessage(
        `${customMessage} ${t('auth.warningOneMoreAttempt', 'Warning: 1 more failed attempt will block your account!')}`
      );
    } else if (newAttempts === 3) {
      setIsLocked(true);
      setCountdown(30);
      setErrorMessage(
        t(
          'auth.tooManyAttempts',
          'Too many failed login attempts (3/5). Please wait 30 seconds before trying again.'
        )
      );
    } else {
      setErrorMessage(
        `${customMessage} (${t('auth.remainingAttempts', 'Remaining attempts: {count}', { count: 5 - newAttempts })})`
      );
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (isLocked || isPermanentlyBlocked) return;

    if (!email.trim() || !password.trim()) {
      setErrorMessage(t('auth.emailPasswordRequired', 'Email and Password are required.'));
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (!validateEmailFormat(normalizedEmail)) {
      setErrorMessage(t('auth.invalidEmailFormat', 'Invalid email format (example: name@andima.co.id).'));
      return;
    }

    setIsSigningIn(true);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalizedEmail, password }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        if (response.status === 403) {
          setErrorMessage(body?.error?.message || t('auth.noCcrAccess', 'Account does not have CCR access.'));
        } else {
          handleFailedAttempt(body?.error?.message || t('auth.incorrectCredentials', 'Incorrect email or password.'));
        }
        return;
      }
      setLoginAttempts(0);
      setSuccessMessage(t('auth.loginSuccessRedirect', 'Login successful. Redirecting...'));
      window.setTimeout(() => {
        router.replace('/');
        router.refresh();
      }, 700);
    } catch {
      setErrorMessage(t('auth.loginConnectionFailed', 'Login connection failed. Please try again.'));
    } finally {
      setIsSigningIn(false);
    }
  };

  return (
    <main className="relative min-h-screen w-full overflow-x-hidden bg-[#07111F] text-[#0F172A] selection:bg-[#3B6FF5] selection:text-white font-sans">
      {/* 1. Full-Screen Logistics Background */}
      <div className="absolute inset-0 z-0">
        <img
          src="https://images.unsplash.com/photo-1578575437130-527eed3abbec?q=80&w=1600&auto=format&fit=crop"
          alt="PT. Andima Transportindo Port Operations"
          className="h-full w-full object-cover object-center opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#07111F]/90 via-[#0B192E]/70 to-[#07111F]/75 pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#050C18] via-transparent to-[#07111F]/60 pointer-events-none" />
      </div>

      {/* Subtle Ambient Blue Glow (Mid Reference) */}
      <div className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 h-72 w-[680px] max-w-full rounded-full bg-[#1D4ED8]/25 blur-[110px] z-0" />

      {/* Top-Right Language Switcher */}
      <div className="absolute right-5 top-5 z-20 sm:right-8 sm:top-6">
        <div
          role="group"
          aria-label={t('nav.selectLanguage', 'Select language')}
          className="inline-flex items-center rounded-full border border-[#e2e8f0]/80 bg-[#f1f5f9]/95 p-[3px] text-[11px] font-medium shadow-md backdrop-blur-sm"
        >
          <button
            type="button"
            onClick={() => setLanguage('en')}
            aria-label={t('nav.switchToEnglish', 'Switch language to English')}
            aria-pressed={language === 'en'}
            className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] transition-all ${
              language === 'en' ? 'bg-white font-bold text-[#121B2E] shadow-2xs' : 'text-[#424753] hover:text-[#121B2E]'
            }`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => setLanguage('id')}
            aria-label={t('nav.switchToIndonesian', 'Switch language to Indonesian')}
            aria-pressed={language === 'id'}
            className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] transition-all ${
              language === 'id' ? 'bg-white font-bold text-[#121B2E] shadow-2xs' : 'text-[#424753] hover:text-[#121B2E]'
            }`}
            >
            ID
          </button>
        </div>
      </div>

      {/* Main Split Container (Mid Layout: Left Glass Card + Right Centered Brand) */}
      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-7xl flex-col items-center justify-center gap-10 px-5 py-16 sm:px-10 lg:flex-row lg:justify-between lg:gap-12 lg:px-16">
        {/* Mobile Brand Header */}
        <div className="flex flex-col items-center text-center md:hidden">
          <div className="mb-3 flex size-20 items-center justify-center">
            <Image
              src="/images/Logo ANDIMA.png"
              alt="Logo Andima"
              width={80}
              height={80}
              className="h-full w-full object-contain drop-shadow-[0_6px_18px_rgba(0,0,0,0.6)]"
              priority
            />
          </div>
          <p className="font-heading text-xl font-extrabold uppercase tracking-wide text-white drop-shadow-md">
            PT. ANDIMA TRANSPORTINDO
          </p>
        </div>

        {/* Left Side: Frosted Glass Login Card */}
        <div className="w-full max-w-[460px] shrink-0">
          <div className="relative overflow-hidden rounded-3xl border border-white/60 bg-[#E2E8F0]/88 p-7 shadow-[0_24px_60px_rgba(7,17,31,0.55)] backdrop-blur-xl sm:p-10">
            {/* Greeting & Subtitle */}
            <div className="mb-7 text-left">
              <h2 className="font-heading text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-[26px]">
                {greetingText},
              </h2>
              <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#475569] sm:text-[13px]">
                {t('auth.loginSubtitle', 'Please sign in with your registered account to access the dashboard.')}
              </p>
            </div>

            {/* Form Fields */}
            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1.5 block font-heading text-[11px] font-bold uppercase tracking-wider text-[#334155]"
                >
                  {t('auth.emailLabel', 'Email')}
                </label>
                <input
                  id="login-email"
                  type="email"
                  placeholder="name@andima.co.id"
                  value={email}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
                  disabled={isLocked || isPermanentlyBlocked}
                  autoComplete="email"
                  className="w-full rounded-xl border border-slate-200/90 bg-white px-4 py-3 text-sm font-medium text-[#0F172A] placeholder-[#64748B] shadow-2xs transition-all focus:border-[#3B6FF5] focus:outline-none focus:ring-2 focus:ring-[#3B6FF5]/25 disabled:opacity-50"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block font-heading text-[11px] font-bold uppercase tracking-wider text-[#334155]"
                >
                  {t('auth.passwordLabel', 'Password')}
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••••••"
                    value={password}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
                    disabled={isLocked || isPermanentlyBlocked}
                    autoComplete="current-password"
                    className="w-full rounded-xl border border-slate-200/90 bg-white py-3 pl-4 pr-11 text-sm font-medium text-[#0F172A] placeholder-[#64748B] shadow-2xs transition-all focus:border-[#3B6FF5] focus:outline-none focus:ring-2 focus:ring-[#3B6FF5]/25 disabled:opacity-50"
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    disabled={isLocked || isPermanentlyBlocked}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 cursor-pointer p-1 text-[#64748B] transition-colors hover:text-[#3B6FF5] disabled:opacity-50"
                  >
                    {showPassword ? <Eye className="size-4.5" /> : <EyeOff className="size-4.5" />}
                  </button>
                </div>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-center gap-2.5 rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/10 p-3.5 text-xs font-semibold text-[#DC2626]"
                >
                  <svg className="size-4.5 shrink-0 fill-current" viewBox="0 0 20 20">
                    <path d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" />
                  </svg>
                  <span>{errorMessage}</span>
                </div>
              )}

              {successMessage && (
                <div
                  role="status"
                  className="flex items-center gap-2.5 rounded-xl border border-[#059669]/30 bg-[#059669]/10 p-3.5 text-xs font-semibold text-[#059669]"
                >
                  <svg className="size-4.5 shrink-0 fill-current" viewBox="0 0 20 20">
                    <path
                      fillRule="evenodd"
                      d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <span>{successMessage}</span>
                </div>
              )}

              {/* Primary LOGIN Button (Mid Style) */}
              <button
                type="submit"
                disabled={isLocked || isPermanentlyBlocked || isSigningIn}
                className="mt-1 w-full cursor-pointer rounded-xl bg-[#3B6FF5] px-5 py-3.5 font-heading text-xs font-bold uppercase tracking-wider text-white shadow-[0_8px_22px_rgba(59,111,245,0.4)] transition-all hover:bg-[#2B5CE5] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
              >
                {isPermanentlyBlocked
                  ? t('auth.accountBlocked', 'ACCOUNT BLOCKED')
                  : isLocked
                    ? t('auth.pleaseWait', 'PLEASE WAIT {seconds}S', { seconds: countdown })
                    : isSigningIn
                      ? t('auth.signingIn', 'SIGNING IN...')
                      : t('auth.loginBtn', 'LOGIN')}
              </button>
            </form>

            {/* Left-Aligned Forgot Password Link (Mid Reference) */}
            <div className="mt-4 text-left">
              <Link href="/forgot-password" className="text-xs font-medium text-[#3B6FF5] hover:underline">
                {t('auth.forgotPassword', 'Forgot password?')}
              </Link>
            </div>
          </div>
        </div>

        {/* Right Side: Centered Prominent Brand Showcase (Mid Reference) */}
        <div className="pointer-events-none hidden flex-1 select-none flex-col items-center justify-center text-center md:flex">
          <div className="mb-4 flex size-32 items-center justify-center lg:size-40">
            <Image
              src="/images/Logo ANDIMA.png"
              alt="Logo Andima"
              width={160}
              height={160}
              className="h-full w-full object-contain drop-shadow-[0_10px_28px_rgba(0,0,0,0.65)]"
              priority
            />
          </div>
          <h1 className="font-heading text-2xl font-extrabold uppercase leading-tight tracking-wide text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.85)] sm:text-3xl lg:text-4xl">
            PT. ANDIMA
            <br />
            TRANSPORTINDO
          </h1>
        </div>
      </div>
    </main>
  );
}

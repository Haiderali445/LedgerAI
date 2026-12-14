import type { Config } from 'tailwindcss';

export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-body)', 'system-ui', '-apple-system', 'sans-serif'],
        heading: ['var(--font-heading)', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        // Brand & Surface Tokens mapped to CSS custom properties in src/styles/tokens.css
        pine: {
          DEFAULT: 'rgb(var(--color-pine-rgb) / <alpha-value>)',
          hover: 'rgb(var(--color-pine-hover-rgb) / <alpha-value>)',
          soft: 'rgb(var(--color-pine-soft-rgb) / <alpha-value>)',
        },
        parchment: {
          DEFAULT: 'rgb(var(--color-parchment-rgb) / <alpha-value>)',
          surface: 'rgb(var(--color-surface-rgb) / <alpha-value>)',
          elevated: 'rgb(var(--color-elevated-rgb) / <alpha-value>)',
        },
        slateRule: {
          DEFAULT: 'rgb(var(--color-slate-rule-rgb) / <alpha-value>)',
        },
        brass: {
          DEFAULT: 'rgb(var(--color-brass-rgb) / <alpha-value>)',
          soft: 'rgb(var(--color-brass-soft-rgb) / <alpha-value>)',
        },
        canvas: 'var(--bg-canvas)',
        surface: 'var(--bg-surface)',
        elevated: 'var(--bg-elevated)',
        authPine: 'var(--bg-auth-pine)',
        ink: {
          primary: 'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          muted: 'var(--text-muted)',
          inverse: 'var(--text-inverse)',
        },
        borderSubtle: 'var(--border-subtle)',
        borderStrong: 'var(--border-strong)',
        accentPrimary: 'var(--accent-primary)',
        accentSecondary: 'var(--accent-secondary)',
        status: {
          success: 'var(--status-success)',
          successBg: 'var(--status-success-bg)',
          warning: 'var(--status-warning)',
          warningBg: 'var(--status-warning-bg)',
          danger: 'var(--status-danger)',
          dangerBg: 'var(--status-danger-bg)',
          info: 'var(--status-info)',
          infoBg: 'var(--status-info-bg)',
        },
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        drawer: 'var(--shadow-drawer)',
      },
    },
  },
  plugins: [],
} satisfies Config;

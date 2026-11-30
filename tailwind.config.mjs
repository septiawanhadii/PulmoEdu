/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}'],
  theme: {
    extend: {
      colors: {
        'plm-bg': 'rgb(var(--plm-bg) / <alpha-value>)',
        'plm-surface': 'rgb(var(--plm-surface) / <alpha-value>)',
        'plm-accent': 'rgb(var(--plm-accent) / <alpha-value>)',
        'plm-accent-muted': 'rgb(var(--plm-accent-muted) / <alpha-value>)',
        'plm-text': 'rgb(var(--plm-text) / <alpha-value>)',
        'plm-text-muted': 'rgb(var(--plm-text-muted) / <alpha-value>)',

        // Semantic shortcuts
        'plm-success': 'rgb(var(--plm-success) / <alpha-value>)',
        'plm-warning': 'rgb(var(--plm-warning) / <alpha-value>)',
        'plm-error': 'rgb(var(--plm-error) / <alpha-value>)',
        'plm-info': 'rgb(var(--plm-info) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        display: ['Poppins', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      borderRadius: {
        'sm': '6px',
        'md': '12px',
        'lg': '20px',
        'full': '9999px',
      },
      boxShadow: {
        'sm': '0 1px 2px rgba(25, 69, 94, 0.06)',
        'md': '0 4px 12px rgba(25, 69, 94, 0.08)',
        'lg': '0 8px 24px rgba(25, 69, 94, 0.10)',
        'xl': '0 16px 40px rgba(25, 69, 94, 0.12)',
      },
    },
  },
  plugins: [],
};

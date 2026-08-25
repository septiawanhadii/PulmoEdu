/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}'],
  theme: {
    extend: {
      colors: {
        'plm-bg': '#f3f6eb',
        'plm-surface': '#FFFFFF',
        'plm-accent': '#568366',
        'plm-accent-muted': '#92c3a5',
        'plm-text': '#19455E',
        'plm-text-muted': '#416377',

        // Semantic shortcuts
        'plm-success': '#568366',
        'plm-warning': '#ffce55',
        'plm-error': '#FB6E52',
        'plm-info': '#19455E',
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

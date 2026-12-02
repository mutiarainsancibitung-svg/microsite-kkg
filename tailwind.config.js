/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', '"Inter"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace']
      },
      borderRadius: {
        none: '0px',
        sm: '0.25rem',
        DEFAULT: '0.5rem',
        md: '0.5rem',
        lg: '0.625rem',
        xl: '0.75rem',
        '2xl': '1rem',
        '3xl': '1rem',
        full: '1rem'
      },
      colors: {
        edma: {
          dark: '#0B3B45',
          darker: '#072B33',
          teal: '#0E8A8D',
          mint: '#2BB673',
          soft: '#F5FAF8',
          orange: '#F97316',
          coral: '#EE6C4D'
        }
      },
      boxShadow: {
        corporate: '0 2px 14px -2px rgba(11, 59, 69, 0.07), 0 1px 4px -1px rgba(11, 59, 69, 0.04)',
        'corporate-lg': '0 14px 32px -8px rgba(11, 59, 69, 0.14), 0 4px 10px -2px rgba(11, 59, 69, 0.06)'
      }
    }
  },
  plugins: []
};

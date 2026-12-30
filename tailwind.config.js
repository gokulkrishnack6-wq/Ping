/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F7F9F8',
        backdrop: '#EEF2F0',
        surface: '#FFFFFF',
        border: '#E4EBE7',
        tint: '#EDF6F2',
        'tint-soft': '#E9F5F0',
        emerald: {
          brand: '#0E6F4E',
          'brand-hover': '#0B5A3F',
          wave: '#10B981',
        },
        ink: {
          DEFAULT: '#111815',
          muted: '#5B6B64',
          subtle: '#6B7A73',
        },
        amber: {
          clap: '#D97706',
        },
        crimson: {
          alert: '#DC2626',
          soft: '#FEF2F2',
          border: '#FECACA',
        },
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px rgba(15, 23, 20, 0.04)',
        frame: '0 12px 40px rgba(15, 23, 20, 0.08)',
      },
      keyframes: {
        'ring-pulse-light': {
          '0%, 100%': { transform: 'scale(1)', opacity: '0.55' },
          '50%': { transform: 'scale(1.06)', opacity: '0.2' },
        },
      },
      animation: {
        'ring-pulse-light': 'ring-pulse-light 2.4s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

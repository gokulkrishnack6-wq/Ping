/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#011425',
        backdrop: '#011425',
        surface: '#062B3A',
        border: 'rgba(184, 213, 223, 0.16)',
        tint: '#1F4959',
        'tint-soft': 'rgba(31, 73, 89, 0.65)',
        navy: {
          midnight: '#011425',
          deep: '#062B3A',
        },
        teal: {
          deep: '#062B3A',
          ocean: '#1F4959',
          muted: '#5C7C89',
        },
        ice: {
          DEFAULT: '#B8D5DF',
        },
        emerald: {
          brand: '#B8D5DF',
          'brand-hover': '#FFFFFF',
          wave: '#34D399',
        },
        ink: {
          DEFAULT: '#FFFFFF',
          muted: 'rgba(184, 213, 223, 0.78)',
          subtle: '#5C7C89',
        },
        amber: {
          clap: '#F59E0B',
        },
        crimson: {
          alert: '#F87171',
          soft: 'rgba(220, 38, 38, 0.18)',
          border: 'rgba(248, 113, 113, 0.38)',
        },
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        card: '0 8px 24px rgba(1, 20, 37, 0.42), inset 0 1px 0 rgba(184, 213, 223, 0.14)',
        frame: '0 24px 64px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(184, 213, 223, 0.14)',
        sos: '0 0 38px rgba(184, 213, 223, 0.38), 0 14px 34px rgba(1, 20, 37, 0.7), inset 0 2px 6px rgba(255, 255, 255, 0.92)',
        'sos-idle': '0 0 24px rgba(184, 213, 223, 0.22), 0 12px 28px rgba(1, 20, 37, 0.65), inset 0 1px 4px rgba(255, 255, 255, 0.75)',
      },
      keyframes: {
        'ring-pulse-light': {
          '0%, 100%': { transform: 'scale(1)', opacity: '0.72' },
          '50%': { transform: 'scale(1.06)', opacity: '0.28' },
        },
      },
      animation: {
        'ring-pulse-light': 'ring-pulse-light 2.4s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F8F7F6',
        backdrop: '#F2EFEA',
        surface: '#FFFFFF',
        'surface-soft': '#F8F7F6',
        ink: {
          DEFAULT: '#111827',
          muted: '#6B7280',
          subtle: '#9CA3AF',
        },
        ping: {
          red: '#FF3B30',
          coral: '#FF4B2B',
          orange: '#FF6B35',
          peach: '#FF8E53',
        },
        border: 'rgba(17, 24, 39, 0.08)',
        error: '#FF3B30',
      },
      fontFamily: {
        sans: ['"Inter"', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        display: ['"Inter"', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 8px 28px -12px rgba(17, 24, 39, 0.08), 0 1px 3px rgba(17, 24, 39, 0.04)',
        orb: '0 18px 38px -10px rgba(255, 59, 48, 0.52)',
        sos: '0 14px 30px -10px rgba(255, 59, 48, 0.5)',
        frame: '0 24px 64px -20px rgba(17, 24, 39, 0.14), 0 0 0 1px rgba(17, 24, 39, 0.05)',
      },
      keyframes: {
        'pin-shake': {
          '0%, 100%': { transform: 'translateX(0)' },
          '20%, 60%': { transform: 'translateX(-6px)' },
          '40%, 80%': { transform: 'translateX(6px)' },
        },
      },
      animation: {
        'pin-shake': 'pin-shake 0.32s ease-in-out',
      },
    },
  },
  plugins: [],
};

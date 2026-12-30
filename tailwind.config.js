/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        void: '#0A0A0C',
      },
      keyframes: {
        'pulse-border': {
          '0%, 100%': { boxShadow: 'inset 0 0 0 4px rgba(239, 68, 68, 0.95), inset 0 0 60px rgba(239, 68, 68, 0.25)' },
          '50%': { boxShadow: 'inset 0 0 0 8px rgba(239, 68, 68, 0.45), inset 0 0 24px rgba(239, 68, 68, 0.1)' },
        },
        'calm-ring': {
          '0%': { transform: 'scale(0.95)', opacity: '0.65' },
          '70%': { transform: 'scale(1.18)', opacity: '0' },
          '100%': { transform: 'scale(1.18)', opacity: '0' },
        },
      },
      animation: {
        'pulse-border': 'pulse-border 1s ease-in-out infinite',
        'calm-ring': 'calm-ring 2.4s cubic-bezier(0.2, 0.6, 0.35, 1) infinite',
      },
    },
  },
  plugins: [],
};

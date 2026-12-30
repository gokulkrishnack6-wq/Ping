/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#0A0F0D',
        backdrop: '#0A0F0D',
        surface: '#14211C',
        'surface-elevated': '#182923',
        border: '#2D423A',
        tint: '#182923',
        'tint-soft': 'rgba(31, 90, 69, 0.32)',
        forest: {
          bg: '#0A0F0D',
          deep: '#121C18',
          card: '#14211C',
          elevated: '#182923',
          border: '#2D423A',
        },
        gold: {
          DEFAULT: '#C4A468',
          dark: '#B5945A',
          light: '#E5C787',
          glow: '#5C4314',
          surface: '#3D2E12',
        },
        emerald: {
          brand: '#C4A468',
          'brand-hover': '#B5945A',
          deep: '#1F5A45',
          wave: '#34D399',
        },
        ink: {
          DEFAULT: '#F2EFE9',
          muted: '#94A39B',
          subtle: '#94A39B',
        },
        amber: {
          clap: '#C4A468',
        },
        crimson: {
          alert: '#DC2626',
          deep: '#991B1B',
          soft: 'rgba(153, 27, 27, 0.28)',
          border: 'rgba(220, 38, 38, 0.45)',
        },
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        card: '0 6px 20px rgba(0, 0, 0, 0.38), inset 0 1px 0 rgba(242, 239, 233, 0.04)',
        frame: '0 24px 64px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(45, 66, 58, 0.65)',
        gold: '0 0 36px rgba(92, 67, 20, 0.65), 0 0 18px rgba(196, 164, 104, 0.28)',
        'gold-btn': '0 6px 20px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 248, 228, 0.35)',
      },
      keyframes: {
        'ring-pulse-light': {
          '0%, 100%': { transform: 'scale(1)', opacity: '0.78' },
          '50%': { transform: 'scale(1.06)', opacity: '0.32' },
        },
      },
      animation: {
        'ring-pulse-light': 'ring-pulse-light 2.4s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

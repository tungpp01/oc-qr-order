import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './lib/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#FFF7ED',
          100: '#FFEDD5',
          200: '#FED7AA',
          300: '#FDBA74',
          400: '#FB923C',
          500: '#EA580C',
          600: '#D9480F',
          700: '#B8360A',
          800: '#9A3412',
          900: '#7C2D12',
        },
        shell: {
          bg: '#FFFBF5',
          card: '#FFFFFF',
          border: '#F1E6D8',
          ink: '#1C1917',
          muted: '#6B5E53',
        },
        herb: {
          50: '#F0FDFA',
          100: '#CCFBF1',
          600: '#0D9488',
          700: '#0F766E',
        },
      },
      fontFamily: {
        sans: ['var(--font-be-vietnam-pro)', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 4px 20px -4px rgba(28, 25, 23, 0.08)',
        bar: '0 -6px 24px -6px rgba(28, 25, 23, 0.14)',
      },
    },
  },
  plugins: [],
};

export default config;

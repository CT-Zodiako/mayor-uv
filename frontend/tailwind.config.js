/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{html,ts}'],
  theme: {
    extend: {
      colors: {
        uv: {
          low: '#22c55e',
          moderate: '#eab308',
          high: '#f97316',
          veryHigh: '#ef4444',
          extreme: '#7e22ce',
        },
      },
    },
  },
  plugins: [],
};

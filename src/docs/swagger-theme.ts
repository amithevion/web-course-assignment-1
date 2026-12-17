// The Swagger UI theme (DESIGN.md): stock Swagger with a light cinema accent. It changes the top
// bar, the title, the info text and the Authorize button. Method colors, layout and controls stay
// Swagger's own. Fonts and images are system ones, so the page loads nothing from the network.
// The hex values are DESIGN.md's `colors:` tokens; tests/api/docs.test.ts reads the file to check.

const color = {
  ink: '#1C1917',
  inkMuted: '#57534E',
  paper: '#FAF7F2',
  surface: '#FFFFFF',
  reelRed: '#9F1D20',
  marqueeGold: '#E8B54A',
};
const titleFont = 'Georgia, "Times New Roman", serif';

export const swaggerCss = `
body { background: ${color.paper}; }
.swagger-ui .topbar { background-color: ${color.ink}; border-bottom: 4px solid ${color.marqueeGold}; padding: 14px 0; }
.swagger-ui .topbar .link { display: none; }
.swagger-ui .topbar .download-url-wrapper { display: none; }
.swagger-ui .topbar-wrapper::before { content: "Movie Reviews API"; color: ${color.surface}; font-weight: 600; letter-spacing: 0.02em; }
.swagger-ui .info .title { font-family: ${titleFont}; font-size: 32px; font-weight: 700; color: ${color.ink}; }
.swagger-ui .info p, .swagger-ui .info li { color: ${color.inkMuted}; }
.swagger-ui .info a { color: ${color.reelRed}; }
.swagger-ui .opblock-tag { color: ${color.ink}; }
.swagger-ui .btn.authorize { background-color: ${color.reelRed}; border-color: ${color.reelRed}; color: ${color.surface}; border-radius: 4px; }
.swagger-ui .btn.authorize svg { fill: ${color.surface}; }
`.trim();

const color = {
  ink: '#1C1917',
  inkMuted: '#57534E',
  paper: '#FAF7F2',
  surface: '#FFFFFF',
  reelRed: '#9F1D20',
  marqueeGold: '#E8B54A',
};
const titleFont = 'Georgia, "Times New Roman", serif';

const light = 'html:not(.dark-mode)';

export const swaggerCss = `
${light} body { background: ${color.paper}; }
.swagger-ui .topbar { background-color: ${color.ink}; border-bottom: 4px solid ${color.marqueeGold}; padding: 14px 0; }
.swagger-ui .topbar .link { display: none; }
.swagger-ui .topbar .download-url-wrapper { display: none; }
.swagger-ui .topbar-wrapper::before { content: "Movie Reviews API"; color: ${color.surface}; font-weight: 600; letter-spacing: 0.02em; }
.swagger-ui .info .title { font-family: ${titleFont}; font-size: 32px; font-weight: 700; }
${light} .swagger-ui .info .title { color: ${color.ink}; }
${light} .swagger-ui .info p, ${light} .swagger-ui .info li { color: ${color.inkMuted}; }
${light} .swagger-ui .info a { color: ${color.reelRed}; }
.swagger-ui .btn.authorize, html.dark-mode .swagger-ui .scheme-container .btn.authorize { background-color: ${color.reelRed}; border-color: ${color.reelRed}; color: ${color.surface}; border-radius: 4px; }
.swagger-ui .btn.authorize svg, html.dark-mode .swagger-ui .scheme-container .btn.authorize svg { color: ${color.surface}; fill: ${color.surface}; }
`.trim();

import React from 'react';

export const DemoQrCode = ({ size = 160, ariaLabel = 'Demo QR code' }) => {
  const modules = [];
  const side = 29;
  const offset = 2;
  const finders = [[0, 0], [22, 0], [0, 22]];
  const inFinderArea = (x, y, ox, oy) => x >= ox - 1 && x <= ox + 7 && y >= oy - 1 && y <= oy + 7;

  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      const finder = finders.find(([ox, oy]) => inFinderArea(x, y, ox, oy));
      let dark = false;
      if (finder) {
        const [ox, oy] = finder;
        if (x >= ox && x <= ox + 6 && y >= oy && y <= oy + 6) {
          const ring = Math.max(Math.abs(x - ox - 3), Math.abs(y - oy - 3));
          dark = ring === 3 || ring <= 1;
        }
      } else if (y === 6 && x >= 8 && x <= 20) {
        dark = x % 2 === 0;
      } else if (x === 6 && y >= 8 && y <= 20) {
        dark = y % 2 === 0;
      } else if (x >= 18 && x <= 22 && y >= 18 && y <= 22) {
        const ring = Math.max(Math.abs(x - 20), Math.abs(y - 20));
        dark = ring === 2 || ring === 0;
      } else {
        const hash = (x * 17 + y * 31 + x * y * 7 + x * x * 3 + y * y * 5) % 13;
        dark = hash < 6 || (x + y) % 9 === 0;
      }
      if (dark) modules.push(<rect key={`${x}-${y}`} x={x + offset} y={y + offset} width="1" height="1" />);
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 33 33"
      role="img"
      aria-label={ariaLabel}
      shapeRendering="crispEdges"
      style={{ display: 'block', background: '#fff', margin: '0 auto' }}
    >
      <rect width="33" height="33" fill="#fff" />
      <g fill="#0f172a">{modules}</g>
    </svg>
  );
};

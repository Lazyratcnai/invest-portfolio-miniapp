const fs = require('fs');
const path = require('path');

// Minimal 81x81 PNG (gray square)
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAFEAAABRCAYAAACqj0o2AAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAEbSURBVHhe7doxTsNAEIXhfAmcQI0HyAVwApe4AhcQAylwAlR8AQnqVgkksgYxYixQBxHs0HZ7b3SGPn6klPB7+1tn9/25M0eOx+PxeDwej8fj8Xg8Ho/H4/F4PB6Px+PxeDwej8fjcT+Ov5SPxz/fE/9YPx7/fE/8Y/14/Pc88Y/14/Hf88Q/1o/Hf88T/1g/Hv89T/xj/Xj89zzxj/Xj8d/zxD/Wj8d/zxP/WAAeAHwEsFfgKYC3AlwFuFbgKcC3Al4FuFbgKcC3Al4FuFbgKcC3Al4FuFbgKcC3Al4FuFbgKcC3Al4FuFbgKcC3Al4FuFbgKcC3Al4FuFbgMcA8I36sfjv8Xg8Ho/H4/F4PB6Px+PxeDwej8fj8Xg8Ho/H4/F4PB6Px+PxeDwej8fj8fgBnmFMOBUmbL0AAAAASUVORK5CYII=', 'base64');

const iconsDir = path.join(__dirname, 'miniprogram', 'assets', 'icons');
const names = [
  'tab-home.png', 'tab-home-active.png',
  'tab-portfolio.png', 'tab-portfolio-active.png',
  'tab-profile.png', 'tab-profile-active.png'
];

names.forEach(function(n) {
  fs.writeFileSync(path.join(iconsDir, n), PNG);
});

console.log('Icons created: ' + names.length);

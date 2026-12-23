const fs = require('fs');
const p = 'D:/User/Diogo/Documents/DC/catalogo/tools/build-manifest.js';
let s = fs.readFileSync(p, 'utf8');

// fix cover field to pick up existing covers
s = s.replace(
  "      cover: null,",
  "      cover: fs.existsSync(path.join(coverDir, slugify(sd.series + '-' + (info.issueLabel||'0') + '-' + (info.year||'x')) + '.jpg')) ? ('covers/' + slugify(sd.series + '-' + (info.issueLabel||'0') + '-' + (info.year||'x')) + '.jpg') : (fs.existsSync(path.join(coverDir, slugify(sd.series + '-' + (info.issueLabel||'0') + '-' + (info.year||'x')) + '.png')) ? ('covers/' + slugify(sd.series + '-' + (info.issueLabel||'0') + '-' + (info.year||'x')) + '.png') : null),"
);

// fix badge checks to use .issue instead of .issueNum
s = s.replace(/it\.issueNum/g, 'it.issue');

fs.writeFileSync(p, s);
console.log('fixed');
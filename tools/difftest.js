// Differential test: run each case in tools/cases*.rb (separated by lines "#---") in real Ruby and in the simulator.
const fs = require('fs'), path = require('path');
const { realRun } = require('./real.js'); const { simRun } = require('./rsim.js');
const file = process.argv[2] || path.join(__dirname, 'cases.rb'); const only = process.argv[3];
const cases = fs.readFileSync(file, 'utf8').split(/^#---.*$/m).map(s => s.replace(/^\n/, '')).filter(s => s.trim());
let bad = 0;
cases.forEach((c, i) => {
  if (only && String(i) !== only) return;
  const r = realRun(c), s = simRun(c);
  const ro = r.out + (r.exit ? '[exit ' + r.exit + ']' : ''), so = s.out + (s.exit ? '[exit ' + s.exit + ']' : '');
  if (ro !== so) { bad++; console.log(`--- case ${i}\n${c.slice(0, 400)}\n--- real\n${r.out}${r.err.split('\n')[0]}\n--- sim\n${s.out}${s.err}`); }
});
console.log(cases.length + ' cases, ' + bad + ' differences');

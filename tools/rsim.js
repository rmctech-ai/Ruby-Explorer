// Run Ruby code in the browser simulator from Node: node tools/rsim.js 'puts 1' | node tools/rsim.js -f file.rb
const path = require('path'), fs = require('fs');
require(path.join(__dirname, '../js/rubycore.js')); require(path.join(__dirname, '../js/ruby.js'));
module.exports = { simRun: code => globalThis.RubyVM.run(code) };
if (require.main === module) { const code = process.argv[2] === '-f' ? fs.readFileSync(process.argv[3], 'utf8') : process.argv[2]; const r = globalThis.RubyVM.run(code); process.stdout.write(r.out + r.err); if (process.argv[4] !== '-q') console.log('[exit ' + r.exit + ']'); }

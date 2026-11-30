// Run Ruby code with the real Ruby 3.3 interpreter (stdout+stderr combined), as main.rb.
const fs = require('fs'), cp = require('child_process');
const W = '/tmp/rbreal'; fs.mkdirSync(W, { recursive: true });
function realRun(code) {
  fs.writeFileSync(W + '/main.rb', code);
  const r = cp.spawnSync('ruby', ['main.rb'], { cwd: W, encoding: 'utf8', timeout: 20000, env: Object.assign({}, process.env, { RUBYOPT: '' }) });
  return { out: r.stdout, err: r.stderr, all: r.stdout + r.stderr, exit: r.status };
}
module.exports = { realRun };
if (require.main === module) { const r = realRun(process.argv[2]); process.stdout.write(r.all); console.log('[exit ' + r.exit + ']'); }

/* Ruby Explorer — the Ruby runtime (a teaching subset of Ruby 3.3) that runs in your browser.
   Parser: js/rubycore.js. Every lesson example is compared with real Ruby 3.3 by tools/verify.js. */
(function (root) {
  'use strict';
  const { parse, RSyntaxError } = root.RubyCore;

  /* ============================== VALUES ============================== */
  class RString { constructor(s) { this.s = s; this.frozen = false; } }
  class RFloat { constructor(v) { this.v = v; } }
  class RSym { constructor(n) { this.n = n; } }
  const SYMS = new Map(); const sym = n => { let s = SYMS.get(n); if (!s) { s = new RSym(n); SYMS.set(n, s); } return s; };
  class RRange { constructor(b, e, excl) { this.b = b; this.e = e; this.excl = excl; } }
  class RHash { constructor() { this.map = new Map(); this.def = null; this.defProc = null; this.frozen = false; } }
  class RObject { constructor(cls) { this.cls = cls; this.iv = new Map(); this.frozen = false; } }
  class RClass {
    constructor(name, sup, isModule) { this.name = name; this.sup = sup || null; this.isModule = !!isModule; this.meths = new Map(); this.smeths = new Map(); this.consts = new Map(); this.includes = []; this.extends = []; this.iv = new Map(); this.cvars = new Map(); this.lexParent = null; }
  }
  class RProc { constructor(params, body, ctx, lambda) { this.params = params; this.body = body; this.ctx = ctx; this.lambda = lambda; } }
  class REnum { constructor(items, kind, src, fn) { this.items = items; this.kind = kind; this.src = src; this.fn = fn; } }
  class RSet { constructor() { this.map = new Map(); this.frozen = false; } }
  class RMatch { constructor(m, str, re) { this.m = m; this.str = str; this.re = re; } }
  class RRegex { constructor(src, flags) { this.src = src; this.flags = flags || ''; this.js = toJsRegex(src, this.flags); } }
  class RMethodObj { constructor(recv, name) { this.recv = recv; this.name = name; } }
  class RIO { constructor(fd) { this.fd = fd; } }

  /* control-flow signals */
  class BreakSig { constructor(v, tag) { this.v = v; this.tag = tag; } }
  class NextSig { constructor(v) { this.v = v; } }
  class ReturnSig { constructor(v, frame) { this.v = v; this.frame = frame; } }
  class RetrySig { }
  class ThrowSig { constructor(tag, v) { this.tag = tag; this.v = v; } }
  class RubyError { constructor(exc) { this.exc = exc; } }
  class StopRun { constructor(code) { this.code = code; } }

  /* ============================== CLASSES ============================== */
  let C = {}, JSONMod, JPE, MathMod;
  function buildClasses() {
  C = {};
  function defClass(name, sup, mod) { const c = new RClass(name, sup, mod); C[name] = c; return c; }
  defClass('BasicObject', null); defClass('Object', C.BasicObject); defClass('Module', C.Object); defClass('Class', C.Module);
  defClass('Kernel', null, true); defClass('Comparable', null, true); defClass('Enumerable', null, true);
  C.Object.includes.push(C.Kernel);
  for (const [n, s] of [['NilClass', 'Object'], ['TrueClass', 'Object'], ['FalseClass', 'Object'], ['Numeric', 'Object'], ['Integer', 'Numeric'], ['Float', 'Numeric'], ['String', 'Object'], ['Symbol', 'Object'], ['Array', 'Object'], ['Hash', 'Object'], ['Range', 'Object'], ['Proc', 'Object'], ['Regexp', 'Object'], ['MatchData', 'Object'], ['Struct', 'Object'], ['Set', 'Object'], ['Enumerator', 'Object'], ['Method', 'Object'], ['IO', 'Object'], ['Time', 'Object'],
    ['Exception', 'Object'], ['ScriptError', 'Exception'], ['NotImplementedError', 'ScriptError'], ['StandardError', 'Exception'], ['RuntimeError', 'StandardError'], ['ArgumentError', 'StandardError'], ['TypeError', 'StandardError'], ['NameError', 'StandardError'], ['NoMethodError', 'NameError'], ['ZeroDivisionError', 'StandardError'], ['IndexError', 'StandardError'], ['KeyError', 'IndexError'], ['StopIteration', 'IndexError'], ['RangeError', 'StandardError'], ['FloatDomainError', 'RangeError'], ['FrozenError', 'RuntimeError'], ['IOError', 'StandardError'], ['SecurityError', 'Exception'], ['SystemExit', 'Exception'], ['Interrupt', 'Exception'], ['EncodingError', 'StandardError'], ['FiberError', 'StandardError'], ['ThreadError', 'StandardError'], ['UncaughtThrowError', 'ArgumentError'], ['LocalJumpError', 'StandardError'], ['SystemStackError', 'Exception']]) defClass(n, C[s]);
  for (const k of ['Numeric', 'String', 'Integer', 'Float']) C[k].includes.push(C.Comparable);
  for (const k of ['Array', 'Hash', 'Range', 'Struct', 'Set', 'Enumerator']) C[k].includes.push(C.Enumerable);
  JSONMod = defClass('JSON', null, true); JPE = new RClass('JSON::ParserError', C.StandardError); JSONMod.consts.set('ParserError', JPE); JSONMod.consts.set('JSONError', C.StandardError);
  MathMod = defClass('Math', null, true); MathMod.consts.set('PI', new RFloat(Math.PI)); MathMod.consts.set('E', new RFloat(Math.E));
  C.Float.consts.set('INFINITY', new RFloat(Infinity)); C.Float.consts.set('NAN', new RFloat(NaN)); C.Float.consts.set('EPSILON', new RFloat(Number.EPSILON));
  C.Integer.consts.set('MAX', 2 ** 53 - 1);
  for (const n of Object.keys(C)) C.Object.consts.set(n, C[n]);

  }
  /* ============================== HELPERS ============================== */
  const str = s => new RString(s);
  const isInt = v => typeof v === 'number' || typeof v === 'bigint';
  const isNum = v => isInt(v) || v instanceof RFloat;
  const fv = v => v instanceof RFloat ? v.v : Number(v);
  const truthy = v => v !== null && v !== false && v !== undefined;
  const normInt = v => typeof v === 'bigint' && v >= BigInt(Number.MIN_SAFE_INTEGER) && v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : v;
  const big = v => typeof v === 'bigint' ? v : BigInt(v);
  function classOf(v) {
    if (v === null || v === undefined) return C.NilClass; if (v === true) return C.TrueClass; if (v === false) return C.FalseClass;
    if (isInt(v)) return C.Integer; if (v instanceof RFloat) return C.Float; if (v instanceof RString) return C.String; if (v instanceof RSym) return C.Symbol;
    if (Array.isArray(v)) return v.cls || C.Array; if (v instanceof RHash) return C.Hash; if (v instanceof RRange) return C.Range; if (v instanceof RProc) return C.Proc;
    if (v instanceof RObject) return v.cls; if (v instanceof RClass) return v.isModule ? C.Module : C.Class; if (v instanceof RSet) return C.Set; if (v instanceof REnum) return C.Enumerator;
    if (v instanceof RRegex) return C.Regexp; if (v instanceof RMatch) return C.MatchData; if (v instanceof RMethodObj) return C.Method; if (v instanceof RIO) return C.IO;
    return C.Object;
  }
  function ancestors(cls) {
    const out = [];
    const addMods = c => { for (let k = c.includes.length - 1; k >= 0; k--) { const m = c.includes[k]; if (!out.includes(m)) { out.push(m); addMods(m); } } };
    for (let c = cls; c; c = c.sup) { out.push(c); addMods(c); }
    return out;
  }
  function isA(v, cls) { if (cls === C.Kernel || cls === C.BasicObject) return true; return ancestors(classOf(v)).includes(cls) || (v instanceof RObject && v.singleton && v.singleton.includes.includes(cls)); }
  function findMethod(cls, name) { for (const c of ancestors(cls)) { const m = c.meths.get(name); if (m) return m; } return null; }
  function findSMethod(cls, name) { for (let c = cls; c; c = c.sup) { const m = c.smeths.get(name); if (m) return m; for (const e of c.extends) { const mm = findMethod(e, name); if (mm) return mm; } } return null; }
  function clsName(c) { return c.name || '#<Class>'; }

  /* ============================== ERRORS ============================== */
  function mkExc(cls, msg) { const o = new RObject(cls); o.iv.set('@message', msg == null ? null : str(msg)); return o; }
  function rbErr(clsName, msg) { return new RubyError(mkExc(C[clsName], msg)); }
  const noMethod = (name, v) => rbErr('NoMethodError', `undefined method \`${name}' for ${describeForError(v)}`);
  function describeForError(v) {
    if (v === null) return 'nil'; if (v === true) return 'true'; if (v === false) return 'false';
    if (v instanceof RClass) return (v.isModule ? 'module ' : 'class ') + clsName(v);
    if (v instanceof RObject && v.isMain) return 'main';
    return 'an instance of ' + clsName(classOf(v));
  }
  function argErr(given, expected) { return rbErr('ArgumentError', `wrong number of arguments (given ${given}, expected ${expected})`); }

  /* ============================== FORMATTING ============================== */
  function floatToS(x) {
    if (Number.isNaN(x)) return 'NaN'; if (x === Infinity) return 'Infinity'; if (x === -Infinity) return '-Infinity';
    if (x === 0) return Object.is(x, -0) ? '-0.0' : '0.0';
    let s = String(x); // shortest round-trip, like Ruby
    let m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(s);
    const sign = m[1]; let digits = m[2] + (m[3] || ''); let exp = (m[4] ? parseInt(m[4], 10) : 0) + m[2].length - 1;
    digits = digits.replace(/^0+/, ''); if (!digits) digits = '0';
    if (m[2] === '0') { const lead = (m[3] || '').match(/^0*/)[0].length; exp = -(lead + 1); digits = (m[3] || '').slice(lead); }
    digits = digits.replace(/0+$/, '') || '0';
    if (exp < -4 || exp >= 15) { const mant = digits[0] + '.' + (digits.slice(1) || '0'); return `${sign}${mant}e${exp < 0 ? '-' : '+'}${String(Math.abs(exp)).padStart(2, '0')}`; }
    if (exp >= 0) { const ip = digits.slice(0, exp + 1).padEnd(exp + 1, '0'); const fp = digits.slice(exp + 1) || '0'; return `${sign}${ip}.${fp}`; }
    return `${sign}0.${'0'.repeat(-exp - 1)}${digits}`;
  }
  function inspectStr(s) {
    let o = '"';
    for (const ch of s) {
      const c = ch.codePointAt(0);
      if (ch === '"') o += '\\"'; else if (ch === '\\') o += '\\\\'; else if (ch === '\n') o += '\\n'; else if (ch === '\t') o += '\\t'; else if (ch === '\r') o += '\\r'; else if (ch === '\x1b') o += '\\e'; else if (ch === '\0') o += '\\0'; else if (ch === '\x07') o += '\\a'; else if (ch === '\b') o += '\\b'; else if (ch === '\f') o += '\\f'; else if (ch === '\v') o += '\\v';
      else if (ch === '#') o += '#';
      else if (c < 32 || c === 127) o += '\\x' + c.toString(16).toUpperCase().padStart(2, '0');
      else o += ch;
    }
    return (o + '"').replace(/#(?=[{$@])/g, '\\#');
  }
  const SYM_PLAIN = /^([A-Za-z_][A-Za-z0-9_]*[?!=]?|\[\]=?|[+\-*\/%<>!~^&|]|\*\*|<=>|==|===|=~|!=|<<|>>|<=|>=|[+-]@|@[A-Za-z_]\w*)$/;
  function inspectSym(n) { return ':' + (SYM_PLAIN.test(n) ? n : inspectStr(n)); }
  function inspect(v, I) {
    if (v === null || v === undefined) return 'nil'; if (v === true) return 'true'; if (v === false) return 'false';
    if (typeof v === 'number') return String(v); if (typeof v === 'bigint') return v.toString();
    if (v instanceof RFloat) return floatToS(v.v);
    if (v instanceof RString) return inspectStr(v.s);
    if (v instanceof RSym) return inspectSym(v.n);
    if (Array.isArray(v)) { if (I.seen.includes(v)) return '[...]'; I.seen.push(v); const r = '[' + v.map(x => I.insp(x)).join(', ') + ']'; I.seen.pop(); return r; }
    if (v instanceof RHash) { if (!v.map.size) return '{}'; if (I.seen.includes(v)) return '{...}'; I.seen.push(v); const r = '{' + [...v.map.values()].map(([k, x]) => `${I.insp(k)}=>${I.insp(x)}`).join(', ') + '}'; I.seen.pop(); return r; }
    if (v instanceof RRange) return `${v.b === null ? '' : I.insp(v.b)}${v.excl ? '...' : '..'}${v.e === null ? '' : I.insp(v.e)}`;
    if (v instanceof RClass) return clsName(v);
    if (v instanceof RSet) return `#<Set: {${[...v.map.values()].map(x => I.insp(x)).join(', ')}}>`;
    if (v instanceof RRegex) return `/${v.src}/${v.flags.replace(/[^mix]/g, '')}`;
    if (v instanceof RMatch) return `#<MatchData ${inspectStr(v.m[0])}${v.m.slice(1).map((g, k) => ` ${(v.m.groups && Object.keys(v.m.groups)[k]) || k + 1}:${g === undefined ? 'nil' : inspectStr(g)}`).join('')}>`;
    if (v instanceof RProc) return v.lambda ? '#<Proc:0x0001 (lambda)>' : '#<Proc:0x0001>';
    if (v instanceof REnum) return '#<Enumerator: ...>';
    if (v instanceof RIO) return v.fd === 1 ? '#<IO:<STDOUT>>' : '#<IO:<STDERR>>';
    if (v instanceof RObject) {
      if (isA(v, C.Exception)) { const m = excMessage(v); return `#<${clsName(v.cls)}: ${m}>`; }
      if (v.cls.structFields) return `#<struct ${v.cls.name ? clsName(v.cls) + ' ' : ''}${v.cls.structFields.map(f => `${f}=${I.insp(v.iv.get('@' + f))}`).join(', ')}>`;
      if (v.isMain) return 'main';
      if (I.seen.includes(v)) return `#<${clsName(v.cls)} ...>`;
      I.seen.push(v);
      const ivs = [...v.iv.entries()].map(([k, x]) => `${k}=${I.insp(x)}`);
      I.seen.pop();
      return `#<${clsName(v.cls)}${ivs.length ? ' ' + ivs.join(', ') : ''}>`;
    }
    return String(v);
  }
  function excMessage(e) { const m = e.iv.get('@message'); return m == null ? clsName(e.cls) : (m instanceof RString ? m.s : String(m)); }

  /* regex conversion (Ruby → JS) */
  function toJsRegex(src, flags) {
    let s = src;
    if (flags.includes('x')) s = s.replace(/\\#/g, '\u0001').replace(/#.*$/gm, '').replace(/\s+/g, '').replace(/\u0001/g, '\\#');
    s = s.replace(/\\A/g, '(?<![\\s\\S])').replace(/\\z/g, '(?![\\s\\S])').replace(/\\Z/g, '(?=\\n?(?![\\s\\S]))').replace(/\\h/g, '[0-9a-fA-F]').replace(/\\H/g, '[^0-9a-fA-F]').replace(/\(\?<([A-Za-z_]\w*)>/g, '(?<$1>').replace(/\[\[:alpha:\]\]/g, '[A-Za-z]').replace(/\[\[:digit:\]\]/g, '\\d').replace(/\[\[:space:\]\]/g, '\\s').replace(/\[\[:upper:\]\]/g, '[A-Z]').replace(/\[\[:lower:\]\]/g, '[a-z]').replace(/\[\[:alnum:\]\]/g, '[A-Za-z0-9]').replace(/\[\[:punct:\]\]/g, '[!-\\/:-@\\[-`{-~]').replace(/\\p\{Alpha\}/g, '\\p{L}');
    let f = 'mu' + (flags.includes('i') ? 'i' : '') + (flags.includes('m') ? 's' : '');
    try { return new RegExp(s, f); } catch (e) { try { return new RegExp(s, f.replace('u', '')); } catch (e2) { throw rbErr('RegexpError', e2.message); } }
  }

  /* ============================== INTERPRETER ============================== */
  function makeVM(opts) {
    opts = opts || {};
    buildClasses();
    let out = '', err = '', size = 0; const MAX = 200000;
    const w = (s, e) => { size += s.length; if (size > MAX) { if (size - s.length <= MAX) err += '\n… output cut at 200 KB\n'; return; } if (e) err += s; else out += s; if (opts.onWrite) opts.onWrite(s, e); };
    let steps = 0; const MAXSTEPS = opts.maxSteps || 5e6;
    const main = new RObject(C.Object); main.isMain = true;
    let lastMatch = null;
    const globals = new Map([['$stdout', new RIO(1)], ['$stderr', new RIO(2)], ['$PROGRAM_NAME', str('main.rb')], ['$0', str('main.rb')]]);
    C.Object.consts.set('STDOUT', globals.get('$stdout')); C.Object.consts.set('STDERR', globals.get('$stderr'));
    C.Object.consts.set('ARGV', []); C.Object.consts.set('RUBY_VERSION', str('3.3.6'));
    C.Object.consts.set('ENV', (() => { const h = new RHash(); h.isEnv = true; return h; })());
    let depth = 0;

    const I = { seen: [], insp: v => insp(v) };
    function insp(v) {
      if (v instanceof RObject || (Array.isArray(v) && v.cls) ) { const m = findMethod(classOf(v), 'inspect'); if (m) return toRStr(invoke(v, m, [], null, 'inspect')); }
      if (v instanceof RObject && !v.cls.structFields && !isA(v, C.Exception) && !v.isMain) { const m = findMethod(classOf(v), 'to_s'); if (m && false) return toRStr(invoke(v, m, [], null, 'to_s')); }
      return inspect(v, I);
    }
    function toS(v) {
      if (v instanceof RString) return v.s;
      if (v === null || v === undefined) return '';
      if (v instanceof RObject || v instanceof RClass || (Array.isArray(v) && v.cls)) {
        const m = v instanceof RClass ? findSMethod(v, 'to_s') : findMethod(classOf(v), 'to_s');
        if (m) return toRStr(invoke(v, m, [], null, 'to_s'));
        if (v instanceof RObject) { if (isA(v, C.Exception)) return excMessage(v); if (v.cls.structFields) return insp(v); if (v.isMain) return 'main'; return `#<${clsName(v.cls)}>`; }
      }
      if (v instanceof RSym) return v.n;
      if (Array.isArray(v) || v instanceof RHash) return insp(v);
      if (v instanceof RProc || v instanceof RSet || v instanceof RRange || v instanceof RRegex) { if (v instanceof RRegex) return `(?${v.flags.includes('m') ? 'm' : ''}${v.flags.includes('i') ? 'i' : ''}${v.flags.includes('x') ? 'x' : ''}-${['m', 'i', 'x'].filter(f => !v.flags.includes(f)).join('')}:${v.src})`; if (v instanceof RRange) return `${toS(v.b)}${v.excl ? '...' : '..'}${toS(v.e)}`; return insp(v); }
      if (v instanceof RMatch) return v.m[0];
      return inspect(v, I);
    }
    function toRStr(v) { return v instanceof RString ? v.s : toS(v); }

    /* ---------- environment ---------- */
    class Env { constructor(parent) { this.vars = new Map(); this.parent = parent; } get(n) { for (let e = this; e; e = e.parent) if (e.vars.has(n)) return e.vars.get(n); return undefined; } has(n) { for (let e = this; e; e = e.parent) if (e.vars.has(n)) return true; return false; } set(n, v) { for (let e = this; e; e = e.parent) if (e.vars.has(n)) { e.vars.set(n, v); return; } this.vars.set(n, v); } decl(n, v) { this.vars.set(n, v); } }

    const topCtx = { self: main, env: new Env(null), frame: { name: '<main>', top: true }, cref: [C.Object], defTarget: C.Object, vis: 'private' };

    /* ---------- evaluation ---------- */
    function ev(n, x) {
      if (++steps > MAXSTEPS) throw new StopRun('timeout');
      switch (n.type) {
        case 'block': { let v = null; for (const s of n.body) v = ev(s, x); return v; }
        case 'int': return n.v;
        case 'float': return new RFloat(n.v);
        case 'str': return str(n.v);
        case 'dstr': return str(n.parts.map(p => typeof p === 'string' ? p : toS(ev(p, x))).join(''));
        case 'sym': return sym(n.v);
        case 'dsym': return sym(n.parts.map(p => typeof p === 'string' ? p : toS(ev(p, x))).join(''));
        case 'regex': return new RRegex(n.parts.map(p => typeof p === 'string' ? p : (v => v instanceof RRegex ? v.src : toS(v))(ev(p, x))).join(''), n.flags);
        case 'nil': return null; case 'true': return true; case 'false': return false;
        case 'self': return x.self;
        case 'curmeth': return x.frame.name && x.frame.name !== '<main>' ? sym(x.frame.name) : null;
        case 'array': { const a = []; for (const it of n.items) { if (it.type === 'splat') a.push(...toArr(ev(it.e, x))); else if (it.type === 'pair') { const h = a.length && a[a.length - 1] instanceof RHash && a[a.length - 1].fromPairs ? a[a.length - 1] : (() => { const hh = new RHash(); hh.fromPairs = true; a.push(hh); return hh; })(); hset(h, ev(it.k, x), ev(it.v, x)); } else a.push(ev(it, x)); } for (const h of a) if (h instanceof RHash) delete h.fromPairs; return a; }
        case 'hash': { const h = new RHash(); for (const [k, v] of n.pairs) { if (k === null) { const o = ev(v, x); for (const [kk, vv] of o.map.values()) hset(h, kk, vv); } else hset(h, ev(k, x), ev(v, x)); } return h; }
        case 'range': return new RRange(ev(n.b, x), ev(n.e, x), n.excl);
        case 'paren': return ev(n.e, x);
        case 'lvar': { const v = x.env.get(n.name); return v === undefined ? null : v; }
        case 'lvar_or_call': { if (x.env.has(n.name)) return x.env.get(n.name); return callFn(x, n.name, [], null, n); }
        case 'ivar': { const o = ivOwner(x.self); const v = o.get(n.name); return v === undefined ? null : v; }
        case 'cvar': { const c = cvarOwner(x, n.name); if (!c) throw rbErr('NameError', `uninitialized class variable ${n.name} in ${clsName(x.cref[0])}`); return c.cvars.get(n.name); }
        case 'gvar': { if (/^\$\d$/.test(n.name)) { return lastMatch && lastMatch.m[+n.name[1]] !== undefined ? str(lastMatch.m[+n.name[1]]) : null; } if (n.name === '$~') return lastMatch; return globals.has(n.name) ? globals.get(n.name) : null; }
        case 'const': return lookupConst(n.name, x, n.top);
        case 'colon2': { const sc = ev(n.scope, x); if (!(sc instanceof RClass)) throw rbErr('TypeError', `${toS(sc)} is not a class/module`); const v = constIn(sc, n.name); if (v === undefined) throw rbErr('NameError', `uninitialized constant ${clsName(sc)}::${n.name}`); return v; }
        case 'asgn': return assign(n.target, ev(n.value, x), x);
        case 'opasgn': {
          const t = n.target;
          if (t.type === 'index') { const recv = ev(t.recv, x); const args = t.args.map(a => ev(a, x)); const cur = send(recv, '[]', args, null); let nv; if (n.op === '||') { if (truthy(cur)) return cur; nv = ev(n.value, x); } else if (n.op === '&&') { if (!truthy(cur)) return cur; nv = ev(n.value, x); } else nv = send(cur, n.op, [ev(n.value, x)], null); send(recv, '[]=', [...args, nv], null); return nv; }
          if (t.type === 'call' && t.recv) { const recv = ev(t.recv, x); if (t.safe && recv === null) return null; const cur = send(recv, t.name, [], null); let nv; if (n.op === '||') { if (truthy(cur)) return cur; nv = ev(n.value, x); } else if (n.op === '&&') { if (!truthy(cur)) return cur; nv = ev(n.value, x); } else nv = send(cur, n.op, [ev(n.value, x)], null); send(recv, t.name + '=', [nv], null); return nv; }
          let cur; if (t.type === 'lvar') cur = x.env.has(t.name) ? x.env.get(t.name) : null; else if (t.type === 'ivar') { const v = ivOwner(x.self).get(t.name); cur = v === undefined ? null : v; } else if (t.type === 'const') cur = constIn(x.cref[0], t.name) ?? null; else if (t.type === 'cvar') { const c = cvarOwner(x, t.name); cur = c ? c.cvars.get(t.name) : null; } else if (t.type === 'gvar') cur = globals.get(t.name) ?? null;
          if (n.op === '||') { if (truthy(cur)) return cur; return assign(t, ev(n.value, x), x); }
          if (n.op === '&&') { if (!truthy(cur)) return cur; return assign(t, ev(n.value, x), x); }
          if (cur === null && t.type !== 'lvar') throw noMethod(n.op, null);
          return assign(t, send(cur, n.op, [ev(n.value, x)], null), x);
        }
        case 'masgn': {
          let v = ev(n.value, x); const arr = Array.isArray(v) ? v.slice() : [v];
          const si = n.targets.findIndex(t => t.type === 'splat');
          if (si < 0) n.targets.forEach((t, k) => assign(t, arr[k] === undefined ? null : arr[k], x));
          else { const after = n.targets.length - si - 1; n.targets.forEach((t, k) => { if (k < si) assign(t, arr[k] ?? null, x); else if (k === si) assign(t.e, arr.slice(si, Math.max(si, arr.length - after)), x); else assign(t, arr[arr.length - (n.targets.length - k)] ?? null, x); }); }
          return v;
        }
        case 'and': { const l = ev(n.l, x); return truthy(l) ? ev(n.r, x) : l; }
        case 'or': { const l = ev(n.l, x); return truthy(l) ? l : ev(n.r, x); }
        case 'not': { if (n.neq) { const l = n.e; const recv = ev(l.recv, x); const arg = ev(l.args[0], x); const m = !(recv instanceof RObject) ? null : findMethod(classOf(recv), '!='); if (m) return truthy(invoke(recv, m, [arg], null, '!=')); return !truthy(send(recv, '==', [arg], null)); } const v = ev(n.e, x); if (v instanceof RObject) { const m = findMethod(classOf(v), '!'); if (m) return invoke(v, m, [], null, '!'); } return !truthy(v); }
        case 'defined': return definedQ(n.e, x);
        case 'if': { const c = ev(n.cond, x); if (truthy(c)) return ev(n.then, x); return n.else ? ev(n.else, x) : null; }
        case 'while': {
          if (n.doWhile) { do { try { ev(n.body, x); } catch (e) { if (e instanceof BreakSig && !e.tag) return e.v; if (!(e instanceof NextSig)) throw e; } } while (truthy(ev(n.cond, x))); return null; }
          while (truthy(ev(n.cond, x))) { try { ev(n.body, x); } catch (e) { if (e instanceof BreakSig && !e.tag) return e.v; if (!(e instanceof NextSig)) throw e; } }
          return null;
        }
        case 'for': { const it = ev(n.iter, x); for (const item of iterItems(it)) { if (n.vars.length === 1) x.env.set(n.vars[0], item); else { const a = Array.isArray(item) ? item : [item]; n.vars.forEach((nm, k) => x.env.set(nm, a[k] ?? null)); } try { ev(n.body, x); } catch (e) { if (e instanceof BreakSig && !e.tag) return e.v; if (!(e instanceof NextSig)) throw e; } } return it; }
        case 'case': {
          const subj = n.subject ? ev(n.subject, x) : undefined;
          for (const wh of n.whens) for (const c of wh.conds) {
            if (c.type === 'splat') { for (const cv of toArr(ev(c.e, x))) if (subj === undefined ? truthy(cv) : truthy(caseEq(cv, subj))) return ev(wh.body, x); continue; }
            const cv = ev(c, x); if (subj === undefined ? truthy(cv) : truthy(caseEq(cv, subj))) return ev(wh.body, x);
          }
          return n.elseB ? ev(n.elseB, x) : null;
        }
        case 'begin': return evBegin(n, x);
        case 'def': return defMethod(n, x);
        case 'class': return evClass(n, x);
        case 'module': return evModule(n, x);
        case 'sclass': { const target = n.target ? ev(n.target, x) : x.self; const sub = Object.assign({}, x, { defTarget: null, singletonOf: target, vis: 'public' }); ev(n.body, sub); return null; }
        case 'return': throw new ReturnSig(n.e ? ev(n.e, x) : null, x.frame);
        case 'break': throw new BreakSig(n.e ? ev(n.e, x) : null, x.blockTag);
        case 'next': throw new NextSig(n.e ? ev(n.e, x) : null);
        case 'retry': throw new RetrySig();
        case 'redo': throw rbErr('NotImplementedError', 'redo is not supported here');
        case 'yield': { const blk = x.frame.block; if (!blk) throw rbErr('LocalJumpError', 'no block given (yield)'); return callProc(blk, evalArgs(n.args, x).args); }
        case 'super': return evSuper(n, x);
        case 'lambda': { const pr = new RProc(n.params, n.body, x, !n.isProc); return pr; }
        case 'call': return evCall(n, x);
        case 'index': { const recv = ev(n.recv, x); const { args } = evalArgs(n.args, x); return send(recv, '[]', args, null); }
        case 'splat': return toArr(ev(n.e, x));
        case 'blockpass': return ev(n.e, x);
        case 'pair': { const h = new RHash(); hset(h, ev(n.k, x), ev(n.v, x)); return h; }
        case 'alias': { const cls = x.defTarget || C.Object; const m = findMethod(cls, n.from); if (m) cls.meths.set(n.to, m); else cls.meths.set(n.to, { builtinAlias: n.from }); return null; }
        default: throw rbErr('NotImplementedError', `${n.type} is not supported in this playground`);
      }
    }
    function definedQ(e, x) {
      if (e.type === 'lvar') return str('local-variable');
      if (e.type === 'ivar') return ivOwner(x.self).has(e.name) ? str('instance-variable') : null;
      if (e.type === 'const') { try { lookupConst(e.name, x); return str('constant'); } catch (err) { return null; } }
      if (e.type === 'call') { if (!e.recv) return respondTo(x.self, e.name, true) || x.env.has(e.name) ? str('method') : null; try { const r = ev(e.recv, x); return respondTo(r, e.name) ? str('method') : null; } catch (err) { return null; } }
      if (e.type === 'yield') return x.frame.block ? str('yield') : null;
      if (e.type === 'gvar') return globals.has(e.name) ? str('global-variable') : null;
      return str('expression');
    }
    function ivOwner(self) { if (self instanceof RObject || self instanceof RClass) return self.iv; if (self && typeof self === 'object') { if (!self.__iv) Object.defineProperty(self, '__iv', { value: new Map(), enumerable: false }); return self.__iv; } return new Map(); }
    function cvarOwner(x, name) { const start = x.self instanceof RClass ? x.self : x.cref[0] === C.Object ? classOf(x.self) : x.cref[0]; for (let c = start; c; c = c.sup) if (c.cvars.has(name)) return c; return null; }
    function assign(t, v, x) {
      switch (t.type) {
        case 'lvar': x.env.set(t.name, v); return v;
        case 'ivar': { const o = x.self; if (o && o.frozen) throw rbErr('FrozenError', `can't modify frozen ${clsName(classOf(o))}: ${insp(o)}`); ivOwner(o).set(t.name, v); return v; }
        case 'gvar': globals.set(t.name, v); return v;
        case 'cvar': { const c = cvarOwner(x, t.name) || (x.self instanceof RClass ? x.self : x.cref[0]); c.cvars.set(t.name, v); return v; }
        case 'const': { const target = x.cref[0]; target.consts.set(t.name, v); if (v instanceof RClass && !v.name) v.name = target === C.Object ? t.name : `${clsName(target)}::${t.name}`; return v; }
        case 'index': { const recv = ev(t.recv, x); const { args } = evalArgs(t.args, x); send(recv, '[]=', [...args, v], null); return v; }
        case 'call': { const recv = t.recv ? ev(t.recv, x) : x.self; if (t.safe && recv === null) return null; send(recv, t.name + '=', [v], null, { fcall: !t.recv || t.recv.type === 'self' }); return v; }
        case 'splat': return assign(t.e, v, x);
        case 'masgn': return v;
        default: throw rbErr('NotImplementedError', 'cannot assign to ' + t.type);
      }
    }
    function lookupConst(name, x, top) {
      if (!top) for (const c of x.cref) { if (c.consts.has(name)) return c.consts.get(name); }
      for (const c of ancestors(x.cref[0])) if (c.consts.has(name)) return c.consts.get(name);
      if (C.Object.consts.has(name)) return C.Object.consts.get(name);
      throw rbErr('NameError', `uninitialized constant ${name}`);
    }
    function constIn(cls, name) { for (const c of ancestors(cls)) if (c.consts.has(name)) return c.consts.get(name); return undefined; }

    function evBegin(n, x) {
      while (true) {
        try {
          let v;
          try { v = ev(n.body, x); if (n.elseB) v = ev(n.elseB, x); return v; }
          catch (e) {
            const exc = toExc(e); if (!exc) throw e;
            for (const r of n.rescues) {
              const classes = r.classes.length ? r.classes.flatMap(c => { const cv = ev(c, x); return Array.isArray(cv) ? cv : [cv]; }) : [C.StandardError];
              if (classes.some(c => isA(exc, c))) {
                const saved = globals.get('$!'); globals.set('$!', exc);
                if (r.varName) x.env.set(r.varName, exc);
                try { return ev(r.body, x); } finally { globals.set('$!', saved); }
              }
            }
            throw e instanceof RubyError ? e : new RubyError(exc);
          }
          finally { if (n.ensureB) ev(n.ensureB, x); }
        } catch (e) { if (e instanceof RetrySig) continue; throw e; }
      }
    }
    function toExc(e) {
      if (e instanceof RubyError) return e.exc;
      if (e instanceof RangeError && /call stack/i.test(e.message)) return mkExc(C.SystemStackError, 'stack level too deep');
      return null;
    }

    /* ---------- classes / methods ---------- */
    function defMethod(n, x) {
      const m = { name: n.name, params: n.params, body: n.body, vis: 'public', owner: null };
      if (n.singleton || x.singletonOf) {
        const tgt = x.singletonOf || x.self;
        if (tgt instanceof RClass) { tgt.smeths.set(n.name, m); m.owner = tgt; }
        else { singletonClass(tgt).meths.set(n.name, m); }
        return sym(n.name);
      }
      const cls = x.defTarget || C.Object;
      m.owner = cls; m.vis = x.moduleFunction ? 'public' : (x.vis || 'public');
      if (cls === C.Object && x.frame.top) m.vis = 'public';
      cls.meths.set(n.name, m);
      if (x.moduleFunction) cls.smeths.set(n.name, m);
      return sym(n.name);
    }
    function singletonClass(o) { if (!o.singleton) { const s = new RClass(null, o.cls); s.name = o.cls.name; s.isSingleton = true; o.singleton = s; o.cls = s; } return o.singleton; }
    function evClass(n, x) {
      const outer = n.path.type === 'colon2' ? ev(n.path.scope, x) : x.cref[0];
      const name = n.path.name;
      let cls = outer.consts.get(name);
      const sup = n.sup ? ev(n.sup, x) : null;
      if (sup !== null && !(sup instanceof RClass)) throw rbErr('TypeError', 'superclass must be an instance of Class (given an instance of ' + clsName(classOf(sup)) + ')');
      if (!cls) { cls = new RClass(outer === C.Object ? name : `${clsName(outer)}::${name}`, sup || C.Object); cls.lexParent = outer; outer.consts.set(name, cls); if (sup && sup.structFields) cls.structFields = sup.structFields; if (sup) { const inh = findSMethod(sup, 'inherited'); if (inh) invoke(sup, inh, [cls], null, 'inherited'); } }
      else if (sup && cls.sup !== sup) throw rbErr('TypeError', `superclass mismatch for class ${name}`);
      return classBody(cls, n.body, x);
    }
    function evModule(n, x) {
      const outer = n.path.type === 'colon2' ? ev(n.path.scope, x) : x.cref[0];
      const name = n.path.name; let mod = outer.consts.get(name);
      if (!mod) { mod = new RClass(outer === C.Object ? name : `${clsName(outer)}::${name}`, null, true); outer.consts.set(name, mod); }
      return classBody(mod, n.body, x);
    }
    function classBody(cls, body, x) {
      const cx = { self: cls, env: new Env(null), frame: { name: null, classBody: true }, cref: [cls, ...x.cref], defTarget: cls, vis: 'public' };
      return ev(body, cx);
    }
    function evSuper(n, x) {
      const f = x.frame; if (!f.method) throw rbErr('RuntimeError', 'super called outside of method');
      let args, blk;
      if (n.bare) { const ps = f.method.params; if (ps) { args = []; for (const r of ps.req) if (typeof r === 'string') args.push(x.env.get(r)); for (const o2 of ps.opt) args.push(x.env.get(o2.name)); if (ps.rest && ps.rest !== '*') args.push(...(x.env.get(ps.rest) || [])); else if (ps.rest) args.push(...f.args.slice(ps.req.length + ps.opt.length)); for (const nm of ps.post) args.push(x.env.get(nm)); if (ps.kw.length || ps.kwrest) { const kh = new RHash(); kh.kw = true; for (const k of ps.kw) hset(kh, sym(k.name), x.env.get(k.name)); if (ps.kwrest && ps.kwrest !== '**') for (const [kk, vv] of (x.env.get(ps.kwrest) || new RHash()).map.values()) hset(kh, kk, vv); if (kh.map.size) args.push(kh); } } else args = f.args; blk = f.block; } else { const r = evalArgs(n.args, x); args = r.args; blk = r.blk || f.block; }
      if (n.block) blk = new RProc(n.block.params, n.block.body, x, false);
      const owner = f.method.owner; const name = f.method.name;
      if (f.singleton) { // class method super
        for (let c = owner.sup; c; c = c.sup) { const m = c.smeths.get(name); if (m) return invoke(x.self, m, args, blk, name); }
        return builtinClassMethod(x.self, name, args, blk, true);
      }
      const anc = ancestors(classOf(x.self)); const i = anc.indexOf(owner);
      for (let k = i + 1; k < anc.length; k++) { const m = anc[k].meths.get(name); if (m) return invoke(x.self, m, args, blk, name); }
      // builtin fallbacks
      if (name === 'initialize') { if (isA(x.self, C.Exception)) { x.self.iv.set('@message', args[0] === undefined ? null : (args[0] instanceof RString ? args[0] : str(toS(args[0])))); return null; } if (classOf(x.self).structFields) { structInit(x.self, args); return null; } return null; }
      if (name === 'method_missing') throw noMethod(args[0] instanceof RSym ? args[0].n : toS(args[0]), x.self);
      if (name === 'to_s' || name === 'inspect' || name === 'respond_to_missing?') { const v = builtin(x.self, name, args, blk, { fcall: true, superCall: true }); if (v !== NOMETH) return v; }
      const v = builtin(x.self, name, args, blk, { fcall: true, superCall: true });
      if (v !== NOMETH) return v;
      throw rbErr('NoMethodError', `super: no superclass method \`${name}' for ${describeForError(x.self)}`);
    }

    /* ---------- calls ---------- */
    function evalArgs(list, x) {
      const args = []; let blk = null; let kw = null;
      for (const a of list) {
        if (a.type === 'splat') args.push(...toArr(ev(a.e, x)));
        else if (a.type === 'blockpass') { const b = ev(a.e, x); blk = b === null ? null : toProc(b); }
        else if (a.type === 'pair') { if (!kw) { kw = new RHash(); kw.kw = true; } hset(kw, ev(a.k, x), ev(a.v, x)); }
        else if (a.type === 'dsplat') { if (!kw) { kw = new RHash(); kw.kw = true; } const h = ev(a.e, x); for (const [k, v] of h.map.values()) hset(kw, k, v); }
        else args.push(ev(a, x));
      }
      if (kw) args.push(kw);
      return { args, blk };
    }
    function toProc(b) {
      if (b instanceof RProc) return b;
      if (b instanceof RSym) { const nm = b.n; const pr = new RProc(null, null, null, false); pr.native = (args) => send(args[0], nm, args.slice(1), null); pr.symProc = nm; return pr; }
      if (b instanceof RMethodObj) { const pr = new RProc(null, null, null, true); pr.native = (args) => send(b.recv, b.name, args, null, { fcall: true }); return pr; }
      if (b instanceof RHash) { const pr = new RProc(null, null, null, true); pr.native = (args) => hget(b, args[0]); return pr; }
      throw rbErr('TypeError', `wrong argument type ${clsName(classOf(b))} (expected Proc)`);
    }
    function evCall(n, x) {
      let recv;
      if (n.recv) { recv = ev(n.recv, x); if (n.safe && recv === null) return null; }
      const { args, blk: bp } = evalArgs(n.args, x);
      let blk = bp;
      if (n.block) blk = new RProc(n.block.params, n.block.body, x, false);
      if (!n.recv) return callFn(x, n.name, args, blk, n);
      return send(recv, n.name, args, blk, { fcall: n.recv.type === 'self', node: n });
    }
    function callFn(x, name, args, blk, n) {
      // self call (functional style): user methods first, then Kernel
      const self = x.self;
      if (self instanceof RClass) { const sm = findSMethod(self, name); if (sm) return invoke(self, sm, args, blk, name, true); }
      const m = findMethod(classOf(self), name);
      if (m && !m.builtinAlias) return invoke(self, m, args, blk, name);
      const k = kernel(x, name, args, blk, n);
      if (k !== NOMETH) return k;
      return send(self, name, args, blk, { fcall: true, node: n, vcall: !args.length && !blk && n && !n.paren });
    }
    const NOMETH = Symbol('nometh');
    function send(recv, name, args, blk, o) {
      o = o || {};
      if (++steps > MAXSTEPS) throw new StopRun('timeout');
      if (recv instanceof RClass) {
        const sm = findSMethod(recv, name); if (sm) return invoke(recv, sm, args, blk, name, true);
        const v = builtinClassMethod(recv, name, args, blk, o.fcall); if (v !== NOMETH) return v;
      }
      const cls = classOf(recv);
      const m = findMethod(cls, name);
      if (m && !m.builtinAlias) {
        if (m.vis === 'private' && !o.fcall && !(name.endsWith('=') && o.fcall)) throw rbErr('NoMethodError', `private method \`${name}' called for ${describeForError(recv)}`);
        if (m.vis === 'protected' && !o.fcall && !o.protectedOk) { /* allowed from same class family only: approximate as allowed */ }
        return invoke(recv, m, args, blk, name);
      }
      if (m && m.builtinAlias) name = m.builtinAlias;
      const v = builtin(recv, name, args, blk, o);
      if (v !== NOMETH) return v;
      const mm = findMethod(cls, 'method_missing');
      if (mm) return invoke(recv, mm, [sym(name), ...args], blk, 'method_missing');
      if (o.vcall) throw rbErr('NameError', `undefined local variable or method \`${name}' for ${describeForError(recv)}`);
      throw noMethod(name, recv);
    }
    function respondTo(v, name, priv) {
      if (v instanceof RClass && (findSMethod(v, name) || ['new', 'name', 'ancestors', 'superclass', 'instance_methods'].includes(name))) return true;
      const m = findMethod(classOf(v), name); if (m) return priv || m.vis !== 'private';
      const r = builtinRespond(v, name); if (r) return true;
      const rm = findMethod(classOf(v), 'respond_to_missing?'); if (rm) return truthy(invoke(v, rm, [sym(name), priv || false], null, 'respond_to_missing?'));
      return false;
    }
    function invoke(self, m, args, blk, name, singleton) {
      if (m.native) return m.native(self, args, blk);
      if (++depth > 3000) { depth = 0; throw rbErr('SystemStackError', 'stack level too deep'); }
      const frame = { name: m.name || name, method: m, block: blk, args, singleton: !!singleton };
      const env = new Env(null);
      const x = { self, env, frame, cref: m.cref || (m.owner ? [m.owner, ...(lexChain(m.owner))] : [C.Object]), defTarget: m.owner && !singleton ? m.owner : (self instanceof RClass ? self : classOf(self)), vis: 'public' };
      if (singleton) x.singletonOf = null;
      bindParams(m.params, args, env, x, blk, true, m.name || name);
      try { return ev(m.body, x); }
      catch (e) { if (e instanceof ReturnSig && e.frame === frame) return e.v; throw e; }
      finally { depth--; }
    }
    function lexChain(c) { const out = []; for (let p = c.lexParent; p; p = p.lexParent) out.push(p); out.push(C.Object); return out; }
    function bindParams(ps, args, env, x, blk, strict, name) {
      if (!ps) return;
      args = args.slice();
      // keyword args
      let kw = null;
      const wantsKw = ps.kw.length || ps.kwrest;
      if (wantsKw && args.length && args[args.length - 1] instanceof RHash && (args[args.length - 1].kw || ps.kw.length) ) { kw = args.pop(); }
      else if (args.length && args[args.length - 1] instanceof RHash && args[args.length - 1].kw && !wantsKw) { /* passed as positional hash */ args[args.length - 1] = cloneHash(args[args.length - 1]); }
      const nReq = ps.req.length + ps.post.length, nOpt = ps.opt.length;
      if (strict) {
        if (args.length < nReq || (!ps.rest && args.length > nReq + nOpt)) {
          const exp = ps.rest ? `${nReq}+` : nOpt ? `${nReq}..${nReq + nOpt}` : `${nReq}`;
          if (!(wantsKw && kw === null && args.length === nReq + nOpt + 1 && false)) throw argErr(args.length, exp);
        }
      }
      let i = 0;
      ps.req.forEach(r => { const v = args[i++]; if (typeof r === 'object' && r.destructure) { const a = Array.isArray(v) ? v : [v]; r.destructure.forEach((nm, k) => env.decl(nm, a[k] ?? null)); } else env.decl(r, v === undefined ? null : v); });
      const availOpt = Math.max(0, Math.min(nOpt, args.length - nReq));
      ps.opt.forEach((o, k) => { if (k < availOpt) env.decl(o.name, args[i++]); else env.decl(o.name, ev(o.def, Object.assign({}, x, { env }))); });
      if (ps.rest) { const restN = Math.max(0, args.length - i - ps.post.length); env.decl(ps.rest, args.slice(i, i + restN)); i += restN; }
      ps.post.forEach(nm => { const v = args[i++]; env.decl(nm, v === undefined ? null : v); });
      if (wantsKw) {
        const used = new Set();
        for (const k of ps.kw) {
          const key = sym(k.name); const has = kw && kw.map.has(hkey(key));
          if (has) { env.decl(k.name, hget(kw, key)); used.add(hkey(key)); }
          else if (k.req) { if (strict) throw rbErr('ArgumentError', `missing keyword: :${k.name}`); env.decl(k.name, null); }
          else env.decl(k.name, ev(k.def, Object.assign({}, x, { env })));
        }
        if (ps.kwrest) { const h = new RHash(); if (kw) for (const [hk, [k, v]] of kw.map) if (!used.has(hk)) hset(h, k, v); env.decl(ps.kwrest, h); }
        else if (kw && strict) { const extra = [...kw.map.keys()].filter(k => !used.has(k)); if (extra.length) throw rbErr('ArgumentError', `unknown keyword${extra.length > 1 ? 's' : ''}: ${extra.map(k => insp(kw.map.get(k)[0])).join(', ')}`); }
      }
      if (ps.block) env.decl(ps.block, blk || null);
    }
    function callProc(pr, args, blkArg, selfOverride) {
      if (pr.native) return pr.native(args, blkArg);
      if (++steps > MAXSTEPS) throw new StopRun('timeout');
      const ps = pr.params;
      // proc semantics: a single array argument is splatted across multiple params
      if (!pr.lambda && ps && args.length === 1 && Array.isArray(args[0]) && (ps.req.length + ps.opt.length + ps.post.length > 1 || (ps.req.length >= 1 && ps.rest) || (ps.req.length === 1 && typeof ps.req[0] === 'object'))) {
        if (!(ps.req.length === 1 && typeof ps.req[0] === 'object')) args = args[0].slice();
      }
      if (!pr.lambda && ps) { const n = ps.req.length + ps.post.length + ps.opt.length; if (!ps.rest && args.length > n && !ps.kw.length) args = args.slice(0, n); while (args.length < ps.req.length) args.push(null); }
      const env = new Env(pr.ctx.env);
      const x = Object.assign({}, pr.ctx, { env, blockTag: undefined });
      if (selfOverride !== undefined) { x.self = selfOverride; }
      bindParams(ps, args, env, x, blkArg, pr.lambda);
      // numbered/it params
      if (ps && !ps.req.length && !ps.opt.length && !ps.rest) { env.decl('it', args[0] ?? null); env.decl('_1', args[0] ?? null); env.decl('_2', args[1] ?? null); }
      if (pr.lambda) {
        const frame = Object.assign({}, pr.ctx.frame, { lambdaFrame: true });
        x.frame = frame;
        try { return ev(pr.body, x); } catch (e) { if (e instanceof ReturnSig && (e.frame === frame)) return e.v; if (e instanceof NextSig) return e.v; throw e; }
      }
      try { return ev(pr.body, x); } catch (e) { if (e instanceof NextSig) return e.v; throw e; }
    }
    // yields to a block; "break" inside the block ends the calling method with that value
    function withBlock(blk, fn) {
      if (!blk) return fn();
      try { return fn(); } catch (e) { if (e instanceof BreakSig && !e.tag && !blk.lambda) return e.v; throw e; }
    }
    const yieldB = (blk, ...a) => callProc(blk, a);

    /* ---------- hashing / equality / comparison ---------- */
    const objIds = new WeakMap(); let nextId = 8;
    const oid = o => { let i = objIds.get(o); if (!i) { i = nextId += 8; objIds.set(o, i); } return i; };
    function hkey(v) {
      if (v === null || v === undefined) return 'n'; if (v === true) return 't'; if (v === false) return 'f';
      if (typeof v === 'number') return 'i' + v; if (typeof v === 'bigint') return 'i' + v.toString();
      if (v instanceof RFloat) return Number.isInteger(v.v) ? 'F' + v.v : 'f' + v.v;
      if (v instanceof RString) return 's' + v.s; if (v instanceof RSym) return 'y' + v.n;
      if (Array.isArray(v)) return 'a[' + v.map(hkey).join(',') + ']';
      if (v instanceof RHash) return 'h{' + [...v.map.values()].map(([k, x]) => hkey(k) + ':' + hkey(x)).join(',') + '}';
      if (v instanceof RObject && v.cls.structFields) return 'S' + oid(v.cls) + '(' + v.cls.structFields.map(f => hkey(v.iv.get('@' + f))).join(',') + ')';
      if (v instanceof RObject) { const m = findMethod(classOf(v), 'hash'); if (m) return 'u' + hkey(invoke(v, m, [], null, 'hash')); }
      if (v instanceof RRange) return 'r' + hkey(v.b) + (v.excl ? '...' : '..') + hkey(v.e);
      return 'o' + oid(v);
    }
    function hset(h, k, v) { if (h.frozen) throw rbErr('FrozenError', `can't modify frozen Hash: ${insp(h)}`); if (k instanceof RString && !k.frozen) { k = str(k.s); k.frozen = true; } h.map.set(hkey(k), [k, v]); return v; }
    function hget(h, k) { const e = h.map.get(hkey(k)); if (e) return e[1]; if (h.defProc) return callProc(h.defProc, [h, k]); return h.def; }
    function cloneHash(h) { const n = new RHash(); for (const [k, e] of h.map) n.map.set(k, [e[0], e[1]]); n.def = h.def; n.defProc = h.defProc; return n; }
    function eq(a, b) {
      if (a === b) return true;
      if (isNum(a) && isNum(b)) { if (isInt(a) && isInt(b)) return big(a) === big(b); return fv(a) === fv(b); }
      if (a instanceof RString && b instanceof RString) return a.s === b.s;
      if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => eq(v, b[i]));
      if (a instanceof RHash && b instanceof RHash) { if (a.map.size !== b.map.size) return false; for (const [k, [, v]] of a.map) { const o = b.map.get(k); if (!o || !eq(v, o[1])) return false; } return true; }
      if (a instanceof RRange && b instanceof RRange) return eq(a.b, b.b) && eq(a.e, b.e) && a.excl === b.excl;
      if (a instanceof RSet && b instanceof RSet) return a.map.size === b.map.size && [...a.map.keys()].every(k => b.map.has(k));
      if (a instanceof RObject) { const m = findMethod(classOf(a), '=='); if (m) return truthy(invoke(a, m, [b], null, '==')); if (a.cls.structFields && b instanceof RObject && b.cls === a.cls) return a.cls.structFields.every(f => eq(a.iv.get('@' + f), b.iv.get('@' + f))); if (findMethod(classOf(a), '<=>')) { const c = invoke(a, findMethod(classOf(a), '<=>'), [b], null, '<=>'); return c === 0; } }
      return false;
    }
    function cmp(a, b) { // returns number or null
      if (isNum(a) && isNum(b)) { if (isInt(a) && isInt(b)) { const x = big(a), y = big(b); return x < y ? -1 : x > y ? 1 : 0; } const x = fv(a), y = fv(b); if (Number.isNaN(x) || Number.isNaN(y)) return null; return x < y ? -1 : x > y ? 1 : 0; }
      if (a instanceof RString && b instanceof RString) return a.s < b.s ? -1 : a.s > b.s ? 1 : 0;
      if (a instanceof RSym && b instanceof RSym) return a.n < b.n ? -1 : a.n > b.n ? 1 : 0;
      if (Array.isArray(a) && Array.isArray(b)) { for (let i = 0; i < Math.min(a.length, b.length); i++) { const c = cmp(a[i], b[i]); if (c === null) return null; if (c) return c; } return a.length - b.length < 0 ? -1 : a.length > b.length ? 1 : 0; }
      if (a instanceof RObject) { const m = findMethod(classOf(a), '<=>'); if (m) { const r = invoke(a, m, [b], null, '<=>'); return r === null ? null : Number(r); } }
      if (a === b) return 0;
      return null;
    }
    const cmpDesc = b => (b === null || b === true || b === false || isNum(b)) ? insp(b) : clsName(classOf(b));
    function cmpOrFail(a, b) { const c = cmp(a, b); if (c === null) throw rbErr('ArgumentError', `comparison of ${clsName(classOf(a))} with ${cmpDesc(b)} failed`); return c; }
    function sortVals(arr, blk) {
      const a = arr.slice();
      const f = blk ? (x, y) => { const r = callProc(blk, [x, y]); if (r === null) throw rbErr('ArgumentError', `comparison of ${clsName(classOf(x))} with ${clsName(classOf(y))} failed`); return Number(r); } : cmpOrFail;
      return rubySort(a, f);
    }
    // Ruby uses an unstable quicksort; for ties we keep JS's stable order (results can differ for equal keys)
    function rubySort(a, f) { // merge sort comparing (left, right) like Ruby's first comparisons
      if (a.length < 2) return a;
      const mid = a.length >> 1; const l = rubySort(a.slice(0, mid), f), r = rubySort(a.slice(mid), f); const out = []; let i = 0, j = 0;
      while (i < l.length && j < r.length) { if (f(l[i], r[j]) <= 0) out.push(l[i++]); else out.push(r[j++]); }
      while (i < l.length) out.push(l[i++]); while (j < r.length) out.push(r[j++]); return out;
    }
    function caseEq(pattern, v) {
      if (pattern instanceof RClass) return isA(v, pattern);
      if (pattern instanceof RRange) return rangeInclude(pattern, v);
      if (pattern instanceof RRegex) return v instanceof RString || v instanceof RSym ? regexMatch(pattern, v instanceof RSym ? v.n : v.s) !== null : false;
      if (pattern instanceof RProc) return truthy(callProc(pattern, [v]));
      if (pattern instanceof RObject) { const m = findMethod(classOf(pattern), '==='); if (m) return truthy(invoke(pattern, m, [v], null, '===')); }
      return eq(pattern, v);
    }
    function rangeInclude(r, v) {
      if (r.b !== null) { const c = cmp(r.b, v); if (c === null || c > 0) return false; }
      if (r.e !== null) { const c = cmp(v, r.e); if (c === null || (r.excl ? c >= 0 : c > 0)) return false; }
      return true;
    }
    function regexMatch(re, s, start) { const js = new RegExp(re.js.source, re.js.flags.replace('g', '')); const sub = start ? s.slice(start) : s; const m = js.exec(sub); if (!m) { lastMatch = null; return null; } if (start) m.index += start; lastMatch = new RMatch(m, s, re); return m; }

    /* ---------- conversions ---------- */
    function toArr(v) { if (Array.isArray(v)) return v; if (v === null) return []; if (v instanceof RHash) return [...v.map.values()].map(([k, x]) => [k, x]); if (v instanceof RRange) return rangeToA(v); if (v instanceof RSet) return [...v.map.values()]; if (v instanceof REnum) return v.items.slice(); if (v instanceof RObject && findMethod(classOf(v), 'to_a')) return send(v, 'to_a', [], null); return [v]; }
    function rangeToA(r) {
      if (r.e === null) throw rbErr('RangeError', 'cannot convert endless range to an array');
      if (isInt(r.b) && isNum(r.e)) { const out = []; const end = r.e instanceof RFloat ? Math.floor(r.e.v - (r.excl && Number.isInteger(r.e.v) ? 1 : 0)) : Number(r.e) - (r.excl ? 1 : 0); if (end - Number(r.b) > 1e7) throw rbErr('RangeError', 'range too large for this playground'); for (let i = Number(r.b); i <= end; i++) out.push(i); return out; }
      if (r.b instanceof RString) { const out = []; let s = r.b.s; const e = r.e.s; if (s.length > e.length) return out; for (let k = 0; k < 100000; k++) { if (s === e) { if (!r.excl) out.push(str(s)); break; } out.push(str(s)); s = strSucc(s); if (s.length > e.length) break; } return out; }
      throw rbErr('TypeError', `can't iterate from ${clsName(classOf(r.b))}`);
    }
    function iterItems(v) {
      if (Array.isArray(v)) return v.slice();
      if (v instanceof RHash) return [...v.map.values()].map(([k, x]) => [k, x]);
      if (v instanceof RRange) return rangeToA(v);
      if (v instanceof RSet) return [...v.map.values()];
      if (v instanceof REnum) return v.items.slice();
      if (v instanceof RObject) { const items = []; const m = findMethod(classOf(v), 'each'); if (!m) throw noMethod('each', v); const pr = new RProc(null, null, null, false); pr.native = (args) => { items.push(args.length === 1 ? args[0] : args); return null; }; invoke(v, m, [], pr, 'each'); return items; }
      throw noMethod('each', v);
    }
    function toInt(v, what) { if (isInt(v)) return Number(v); if (v instanceof RFloat) return Math.trunc(v.v); throw rbErr('TypeError', `no implicit conversion of ${v === null ? 'nil' : clsName(classOf(v))} into Integer`); }
    function needStr(v) { if (v instanceof RString) return v.s; if (v instanceof RObject && findMethod(classOf(v), 'to_str')) return toRStr(send(v, 'to_str', [], null)); throw rbErr('TypeError', `no implicit conversion of ${v === null ? 'nil' : clsName(classOf(v))} into String`); }
    function strSucc(s) {
      if (!s) return '';
      const chars = s.split(''); let i = chars.length - 1;
      while (i >= 0) { const c = chars[i]; if (c === 'z') { chars[i] = 'a'; i--; continue; } if (c === 'Z') { chars[i] = 'A'; i--; continue; } if (c === '9') { chars[i] = '0'; i--; continue; } if (/[a-yA-Y0-8]/.test(c)) { chars[i] = String.fromCharCode(c.charCodeAt(0) + 1); return chars.join(''); } chars[i] = String.fromCharCode(c.charCodeAt(0) + 1); return chars.join(''); }
      const f = s[0]; return (f >= 'a' && f <= 'z' ? 'a' : f >= 'A' && f <= 'Z' ? 'A' : '1') + chars.join('');
    }

    /* ---------- numbers ---------- */
    function arith(op, a, b) {
      if (!isNum(b)) {
        if (b instanceof RObject && findMethod(classOf(b), 'coerce')) { const r = send(b, 'coerce', [a], null); return send(r[0], op, [r[1]], null); }
        if (op === '+' || op === '-' || op === '*' || op === '/' || op === '**' || op === '%') throw rbErr('TypeError', `${b === null ? 'nil' : b instanceof RString ? 'String' : clsName(classOf(b))} can't be coerced into ${clsName(classOf(a))}`);
      }
      if (isInt(a) && isInt(b)) {
        if (typeof a === 'number' && typeof b === 'number') {
          let r;
          switch (op) {
            case '+': r = a + b; break; case '-': r = a - b; break; case '*': r = a * b; break;
            case '/': if (b === 0) throw rbErr('ZeroDivisionError', 'divided by 0'); return Math.floor(a / b);
            case '%': if (b === 0) throw rbErr('ZeroDivisionError', 'divided by 0'); return ((a % b) + b) % b === 0 ? 0 : ((a % b) + b) % b;
            case '**': if (b < 0) return new RFloat(a ** b) /* Rational in Ruby */; r = a ** b; if (!Number.isSafeInteger(r)) return normInt(big(a) ** big(b)); return r;
          }
          if (Number.isSafeInteger(r)) return r;
        }
        const x = big(a), y = big(b);
        switch (op) {
          case '+': return normInt(x + y); case '-': return normInt(x - y); case '*': return normInt(x * y);
          case '/': { if (y === 0n) throw rbErr('ZeroDivisionError', 'divided by 0'); let q = x / y; if ((x % y !== 0n) && ((x < 0n) !== (y < 0n))) q -= 1n; return normInt(q); }
          case '%': { if (y === 0n) throw rbErr('ZeroDivisionError', 'divided by 0'); let m = x % y; if (m !== 0n && ((m < 0n) !== (y < 0n))) m += y; return normInt(m); }
          case '**': return normInt(x ** y);
        }
      }
      const x = fv(a), y = fv(b);
      switch (op) {
        case '+': return new RFloat(x + y); case '-': return new RFloat(x - y); case '*': return new RFloat(x * y);
        case '/': return new RFloat(x / y);
        case '%': { if (y === 0 && isInt(b) && isInt(a)) throw rbErr('ZeroDivisionError', 'divided by 0'); const m = x % y; return new RFloat(m !== 0 && (m < 0) !== (y < 0) ? m + y : m); }
        case '**': return new RFloat(x ** y);
      }
    }
    function roundAway(v) { return v < 0 ? -Math.round(-v) : Math.round(v) === v + 0.5 && false ? 0 : (Math.abs(v % 1) === 0.5 ? (v < 0 ? Math.floor(v) : Math.ceil(v)) : Math.round(v)); }
    function roundHalfUp(x, s) { let xs = x * s; let f = roundAway(xs); if (s === 1) return f; if (x > 0) { if ((f + 0.5) / s <= x) f += 1; x = f; } else { if ((f - 0.5) / s >= x) f -= 1; x = f; } return x; }
    function floatRound(v, nd) {
      if (nd === 0) { const r = roundAway(v); if (!Number.isFinite(v)) throw rbErr('FloatDomainError', floatToS(v)); return Number.isSafeInteger(r) ? r : normInt(BigInt(r)); }
      if (nd > 0) { if (!Number.isFinite(v)) return new RFloat(v); if (nd >= 17) return new RFloat(v); const s = 10 ** nd; const r = roundHalfUp(v, s) / s; return new RFloat(r); }
      const s = 10 ** (-nd); return roundAway(v / s) * s;
    }
    function intRound(n, nd, mode) { if (nd >= 0) return n; const s = 10 ** (-nd); const q = n / s; let r = mode === 'floor' ? Math.floor(q) : mode === 'ceil' ? Math.ceil(q) : roundAway(q); return r * s; }

    /* ---------- sprintf ---------- */
    function sprintf(fmt, args) {
      let ai = 0; const hash = args.length === 1 && args[0] instanceof RHash ? args[0] : null;
      const nextArg = () => { if (ai >= args.length) throw rbErr('ArgumentError', 'too few arguments'); return args[ai++]; };
      return fmt.replace(/%([-+ 0#]*)(\d+|\*)?(?:\.(\d+))?(?:<(\w+)>|\{(\w+)\})?([sdifxXobBeEgGcp%])?/g, (all, flags, width, prec, nameA, nameB, conv) => {
        if (conv === '%' ) return '%';
        if (nameB) return toS(hget(hash, sym(nameB)));
        if (!conv) return all;
        let v = nameA ? hget(hash, sym(nameA)) : nextArg();
        if (width === '*') width = String(toInt(v)), v = nextArg();
        let s;
        const left = flags.includes('-'), zero = flags.includes('0') && !left, plus = flags.includes('+'), space = flags.includes(' ');
        const sign = n => n < 0 || Object.is(n, -0) ? '-' : plus ? '+' : space ? ' ' : '';
        switch (conv) {
          case 's': s = toS(v); if (prec !== undefined) s = s.slice(0, +prec); break;
          case 'p': s = insp(v); break;
          case 'd': case 'i': { let n = v instanceof RFloat ? Math.floor(v.v) : v instanceof RString ? parseInt(v.s, 10) : v; if (v === null) throw rbErr('TypeError', "can't convert nil into Integer"); const b = big(n); s = sign(Number(b)) + (b < 0n ? -b : b).toString(); break; }
          case 'f': { const n = fv(v); if (!Number.isFinite(n)) { s = (n < 0 ? '-' : plus ? '+' : '') + (Number.isNaN(n) ? 'NaN' : 'Inf'); break; } s = sign(n) + toFixedR(Math.abs(n), prec === undefined ? 6 : +prec); break; }
          case 'e': case 'E': { const n = fv(v); let t = Math.abs(n).toExponential(prec === undefined ? 6 : +prec); t = t.replace(/e([+-])(\d)$/, 'e$10$2'); s = sign(n) + (conv === 'E' ? t.toUpperCase() : t); break; }
          case 'g': case 'G': { const n = fv(v); const p = prec === undefined ? 6 : +prec || 1; let t = Math.abs(n).toPrecision(p); if (t.includes('e')) t = t.replace(/\.?0+e/, 'e').replace(/e([+-])(\d)$/, 'e$10$2'); else if (t.includes('.')) t = t.replace(/\.?0+$/, ''); s = sign(n) + t; break; }
          case 'x': case 'X': case 'o': case 'b': case 'B': { const n = big(toInt(v)); const base = conv === 'o' ? 8 : conv === 'b' || conv === 'B' ? 2 : 16; let t = (n < 0n ? -n : n).toString(base); if (conv === 'X') t = t.toUpperCase(); if (flags.includes('#')) t = (conv === 'o' ? '0' : conv === 'x' ? '0x' : conv === 'X' ? '0X' : '0b') + t; s = (n < 0n ? '-' : plus ? '+' : '') + t; break; }
          case 'c': s = isInt(v) ? String.fromCodePoint(Number(v)) : toS(v)[0]; break;
        }
        if (width !== undefined && s.length < +width) {
          if (left) s = s.padEnd(+width); else if (zero && /[dfiexXobBgG]/.test(conv)) { const m = /^([+\- ]?(?:0[xXbB])?)(.*)$/.exec(s); s = m[1] + m[2].padStart(+width - m[1].length, '0'); } else s = s.padStart(+width);
        }
        return s;
      });
    }
    function toFixedR(n, d) { // correct rounding of the exact binary value, like C printf
      if (n >= 1e21) return n.toFixed(d);
      let t = n.toFixed(d);
      try { const exact = exactDecimal(n); const r = roundDecimalString(exact, d); if (r) t = r; } catch (e) {}
      return t;
    }
    function exactDecimal(x) { // exact decimal expansion of a double
      const buf = new DataView(new ArrayBuffer(8)); buf.setFloat64(0, x); const hi = buf.getUint32(0), lo = buf.getUint32(4);
      const exp = (hi >>> 20) & 0x7ff; let mant = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
      let e; if (exp === 0) e = -1074; else { mant |= 1n << 52n; e = exp - 1075; }
      if (e >= 0) return (mant << BigInt(e)).toString();
      const den = 1n << BigInt(-e); const ip = mant / den; let rem = mant % den; let frac = '';
      while (rem > 0n) { rem *= 10n; frac += (rem / den).toString(); rem %= den; }
      return ip.toString() + (frac ? '.' + frac : '');
    }
    function roundDecimalString(s, d) {
      let [ip, fp = ''] = s.split('.'); fp = fp.padEnd(d + 1, '0');
      const keep = fp.slice(0, d), rest = fp.slice(d);
      let digits = (ip + keep).split('').map(Number);
      const firstRest = +rest[0]; const tail = rest.slice(1).replace(/0+$/, '');
      let up = firstRest > 5 || (firstRest === 5 && (tail.length > 0 || digits[digits.length - 1] % 2 === 1));
      if (up) { let k = digits.length - 1; while (k >= 0) { if (digits[k] === 9) { digits[k] = 0; k--; } else { digits[k]++; break; } } if (k < 0) digits.unshift(1); }
      const all = digits.join(''); const ipLen = all.length - d;
      return d ? all.slice(0, ipLen) + '.' + all.slice(ipLen) : all;
    }

    /* ---------- JSON ---------- */
    function toJSON(v, pretty, ind) {
      ind = ind || '';
      if (v === null) return 'null'; if (v === true || v === false) return String(v);
      if (isInt(v)) return String(v); if (v instanceof RFloat) { if (!Number.isFinite(v.v)) throw rbErr('JSON::GeneratorError', `${floatToS(v.v)} not allowed in JSON`); return floatToS(v.v); }
      if (v instanceof RString) return JSON.stringify(v.s).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
      if (v instanceof RSym) return JSON.stringify(v.n);
      const ni = ind + '  ';
      if (Array.isArray(v)) { if (!v.length) return '[]'; return pretty ? '[\n' + v.map(x => ni + toJSON(x, pretty, ni)).join(',\n') + '\n' + ind + ']' : '[' + v.map(x => toJSON(x)).join(',') + ']'; }
      if (v instanceof RHash) { if (!v.map.size) return '{}'; const ent = [...v.map.values()].map(([k, x]) => JSON.stringify(toS(k)) + (pretty ? ': ' : ':') + toJSON(x, pretty, ni)); return pretty ? '{\n' + ent.map(e => ni + e).join(',\n') + '\n' + ind + '}' : '{' + ent.join(',') + '}'; }
      if (v instanceof RObject) { if (findMethod(classOf(v), 'to_h')) return toJSON(send(v, 'to_h', [], null), pretty, ind); if (findMethod(classOf(v), 'to_json')) return toRStr(send(v, 'to_json', [], null)); if (v.cls.structFields) return JSON.stringify(toS(v)); return JSON.stringify(toS(v)); }
      return JSON.stringify(toS(v));
    }
    function fromJSON(s, symbolize) {
      let j;
      try { j = JSON.parse(s); } catch (e) { const tok = (s.trim() || '').slice(0, 30); throw new RubyError(mkExc(JPE, `unexpected token at '${tok}'`)); }
      const conv = (x, isTop) => { if (x === null) return null; if (typeof x === 'boolean') return x; if (typeof x === 'number') return Number.isInteger(x) && !/[.eE]/.test(String(x)) ? x : new RFloat(x); if (typeof x === 'string') return str(x); if (Array.isArray(x)) return x.map(y => conv(y)); const h = new RHash(); for (const k of Object.keys(x)) hset(h, symbolize ? sym(k) : str(k), conv(x[k])); return h; };
      // preserve float-ness: re-scan numbers with a decimal point
      const floats = new Set(); s.replace(/"(?:\\.|[^"\\])*"|(-?\d+\.\d+(?:[eE][+-]?\d+)?|-?\d+[eE][+-]?\d+)/g, (m, num) => { if (num) floats.add(Number(num)); return m; });
      const conv2 = (x) => { if (typeof x === 'number') return floats.has(x) && Number.isInteger(x) ? new RFloat(x) : (Number.isInteger(x) ? x : new RFloat(x)); if (x === null || typeof x !== 'object') return conv(x); if (Array.isArray(x)) return x.map(conv2); const h = new RHash(); for (const k of Object.keys(x)) hset(h, symbolize ? sym(k) : str(k), conv2(x[k])); return h; };
      return conv2(j);
    }

    /* ---------- Struct ---------- */
    function makeStruct(fields, kwInit, blk) {
      const cls = new RClass(null, C.Struct); cls.structFields = fields; cls.kwInit = kwInit;
      for (const f of fields) {
        cls.meths.set(f, { native: (self) => { const v = self.iv.get('@' + f); return v === undefined ? null : v; }, vis: 'public', owner: cls, name: f });
        cls.meths.set(f + '=', { native: (self, a) => { if (self.frozen) throw rbErr('FrozenError', `can't modify frozen ${clsName(self.cls)}: ${insp(self)}`); self.iv.set('@' + f, a[0]); return a[0]; }, vis: 'public', owner: cls, name: f + '=' });
      }
      if (blk) classBody(cls, blk.body, blk.ctx);
      return cls;
    }
    function structInit(self, args) {
      const fields = self.cls.structFields;
      if (self.cls.kwInit || (args.length === 1 && args[0] instanceof RHash && args[0].kw)) { const h = args[0] || new RHash(); for (const [k, v] of h.map.values()) { const f = toS(k); if (!fields.includes(f)) throw rbErr('ArgumentError', `unknown keywords: ${f}`); } fields.forEach(f => { const e = h.map.get(hkey(sym(f))); self.iv.set('@' + f, e ? e[1] : null); }); return; }
      if (args.length > fields.length) throw rbErr('ArgumentError', 'struct size differs');
      fields.forEach((f, i) => self.iv.set('@' + f, args[i] === undefined ? null : args[i]));
    }

    /* ---------- class-level builtins ---------- */
    function newObject(cls, args, blk) {
      if (cls === C.Hash || isSub(cls, C.Hash)) { const h = new RHash(); if (args.length) h.def = args[0]; if (blk) h.defProc = blk; return h; }
      if (cls === C.Array) { if (!args.length) return []; const n = toInt(args[0]); if (n < 0) throw rbErr('ArgumentError', 'negative array size'); const a = []; for (let i = 0; i < n; i++) a.push(blk ? callProc(blk, [i]) : (args[1] === undefined ? null : args[1])); return a; }
      if (cls === C.String) return str(args.length ? needStr(args[0]) : '');
      if (cls === C.Set) { const s = new RSet(); if (args.length && args[0] !== null) for (const v of iterItems(args[0])) setAdd(s, blk ? callProc(blk, [v]) : v); return s; }
      if (cls === C.Object) { const o = new RObject(C.Object); return o; }
      if (cls === C.Proc) { if (!blk) throw rbErr('ArgumentError', 'tried to create Proc object without a block'); return blk; }
      if (cls === C.Struct) { let kwInit = false; let a = args.slice(); if (a.length && a[a.length - 1] instanceof RHash) { const o = a.pop(); kwInit = truthy(hget(o, sym('keyword_init'))); } let name = null; if (a[0] instanceof RString) name = a.shift().s; const st = makeStruct(a.map(s => s.n), kwInit, blk); if (name) { st.name = 'Struct::' + name; C.Struct.consts.set(name, st); } return st; }
      if (cls === C.Integer || cls === C.Float || cls === C.Symbol || cls === C.NilClass) throw noMethod('new', cls);
      if (cls.isModule) throw noMethod('new', cls);
      const o = new RObject(cls);
      if (isSub(cls, C.Exception)) o.iv.set('@message', null);
      const init = findMethod(cls, 'initialize');
      if (init) invoke(o, init, args, blk, 'initialize');
      else if (isSub(cls, C.Exception)) { if (args.length > 1) throw argErr(args.length, '0..1'); o.iv.set('@message', args[0] === undefined ? null : args[0] instanceof RString ? args[0] : str(toS(args[0]))); }
      else if (cls.structFields) structInit(o, args);
      else if (args.length && !(args.length === 1 && args[0] instanceof RHash && args[0].kw && false)) throw argErr(args.length, 0);
      return o;
    }
    function isSub(c, sup) { for (let k = c; k; k = k.sup) if (k === sup) return true; return false; }
    function builtinClassMethod(cls, name, args, blk, fcall) {
      switch (name) {
        case 'new': return newObject(cls, args, blk);
        case '[]': if (cls === C.Set) return newObject(C.Set, [args], null); if (cls === C.Array) return args.slice(); if (cls === C.Hash) { const h = new RHash(); if (args.length === 1 && args[0] instanceof RHash) return cloneHash(args[0]); const src = args.length === 1 ? args[0] : args; for (const p2 of src) hset(h, p2[0], p2[1]); return h; } break;
        case 'allocate': return new RObject(cls);
        case 'name': case 'to_s': case 'inspect': return name === 'name' && !cls.name ? null : str(clsName(cls));
        case 'class': return cls.isModule ? C.Module : C.Class;
        case 'superclass': return cls.sup;
        case 'ancestors': return ancestors(cls);
        case 'instance_methods': case 'public_instance_methods': { const own = args[0] === false; const names = []; for (const c of own ? [cls] : ancestors(cls)) for (const [k, m] of c.meths) if (m.vis !== 'private' && !names.includes(k)) names.push(k); return names.map(sym); }
        case 'method_defined?': case 'public_method_defined?': return !!findMethod(cls, toS(args[0]));
        case 'instance_method': return new RMethodObj(null, toS(args[0]));
        case 'members': if (cls.structFields) return cls.structFields.map(sym); break;
        case '===': return isA(args[0], cls);
        case '==': return cls === args[0];
        case '<': return args[0] instanceof RClass && cls !== args[0] && ancestors(cls).includes(args[0]) ? true : (args[0] instanceof RClass && ancestors(args[0]).includes(cls) ? false : null);
        case '<=': return args[0] instanceof RClass && ancestors(cls).includes(args[0]);
        case 'include?': return ancestors(cls).includes(args[0]);
        case 'attr_accessor': case 'attr_reader': case 'attr_writer': {
          for (const a of args) { const nm = toS(a);
            if (name !== 'attr_writer') cls.meths.set(nm, { native: (self) => { const v = ivOwner(self).get('@' + nm); return v === undefined ? null : v; }, vis: 'public', owner: cls, name: nm });
            if (name !== 'attr_reader') cls.meths.set(nm + '=', { native: (self, a2) => { if (self.frozen) throw rbErr('FrozenError', `can't modify frozen ${clsName(classOf(self))}: ${insp(self)}`); ivOwner(self).set('@' + nm, a2[0]); return a2[0]; }, vis: 'public', owner: cls, name: nm + '=' }); }
          return args.map(a => sym(toS(a)));
        }
        case 'include': for (const m of args) { if (!cls.includes.includes(m)) cls.includes.push(m); const h = findSMethod(m, 'included'); if (h) invoke(m, h, [cls], null, 'included'); } return cls;
        case 'extend': for (const m of args) cls.extends.push(m); return cls;
        case 'prepend': for (const m of args) cls.includes.push(m); return cls;
        case 'private': case 'public': case 'protected': case 'module_function': case 'private_class_method': case 'public_class_method': case 'private_constant': return NOMETH;
        case 'const_get': return constIn(cls, toS(args[0])) ?? (() => { throw rbErr('NameError', `uninitialized constant ${clsName(cls)}::${toS(args[0])}`); })();
        case 'constants': return [...cls.consts.keys()].map(sym);
        case 'class_variable_get': return cls.cvars.get(toS(args[0])) ?? null;
        case 'instance_variable_get': return cls.iv.get(toS(args[0])) ?? null;
        case 'define_method': { const nm = toS(args[0]); const body = blk || args[1]; cls.meths.set(nm, { native: (self, a, b) => callProc(body, a, b, self), vis: 'public', owner: cls, name: nm }); return sym(nm); }
        case 'alias_method': { const m = findMethod(cls, toS(args[1])); cls.meths.set(toS(args[0]), m || { builtinAlias: toS(args[1]) }); return sym(toS(args[0])); }
        case 'module_eval': case 'class_eval': case 'class_exec': if (blk) return callProc(blk, [cls], null, cls); return null;
        case 'instance_variable_set': cls.iv.set(toS(args[0]), args[1]); return args[1];
        case 'hash': return oid(cls);
        case 'sqrt': case 'cbrt': case 'sin': case 'cos': case 'tan': case 'atan': case 'exp': case 'log': case 'log2': case 'log10': case 'hypot': case 'pow': case 'atan2': case 'floor':
          if (cls === MathMod) { const nums = args.map(fv); if (name === 'sqrt' && nums[0] < 0) throw rbErr('Math::DomainError', 'Numerical argument is out of domain - "sqrt"'); const r = name === 'log' && nums.length > 1 ? Math.log(nums[0]) / Math.log(nums[1]) : Math[name](...nums); return new RFloat(r); } break;
        case 'generate': case 'dump': if (cls === JSONMod) return str(toJSON(args[0])); break;
        case 'pretty_generate': if (cls === JSONMod) return str(toJSON(args[0], true)); break;
        case 'parse': if (cls === JSONMod) { const o = args[1]; return fromJSON(needStr(args[0]), o instanceof RHash && truthy(hget(o, sym('symbolize_names')))); } break;
        case 'now': if (cls === C.Time) { const o = new RObject(C.Time); o.t = new Date(); return o; } break;
        case 'sqrt_int': break;
        case 'exception': return newObject(cls, args, blk);
        case 'freeze': cls.frozen = true; return cls;
        case 'object_id': return oid(cls);
        case 'instance_methods_list': break;
        case 'respond_to?': return !!findSMethod(cls, toS(args[0])) || ['new', 'name'].includes(toS(args[0]));
        case 'module_function_list': break;
        case 'equal?': return cls === args[0];
        case 'is_a?': case 'kind_of?': case 'instance_of?': return args[0] === C.Class || args[0] === C.Module || args[0] === C.Object;
        case 'send': case 'public_send': case '__send__': return send(cls, toS(args[0]), args.slice(1), blk, { fcall: true });
        case 'nil?': return false;
        case 'frozen?': return !!cls.frozen;
        case 'then': case 'yield_self': return callProc(blk, [cls]);
        case 'tap': callProc(blk, [cls]); return cls;
        case 'dup': case 'clone': return cls;
        case '!': return false;
        case '!=': return cls !== args[0];
      }
      return NOMETH;
    }

    /* ---------- Kernel (functions called without a receiver) ---------- */
    function kernel(x, name, args, blk, n) {
      switch (name) {
        case 'puts': putsTo(args, false); return null;
        case 'print': w(args.map(toS).join(''), false); return null;
        case 'p': if (!args.length) return null; for (const a of args) w(insp(a) + '\n', false); return args.length === 1 ? args[0] : args;
        case 'pp': for (const a of args) w(insp(a) + '\n', false); return args.length === 1 ? args[0] : args;
        case 'warn': for (const a of args) if (!(a instanceof RHash && a.kw)) w(toS(a) + '\n', true); return null;
        case 'printf': w(sprintf(needStr(args[0]), args.slice(1)), false); return null;
        case 'format': case 'sprintf': return str(sprintf(needStr(args[0]), args.slice(1)));
        case 'require': case 'require_relative': return true;
        case 'raise': case 'fail': throw makeRaise(args, x);
        case 'loop': { if (!blk) return new REnum([], 'loop'); try { while (true) callProc(blk, []); } catch (e) { if (e instanceof BreakSig && !e.tag) return e.v; if (e instanceof RubyError && isA(e.exc, C.StopIteration)) return e.exc.iv.get('@result') ?? null; throw e; } }
        case 'lambda': if (!blk) throw rbErr('ArgumentError', 'tried to create Proc object without a block'); blk.lambda = true; return blk;
        case 'proc': if (!blk) throw rbErr('ArgumentError', 'tried to create Proc object without a block'); return blk;
        case 'block_given?': return !!x.frame.block;
        case 'Integer': { const v = args[0]; const opt = args[1] instanceof RHash ? args[1] : null; const exc = !(opt && hget(opt, sym('exception')) === false);
          if (isInt(v)) return v; if (v instanceof RFloat) { if (!Number.isFinite(v.v)) throw rbErr('FloatDomainError', floatToS(v.v)); return Math.trunc(v.v); }
          if (v instanceof RString) { const t = v.s.replace(/_/g, '').trim(); if (/^[-+]?(0x[0-9a-f]+|0b[01]+|0o?[0-7]+|\d+)$/i.test(t)) { const neg = t[0] === '-'; const u = t.replace(/^[-+]/, ''); let r = /^0x/i.test(u) ? parseInt(u, 16) : /^0b/i.test(u) ? parseInt(u.slice(2), 2) : /^0o?[0-7]+$/.test(u) && u.length > 1 ? parseInt(u.replace(/^0o?/, ''), 8) : parseInt(u, 10); return neg ? -r : r; } if (!exc) return null; throw rbErr('ArgumentError', `invalid value for Integer(): ${insp(v)}`); }
          if (v === null) { if (!exc) return null; throw rbErr('TypeError', "can't convert nil into Integer"); }
          throw rbErr('TypeError', `can't convert ${clsName(classOf(v))} into Integer`); }
        case 'Float': { const v = args[0]; const opt = args[1] instanceof RHash ? args[1] : null; const exc = !(opt && hget(opt, sym('exception')) === false); if (isNum(v)) return new RFloat(fv(v)); if (v instanceof RString) { const t = v.s.trim().replace(/_/g, ''); if (/^[-+]?(\d+(\.\d+)?([eE][-+]?\d+)?|\.\d+)$/.test(t)) return new RFloat(parseFloat(t)); if (!exc) return null; throw rbErr('ArgumentError', `invalid value for Float(): ${insp(v)}`); } if (!exc) return null; throw rbErr('TypeError', `can't convert ${v === null ? 'nil' : clsName(classOf(v))} into Float`); }
        case 'String': return str(toS(args[0]));
        case 'Array': return args[0] === null ? [] : Array.isArray(args[0]) ? args[0] : args[0] instanceof RHash ? toArr(args[0]) : [args[0]];
        case 'Hash': return args[0] === null ? new RHash() : args[0];
        case 'rand': { const a = args[0]; if (a === undefined) return new RFloat(Math.random()); if (a instanceof RRange) { const arr = rangeToA(a); return arr[Math.floor(Math.random() * arr.length)]; } return Math.floor(Math.random() * toInt(a)); }
        case 'srand': return 0;
        case 'sleep': return args.length ? toInt(args[0]) : 0;
        case 'gets': return null;
        case 'catch': { const tag = args.length ? args[0] : new RObject(C.Object); try { return callProc(blk, [tag]); } catch (e) { if (e instanceof ThrowSig && (e.tag === tag || eq(e.tag, tag))) return e.v; throw e; } }
        case 'throw': throw new ThrowSig(args[0], args[1] === undefined ? null : args[1]);
        case 'binding': return null;
        case 'exit': case 'exit!': throw new StopRun(args.length ? (args[0] === true ? 0 : args[0] === false ? 1 : toInt(args[0])) : 0);
        case 'abort': if (args.length) w(toS(args[0]) + '\n', true); throw new StopRun(1);
        case 'attr_accessor': case 'attr_reader': case 'attr_writer': case 'include': case 'extend': case 'prepend': case 'define_method': case 'alias_method':
          if (x.self instanceof RClass) return builtinClassMethod(x.self, name, args, blk, true); break;
        case 'private': case 'public': case 'protected': case 'module_function': case 'private_class_method': case 'private_constant': case 'public_class_method': {
          const cls = x.self instanceof RClass ? x.self : null; if (!cls) return null;
          if (name === 'private_constant' || name === 'public_class_method') return null;
          if (name === 'private_class_method') { for (const a of args) { const m = cls.smeths.get(toS(a)); if (m) cls.smeths.set(toS(a), Object.assign({}, m, { vis: 'private' })); } return null; }
          if (name === 'module_function') { if (!args.length) { x.moduleFunction = true; return null; } for (const a of args) { const m = cls.meths.get(toS(a)); if (m) cls.smeths.set(toS(a), m); } return null; }
          if (!args.length) { x.vis = name; return null; }
          for (const a of (Array.isArray(args[0]) ? args[0] : args)) { const nm = toS(a); const m = cls.meths.get(nm); if (m) cls.meths.set(nm, Object.assign({}, m, { vis: name })); }
          return args.length === 1 ? args[0] : args;
        }
        case '__method__': return x.frame.name ? sym(x.frame.name) : null;
        case 'freeze': break;
        case 'caller': return [];
        case 'object_id': break;
      }
      return NOMETH;
    }
    function putsTo(args, toErr) {
      if (!args.length) { w('\n', toErr); return; }
      const one = (v) => { if (Array.isArray(v)) { if (!v.length) { w('\n', toErr); return; } v.forEach(one); return; } const s = v === null ? '' : toS(v); w(s.endsWith('\n') ? s : s + '\n', toErr); };
      for (const a of args) { if (Array.isArray(a) && !a.length) { w('\n', toErr); continue; } one(a); }
    }
    function makeRaise(args, x) {
      if (!args.length) { const cur = globals.get('$!'); return new RubyError(cur || mkExc(C.RuntimeError, 'unhandled exception')); }
      let [a, b] = args;
      if (a instanceof RString) return new RubyError(mkExc(C.RuntimeError, a.s));
      if (a instanceof RClass) { const e = b === undefined ? newObject(a, [], null) : newObject(a, [b], null); return new RubyError(e); }
      if (a instanceof RObject && isA(a, C.Exception)) { if (b !== undefined) a.iv.set('@message', b); return new RubyError(a); }
      return rbErr('TypeError', 'exception class/object expected');
    }

    /* ---------- builtin instance methods ---------- */
    function builtinRespond(v, name) {
      try { const probe = PROBE[clsName(classOf(v))]; if (probe && probe.has(name)) return true; } catch (e) {}
      return ['to_s', 'inspect', 'class', 'nil?', 'is_a?', 'respond_to?', '==', 'freeze', 'frozen?', 'dup', 'send', 'object_id', 'then', 'tap', 'instance_variables', 'hash'].includes(name);
    }
    const PROBE = {
      String: new Set('length size upcase downcase capitalize swapcase reverse strip lstrip rstrip chomp chop chars split start_with? end_with? include? index sub gsub scan match match? center ljust rjust + * << concat to_i to_f to_s to_sym empty? count tr delete squeeze each_char lines bytes ord sum hex succ next upto =~ [] slice freeze frozen? encoding unpack1 unicode_normalize format % prepend replace insert'.split(' ')),
      Integer: new Set('times upto downto step to_s to_f to_i abs even? odd? zero? positive? negative? round floor ceil divmod fdiv pow digits between? clamp succ pred gcd lcm chr + - * / % ** < > <= >= == <=>'.split(' ')),
      Float: new Set('round floor ceil to_i to_f abs nan? infinite? finite? + - * / % ** < > <= >= == <=>'.split(' ')),
      Array: new Set('each map select reject find each_with_index reduce inject sum min max sort sort_by first last push << pop shift unshift include? join uniq flatten compact count length size empty? any? all? none? group_by partition zip take drop each_slice tally flat_map to_h'.split(' ')),
      Hash: new Set('[] []= fetch key? has_key? include? keys values each each_pair map select reject to_a length size empty? delete merge transform_values dig sort_by min_by max_by sum count any? all? to_h group_by'.split(' ')),
      Symbol: new Set('to_s to_sym to_proc length upcase'.split(' '))
    };
    function frozenCheck(v) { if (v.frozen) throw rbErr('FrozenError', `can't modify frozen ${clsName(classOf(v))}: ${insp(v)}`); }

    function builtin(v, name, args, blk, o) {
      o = o || {};
      // common Object/Kernel methods
      const common = objectMethod(v, name, args, blk, o);
      let r;
      if (isInt(v)) r = intMethod(v, name, args, blk);
      else if (v instanceof RFloat) r = floatMethod(v, name, args, blk);
      else if (v instanceof RString) r = strMethod(v, name, args, blk);
      else if (v instanceof RSym) r = symMethod(v, name, args, blk);
      else if (Array.isArray(v)) r = arrMethod(v, name, args, blk);
      else if (v instanceof RHash) r = hashMethod(v, name, args, blk);
      else if (v instanceof RRange) r = rangeMethod(v, name, args, blk);
      else if (v instanceof RProc) r = procMethod(v, name, args, blk);
      else if (v instanceof RSet) r = setMethod(v, name, args, blk);
      else if (v instanceof REnum) r = enumMethod(v, name, args, blk);
      else if (v instanceof RRegex) r = regexMethod(v, name, args, blk);
      else if (v instanceof RMatch) r = matchMethod(v, name, args, blk);
      else if (v instanceof RIO) r = ioMethod(v, name, args, blk);
      else if (v instanceof RMethodObj) r = name === 'call' || name === '()' || name === '[]' ? send(v.recv, v.name, args, blk, { fcall: true }) : name === 'to_proc' ? toProc(v) : name === 'arity' ? -1 : NOMETH;
      else if (v === null) r = nilMethod(name, args, blk);
      else if (v === true || v === false) r = boolMethod(v, name, args);
      else if (v instanceof RObject) r = objMethod(v, name, args, blk);
      else r = NOMETH;
      if (r !== NOMETH) return r;
      // Comparable for objects defining <=>
      if (v instanceof RObject && ['<', '<=', '>', '>=', 'between?', 'clamp'].includes(name) && findMethod(classOf(v), '<=>')) {
        if (name === 'between?') return cmpOrFail(v, args[0]) >= 0 && cmpOrFail(v, args[1]) <= 0;
        if (name === 'clamp') return cmpOrFail(v, args[0]) < 0 ? args[0] : cmpOrFail(v, args[1]) > 0 ? args[1] : v;
        const c = cmpOrFail(v, args[0]); return name === '<' ? c < 0 : name === '<=' ? c <= 0 : name === '>' ? c > 0 : c >= 0;
      }
      // Enumerable for objects defining each
      if (v instanceof RObject && findMethod(classOf(v), 'each') && ENUM_NAMES.has(name)) return arrMethod(iterItems(v), name, args, blk, true);
      return common;
    }
    const ENUM_NAMES = new Set('map collect flat_map select filter reject find detect find_index each_with_index each_with_object reduce inject sum count min max min_by max_by minmax sort sort_by group_by partition tally zip take drop take_while drop_while first include? member? any? all? none? one? each_slice each_cons uniq to_a entries to_set filter_map chunk_while slice_when lazy sum to_h'.split(' '));

    function objectMethod(v, name, args, blk, o) {
      switch (name) {
        case 'class': return classOf(v).isSingleton ? classOf(v).sup : classOf(v);
        case 'inspect': return str(o.superCall ? inspect(v, I) : insp(v));
        case 'to_s': return str(o.superCall && v instanceof RObject ? `#<${clsName(v.cls)}>` : toS(v));
        case 'nil?': return v === null;
        case 'is_a?': case 'kind_of?': return isA(v, args[0]);
        case 'instance_of?': return classOf(v) === args[0];
        case 'respond_to?': return respondTo(v, toS(args[0]), truthy(args[1]));
        case '==': case 'equal?': case 'eql?': return name === 'equal?' ? v === args[0] : name === 'eql?' ? hkey(v) === hkey(args[0]) : eq(v, args[0]);
        case '!=': return !eq(v, args[0]);
        case '!': return !truthy(v);
        case '===': return caseEq(v, args[0]);
        case '=~': return null;
        case 'freeze': if (v && typeof v === 'object') v.frozen = true; return v;
        case 'frozen?': return v === null || typeof v !== 'object' || v instanceof RSym || !!v.frozen;
        case 'dup': case 'clone': return dupVal(v, name === 'clone');
        case 'send': case 'public_send': case '__send__': return send(v, toS(args[0]), args.slice(1), blk, { fcall: name !== 'public_send' });
        case 'method': return new RMethodObj(v, toS(args[0]));
        case 'object_id': return isInt(v) ? 2 * Number(v) + 1 : v === null ? 8 : oid(v);
        case 'hash': return hkey(v).length * 31;
        case 'then': case 'yield_self': return callProc(blk, [v]);
        case 'tap': callProc(blk, [v]); return v;
        case 'itself': return v;
        case 'to_json': return str(toJSON(v));
        case 'respond_to_missing?': return false;
        case 'instance_variables': return v instanceof RObject ? [...v.iv.keys()].map(sym) : [];
        case 'instance_variable_get': { const val = ivOwner(v).get(toS(args[0])); return val === undefined ? null : val; }
        case 'instance_variable_set': ivOwner(v).set(toS(args[0]), args[1]); return args[1];
        case 'instance_variable_defined?': return ivOwner(v).has(toS(args[0]));
        case 'methods': case 'public_methods': { const names = []; for (const c of ancestors(classOf(v))) for (const [k, m] of c.meths) if (m.vis !== 'private' && !names.includes(k)) names.push(k); return names.map(sym); }
        case 'singleton_methods': return v instanceof RObject && v.singleton ? [...v.singleton.meths.keys()].map(sym) : [];
        case 'define_singleton_method': { const nm = toS(args[0]); singletonClass(v).meths.set(nm, { native: (self, a, b) => callProc(blk || args[1], a, b, self), vis: 'public', name: nm }); return sym(nm); }
        case 'instance_eval': case 'instance_exec': return callProc(blk, name === 'instance_exec' ? args : [v], null, v);
        case 'extend': for (const m of args) singletonClass(v).includes.push(m); return v;
        case 'display': w(toS(v), false); return null;
        case 'to_enum': case 'enum_for': return new REnum(iterItems(v), 'each', v);
        case 'enum_for_each': break;
        case 'puts': case 'print': case 'p': case 'format': case 'raise': case 'loop': case 'require': case 'lambda': case 'proc': case 'Integer': case 'Float': case 'rand': case 'sleep':
          if (o.fcall) return kernel({ self: v, frame: {} }, name, args, blk); break;
      }
      return NOMETH;
    }
    function dupVal(v, keepFrozen) {
      if (v instanceof RString) { const s = str(v.s); if (keepFrozen) s.frozen = v.frozen; return s; }
      if (Array.isArray(v)) { const a = v.slice(); if (v.cls) a.cls = v.cls; if (keepFrozen) a.frozen = v.frozen; return a; }
      if (v instanceof RHash) { const h = cloneHash(v); if (keepFrozen) h.frozen = v.frozen; return h; }
      if (v instanceof RSet) { const s = new RSet(); for (const [k, x] of v.map) s.map.set(k, x); return s; }
      if (v instanceof RObject) { const o = new RObject(v.cls); for (const [k, x] of v.iv) o.iv.set(k, x); if (keepFrozen) o.frozen = v.frozen; const ic = findMethod(v.cls, 'initialize_copy'); if (ic) invoke(o, ic, [v], null, 'initialize_copy'); return o; }
      return v;
    }
    function nilMethod(name, args) {
      switch (name) { case 'to_s': return str(''); case 'to_a': return []; case 'to_i': return 0; case 'to_f': return new RFloat(0); case 'to_h': return new RHash(); case 'inspect': return str('nil'); case '&': return false; case '|': return truthy(args[0]); }
      return NOMETH;
    }
    function boolMethod(v, name, args) {
      switch (name) { case '&': return v && truthy(args[0]); case '|': return v || truthy(args[0]); case '^': return v !== truthy(args[0]); case 'to_s': case 'inspect': return str(String(v)); }
      return NOMETH;
    }
    function ioMethod(v, name, args) {
      const e = v.fd === 2;
      switch (name) { case 'puts': putsTo(args, e); return null; case 'print': w(args.map(toS).join(''), e); return null; case 'write': { const s = args.map(toS).join(''); w(s, e); return s.length; } case 'printf': w(sprintf(needStr(args[0]), args.slice(1)), e); return null; case 'flush': case 'sync': case 'sync=': return v; case '<<': w(toS(args[0]), e); return v; }
      return NOMETH;
    }
    function objMethod(v, name, args, blk) {
      const cls = v.cls;
      if (cls.structFields) {
        const F = cls.structFields;
        switch (name) {
          case 'to_h': { const h = new RHash(); F.forEach(f => hset(h, sym(f), v.iv.get('@' + f) ?? null)); if (blk) { const h2 = new RHash(); for (const [k, x] of h.map.values()) { const r = callProc(blk, [k, x]); hset(h2, r[0], r[1]); } return h2; } return h; }
          case 'to_a': case 'deconstruct': case 'values': return F.map(f => v.iv.get('@' + f) ?? null);
          case 'members': return F.map(sym);
          case '[]': { const k = args[0]; const f = isInt(k) ? F[toInt(k)] : toS(k); if (!F.includes(f)) throw rbErr('NameError', `no member '${toS(k)}' in struct`); return v.iv.get('@' + f) ?? null; }
          case '[]=': { const k = args[0]; const f = isInt(k) ? F[toInt(k)] : toS(k); frozenCheck(v); v.iv.set('@' + f, args[1]); return args[1]; }
          case 'each': F.forEach(f => callProc(blk, [v.iv.get('@' + f) ?? null])); return v;
          case 'each_pair': F.forEach(f => callProc(blk, [sym(f), v.iv.get('@' + f) ?? null])); return v;
          case '==': return eq(v, args[0]);
        }
      }
      if (isA(v, C.Exception)) {
        switch (name) {
          case 'message': case 'to_s': { if (name === 'message') { const m = findMethod(cls, 'to_s'); if (m) return invoke(v, m, [], null, 'to_s'); } return str(excMessage(v)); }
          case 'full_message': return str(`main.rb: ${excMessage(v)} (${clsName(cls)})`);
          case 'backtrace': return v.iv.get('@__bt') || null;
          case 'set_backtrace': v.iv.set('@__bt', args[0]); return args[0];
          case 'cause': return v.iv.get('@__cause') || null;
          case 'exception': return v;
          case 'result': return v.iv.get('@result') ?? null;
          case 'key': return v.iv.get('@key') ?? null;
          case 'receiver': return v.iv.get('@receiver') ?? null;
          case 'name': return v.iv.get('@name') ?? null;
        }
      }
      if (cls === C.Time || v.t) { switch (name) { case 'year': return v.t.getFullYear(); case 'to_i': return Math.floor(v.t / 1000); case 'to_f': return new RFloat(v.t / 1000); case 'strftime': return str(needStr(args[0])); case '-': return new RFloat((v.t - args[0].t) / 1000); } }
      return NOMETH;
    }

    /* ----- Integer ----- */
    function intMethod(n, name, args, blk) {
      const a = args[0];
      switch (name) {
        case '+': case '-': case '*': case '/': case '%': case '**': case 'modulo': return arith(name === 'modulo' ? '%' : name, n, a);
        case 'div': return isInt(a) ? arith('/', n, a) : Math.floor(fv(n) / fv(a));
        case 'fdiv': return new RFloat(Number(n) / fv(a));
        case 'pow': return args.length > 1 ? normInt(modPow(big(n), big(a), big(args[1]))) : arith('**', n, a);
        case 'divmod': return [arith('/', n, a), arith('%', n, a)].map(x => isInt(a) ? x : (x instanceof RFloat ? x : x)).map((x, k) => k === 0 && !isInt(a) ? Math.floor(fv(n) / fv(a)) : x);
        case 'remainder': { const r = Number(n) % Number(a); return r; }
        case '-@': return typeof n === 'bigint' ? normInt(-n) : -n;
        case '+@': return n;
        case '~': return typeof n === 'bigint' ? ~n : ~n;
        case '&': return normInt(big(n) & big(a)); case '|': return normInt(big(n) | big(a)); case '^': return normInt(big(n) ^ big(a));
        case '<<': return normInt(big(n) << big(a)); case '>>': return normInt(big(n) >> big(a));
        case '[]': return Number((big(n) >> big(a)) & 1n);
        case '==': case '===': return isNum(a) && eq(n, a);
        case 'equal?': case 'eql?': return isInt(a) && eq(n, a);
        case '<': case '>': case '<=': case '>=': { if (!isNum(a)) throw rbErr('ArgumentError', `comparison of Integer with ${cmpDesc(a)} failed`); const c = cmp(n, a); if (c === null) return false; return name === '<' ? c < 0 : name === '>' ? c > 0 : name === '<=' ? c <= 0 : c >= 0; }
        case '<=>': return isNum(a) ? cmp(n, a) : null;
        case 'between?': return cmpOrFail(n, a) >= 0 && cmpOrFail(n, args[1]) <= 0;
        case 'clamp': { let lo = a, hi = args[1]; if (a instanceof RRange) { lo = a.b; hi = a.e; } if (lo !== null && cmpOrFail(n, lo) < 0) return lo; if (hi !== null && cmpOrFail(n, hi) > 0) return hi; return n; }
        case 'times': { if (!blk) return new REnum(range0(n), 'each', n); return withBlock(blk, () => { for (let i = 0; i < Number(n); i++) callProc(blk, [i]); return n; }); }
        case 'upto': { if (a === undefined) throw argErr(0, 1); if (!blk) return new REnum(rangeArr(Number(n), toInt(a)), 'each', n); return withBlock(blk, () => { for (let i = Number(n); i <= toInt(a); i++) callProc(blk, [i]); return n; }); }
        case 'downto': { const items = []; for (let i = Number(n); i >= toInt(a); i--) items.push(i); if (!blk) return new REnum(items, 'each', n); return withBlock(blk, () => { for (const i of items) callProc(blk, [i]); return n; }); }
        case 'step': { const lim = a, st = args[1] === undefined ? 1 : args[1]; const items = []; const isF = lim instanceof RFloat || st instanceof RFloat; if (isF) { const s0 = fv(n), sv = fv(st), l = fv(lim); const cnt = Math.floor((l - s0) / sv + 1e-9); for (let k = 0; k <= cnt; k++) items.push(new RFloat(s0 + k * sv)); } else { const sv = toInt(st); for (let i = Number(n); sv > 0 ? i <= toInt(lim) : i >= toInt(lim); i += sv) items.push(i); } if (!blk) return new REnum(items, 'each', n); return withBlock(blk, () => { for (const i of items) callProc(blk, [i]); return n; }); }
        case 'to_s': case 'inspect': { if (a !== undefined) return str(big(n).toString(toInt(a))); return str(String(n)); }
        case 'to_i': case 'to_int': case 'floor': case 'ceil': case 'round': case 'truncate': { if (a !== undefined && isInt(a) && Number(a) < 0) return intRound(Number(n), Number(a), name); if (args.length && args[0] instanceof RHash) return n; return n; }
        case 'to_f': return new RFloat(Number(n));
        case 'to_r': case 'to_c': return n;
        case 'chr': return str(String.fromCharCode(Number(n)));
        case 'ord': return n;
        case 'abs': case 'magnitude': return typeof n === 'bigint' ? (n < 0n ? normInt(-n) : n) : Math.abs(n);
        case 'even?': return big(n) % 2n === 0n; case 'odd?': return big(n) % 2n !== 0n;
        case 'zero?': return Number(n) === 0; case 'positive?': return Number(n) > 0; case 'negative?': return Number(n) < 0; case 'nonzero?': return Number(n) === 0 ? null : n;
        case 'succ': case 'next': return arith('+', n, 1); case 'pred': return arith('-', n, 1);
        case 'integer?': return true; case 'finite?': return true; case 'infinite?': return null; case 'nan?': return false;
        case 'gcd': { let x = Math.abs(Number(n)), y = Math.abs(toInt(a)); while (y) [x, y] = [y, x % y]; return x; }
        case 'lcm': { let x = Math.abs(Number(n)), y = Math.abs(toInt(a)); let g = x, h = y; while (h) [g, h] = [h, g % h]; return g ? x / g * y : 0; }
        case 'digits': { const base = a === undefined ? 10n : big(a); let x = big(n); const out = []; if (x === 0n) return [0]; while (x > 0n) { out.push(normInt(x % base)); x /= base; } return out; }
        case 'bit_length': return big(n) === 0n ? 0 : big(n < 0 ? -n - 1 : n).toString(2).length;
        case 'size': return 8;
        case 'coerce': return [isInt(a) ? a : new RFloat(fv(a)), n];
        case 'hash': return Number(n);
        case 'dup': case 'clone': return n;
        case 'sqrt': break;
      }
      return NOMETH;
    }
    function modPow(b, e, m) { let r = 1n; b %= m; while (e > 0n) { if (e & 1n) r = r * b % m; b = b * b % m; e >>= 1n; } return r; }
    const range0 = n => { const a = []; for (let i = 0; i < Number(n); i++) a.push(i); return a; };
    const rangeArr = (lo, hi) => { const a = []; for (let i = lo; i <= hi; i++) a.push(i); return a; };
    /* ----- Float ----- */
    function floatMethod(f, name, args, blk) {
      const x = f.v, a = args[0];
      switch (name) {
        case '+': case '-': case '*': case '/': case '%': case '**': case 'modulo': return arith(name === 'modulo' ? '%' : name, f, a);
        case 'fdiv': case 'quo': return new RFloat(x / fv(a));
        case 'div': return Math.floor(x / fv(a));
        case 'divmod': { const q = Math.floor(x / fv(a)); return [q, arith('%', f, a)]; }
        case '-@': return new RFloat(-x); case '+@': return f;
        case '==': case '===': return isNum(a) && fv(a) === x;
        case 'eql?': return a instanceof RFloat && a.v === x;
        case '<': case '>': case '<=': case '>=': { if (!isNum(a)) throw rbErr('ArgumentError', `comparison of Float with ${cmpDesc(a)} failed`); const y = fv(a); return name === '<' ? x < y : name === '>' ? x > y : name === '<=' ? x <= y : x >= y; }
        case '<=>': return isNum(a) ? cmp(f, a) : null;
        case 'between?': return cmpOrFail(f, a) >= 0 && cmpOrFail(f, args[1]) <= 0;
        case 'clamp': { let lo = a, hi = args[1]; if (a instanceof RRange) { lo = a.b; hi = a.e; } if (cmpOrFail(f, lo) < 0) return lo; if (cmpOrFail(f, hi) > 0) return hi; return f; }
        case 'round': { let nd = a === undefined || a instanceof RHash ? 0 : toInt(a); const opt = args.find(z => z instanceof RHash); if (opt) { const half = hget(opt, sym('half')); if (half && toS(half) === 'even') { const s = 10 ** nd; const y = x * s; const r = Math.abs(y % 1) === 0.5 ? 2 * Math.round(y / 2) : Math.round(y); return nd ? new RFloat(r / s) : r; } } return floatRound(x, nd); }
        case 'floor': case 'ceil': { const nd = a === undefined ? 0 : toInt(a); const fn = name === 'floor' ? Math.floor : Math.ceil; if (nd > 0) { const s = 10 ** nd; let r = fn(x * s) / s; if (name === 'floor' && r > x) r = (fn(x * s) - 1) / s; return new RFloat(r); } if (!Number.isFinite(x)) throw rbErr('FloatDomainError', floatToS(x)); if (nd < 0) { const s = 10 ** -nd; return fn(x / s) * s; } const r = fn(x); return Number.isSafeInteger(r) ? r : normInt(BigInt(r)); }
        case 'to_i': case 'to_int': case 'truncate': { if (!Number.isFinite(x)) throw rbErr('FloatDomainError', floatToS(x)); const r = Math.trunc(x); return Number.isSafeInteger(r) ? r : normInt(BigInt(r)); }
        case 'to_f': return f;
        case 'to_s': case 'inspect': return str(floatToS(x));
        case 'to_r': case 'rationalize': return f;
        case 'abs': case 'magnitude': return new RFloat(Math.abs(x));
        case 'nan?': return Number.isNaN(x); case 'infinite?': return x === Infinity ? 1 : x === -Infinity ? -1 : null; case 'finite?': return Number.isFinite(x);
        case 'zero?': return x === 0; case 'positive?': return x > 0; case 'negative?': return x < 0; case 'nonzero?': return x === 0 ? null : f;
        case 'integer?': return false;
        case 'coerce': return [new RFloat(fv(a)), f];
        case 'step': { const lim = fv(a), st = fv(args[1] ?? 1); const items = []; const cnt = Math.floor((lim - x) / st + 1e-9); for (let k = 0; k <= cnt; k++) items.push(new RFloat(x + k * st)); if (!blk) return new REnum(items, 'each', f); for (const i of items) callProc(blk, [i]); return f; }
        case 'hash': return Math.floor(x * 1000);
        case 'dup': case 'clone': return f;
      }
      return NOMETH;
    }
    /* ----- Symbol ----- */
    function symMethod(s, name, args, blk) {
      switch (name) {
        case 'to_s': case 'id2name': case 'name': return str(s.n);
        case 'to_sym': return s; case 'to_proc': return toProc(s);
        case 'inspect': return str(inspectSym(s.n));
        case 'length': case 'size': return [...s.n].length;
        case 'upcase': case 'downcase': case 'capitalize': case 'swapcase': case 'succ': return sym(strMethod(str(s.n), name, args, blk).s);
        case '<=>': return args[0] instanceof RSym ? cmp(s, args[0]) : null;
        case '==': return s === args[0];
        case '[]': return strMethod(str(s.n), '[]', args, blk);
        case 'start_with?': case 'end_with?': case 'empty?': return strMethod(str(s.n), name, args, blk);
        case '<': case '>': case '<=': case '>=': { const c = cmpOrFail(s, args[0]); return name === '<' ? c < 0 : name === '>' ? c > 0 : name === '<=' ? c <= 0 : c >= 0; }
      }
      return NOMETH;
    }
    /* ----- Proc ----- */
    function procMethod(pr, name, args, blk) {
      switch (name) {
        case 'call': case '()': case 'yield': case '[]': case '===': return withLambdaBreak(pr, () => callProc(pr, args, blk));
        case 'to_proc': return pr;
        case 'lambda?': return pr.lambda;
        case 'arity': { const ps = pr.params; if (!ps) return pr.lambda ? -2 : -1; const req = ps.req.length + ps.post.length; if (ps.rest || (ps.opt.length && pr.lambda)) return -(req + 1); if (!pr.lambda && ps.opt.length) return -(req + 1); return req; }
        case 'parameters': return [];
        case 'curry': { const ar = pr.params ? pr.params.req.length : 0; const make = (got) => { const p2 = new RProc(null, null, null, true); p2.native = (a) => { const all = got.concat(a); return all.length >= ar ? callProc(pr, all) : make(all); }; return p2; }; return make([]); }
        case '>>': case '<<': { const g = args[0]; const p2 = new RProc(null, null, null, true); p2.native = (a) => name === '>>' ? send(g, 'call', [callProc(pr, a)], null) : callProc(pr, [send(g, 'call', a, null)]); return p2; }
      }
      return NOMETH;
    }
    function withLambdaBreak(pr, fn) { try { return fn(); } catch (e) { if (e instanceof BreakSig && pr.lambda) return e.v; throw e; } }
    /* ----- Regexp / MatchData ----- */
    function regexMethod(re, name, args) {
      switch (name) {
        case 'match': { if (args[0] === null) { lastMatch = null; return null; } const m = regexMatch(re, toRStr(args[0])); return m ? lastMatch : null; }
        case 'match?': return args[0] !== null && new RegExp(re.js.source, re.js.flags).test(toRStr(args[0]));
        case '=~': { if (args[0] === null) return null; const m = regexMatch(re, toRStr(args[0])); return m ? m.index : null; }
        case '===': return (args[0] instanceof RString || args[0] instanceof RSym) && regexMatch(re, toRStr(args[0])) !== null;
        case 'source': return str(re.src);
        case 'to_s': return str(toS(re));
        case 'inspect': return str(inspect(re, I));
        case 'names': return Object.keys(new RegExp(re.js.source + '|').exec('').groups || {}).map(str);
        case 'options': return 0;
      }
      return NOMETH;
    }
    function matchMethod(mt, name, args) {
      const m = mt.m;
      const grp = k => { if (k instanceof RString || k instanceof RSym) { const g = m.groups && m.groups[toS(k)]; if (!m.groups || !(toS(k) in m.groups)) throw rbErr('IndexError', `undefined group name reference: ${toS(k)}`); return g === undefined ? null : str(g); } const i = toInt(k); const g = m[i < 0 ? m.length + i : i]; return g === undefined ? null : str(g); };
      switch (name) {
        case '[]': return grp(args[0]);
        case 'to_s': return str(m[0]);
        case 'to_a': return Array.from(m, g => g === undefined ? null : str(g));
        case 'captures': return Array.from(m).slice(1).map(g => g === undefined ? null : str(g));
        case 'named_captures': { const h = new RHash(); for (const k of Object.keys(m.groups || {})) hset(h, str(k), m.groups[k] === undefined ? null : str(m.groups[k])); return h; }
        case 'names': return Object.keys(m.groups || {}).map(str);
        case 'pre_match': return str(mt.str.slice(0, m.index));
        case 'post_match': return str(mt.str.slice(m.index + m[0].length));
        case 'begin': return m.index; case 'end': return m.index + m[0].length;
        case 'values_at': return args.map(grp);
        case 'size': case 'length': return m.length;
        case 'string': return str(mt.str);
      }
      return NOMETH;
    }

    /* ----- String ----- */
    function strArg(a) { if (a instanceof RRegex) return a; return needStr(a); }
    function subReplace(s, re, rep, blk, global) {
      const rx = re instanceof RRegex ? new RegExp(re.js.source, re.js.flags.replace('g', '') + (global ? 'g' : '')) : new RegExp(re.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), global ? 'g' : '');
      let count = 0;
      const outS = s.replace(rx, (...mm) => {
        count++;
        const hasGroups = typeof mm[mm.length - 1] === 'object' && mm[mm.length - 1] !== null && !(typeof mm[mm.length - 2] === 'string' && typeof mm[mm.length - 1] === 'number');
        const groupsObj = hasGroups ? mm[mm.length - 1] : undefined;
        const idx = hasGroups ? mm[mm.length - 3] : mm[mm.length - 2];
        const caps = mm.slice(0, hasGroups ? mm.length - 3 : mm.length - 2);
        const arr = caps.slice(); arr.index = idx; arr.groups = groupsObj;
        if (re instanceof RRegex) lastMatch = new RMatch(arr, s, re);
        if (blk) return toS(callProc(blk, [str(caps[0])]));
        if (rep instanceof RHash) return toS(hget(rep, str(caps[0])));
        const r = needStr(rep);
        return r.replace(/\\(\d|k<(\w+)>|&|\\)/g, (z, d, nm) => d === '\\' ? '\\' : d === '&' ? caps[0] : nm ? (groupsObj && groupsObj[nm]) || '' : caps[+d] === undefined ? '' : caps[+d]);
      });
      return { s: outS, count };
    }
    function strIndex(s, a, b) {
      if (a instanceof RRange) { const len = s.length; let st = a.b === null ? 0 : toInt(a.b); let en = a.e === null ? len - 1 : toInt(a.e); if (st < 0) st += len; if (en < 0) en += len; if (a.excl && a.e !== null) en--; if (st > len || st < 0) return null; return str(s.slice(st, en + 1)); }
      if (a instanceof RRegex) { const m = regexMatch(a, s); if (!m) return null; return str(b === undefined ? m[0] : (isInt(b) ? m[toInt(b)] : m.groups[toS(b)]) ?? ''); }
      if (a instanceof RString) return s.includes(a.s) ? str(a.s) : null;
      const chars = [...s]; let i = toInt(a);
      if (b !== undefined) { const len = toInt(b); if (i < 0) i += chars.length; if (i > chars.length || i < 0 || len < 0) return null; return str(chars.slice(i, i + len).join('')); }
      if (i < 0) i += chars.length; if (i < 0 || i >= chars.length) return null; return str(chars[i]);
    }
    function trExpand(set) { const out = []; let neg = false; let s = set; if (s.length > 1 && s[0] === '^') { neg = true; s = s.slice(1); } for (let i = 0; i < s.length; i++) { if (s[i + 1] === '-' && i + 2 < s.length) { for (let c = s.charCodeAt(i); c <= s.charCodeAt(i + 2); c++) out.push(String.fromCharCode(c)); i += 2; } else if (s[i] === '\\' && i + 1 < s.length) { out.push(s[i + 1]); i++; } else out.push(s[i]); } return { chars: out, neg }; }
    function strMethod(S, name, args, blk) {
      const s = S.s, a = args[0];
      const mut = (ns) => { frozenCheck(S); if (ns === s) return null; S.s = ns; return S; };
      switch (name) {
        case 'length': case 'size': return [...s].length;
        case 'bytesize': return new TextEncoder().encode(s).length;
        case 'to_s': case 'to_str': return S;
        case 'inspect': return str(inspectStr(s));
        case 'to_sym': case 'intern': return sym(s);
        case 'to_i': { const base = a === undefined ? 10 : toInt(a); const t = s.trim().replace(/_/g, ''); const m = base === 16 ? /^[-+]?(0x)?[0-9a-f]+/i.exec(t) : base === 2 ? /^[-+]?(0b)?[01]+/i.exec(t) : base === 8 ? /^[-+]?[0-7]+/.exec(t) : /^[-+]?\d+/.exec(t); if (!m) return 0; const v = parseInt(m[0].replace(/^([-+]?)0[xb]/i, '$1'), base); return Number.isSafeInteger(v) ? v : normInt(BigInt(m[0])); }
        case 'to_f': { const m = /^\s*[-+]?(\d[\d_]*)?(\.\d+)?([eE][-+]?\d+)?/.exec(s); const t = m ? m[0].replace(/_/g, '') : ''; const v = parseFloat(t); return new RFloat(Number.isNaN(v) ? 0 : v); }
        case 'to_r': case 'to_c': return S;
        case 'hex': return parseInt(s, 16) || 0;
        case 'oct': return parseInt(s, 8) || 0;
        case 'ord': if (!s) throw rbErr('ArgumentError', 'empty string'); return s.codePointAt(0);
        case 'chr': return str([...s][0] || '');
        case 'sum': { let t = 0; for (const b of new TextEncoder().encode(s)) t += b; return t; }
        case 'upcase': return str(s.toUpperCase()); case 'downcase': return str(s.toLowerCase());
        case 'capitalize': return str(s.charAt(0).toUpperCase() + s.slice(1).toLowerCase());
        case 'swapcase': return str([...s].map(c => c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()).join(''));
        case 'upcase!': return mut(s.toUpperCase()); case 'downcase!': return mut(s.toLowerCase()); case 'capitalize!': return mut(s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()); case 'swapcase!': return mut([...s].map(c => c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()).join(''));
        case 'reverse': return str([...s].reverse().join('')); case 'reverse!': return mut([...s].reverse().join('')) || S;
        case 'strip': return str(s.replace(/^[\s\0]+|[\s\0]+$/g, '')); case 'lstrip': return str(s.replace(/^\s+/, '')); case 'rstrip': return str(s.replace(/[\s\0]+$/, ''));
        case 'strip!': return mut(s.trim()); case 'lstrip!': return mut(s.replace(/^\s+/, '')); case 'rstrip!': return mut(s.replace(/\s+$/, ''));
        case 'chomp': { if (a !== undefined) { const t = needStr(a); return str(s.endsWith(t) ? s.slice(0, -t.length) : s); } return str(s.replace(/\r?\n$|\r$/, '')); }
        case 'chomp!': return mut(s.replace(/\r?\n$|\r$/, ''));
        case 'chop': return str(s.slice(0, -1));
        case 'chars': return [...s].map(str);
        case 'bytes': return [...new TextEncoder().encode(s)];
        case 'lines': return s.split(/(?<=\n)/).filter(x => x !== '').map(str);
        case 'each_line': { const ls = s.split(/(?<=\n)/).filter(x => x !== ''); if (!blk) return new REnum(ls.map(str), 'each', S); for (const l of ls) callProc(blk, [str(l)]); return S; }
        case 'each_char': { if (!blk) return new REnum([...s].map(str), 'each', S); return withBlock(blk, () => { for (const c of s) callProc(blk, [str(c)]); return S; }); }
        case 'each_byte': { for (const b of new TextEncoder().encode(s)) callProc(blk, [b]); return S; }
        case 'each_with_index': break;
        case 'split': {
          let parts;
          const lim = args[1] === undefined ? 0 : toInt(args[1]);
          if (a === undefined || a === null || (a instanceof RString && a.s === ' ')) { const t = s.replace(/^\s+/, ''); parts = t === '' ? [] : t.split(/\s+/); if (lim > 0 && parts.length > lim) { const re = /\s+/g; let cnt = 0, idx = 0, m2; while (cnt < lim - 1 && (m2 = re.exec(t))) { cnt++; idx = m2.index + m2[0].length; } parts = t.split(/\s+/).slice(0, lim - 1).concat([t.slice(idx)]); } }
          else if (a instanceof RRegex) { const rx = new RegExp(a.js.source, a.js.flags.replace('g', '') + 'g'); parts = s.split(rx); if (a.src === '') parts = [...s]; }
          else { const sep = needStr(a); if (sep === '') parts = [...s]; else if (lim > 0) { const all = s.split(sep); parts = all.length > lim ? all.slice(0, lim - 1).concat([all.slice(lim - 1).join(sep)]) : all; } else parts = s.split(sep); }
          if (lim === 0) while (parts.length && (parts[parts.length - 1] === '' || parts[parts.length - 1] === undefined)) parts.pop();
          return parts.map(p => p === undefined ? null : str(p));
        }
        case 'start_with?': return args.some(x => x instanceof RRegex ? new RegExp('^(?:' + x.js.source + ')', x.js.flags).test(s) : s.startsWith(needStr(x)));
        case 'end_with?': return args.some(x => s.endsWith(needStr(x)));
        case 'include?': return s.includes(needStr(a));
        case 'index': { if (a instanceof RRegex) { const m = regexMatch(a, s, args[1] === undefined ? 0 : toInt(args[1])); return m ? m.index : null; } const i = s.indexOf(needStr(a), args[1] === undefined ? 0 : toInt(args[1])); return i < 0 ? null : [...s.slice(0, i)].length; }
        case 'rindex': { const i = s.lastIndexOf(needStr(a)); return i < 0 ? null : i; }
        case 'count': { if (!args.length) throw argErr(0, '1+'); const { chars, neg } = trExpand(needStr(a)); let c = 0; for (const ch of s) if (chars.includes(ch) !== neg) c++; return c; }
        case 'delete': { const { chars, neg } = trExpand(needStr(a)); return str([...s].filter(ch => chars.includes(ch) === neg).join('')); }
        case 'squeeze': { if (a !== undefined) { const { chars } = trExpand(needStr(a)); return str(s.replace(/(.)\1+/gs, (m, c) => chars.includes(c) ? c : m)); } return str(s.replace(/(.)\1+/gs, '$1')); }
        case 'tr': case 'tr_s': { const from = trExpand(needStr(a)), to = trExpand(needStr(args[1])).chars; return str([...s].map(ch => { const i = from.chars.indexOf(ch); if (from.neg) return i < 0 ? to[to.length - 1] : ch; return i < 0 ? ch : (to[Math.min(i, to.length - 1)] ?? ''); }).join('')); }
        case 'sub': case 'gsub': { if (!blk && args.length < 2) return new REnum([], 'each'); return str(subReplace(s, strArg(a), args[1], blk, name === 'gsub').s); }
        case 'sub!': case 'gsub!': { const r = subReplace(s, strArg(a), args[1], blk, name === 'gsub!'); if (!r.count) return null; frozenCheck(S); S.s = r.s; return S; }
        case 'scan': {
          const rx = a instanceof RRegex ? new RegExp(a.js.source, a.js.flags.replace('g', '') + 'g') : new RegExp(needStr(a).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
          const res = []; let m;
          while ((m = rx.exec(s))) { if (m[0] === '') rx.lastIndex++; if (a instanceof RRegex) lastMatch = new RMatch(m, s, a); const item = m.length > 1 ? m.slice(1).map(g => g === undefined ? null : str(g)) : str(m[0]); if (blk) callProc(blk, [item]); else res.push(item); }
          return blk ? S : res;
        }
        case 'match': { if (a instanceof RRegex) return regexMethod(a, 'match', [S]); const re = new RRegex(needStr(a)); return regexMethod(re, 'match', [S]); }
        case 'match?': { const re = a instanceof RRegex ? a : new RRegex(needStr(a).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); return new RegExp(re.js.source, re.js.flags).test(s); }
        case '=~': { if (a instanceof RRegex) { const m = regexMatch(a, s); return m ? m.index : null; } return null; }
        case '[]': case 'slice': return strIndex(s, a, args[1]);
        case '[]=': { frozenCheck(S); const val = args[args.length - 1]; if (a instanceof RString) { S.s = s.replace(a.s, needStr(val)); return val; } if (a instanceof RRegex) { S.s = s.replace(new RegExp(a.js.source, a.js.flags.replace('g', '')), needStr(val)); return val; } if (a instanceof RRange) { let st = toInt(a.b), en = a.e === null ? s.length - 1 : toInt(a.e); if (st < 0) st += s.length; if (en < 0) en += s.length; if (a.excl) en--; S.s = s.slice(0, st) + needStr(val) + s.slice(en + 1); return val; } let i = toInt(a); if (i < 0) i += s.length; const len = args.length === 3 ? toInt(args[1]) : 1; S.s = s.slice(0, i) + needStr(val) + s.slice(i + len); return val; }
        case 'slice!': { const r = strIndex(s, a, args[1]); if (r) { frozenCheck(S); S.s = s.replace(r.s, ''); } return r; }
        case '+': { if (!(a instanceof RString)) throw rbErr('TypeError', `no implicit conversion of ${a === null ? 'nil' : clsName(classOf(a))} into String`); return str(s + a.s); }
        case '*': { const n = toInt(a); if (n < 0) throw rbErr('ArgumentError', 'negative argument'); return str(s.repeat(n)); }
        case '%': return str(sprintf(s, Array.isArray(a) ? a : [a]));
        case '<<': case 'concat': { frozenCheck(S); for (const x of args) S.s += isInt(x) ? String.fromCodePoint(Number(x)) : needStr(x); return S; }
        case 'prepend': frozenCheck(S); S.s = args.map(needStr).join('') + S.s; return S;
        case 'insert': { frozenCheck(S); let i = toInt(a); if (i < 0) i += s.length + 1; S.s = s.slice(0, i) + needStr(args[1]) + s.slice(i); return S; }
        case 'replace': frozenCheck(S); S.s = needStr(a); return S;
        case 'clear': frozenCheck(S); S.s = ''; return S;
        case '==': case '===': case 'eql?': return a instanceof RString && a.s === s;
        case '<=>': return a instanceof RString ? cmp(S, a) : null;
        case '<': case '>': case '<=': case '>=': { if (!(a instanceof RString)) throw rbErr('ArgumentError', `comparison of String with ${cmpDesc(a)} failed`); const c = cmp(S, a); return name === '<' ? c < 0 : name === '>' ? c > 0 : name === '<=' ? c <= 0 : c >= 0; }
        case 'between?': return cmpOrFail(S, a) >= 0 && cmpOrFail(S, args[1]) <= 0;
        case 'casecmp': return a instanceof RString ? cmp(str(s.toLowerCase()), str(a.s.toLowerCase())) : null;
        case 'casecmp?': return a instanceof RString ? s.toLowerCase() === a.s.toLowerCase() : null;
        case 'empty?': return s.length === 0;
        case 'center': { const n = toInt(a), pad = args[1] ? needStr(args[1]) : ' '; const len = [...s].length; if (n <= len) return str(s); const total = n - len, l = Math.floor(total / 2), r = total - l; const mk = k => pad.repeat(Math.ceil(k / pad.length)).slice(0, k); return str(mk(l) + s + mk(r)); }
        case 'ljust': { const n = toInt(a), pad = args[1] ? needStr(args[1]) : ' '; const len = [...s].length; if (n <= len) return str(s); return str(s + pad.repeat(Math.ceil((n - len) / pad.length)).slice(0, n - len)); }
        case 'rjust': { const n = toInt(a), pad = args[1] ? needStr(args[1]) : ' '; const len = [...s].length; if (n <= len) return str(s); return str(pad.repeat(Math.ceil((n - len) / pad.length)).slice(0, n - len) + s); }
        case 'succ': case 'next': return str(strSucc(s));
        case 'upto': { const items = rangeToA(new RRange(S, a, false)); if (!blk) return new REnum(items, 'each', S); for (const x of items) callProc(blk, [x]); return S; }
        case 'freeze': S.frozen = true; return S;
        case 'frozen?': return S.frozen;
        case 'dup': case '+@': return str(s);
        case '-@': S.frozen = true; return S;
        case 'hash': return hkey(S).length;
        case 'encoding': return str('UTF-8');
        case 'force_encoding': case 'encode': case 'unicode_normalize': case 'scrub': case 'b': return str(s);
        case 'valid_encoding?': case 'ascii_only?': return name === 'ascii_only?' ? /^[\x00-\x7f]*$/.test(s) : true;
        case 'unpack1': return NOMETH;
        case 'delete_prefix': return str(s.startsWith(needStr(a)) ? s.slice(needStr(a).length) : s);
        case 'delete_suffix': return str(s.endsWith(needStr(a)) ? s.slice(0, -needStr(a).length) : s);
        case 'partition': { if (a instanceof RRegex) { const m = regexMatch(a, s); if (!m) return [str(s), str(''), str('')]; return [str(s.slice(0, m.index)), str(m[0]), str(s.slice(m.index + m[0].length))]; } const t = needStr(a); const i = s.indexOf(t); if (i < 0) return [str(s), str(''), str('')]; return [str(s.slice(0, i)), str(t), str(s.slice(i + t.length))]; }
        case 'rpartition': { const t = needStr(a); const i = s.lastIndexOf(t); if (i < 0) return [str(''), str(''), str(s)]; return [str(s.slice(0, i)), str(t), str(s.slice(i + t.length))]; }
        case 'each_grapheme_cluster': case 'grapheme_clusters': return [...s].map(str);
        case 'crypt': break;
        case 'format': break;
        case 'then': break;
      }
      return NOMETH;
    }

    /* ----- Array (and shared Enumerable) ----- */
    function enumOrBlock(arr, kind, blk, fn, src) { if (!blk) return new REnum(arr.slice(), kind, src || arr, fn); return withBlock(blk, () => fn(blk)); }
    function arrMethod(A, name, args, blk, asEnum) {
      const a = args[0];
      const mutate = () => frozenCheck(A);
      const y = (b, item) => callProc(b, [item]);
      switch (name) {
        case 'length': case 'size': return A.length;
        case 'count': { if (blk) return A.filter(x => truthy(y(blk, x))).length; if (args.length) return A.filter(x => eq(x, a)).length; return A.length; }
        case 'empty?': return A.length === 0;
        case 'any?': { if (blk) return withBlock(blk, () => A.some(x => truthy(y(blk, x)))); if (args.length) return A.some(x => truthy(caseEq(a, x))); return A.some(truthy); }
        case 'all?': { if (blk) return withBlock(blk, () => A.every(x => truthy(y(blk, x)))); if (args.length) return A.every(x => truthy(caseEq(a, x))); return A.every(truthy); }
        case 'none?': { if (blk) return !A.some(x => truthy(y(blk, x))); if (args.length) return !A.some(x => truthy(caseEq(a, x))); return !A.some(truthy); }
        case 'one?': { if (blk) return A.filter(x => truthy(y(blk, x))).length === 1; return A.filter(truthy).length === 1; }
        case 'each': return enumOrBlock(A, 'each', blk, b => { for (let i = 0; i < A.length; i++) y(b, A[i]); return asEnum ? null : A; });
        case 'each_with_index': return enumOrBlock(A.map((x, i) => [x, i]), 'each_with_index', blk, b => { A.slice().forEach((x, i) => callProc(b, [x, i])); return A; }, A);
        case 'each_index': return enumOrBlock(A.map((x, i) => i), 'each', blk, b => { A.forEach((x, i) => y(b, i)); return A; });
        case 'reverse_each': return enumOrBlock(A.slice().reverse(), 'each', blk, b => { A.slice().reverse().forEach(x => y(b, x)); return A; });
        case 'each_with_object': { const memo = a; return withBlock(blk, () => { for (const x of A) callProc(blk, [x, memo]); return memo; }); }
        case 'map': case 'collect': return enumOrBlock(A, 'map', blk, b => A.map(x => y(b, x)));
        case 'map!': case 'collect!': mutate(); { const r = A.map(x => y(blk, x)); A.splice(0, A.length, ...r); return A; }
        case 'flat_map': case 'collect_concat': return withBlock(blk, () => A.flatMap(x => { const r = y(blk, x); return Array.isArray(r) ? r : [r]; }));
        case 'select': case 'filter': return enumOrBlock(A, 'select', blk, b => A.filter(x => truthy(y(b, x))));
        case 'select!': case 'filter!': case 'keep_if': { mutate(); const r = A.filter(x => truthy(y(blk, x))); const ch = r.length !== A.length; A.splice(0, A.length, ...r); return name === 'keep_if' || ch ? A : null; }
        case 'reject': return enumOrBlock(A, 'reject', blk, b => A.filter(x => !truthy(y(b, x))));
        case 'reject!': case 'delete_if': { mutate(); const r = A.filter(x => !truthy(y(blk, x))); const ch = r.length !== A.length; A.splice(0, A.length, ...r); return name === 'delete_if' || ch ? A : null; }
        case 'filter_map': return enumOrBlock(A, 'filter_map', blk, b => A.map(x => y(b, x)).filter(truthy));
        case 'find': case 'detect': return withBlock(blk, () => { for (const x of A) if (truthy(y(blk, x))) return x; return null; });
        case 'find_index': case 'index': { if (blk) { const i = A.findIndex(x => truthy(y(blk, x))); return i < 0 ? null : i; } const i = A.findIndex(x => eq(x, a)); return i < 0 ? null : i; }
        case 'rindex': { for (let i = A.length - 1; i >= 0; i--) if (blk ? truthy(y(blk, A[i])) : eq(A[i], a)) return i; return null; }
        case 'find_all': return A.filter(x => truthy(y(blk, x)));
        case 'partition': { const t = [], f = []; for (const x of A) (truthy(y(blk, x)) ? t : f).push(x); return [t, f]; }
        case 'group_by': { const h = new RHash(); for (const x of A) { const k = y(blk, x); const cur = hget(h, k); if (cur === null || cur === undefined || !h.map.has(hkey(k))) hset(h, k, [x]); else cur.push(x); } return h; }
        case 'chunk_while': case 'slice_when': { const res = []; let cur = []; A.forEach((x, i) => { if (i === 0) { cur.push(x); return; } const r = truthy(callProc(blk, [A[i - 1], x])); if (name === 'chunk_while' ? r : !r) cur.push(x); else { res.push(cur); cur = [x]; } }); if (cur.length) res.push(cur); return res; }
        case 'tally': { const h = new RHash(); for (const x of A) { const c = h.map.get(hkey(x)); hset(h, x, c ? c[1] + 1 : 1); } return h; }
        case 'reduce': case 'inject': {
          let acc, list = A.slice(), op = null;
          if (args.length === 2) { acc = a; op = toS(args[1]); }
          else if (args.length === 1 && !blk) { op = toS(a); acc = list.shift(); }
          else if (args.length === 1) acc = a; else { if (!list.length) return null; acc = list.shift(); }
          if (acc === undefined) return null;
          return withBlock(blk, () => { for (const x of list) acc = op ? send(acc, op, [x], null) : callProc(blk, [acc, x]); return acc; });
        }
        case 'sum': { let acc = args.length ? a : 0; let floatComp = false; for (const x of A) { const v = blk ? y(blk, x) : x; if (v instanceof RFloat) floatComp = true; acc = isNum(acc) && isNum(v) ? arith('+', acc, v) : send(acc, '+', [v], null); } if (floatComp && acc instanceof RFloat) { const vals = A.map(x => blk ? y(blk, x) : x); acc = new RFloat(kahan([args.length ? a : 0, ...vals].map(fv))); } return acc; }
        case 'min': case 'max': {
          const sign = name === 'min' ? 1 : -1;
          if (a !== undefined && isInt(a)) { const sorted = sortVals(A, blk).slice(); if (sign < 0) sorted.reverse(); return sorted.slice(0, toInt(a)); }
          if (!A.length) return null;
          let best = A[0]; for (const x of A.slice(1)) { const c = blk ? Number(callProc(blk, [x, best])) : cmpOrFail(x, best); if (c * sign < 0) best = x; } return best;
        }
        case 'min_by': case 'max_by': { if (!blk) return new REnum(A.slice(), name, A); if (!A.length) return null; const sign = name === 'min_by' ? 1 : -1; if (a !== undefined) { const keyed = A.map(x => [y(blk, x), x]); keyed.splice(0, keyed.length, ...rubySort(keyed, (p, q) => cmpOrFail(p[0], q[0]) * sign)); return keyed.slice(0, toInt(a)).map(p => p[1]); } let best = A[0], bk = y(blk, A[0]); for (const x of A.slice(1)) { const k = y(blk, x); if (cmpOrFail(k, bk) * sign < 0) { best = x; bk = k; } } return best; }
        case 'minmax': { if (!A.length) return [null, null]; return [arrMethod(A, 'min', [], blk), arrMethod(A, 'max', [], blk)]; }
        case 'sort': return sortVals(A, blk);
        case 'sort!': mutate(); { const r = sortVals(A, blk); A.splice(0, A.length, ...r); return A; }
        case 'sort_by': { if (!blk) return new REnum(A.slice(), 'sort_by', A); const keyed = A.map(x => [y(blk, x), x]); keyed.splice(0, keyed.length, ...rubySort(keyed, (p, q) => cmpOrFail(p[0], q[0]))); return keyed.map(p => p[1]); }
        case 'sort_by!': { mutate(); const keyed = A.map(x => [y(blk, x), x]); keyed.splice(0, keyed.length, ...rubySort(keyed, (p, q) => cmpOrFail(p[0], q[0]))); A.splice(0, A.length, ...keyed.map(p => p[1])); return A; }
        case 'uniq': { const seen = new Set(); return A.filter(x => { const k = hkey(blk ? y(blk, x) : x); if (seen.has(k)) return false; seen.add(k); return true; }); }
        case 'uniq!': { mutate(); const r = arrMethod(A, 'uniq', [], blk); const ch = r.length !== A.length; A.splice(0, A.length, ...r); return ch ? A : null; }
        case 'to_a': case 'entries': case 'to_ary': return asEnum ? A : A;
        case 'to_h': { const h = new RHash(); for (const x of A) { const pr = blk ? y(blk, x) : x; if (!Array.isArray(pr) || pr.length !== 2) throw rbErr('TypeError', `wrong element type ${clsName(classOf(pr))} (expected array)`); hset(h, pr[0], pr[1]); } return h; }
        case 'to_set': { const s = new RSet(); for (const x of A) setAdd(s, x); return s; }
        case 'zip': return A.map((x, i) => [x, ...args.map(o => { const arr = toArr(o); return arr[i] === undefined ? null : arr[i]; })]);
        case 'take': return A.slice(0, toInt(a)); case 'drop': return A.slice(toInt(a));
        case 'take_while': { const r = []; for (const x of A) { if (!truthy(y(blk, x))) break; r.push(x); } return r; }
        case 'drop_while': { let i = 0; while (i < A.length && truthy(y(blk, A[i]))) i++; return A.slice(i); }
        case 'first': { if (a !== undefined) { const n = toInt(a); if (n < 0) throw rbErr('ArgumentError', 'negative array size'); return A.slice(0, n); } return A.length ? A[0] : null; }
        case 'last': { if (a !== undefined) return toInt(a) === 0 ? [] : A.slice(-toInt(a)); return A.length ? A[A.length - 1] : null; }
        case 'include?': case 'member?': return A.some(x => eq(x, a));
        case 'each_slice': { const n = toInt(a); const res = []; for (let i = 0; i < A.length; i += n) res.push(A.slice(i, i + n)); if (!blk) return new REnum(res, 'each', A); for (const s of res) y(blk, s); return asEnum ? null : A; }
        case 'each_cons': { const n = toInt(a); const res = []; for (let i = 0; i + n <= A.length; i++) res.push(A.slice(i, i + n)); if (!blk) return new REnum(res, 'each', A); for (const s of res) y(blk, s); return A; }
        case 'cycle': { const n = a === undefined ? Infinity : toInt(a); return withBlock(blk, () => { for (let k = 0; k < n; k++) for (const x of A) y(blk, x); return null; }); }
        case 'lazy': return new REnum(A.slice(), 'each', A);
        case 'join': { const sep = a === undefined || a === null ? '' : needStr(a); const flat = (arr) => arr.map(x => Array.isArray(x) ? flat(x) : toS(x)).join(sep); return str(flat(A)); }
        case 'push': case 'append': mutate(); A.push(...args); return A;
        case '<<': mutate(); A.push(a); return A;
        case 'pop': mutate(); if (a !== undefined) return A.splice(Math.max(0, A.length - toInt(a))); return A.length ? A.pop() : null;
        case 'shift': mutate(); if (a !== undefined) return A.splice(0, toInt(a)); return A.length ? A.shift() : null;
        case 'unshift': case 'prepend': mutate(); A.unshift(...args); return A;
        case 'insert': { mutate(); let i = toInt(a); if (i < 0) i += A.length + 1; A.splice(i, 0, ...args.slice(1)); return A; }
        case 'concat': mutate(); for (const o of args) A.push(...toArr(o)); return A;
        case 'delete': { mutate(); let found = null; for (let i = A.length - 1; i >= 0; i--) if (eq(A[i], a)) { found = A[i]; A.splice(i, 1); } return found; }
        case 'delete_at': { mutate(); let i = toInt(a); if (i < 0) i += A.length; if (i < 0 || i >= A.length) return null; return A.splice(i, 1)[0]; }
        case 'clear': mutate(); A.length = 0; return A;
        case 'replace': mutate(); A.splice(0, A.length, ...toArr(a)); return A;
        case 'fill': { mutate(); for (let i = 0; i < A.length; i++) A[i] = blk ? y(blk, i) : a; return A; }
        case 'compact': return A.filter(x => x !== null);
        case 'compact!': { mutate(); const r = A.filter(x => x !== null); const ch = r.length !== A.length; A.splice(0, A.length, ...r); return ch ? A : null; }
        case 'flatten': { const d = a === undefined ? Infinity : toInt(a); const fl = (arr, k) => arr.flatMap(x => Array.isArray(x) && k > 0 ? fl(x, k - 1) : [x]); return fl(A, d); }
        case 'flatten!': { mutate(); const r = arrMethod(A, 'flatten', args); A.splice(0, A.length, ...r); return A; }
        case 'reverse': return A.slice().reverse(); case 'reverse!': mutate(); A.reverse(); return A;
        case 'rotate': { const n = a === undefined ? 1 : toInt(a); if (!A.length) return []; const k = ((n % A.length) + A.length) % A.length; return A.slice(k).concat(A.slice(0, k)); }
        case 'sample': return A.length ? A[Math.floor(Math.random() * A.length)] : null;
        case 'shuffle': { const r = A.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; }
        case 'product': { let res = A.map(x => [x]); for (const o of args) { const nx = []; for (const r of res) for (const z of toArr(o)) nx.push([...r, z]); res = nx; } return res; }
        case 'combination': { const k = toInt(a); const res = []; const rec = (st, cur) => { if (cur.length === k) { res.push(cur.slice()); return; } for (let i = st; i < A.length; i++) { cur.push(A[i]); rec(i + 1, cur); cur.pop(); } }; rec(0, []); if (blk) { res.forEach(c => y(blk, c)); return A; } return new REnum(res, 'each', A); }
        case 'permutation': { const k = a === undefined ? A.length : toInt(a); const res = []; const rec = (cur, used) => { if (cur.length === k) { res.push(cur.slice()); return; } A.forEach((x, i) => { if (used[i]) return; used[i] = true; cur.push(x); rec(cur, used); cur.pop(); used[i] = false; }); }; rec([], []); if (blk) { res.forEach(c => y(blk, c)); return A; } return new REnum(res, 'each', A); }
        case 'transpose': return A.length ? A[0].map((_, i) => A.map(r => r[i])) : [];
        case 'each_entry': break;
        case 'step': break;
        case 'values_at': return args.map(i => A[toInt(i) < 0 ? A.length + toInt(i) : toInt(i)] ?? null);
        case 'dig': { let cur = A; for (const k of args) { if (cur === null) return null; cur = send(cur, '[]', [k], null); } return cur; }
        case 'assoc': return A.find(x => Array.isArray(x) && eq(x[0], a)) ?? null;
        case 'bsearch': { for (const x of A) { const r = y(blk, x); if (r === true || r === 0) return x; } return null; }
        case 'sum_by': break;
        case 'pack': break;
        case '[]': case 'slice': return arrIndex(A, a, args[1]);
        case 'at': return arrIndex(A, a);
        case 'fetch': { let i = toInt(a); const j = i < 0 ? A.length + i : i; if (j >= 0 && j < A.length) return A[j]; if (blk) return y(blk, a); if (args.length > 1) return args[1]; throw rbErr('IndexError', `index ${i} outside of array bounds: ${-A.length}...${A.length}`); }
        case '[]=': { mutate(); const val = args[args.length - 1]; if (a instanceof RRange) { let st = toInt(a.b), en = a.e === null ? A.length - 1 : toInt(a.e); if (st < 0) st += A.length; if (en < 0) en += A.length; if (a.excl) en--; A.splice(st, Math.max(0, en - st + 1), ...toArr(val)); return val; } let i = toInt(a); if (i < 0) i += A.length; if (args.length === 3) { A.splice(i, toInt(args[1]), ...toArr(val)); return val; } while (A.length < i) A.push(null); A[i] = val; return val; }
        case '+': { if (!Array.isArray(a)) throw rbErr('TypeError', `no implicit conversion of ${a === null ? 'nil' : clsName(classOf(a))} into Array`); return A.concat(a); }
        case '-': { const ks = new Set(toArr(a).map(hkey)); return A.filter(x => !ks.has(hkey(x))); }
        case '*': { if (a instanceof RString) return arrMethod(A, 'join', [a]); const n = toInt(a); let r = []; for (let i = 0; i < n; i++) r = r.concat(A); return r; }
        case '&': case 'intersection': { const ks = new Set(toArr(a).map(hkey)); return arrMethod(A.filter(x => ks.has(hkey(x))), 'uniq', []); }
        case '|': case 'union': return arrMethod(A.concat(...args.map(toArr)), 'uniq', []);
        case 'difference': return arrMethod(A, '-', [args.flatMap(toArr)]);
        case 'intersect?': return arrMethod(A, '&', [a]).length > 0;
        case '==': case 'eql?': return Array.isArray(a) && eq(A, a);
        case '<=>': return Array.isArray(a) ? cmp(A, a) : null;
        case 'to_s': case 'inspect': return str(insp(A));
        case 'hash': return hkey(A).length;
        case 'frozen?': return !!A.frozen;
        case 'freeze': A.frozen = true; return A;
        case 'pack': break;
      }
      return NOMETH;
    }
    function kahan(vals) { let sum = 0, c = 0; for (const v of vals) { const y2 = v - c; const t = sum + y2; c = (t - sum) - y2; sum = t; } return sum; }
    function arrIndex(A, a, b) {
      if (a instanceof RRange) { const len = A.length; let st = a.b === null ? 0 : toInt(a.b); let en = a.e === null ? len - 1 : toInt(a.e); if (st < 0) st += len; if (en < 0) en += len; if (a.excl && a.e !== null) en--; if (st > len || st < 0) return null; return A.slice(st, en + 1); }
      let i = toInt(a);
      if (b !== undefined) { const n = toInt(b); if (i < 0) i += A.length; if (i > A.length || i < 0 || n < 0) return null; return A.slice(i, i + n); }
      if (i < 0) i += A.length; const v = A[i]; return v === undefined ? null : v;
    }
    /* ----- Hash ----- */
    function hashMethod(H, name, args, blk) {
      const a = args[0];
      const pairs = () => [...H.map.values()].map(([k, v]) => [k, v]);
      const y2 = (b, k, v) => callProc(b, [k, v]);
      const fromPairs = ps => { const h = new RHash(); for (const [k, v] of ps) hset(h, k, v); return h; };
      switch (name) {
        case '[]': return hget(H, a);
        case '[]=': case 'store': return hset(H, a, args[1]);
        case 'fetch': { const e = H.map.get(hkey(a)); if (e) return e[1]; if (blk) return callProc(blk, [a]); if (args.length > 1) return args[1]; const ex = mkExc(C.KeyError, `key not found: ${insp(a)}`); ex.iv.set('@key', a); ex.iv.set('@receiver', H); throw new RubyError(ex); }
        case 'dig': { let cur = H; for (const k of args) { if (cur === null) return null; cur = send(cur, '[]', [k], null); } return cur; }
        case 'key?': case 'has_key?': case 'include?': case 'member?': return H.map.has(hkey(a));
        case 'value?': case 'has_value?': return pairs().some(([, v]) => eq(v, a));
        case 'key': { const p = pairs().find(([, v]) => eq(v, a)); return p ? p[0] : null; }
        case 'keys': return pairs().map(p => p[0]);
        case 'values': return pairs().map(p => p[1]);
        case 'values_at': return args.map(k => hget(H, k));
        case 'fetch_values': return args.map(k => hashMethod(H, 'fetch', [k], blk));
        case 'length': case 'size': case 'count': { if (name === 'count' && blk) return pairs().filter(([k, v]) => truthy(y2(blk, k, v))).length; return H.map.size; }
        case 'empty?': return H.map.size === 0;
        case 'each': case 'each_pair': return enumOrBlock(pairs(), 'each', blk, b => { for (const [k, v] of pairs()) callProc(b, [[k, v]]); return H; }, H);
        case 'each_key': for (const [k] of pairs()) callProc(blk, [k]); return H;
        case 'each_value': for (const [, v] of pairs()) callProc(blk, [v]); return H;
        case 'each_with_index': return enumOrBlock(pairs().map((p, i) => [p, i]), 'each_with_index', blk, b => { pairs().forEach((p, i) => callProc(b, [p, i])); return H; }, H);
        case 'select': case 'filter': if (!blk) return new REnum(pairs(), 'select', H); return fromPairs(pairs().filter(([k, v]) => truthy(y2(blk, k, v))));
        case 'reject': return fromPairs(pairs().filter(([k, v]) => !truthy(y2(blk, k, v))));
        case 'select!': case 'keep_if': case 'filter!': { frozenCheck(H); for (const [hk, [k, v]] of [...H.map]) if (!truthy(y2(blk, k, v))) H.map.delete(hk); return H; }
        case 'reject!': case 'delete_if': { frozenCheck(H); for (const [hk, [k, v]] of [...H.map]) if (truthy(y2(blk, k, v))) H.map.delete(hk); return H; }
        case 'find': case 'detect': { for (const [k, v] of pairs()) if (truthy(y2(blk, k, v))) return [k, v]; return null; }
        case 'any?': { if (!blk) return H.map.size > 0; return pairs().some(([k, v]) => truthy(y2(blk, k, v))); }
        case 'all?': return pairs().every(([k, v]) => truthy(y2(blk, k, v)));
        case 'none?': return !pairs().some(([k, v]) => truthy(y2(blk, k, v)));
        case 'delete': { frozenCheck(H); const e = H.map.get(hkey(a)); if (!e) return blk ? callProc(blk, [a]) : null; H.map.delete(hkey(a)); return e[1]; }
        case 'merge': { const h = cloneHash(H); for (const o of args) for (const [k, v] of o.map.values()) { if (blk && h.map.has(hkey(k))) hset(h, k, callProc(blk, [k, hget(h, k), v])); else hset(h, k, v); } return h; }
        case 'merge!': case 'update': { frozenCheck(H); for (const o of args) for (const [k, v] of o.map.values()) { if (blk && H.map.has(hkey(k))) hset(H, k, callProc(blk, [k, hget(H, k), v])); else hset(H, k, v); } return H; }
        case 'transform_values': return fromPairs(pairs().map(([k, v]) => [k, callProc(blk, [v])]));
        case 'transform_values!': { for (const [k, v] of pairs()) hset(H, k, callProc(blk, [v])); return H; }
        case 'transform_keys': { if (a instanceof RHash) return fromPairs(pairs().map(([k, v]) => [a.map.has(hkey(k)) ? hget(a, k) : k, v])); return fromPairs(pairs().map(([k, v]) => [callProc(blk, [k]), v])); }
        case 'to_a': case 'entries': return pairs();
        case 'to_h': { if (!blk) return H; return fromPairs(pairs().map(([k, v]) => { const r = y2(blk, k, v); return [r[0], r[1]]; })); }
        case 'invert': return fromPairs(pairs().map(([k, v]) => [v, k]));
        case 'slice': { const h = new RHash(); for (const k of args) if (H.map.has(hkey(k))) hset(h, k, hget(H, k)); return h; }
        case 'except': { const ks = new Set(args.map(hkey)); return fromPairs(pairs().filter(([k]) => !ks.has(hkey(k)))); }
        case 'filter_map': return pairs().map(([k, v]) => y2(blk, k, v)).filter(truthy);
        case 'map': case 'collect': case 'flat_map': if (!blk) return new REnum(pairs(), 'map', H); { const r = pairs().map(([k, v]) => y2(blk, k, v)); return name === 'flat_map' ? r.flatMap(x => Array.isArray(x) ? x : [x]) : r; }
        case 'sum': { let acc = args.length ? a : 0; for (const [k, v] of pairs()) { const val = blk ? y2(blk, k, v) : [k, v]; acc = isNum(acc) && isNum(val) ? arith('+', acc, val) : send(acc, '+', [val], null); } return acc; }
        case 'min_by': case 'max_by': case 'sort_by': case 'group_by': case 'partition': case 'each_with_object': case 'reduce': case 'inject': case 'find_all': case 'sort': case 'min': case 'max': case 'each_slice': case 'zip': case 'first': case 'take': case 'drop': case 'tally': case 'uniq': case 'minmax': case 'sum_values': case 'each_cons': case 'find_index': case 'one?':
          return arrMethod(pairs(), name, args, blk, true);
        case 'default': return H.def;
        case 'default=': H.def = a; return a;
        case 'clear': frozenCheck(H); H.map.clear(); return H;
        case 'compact': return fromPairs(pairs().filter(([, v]) => v !== null));
        case 'sort_by_value': break;
        case 'key_list': break;
        case 'group_by_value': break;
        case 'to_s': case 'inspect': return str(insp(H));
        case '==': case 'eql?': return a instanceof RHash && eq(H, a);
        case 'freeze': H.frozen = true; return H;
        case 'frozen?': return !!H.frozen;
        case 'hash': return hkey(H).length;
        case 'shift': { frozenCheck(H); const first = H.map.entries().next(); if (first.done) return null; H.map.delete(first.value[0]); return [first.value[1][0], first.value[1][1]]; }
        case 'count_by': break;
        case 'to_json': return str(toJSON(H));
        case 'compare_by_identity': return H;
      }
      return NOMETH;
    }
    /* ----- Range ----- */
    function rangeMethod(R, name, args, blk) {
      const a = args[0];
      switch (name) {
        case 'first': case 'begin': case 'min': { if (name === 'begin') return R.b; if (a !== undefined) return rangeToA(R).slice(0, toInt(a)); if (name === 'min' && blk) return arrMethod(rangeToA(R), 'min', args, blk); if (name === 'min') { const arr = rangeToA(R); return arr.length ? arr[0] : null; } return R.b; }
        case 'last': case 'end': case 'max': { if (name === 'end') return R.e; if (a !== undefined) return rangeToA(R).slice(-toInt(a)); if (name === 'max' || R.excl) { const arr = rangeToA(R); return arr.length ? arr[arr.length - 1] : null; } return R.e; }
        case 'include?': case 'member?': case 'cover?': case '===': return rangeInclude(R, a);
        case 'to_a': case 'entries': case 'to_ary': return rangeToA(R);
        case 'size': case 'count': case 'length': { if (name === 'count' && (blk || args.length)) return arrMethod(rangeToA(R), 'count', args, blk); if (R.e === null) return new RFloat(Infinity); return isInt(R.b) ? Math.max(0, Number(R.e) - Number(R.b) + (R.excl ? 0 : 1)) : rangeToA(R).length; }
        case 'exclude_end?': return R.excl;
        case 'step': case '%': { const st = toInt(a); const items = rangeToA(R).filter((x, i) => i % st === 0); if (!blk) return new REnum(items, 'each', R); for (const x of items) callProc(blk, [x]); return R; }
        case 'each': { if (R.e === null && isInt(R.b)) { return withBlock(blk, () => { for (let i = Number(R.b); ; i++) callProc(blk, [i]); }); } return enumOrBlock(rangeToA(R), 'each', blk, b => { for (const x of rangeToA(R)) callProc(b, [x]); return R; }, R); }
        case 'reverse_each': { const arr = rangeToA(R).reverse(); for (const x of arr) callProc(blk, [x]); return R; }
        case 'sum': { if (!blk && isInt(R.b) && isInt(R.e)) { const lo = Number(R.b), hi = Number(R.e) - (R.excl ? 1 : 0); return hi < lo ? 0 : (lo + hi) * (hi - lo + 1) / 2; } return arrMethod(rangeToA(R), 'sum', args, blk); }
        case 'to_s': return str(toS(R)); case 'inspect': return str(insp(R));
        case '==': case 'eql?': return eq(R, a);
        case 'hash': return hkey(R).length;
        case 'lazy': { if (R.e === null) { const e = new REnum([], 'lazy', R); e.lazySrc = R; return e; } return new REnum(rangeToA(R), 'each', R); }
      }
      if (ENUM_NAMES.has(name) || ['each_with_index', 'each_slice', 'map', 'select', 'reject', 'to_h'].includes(name)) return arrMethod(rangeToA(R), name, args, blk, true);
      return NOMETH;
    }
    /* ----- Set ----- */
    function setAdd(s, v) { if (s.frozen) throw rbErr('FrozenError', `can't modify frozen Set: ${insp(s)}`); const k = hkey(v); if (s.map.has(k)) return false; s.map.set(k, v); return true; }
    function setMethod(S, name, args, blk) {
      const a = args[0]; const vals = () => [...S.map.values()];
      const mk = it => { const s = new RSet(); for (const v of it) setAdd(s, v); return s; };
      switch (name) {
        case 'add': case '<<': setAdd(S, a); return S;
        case 'add?': return setAdd(S, a) ? S : null;
        case 'delete': S.map.delete(hkey(a)); return S;
        case 'include?': case 'member?': case '===': case 'contain?': return S.map.has(hkey(a));
        case 'size': case 'length': case 'count': if (blk) return vals().filter(x => truthy(callProc(blk, [x]))).length; return S.map.size;
        case 'empty?': return S.map.size === 0;
        case 'to_a': return vals();
        case 'each': for (const v of vals()) callProc(blk, [v]); return S;
        case '|': case 'union': case '+': return mk([...vals(), ...iterItems(a)]);
        case '&': case 'intersection': { const o = new Set(iterItems(a).map(hkey)); return mk(vals().filter(v => o.has(hkey(v)))); }
        case '-': case 'difference': { const o = new Set(iterItems(a).map(hkey)); return mk(vals().filter(v => !o.has(hkey(v)))); }
        case '^': { const o = iterItems(a); const ko = new Set(o.map(hkey)); return mk([...vals().filter(v => !ko.has(hkey(v))), ...o.filter(v => !S.map.has(hkey(v)))]); }
        case 'subset?': case '<=': return vals().every(v => a.map.has(hkey(v)));
        case 'superset?': case '>=': return [...a.map.values()].every(v => S.map.has(hkey(v)));
        case 'disjoint?': return !vals().some(v => a.map.has(hkey(v)));
        case 'intersect?': return vals().some(v => a.map.has(hkey(v)));
        case 'to_set': return S;
        case 'inspect': case 'to_s': return str(insp(S));
        case '==': return eq(S, a);
        case 'freeze': S.frozen = true; return S;
        case 'select': case 'filter': case 'reject': case 'map': { const r = arrMethod(vals(), name, args, blk); return name === 'map' ? r : mk(r); }
        case 'merge': for (const v of iterItems(a)) setAdd(S, v); return S;
        case 'min': case 'max': case 'sort': case 'sort_by': case 'sum': case 'group_by': case 'partition': case 'any?': case 'all?': case 'find': case 'each_with_index': case 'map_to': case 'reduce': case 'min_by': case 'max_by': case 'first': case 'to_h': case 'each_slice': case 'filter_map': case 'tally': case 'none?': case 'flat_map': case 'zip':
          return arrMethod(vals(), name, args, blk, true);
      }
      return NOMETH;
    }
    /* ----- Enumerator ----- */
    function enumMethod(E, name, args, blk) {
      const a = args[0];
      const applyKind = (f) => { // run the original operation with a block f(item, extra...)
        const items = E.items;
        switch (E.kind) {
          case 'map': return items.map((it, i) => f(it, i));
          case 'select': return items.filter((it, i) => truthy(f(it, i)));
          case 'reject': return items.filter((it, i) => !truthy(f(it, i)));
          case 'filter_map': return items.map((it, i) => f(it, i)).filter(truthy);
          case 'sort_by': { const keyed = items.map((it, i) => [f(it, i), it]); keyed.splice(0, keyed.length, ...rubySort(keyed, (p, q) => cmpOrFail(p[0], q[0]))); return keyed.map(p => p[1]); }
          case 'min_by': case 'max_by': { const keyed = items.map((it, i) => [f(it, i), it]); let best = keyed[0]; for (const k of keyed) if (cmpOrFail(k[0], best[0]) * (E.kind === 'min_by' ? 1 : -1) < 0) best = k; return best ? best[1] : null; }
          case 'each_with_index': items.forEach((it, i) => f(it, i)); return E.src;
          default: items.forEach((it, i) => f(it, i)); return E.src !== undefined ? E.src : null;
        }
      };
      switch (name) {
        case 'with_index': case 'each_with_index': { const off = name === 'with_index' && a !== undefined && a !== null ? toInt(a) : 0; if (!blk) return new REnum(E.items.map((it, i) => [it, i + off]), E.kind === 'each' ? 'each_with_index' : E.kind, E.src); return withBlock(blk, () => applyKind((it, i) => callProc(blk, [it, i + off]))); }
        case 'with_object': case 'each_with_object': { const memo = a; E.items.forEach(it => callProc(blk, [it, memo])); return memo; }
        case 'each': if (!blk) return E; return withBlock(blk, () => applyKind(it => callProc(blk, [it])));
        case 'next': { E.pos = E.pos || 0; if (E.pos >= E.items.length) throw rbErr('StopIteration', 'iteration reached an end'); return E.items[E.pos++]; }
        case 'peek': { E.pos = E.pos || 0; if (E.pos >= E.items.length) throw rbErr('StopIteration', 'iteration reached an end'); return E.items[E.pos]; }
        case 'rewind': E.pos = 0; return E;
        case 'size': return E.items.length;
        case 'to_a': case 'force': return E.items.slice();
        case 'lazy': return E;
        case 'first': if (E.lazySrc) { const n = a === undefined ? 1 : toInt(a); const out = []; let i = Number(E.lazySrc.b); while (out.length < n) { let v = i++, ok = true; for (const st of E.chain || []) { if (st[0] === 'map') v = callProc(st[1], [v]); else if (st[0] === 'select' && !truthy(callProc(st[1], [v]))) { ok = false; break; } else if (st[0] === 'reject' && truthy(callProc(st[1], [v]))) { ok = false; break; } } if (ok) out.push(v); if (i > 1e7) break; } return a === undefined ? out[0] ?? null : out; } break;
        case 'map': case 'select': case 'filter': case 'reject': if (E.lazySrc) { const e = new REnum([], 'lazy', E.src); e.lazySrc = E.lazySrc; e.chain = (E.chain || []).concat([[name === 'filter' ? 'select' : name, blk]]); return e; } break;
        case 'inspect': case 'to_s': return str(E.lazySrc ? '#<Enumerator::Lazy: ...>' : '#<Enumerator: ...>');
      }
      return arrMethod(E.items, name, args, blk, true);
    }

    /* ---------- run ---------- */
    function run(code) {
      out = ''; err = ''; size = 0; steps = 0; depth = 0;
      let ast;
      try { ast = parse(code); }
      catch (e) { if (e instanceof RSyntaxError) { w(`main.rb:${e.line}: ${e.message}\n`, true); return { out, err, exit: 1, syntax: true }; } throw e; }
      let exit = 0;
      try { ev(ast, topCtx); }
      catch (e) {
        if (e instanceof StopRun) { if (e.code === 'timeout') { w('Stopped: the program ran too long (infinite loop?)\n', true); exit = 124; } else exit = e.code; }
        else if (e instanceof RubyError) { const ex = e.exc; const cls = clsName(ex.cls); const msg = toRStr(send(ex, 'message', [], null)); w(`main.rb: ${msg} (${cls})\n`, true); exit = 1; }
        else if (e instanceof BreakSig) { w('main.rb: break from proc-closure (LocalJumpError)\n', true); exit = 1; }
        else if (e instanceof NextSig || e instanceof ReturnSig) exit = 0;
        else if (e instanceof ThrowSig) { w(`main.rb: uncaught throw ${insp(e.tag)} (UncaughtThrowError)\n`, true); exit = 1; }
        else if (e instanceof RangeError) { w('main.rb: stack level too deep (SystemStackError)\n', true); exit = 1; }
        else { w(`ruby simulator: internal error: ${e && e.message || e}\n(please report this example)\n`, true); exit = 70; }
      }
      return { out, err, exit };
    }
    return { run };
  }

  function run(code, opts) { const t0 = Date.now(); const vm = makeVM(opts); const r = vm.run(code); r.ms = Date.now() - t0; return r; }
  root.RubyVM = { run };
})(typeof window !== 'undefined' ? window : globalThis);

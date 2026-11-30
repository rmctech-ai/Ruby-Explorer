/* Ruby Explorer — Ruby lexer + parser (a teaching subset of Ruby 3.3), producing an AST for js/ruby.js.
   Checked against real Ruby 3.3 by tools/verify.js and tools/difftest.js. */
(function (root) {
  'use strict';
  class RSyntaxError extends Error { constructor(msg, line) { super(msg); this.line = line; } }

  /* ============================== LEXER ============================== */
  const KW = new Set(['def', 'end', 'if', 'elsif', 'else', 'unless', 'while', 'until', 'for', 'in', 'do', 'return', 'class', 'module', 'self', 'nil', 'true', 'false', 'and', 'or', 'not', 'then', 'yield', 'begin', 'rescue', 'ensure', 'case', 'when', 'break', 'next', 'redo', 'retry', 'super', 'lambda', 'proc', 'defined?', 'alias', 'undef', '__method__', 'loop']);
  const NOTKW = new Set(['lambda', 'proc', 'loop']); // lexed as identifiers
  const VALUE_END = new Set(['int', 'float', 'str', 'xstr', 'sym', 'dsym', 'regex', 'ident', 'const', 'ivar', 'gvar', 'cvar', 'words', 'symbols']);
  const OPS = ['**=', '<=>', '===', '...', '<<=', '>>=', '&&=', '||=', '&.', '**', '==', '!=', '>=', '<=', '&&', '||', '<<', '>>', '=~', '!~', '..', '::', '->', '=>', '+=', '-=', '*=', '/=', '%=', '|=', '&=', '^=',
    '+', '-', '*', '/', '%', '=', '<', '>', '!', '&', '|', '^', '~', '?', ':', ',', '.', ';', '(', ')', '[', ']', '{', '}'];
  const isIdStart = c => /[A-Za-z_\u00c0-\uffff]/.test(c);
  const isId = c => /[A-Za-z0-9_\u00c0-\uffff]/.test(c);
  const CLOSE = { '(': ')', '[': ']', '{': '}', '<': '>' };

  function lex(src) {
    const toks = []; let i = 0, line = 1; const n = src.length; let parenDepth = 0;
    const heredocs = []; // pending heredocs: { tok, id, squiggly, dash, raw }
    const push = (t, v, extra) => { const prev = src[i0 - 1]; const tok = Object.assign({ t, v, line: tline, sp: i0 > 0 && (prev === ' ' || prev === '\t' || prev === '\n' || prev === '\\'), pos: i0 }, extra || {}); toks.push(tok); return tok; };
    let i0 = 0, tline = 1;
    const last = () => toks[toks.length - 1];
    const valueEnded = () => { const l = last(); if (!l) return false; if (VALUE_END.has(l.t)) return true; if (l.t === 'op' && (l.v === ')' || l.v === ']' || l.v === '}')) return true; if (l.t === 'kw' && (l.v === 'end' || l.v === 'self' || l.v === 'nil' || l.v === 'true' || l.v === 'false')) return true; return false; };
    // reads a string body until the terminator; returns parts [str | {code}] (interp=true) or a plain string
    function readStr(term, interp, open) {
      const parts = []; let buf = ''; let depth = 0;
      while (true) {
        if (i >= n) throw new RSyntaxError('unterminated string meets end of file', line);
        const c = src[i];
        if (open && c === open) { depth++; buf += c; i++; continue; }
        if (c === term) { if (open && depth > 0) { depth--; buf += c; i++; continue; } i++; break; }
        if (c === '\n') line++;
        if (c === '\\') {
          const d = src[i + 1]; i += 2;
          if (!interp) { if (d === term || d === '\\' || (open && d === open)) buf += d; else buf += '\\' + d; continue; }
          buf += escapeChar(d);
          continue;
        }
        if (interp && c === '#' && src[i + 1] === '{') {
          i += 2; let d = 1; const st = i;
          while (i < n && d > 0) { const ch = src[i]; if (ch === '{') d++; else if (ch === '}') d--; else if (ch === '"' || ch === "'") { const q = ch; i++; while (i < n && src[i] !== q) { if (src[i] === '\\') i++; i++; } } if (d > 0) i++; }
          if (buf) parts.push(buf); buf = '';
          parts.push({ code: src.slice(st, i), line }); i++;
          continue;
        }
        buf += c; i++;
      }
      if (buf || !parts.length) parts.push(buf);
      return parts;
    }
    function escapeChar(d) {
      switch (d) {
        case 'n': return '\n'; case 't': return '\t'; case 's': return ' '; case 'r': return '\r'; case '0': return '\0'; case 'e': return '\x1b'; case 'a': return '\x07'; case 'b': return '\b'; case 'f': return '\f'; case 'v': return '\v';
        case 'u': { if (src[i] === '{') { const e = src.indexOf('}', i); const cp = src.slice(i + 1, e).trim().split(/\s+/).map(h => String.fromCodePoint(parseInt(h, 16))).join(''); i = e + 1; return cp; } const h = src.slice(i, i + 4); i += 4; return String.fromCharCode(parseInt(h, 16)); }
        case 'x': { const m = /^[0-9a-fA-F]{1,2}/.exec(src.slice(i)); i += m[0].length; return String.fromCharCode(parseInt(m[0], 16)); }
        case '\n': line++; return '';
        default: return d;
      }
    }
    while (i < n) {
      i0 = i; tline = line;
      const c = src[i];
      if (c === '\n') {
        i++; line++;
        if (heredocs.length) { for (const h of heredocs) readHeredoc(h); heredocs.length = 0; }
        const l = last(); if (l && l.t !== 'nl') push('nl', '\n'); continue;
      }
      if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
      if (c === '\\' && src[i + 1] === '\n') { i += 2; line++; continue; }
      if (c === '#') { while (i < n && src[i] !== '\n') i++; continue; }
      if (c === '=' && src.startsWith('=begin', i) && (i === 0 || src[i - 1] === '\n')) { const e = src.indexOf('\n=end', i); i = e < 0 ? n : e + 5; while (i < n && src[i] !== '\n') i++; continue; }
      if (src.startsWith('__END__', i) && (i === 0 || src[i - 1] === '\n')) break;
      // numbers
      if (/[0-9]/.test(c)) {
        let m;
        if ((m = /^0[xX][0-9a-fA-F_]+/.exec(src.slice(i)))) { i += m[0].length; push('int', parseInt(m[0].replace(/_/g, ''), 16)); continue; }
        if ((m = /^0[bB][01_]+/.exec(src.slice(i)))) { i += m[0].length; push('int', parseInt(m[0].slice(2).replace(/_/g, ''), 2)); continue; }
        m = /^\d[\d_]*(\.\d[\d_]*)?([eE][+-]?\d+)?/.exec(src.slice(i));
        let s = m[0]; i += s.length; const isF = /[.eE]/.test(s); s = s.replace(/_/g, '');
        if (isF) push('float', parseFloat(s)); else { const v = Number(s); push('int', Number.isSafeInteger(v) ? v : BigInt(s)); }
        continue;
      }
      // identifiers / keywords / labels
      if (isIdStart(c)) {
        let j = i; while (j < n && isId(src[j])) j++;
        if ((src[j] === '?' || src[j] === '!') && src[j + 1] !== '=' ) j++;
        else if ((src[j] === '?' || src[j] === '!') && src[j + 1] === '=' && src[j + 2] === '=') j++;
        let w = src.slice(i, j);
        // label  name:  (not ::)
        if (src[j] === ':' && src[j + 1] !== ':' && !(last() && last().t === 'op' && (last().v === '?' )) && !/[?!]$/.test(w.slice(0, -1)) ) {
          const prevT = last();
          const ternary = toks.some((t, k) => k >= toks.length - 8 && t.t === 'op' && t.v === '?' && t.sp);
          if (!ternary || src[j + 1] === ' ' && prevT && (prevT.v === '(' || prevT.v === ',' || prevT.v === '{' || prevT.v === '|')) {
            if (!(ternary && !(prevT && (prevT.v === '(' || prevT.v === ',' || prevT.v === '{')))) { i = j + 1; push('label', w); continue; }
          }
        }
        if (w === 'defined' && src[j] === '?') { j++; w = 'defined?'; }
        i = j;
        const l = last();
        const afterDot = l && l.t === 'op' && (l.v === '.' || l.v === '&.' || (l.v === '::' && /^[a-z_]/.test(w)));
        if (!afterDot && KW.has(w) && !NOTKW.has(w)) { push('kw', w); continue; }
        if (/^[A-Z]/.test(w)) push('const', w); else push('ident', w);
        continue;
      }
      if (c === '@') {
        let j = i + 1; const cv = src[j] === '@'; if (cv) j++;
        while (j < n && isId(src[j])) j++;
        const w = src.slice(i, j); i = j; push(cv ? 'cvar' : 'ivar', w); continue;
      }
      if (c === '$') { let j = i + 1; while (j < n && isId(src[j])) j++; if (j === i + 1) j++; const w = src.slice(i, j); i = j; push('gvar', w); continue; }
      // strings
      if (c === '"' || c === '`') { i++; const parts = readStr(c, true); push('str', parts); continue; }
      if (c === "'") { i++; const parts = readStr("'", false); push('str', parts); continue; }
      // heredoc
      if (c === '<' && src[i + 1] === '<' && /[~\-]?(["']?)[A-Z_]/.test(src.slice(i + 2, i + 5)) && !valueEndedStrict()) {
        const m = /^<<([~-]?)(["']?)([A-Za-z_][A-Za-z_0-9]*)\2/.exec(src.slice(i));
        if (m) { i += m[0].length; const tok = push('str', ['']); heredocs.push({ tok, id: m[3], squiggly: m[1] === '~', dash: m[1] === '-', raw: m[2] === "'" }); continue; }
      }
      // percent literals
      if (c === '%' && /[wWiIqQ]/.test(src[i + 1] || '') && /[\[({<|!\/]/.test(src[i + 2] || '') && !valueEndedStrict()) {
        const kind = src[i + 1], open = src[i + 2], term = CLOSE[open] || open; i += 3;
        const parts = readStr(term, kind === 'Q' || kind === 'W' || kind === 'I', CLOSE[open] ? open : null);
        if (kind === 'q' || kind === 'Q') { push('str', parts); continue; }
        const text = parts.filter(p => typeof p === 'string').join('');
        const words = text.trim() ? text.trim().split(/\s+/) : [];
        push(kind === 'i' || kind === 'I' ? 'symbols' : 'words', words); continue;
      }
      if (c === '%' && src[i + 1] === '(' && !valueEndedStrict()) { i += 2; push('str', readStr(')', true, '(')); continue; }
      // symbols
      if (c === ':' && src[i + 1] !== ':') {
        const d = src[i + 1];
        if (d === '"') { i += 2; push('dsym', readStr('"', true)); continue; }
        if (d && isIdStart(d)) { let j = i + 1; while (j < n && isId(src[j])) j++; if (src[j] === '?' || src[j] === '!' || (src[j] === '=' && src[j + 1] !== '=' && src[j + 1] !== '>' && src[j + 1] !== '~')) j++; const w = src.slice(i + 1, j); i = j; push('sym', w); continue; }
        if (d === '@') { let j = i + 2; while (j < n && isId(src[j])) j++; const w = src.slice(i + 1, j); i = j; push('sym', w); continue; }
        const opSym = ['[]=', '[]', '<=>', '===', '==', '=~', '!=', '<<', '>>', '<=', '>=', '**', '+@', '-@', '+', '-', '*', '/', '%', '<', '>', '!', '&', '|', '^', '~'].find(o => src.startsWith(o, i + 1));
        if (opSym && !(last() && last().t === 'op' && last().v === '?') ) { const prevChar = src[i - 1]; if (!valueEnded() || prevChar === ' ' || prevChar === '(' || prevChar === ',') { i += 1 + opSym.length; push('sym', opSym); continue; } }
      }
      // regex
      if (c === '/' && regexAllowed()) {
        i++; const parts = []; let buf = '';
        while (i < n && src[i] !== '/') {
          if (src[i] === '\\') { buf += src[i] + src[i + 1]; i += 2; continue; }
          if (src[i] === '#' && src[i + 1] === '{') { i += 2; let d = 1; const st = i; while (i < n && d > 0) { if (src[i] === '{') d++; else if (src[i] === '}') d--; if (d > 0) i++; } if (buf) parts.push(buf); buf = ''; parts.push({ code: src.slice(st, i), line }); i++; continue; }
          if (src[i] === '\n') line++;
          buf += src[i]; i++;
        }
        i++; let flags = ''; while (i < n && /[imxounse]/.test(src[i])) flags += src[i++];
        if (buf || !parts.length) parts.push(buf);
        push('regex', parts, { flags }); continue;
      }
      // ?x character literal
      if (c === '?' && src[i + 1] && /[A-Za-z0-9_]/.test(src[i + 1]) && !isId(src[i + 2] || ' ') && !valueEnded()) { push('str', [src[i + 1]]); i += 2; continue; }
      // operators
      const op = OPS.find(o => src.startsWith(o, i));
      if (!op) throw new RSyntaxError(`invalid character '${c}'`, line);
      i += op.length;
      if (op === '(' || op === '[' || op === '{') parenDepth++; if (op === ')' || op === ']' || op === '}') parenDepth--;
      // unary minus/plus directly before a number literal: fold into the number when not a binary op
      push('op', op);
    }
    if (heredocs.length) for (const h of heredocs) readHeredoc(h);
    i0 = i; push('nl', '\n'); push('eof', null);
    return toks;

    function valueEndedStrict() { const l = last(); if (!l) return false; if (l.t === 'ident' && src[i - 1] === ' ' && src[i + 1] !== ' ' && src[i + 1] !== '=') return false; return valueEnded(); }
    function regexAllowed() { const l = last(); if (!l) return true; if (l.t === 'ident' && src[i - 1] === ' ' && src[i + 1] !== ' ' && src[i + 1] !== '=') return true; if (l.t === 'kw' && !['end', 'self', 'nil', 'true', 'false'].includes(l.v)) return true; return !valueEnded(); }
    function readHeredoc(h) {
      const lines = [];
      while (i < n) {
        let e = src.indexOf('\n', i); if (e < 0) e = n;
        const ln = src.slice(i, e); i = e + 1; line++;
        if ((h.squiggly || h.dash ? ln.trim() : ln) === h.id) break;
        lines.push(ln);
      }
      let body = lines;
      if (h.squiggly) { const ind = Math.min(...body.filter(l => l.trim()).map(l => l.match(/^[ \t]*/)[0].length)); body = body.map(l => l.slice(Math.min(ind, l.match(/^[ \t]*/)[0].length))); }
      const text = body.map(l => l + '\n').join('');
      if (h.raw) { h.tok.v = [text]; return; }
      // re-lex the body as a double-quoted string
      const saveI = i, saveLine = line; const s2 = text + '\u0000';
      const sub = lex.__strParts(s2);
      h.tok.v = sub; i = saveI; line = saveLine;
    }
  }
  // parse a raw text as the inside of a double-quoted string (escapes + interpolation)
  lex.__strParts = function (text) {
    const toks = lex('"' + text.slice(0, -1).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\\\\(?=[nte#"\\s0ru])/g, '\\') + '"');
    return toks[0].v;
  };

  /* ============================== PARSER ============================== */
  function parse(src, known) {
    const toks = lex(src); let p = 0;
    const scopes = [new Set(known || [])];
    const peek = (k = 0) => toks[p + k];
    const next = () => toks[p++];
    const at = (t, v) => { const k = toks[p]; return k.t === t && (v === undefined || k.v === v); };
    const atOp = v => at('op', v), atKw = v => at('kw', v);
    const accept = (t, v) => { if (at(t, v)) return next(); return null; };
    const fail = (msg) => { const k = peek(); throw new RSyntaxError(msg || `syntax error, unexpected ${k.t === 'nl' ? 'end-of-line' : k.t === 'eof' ? 'end-of-input' : `'${k.v}'`}`, k.line); };
    const expect = (t, v) => { if (at(t, v)) return next(); fail(`syntax error, unexpected ${peek().t === 'eof' ? 'end-of-input' : peek().t === 'nl' ? 'end-of-line' : `'${peek().v}'`}, expecting '${v}'`); };
    const skipNl = () => { while (at('nl') || atOp(';')) next(); };
    const skipNlOnly = () => { while (at('nl')) next(); };
    const declare = name => scopes[scopes.length - 1].add(name);
    const isLocal = name => { for (let k = scopes.length - 1; k >= 0; k--) { if (scopes[k].has(name)) return true; if (scopes[k].hard) break; } return false; };
    const pushScope = hard => { const s = new Set(); s.hard = hard; scopes.push(s); };
    const popScope = () => scopes.pop();
    const N = (type, props, tok) => Object.assign({ type, line: (tok || peek()).line }, props);

    function program() { const body = stmts(['eof']); return N('block', { body }); }
    function stmts(enders) {
      const body = []; skipNl();
      while (!enders.some(e => e === 'eof' ? at('eof') : at('kw', e) || atOp(e))) {
        if (at('eof')) fail('syntax error, unexpected end-of-input');
        body.push(stmt());
        if (!at('nl') && !atOp(';') && !enders.some(e => e === 'eof' ? at('eof') : at('kw', e) || atOp(e))) fail();
        skipNl();
      }
      return body;
    }
    function stmt() {
      let s = exprStmt();
      while (true) {
        const t = peek();
        if (t.t === 'kw' && (t.v === 'if' || t.v === 'unless')) { next(); const c = exprStmt(); s = N('if', { cond: t.v === 'unless' ? N('not', { e: c }) : c, then: N('block', { body: [s] }), else: null }, t); continue; }
        if (t.t === 'kw' && (t.v === 'while' || t.v === 'until')) { next(); const c = exprStmt(); s = N('while', { cond: t.v === 'until' ? N('not', { e: c }) : c, body: N('block', { body: [s] }), doWhile: s.type === 'begin' }, t); continue; }
        if (t.t === 'kw' && t.v === 'rescue') { next(); const r = exprStmt(); s = N('begin', { body: N('block', { body: [s] }), rescues: [{ classes: [], varName: null, body: N('block', { body: [r] }) }], elseB: null, ensureB: null }, t); continue; }
        break;
      }
      return s;
    }
    function exprStmt() { // not / and / or
      let l = notExpr();
      while (atKw('and') || atKw('or')) { const op = next().v; skipNlOnly(); const r = notExpr(); l = N(op === 'and' ? 'and' : 'or', { l, r }); }
      return l;
    }
    function notExpr() { if (atKw('not')) { const t = next(); return N('not', { e: notExpr() }, t); } return expr(); }

    // multiple assignment detection:  a, b = ...   or  a, *b = ...   or *a, b = ...
    function isMlhs() {
      let k = p, count = 0;
      while (true) {
        let t = toks[k];
        if (t.t === 'op' && t.v === '*') { k++; t = toks[k]; }
        if (t.t === 'op' && t.v === '(') return false;
        if (!(t.t === 'ident' || t.t === 'ivar' || t.t === 'gvar')) return false;
        k++; count++;
        // allow attribute or index targets? keep simple
        t = toks[k];
        if (t.t === 'op' && t.v === ',') { k++; continue; }
        return t.t === 'op' && t.v === '=' && count > 1;
      }
    }
    function expr() {
      if (isMlhs()) {
        const targets = [];
        do { const splat = !!accept('op', '*'); const t = next(); const tg = t.t === 'ident' ? N('lvar', { name: t.v }, t) : t.t === 'ivar' ? N('ivar', { name: t.v }, t) : N('gvar', { name: t.v }, t); if (t.t === 'ident') declare(t.v); targets.push(splat ? N('splat', { e: tg }) : tg); } while (accept('op', ','));
        expect('op', '='); skipNlOnly();
        const vals = [argExpr()]; while (accept('op', ',')) { skipNlOnly(); vals.push(argExpr()); }
        return N('masgn', { targets, value: vals.length === 1 ? vals[0] : N('array', { items: vals }) });
      }
      return assignment();
    }
    const ASSIGN_OPS = new Set(['=', '+=', '-=', '*=', '/=', '%=', '**=', '||=', '&&=', '<<=', '>>=', '|=', '&=', '^=']);
    function assignment() {
      const startTok = peek();
      // local var declared before its value is parsed (for  x = x + 1  it must already be local)
      if (startTok.t === 'ident' && peek(1).t === 'op' && ASSIGN_OPS.has(peek(1).v) && !isLocal(startTok.v) && peek(1).v === '=') { /* declare after rhs (Ruby declares on parse of lhs) */ declare(startTok.v); }
      const lhs = ternary();
      const t = peek();
      if (t.t === 'op' && ASSIGN_OPS.has(t.v) && assignable(lhs)) {
        next(); skipNlOnly();
        if (lhs.type === 'lvar' || (lhs.type === 'call' && !lhs.recv && !lhs.args.length && !lhs.block)) { const name = lhs.name; declare(name); }
        let rhs = rhsExpr();
        const target = lhs.type === 'call' && !lhs.recv && !lhs.args.length ? N('lvar', { name: lhs.name }, startTok) : lhs;
        if (t.v === '=') return N('asgn', { target, value: rhs }, t);
        return N('opasgn', { target, op: t.v.slice(0, -1), value: rhs }, t);
      }
      return lhs;
    }
    function rhsExpr() {
      if (atKw('if') || atKw('unless') || atKw('case') || atKw('begin') || atKw('while')) return primary();
      const first = argExprAllowCommand();
      if (atOp(',') && !inArgs) { const items = [first]; while (accept('op', ',')) { skipNlOnly(); items.push(argExpr()); } return N('array', { items }); }
      if (atKw('rescue')) { const t = next(); const r = argExprAllowCommand(); return N('begin', { body: N('block', { body: [first] }), rescues: [{ classes: [], varName: null, body: N('block', { body: [r] }) }], elseB: null, ensureB: null }, t); }
      return first;
    }
    let inArgs = 0, noDo = 0;
    function argExpr() { inArgs++; try { return assignmentNoCmd(); } finally { inArgs--; } }
    function argExprAllowCommand() { return assignment(); }
    function assignmentNoCmd() { return assignment(); }
    function assignable(e) { return ['lvar', 'ivar', 'gvar', 'cvar', 'const', 'index'].includes(e.type) || (e.type === 'call' && (!e.args.length || false) && !e.block && (e.recv ? !e.paren : true)); }

    function ternary() {
      const c = range();
      if (atOp('?')) {
        const t = next(); skipNlOnly(); const a = ternaryBranch(); skipNlOnly();
        if (at('label')) { // "x ? a : b" lexed  a: as label? handled in lexer mostly
          fail();
        }
        expect('op', ':'); skipNlOnly(); const b = ternaryBranch();
        return N('if', { cond: c, then: a, else: b, expr: true }, t);
      }
      return c;
    }
    function ternaryBranch() { const e = ternary(); if (at('op') && ASSIGN_OPS.has(peek().v) && assignable(e)) { const t = next(); const v = ternaryBranch(); return t.v === '=' ? N('asgn', { target: e, value: v }) : N('opasgn', { target: e, op: t.v.slice(0, -1), value: v }); } return e; }
    function range() {
      let l = oror();
      if (atOp('..') || atOp('...')) { const t = next(); const endless = at('nl') || atOp(')') || atOp(']') || at('eof') || atKw('then'); const r = endless ? N('nil', {}) : oror(); l = N('range', { b: l, e: r, excl: t.v === '...' }, t); }
      return l;
    }
    function oror() { let l = andand(); while (atOp('||')) { next(); skipNlOnly(); l = N('or', { l, r: andand() }); } return l; }
    function andand() { let l = notOp(); while (atOp('&&')) { next(); skipNlOnly(); l = N('and', { l, r: notOp() }); } return l; }
    function notOp() { if (atOp('!')) { const t = next(); return N('not', { e: notOp() }, t); } return defined(); }
    function defined() { if (atKw('defined?')) { const t = next(); const paren = accept('op', '('); const e = equality(); if (paren) expect('op', ')'); return N('defined', { e }, t); } return equality(); }
    function equality() {
      let l = comparison();
      while (['==', '!=', '=~', '!~', '===', '<=>'].some(o => atOp(o))) {
        const t = next(); skipNlOnly(); const r = comparison();
        if (t.v === '!=') l = N('not', { e: N('call', { recv: l, name: '==', args: [r] }, t), neq: true }, t);
        else if (t.v === '!~') l = N('not', { e: N('call', { recv: l, name: '=~', args: [r] }, t) }, t);
        else l = N('call', { recv: l, name: t.v, args: [r] }, t);
      }
      return l;
    }
    function binLevel(nextFn, ops) { return function () { let l = nextFn(); while (ops.some(o => atOp(o))) { const t = next(); skipNlOnly(); const r = nextFn(); l = N('call', { recv: l, name: t.v, args: [r] }, t); } return l; }; }
    const comparison = binLevel(() => bitor(), ['<', '<=', '>', '>=']);
    function bitor() { let l = bitand(); while ((atOp('|') || atOp('^')) && !inBlockParams) { const t = next(); skipNlOnly(); l = N('call', { recv: l, name: t.v, args: [bitand()] }, t); } return l; }
    const bitand = binLevel(() => shift(), ['&']);
    const shift = binLevel(() => additive(), ['<<', '>>']);
    function additive() {
      let l = multiplicative();
      while ((atOp('+') || atOp('-'))) { const t = peek(); if (t.sp && !peek(1).sp && cmdContext(l)) break; next(); skipNlOnly(); l = N('call', { recv: l, name: t.v, args: [multiplicative()] }, t); }
      return l;
    }
    function cmdContext(l) { return l.type === 'call' && !l.recv && !l.args.length && !l.paren && !isLocal(l.name) && l.maybeCmd; }
    const multiplicative = binLevel(() => unaryMinus(), ['*', '/', '%']);
    function unaryMinus() {
      if (atOp('-')) { const t = next(); if (at('int') || at('float')) { const k = peek(); if (!k.sp) { next(); const lit = k.t === 'int' ? N('int', { v: typeof k.v === 'bigint' ? -k.v : -k.v }, k) : N('float', { v: -k.v }, k); return powTail(postfix(lit)); } } return N('call', { recv: unaryMinus(), name: '-@', args: [] }, t); }
      if (atOp('+')) { next(); return unaryMinus(); }
      return pow();
    }
    function powTail(base) { if (atOp('**')) { const t = next(); skipNlOnly(); return N('call', { recv: base, name: '**', args: [unaryMinus()] }, t); } return base; }
    function pow() { const b = unary(); if (atOp('**')) { const t = next(); skipNlOnly(); const e = unaryMinus(); if (b.type === 'int' && b.v < 0) return N('call', { recv: N('call', { recv: N('int', { v: -b.v }), name: '**', args: [e] }), name: '-@', args: [] }, t); return N('call', { recv: b, name: '**', args: [e] }, t); } return b; }
    function unary() {
      if (atOp('!')) { const t = next(); return N('not', { e: unary() }, t); }
      if (atOp('~')) { const t = next(); return N('call', { recv: unary(), name: '~', args: [] }, t); }
      if (atOp('&')) { const t = next(); return N('blockpass', { e: unary() }, t); }
      if (atOp('*') ) { const t = next(); return N('splat', { e: unary() }, t); }
      if (atOp('**')) { const t = next(); return N('dsplat', { e: unary() }, t); }
      return postfix(primary());
    }

    function postfix(e) {
      while (true) {
        const t = peek();
        if (t.t === 'op' && (t.v === '.' || t.v === '&.')) {
          next(); skipNlOnly();
          const nt = next(); let name;
          if (nt.t === 'ident' || nt.t === 'const' || nt.t === 'kw') name = nt.v;
          else if (nt.t === 'label') { name = nt.v; p--; toks[p] = { t: 'op', v: ':', line: nt.line, sp: false }; } // obj.meth: (rare)
          else if (nt.t === 'op' && nt.v === '(') { p--; name = 'call'; }
          else if (nt.t === 'op' && ['+', '-', '*', '/', '<', '>', '==', '[]', '<=>', '!'].includes(nt.v)) name = nt.v;
          else fail();
          // setter:  obj.attr = value  (handled by assignment via call node)
          const call = N('call', { recv: e, name, args: [], safe: t.v === '&.' }, nt);
          callArgs(call, nt);
          e = call; continue;
        }
        if (t.t === 'op' && t.v === '::') {
          next(); const nt = next();
          if (nt.t === 'const' && !(atOp('(') && !peek().sp)) { e = N('colon2', { scope: e, name: nt.v }, nt); continue; }
          const call = N('call', { recv: e, name: nt.v, args: [] }, nt); callArgs(call, nt); e = call; continue;
        }
        if (t.t === 'op' && t.v === '[' && !t.sp) {
          next(); skipNl(); const args = []; inArgs++;
          while (!atOp(']')) { args.push(argItem()); skipNl(); if (!accept('op', ',')) break; skipNl(); }
          inArgs--; expect('op', ']');
          e = N('index', { recv: e, args }, t); continue;
        }
        if (t.t === 'op' && t.v === '(' && !t.sp && e.type === 'lambda_kw') { break; }
        break;
      }
      return e;
    }
    // parses (args) / command args / block after a method name
    function callArgs(call, nameTok) {
      if (atOp('(') && !peek().sp) {
        next(); call.paren = true; skipNl(); inArgs++;
        const sv = noDo; noDo = 0;
        while (!atOp(')')) { call.args.push(argItem()); skipNl(); if (!accept('op', ',')) break; skipNl(); }
        noDo = sv; inArgs--; expect('op', ')');
      } else if (canStartCommandArg()) {
        commandArgs(call);
      } else call.maybeCmd = true;
      blockAfter(call);
    }
    function blockAfter(call) {
      if (atOp('{')) { call.block = braceBlock(); return; }
      if (atKw('do') && !noDo) { call.block = doBlock(); }
    }
    function commandArgs(call) {
      inArgs++; const sv = noDo; noDo = 1;
      try {
        do { skipNlOnly(); call.args.push(argItem()); } while (accept('op', ','));
      } finally { noDo = sv; inArgs--; }
      call.command = true;
    }
    function canStartCommandArg() {
      const t = peek(); if (!t.sp) return false;
      if (['int', 'float', 'str', 'sym', 'dsym', 'regex', 'ivar', 'gvar', 'cvar', 'const', 'words', 'symbols', 'label'].includes(t.t)) return true;
      if (t.t === 'ident') return true;
      if (t.t === 'kw') return ['nil', 'true', 'false', 'self', 'not', 'defined?', 'super', 'yield', '__method__'].includes(t.v) || t.v === 'lambda' || t.v === 'proc';
      if (t.t === 'op') {
        const nx = toks[p + 1];
        if (t.v === '[' ) return true;
        if (t.v === '(' ) return true;
        if (t.v === '->') return true;
        if (t.v === '::') return true;
        if ((t.v === '-' || t.v === '*' || t.v === '&' || t.v === '!' || t.v === '**' || t.v === ':') && nx && !nx.sp) return true;
      }
      return false;
    }
    function argItem() {
      if (at('label')) { const t = next(); skipNlOnly(); if (atOp(',') || atOp(')')) return N('pair', { k: N('sym', { v: t.v }), v: N('lvar_or_call', { name: t.v }) }); return N('pair', { k: N('sym', { v: t.v }), v: argExpr(), kw: true }, t); }
      if (at('str') && peek(1).t === 'op' && peek(1).v === ':' && !peek(1).sp && toks[p + 2] && toks[p + 2].sp) { const t = next(); next(); return N('pair', { k: N('dsym', { parts: t.v }), v: argExpr(), kw: true }, t); }
      const e = argExpr();
      if (atOp('=>')) { next(); skipNlOnly(); return N('pair', { k: e, v: argExpr() }); }
      return e;
    }

    let inBlockParams = 0;
    function blockParams() {
      const params = { req: [], opt: [], rest: null, kw: [], kwrest: null, block: null, post: [] };
      if (!accept('op', '|')) return params;
      inBlockParams++;
      if (accept('op', '||')) { inBlockParams--; return params; }
      while (!atOp('|')) {
        if (atOp('(')) { next(); const sub = []; while (!atOp(')')) { const s = next(); sub.push(s.v); declare(s.v); accept('op', ','); } next(); params.req.push({ destructure: sub }); }
        else if (accept('op', '*')) { const nm = at('ident') ? next().v : '*'; declare(nm); params.rest = nm; }
        else if (accept('op', '&')) { const nm = next().v; declare(nm); params.block = nm; }
        else if (at('label')) { const t = next(); declare(t.v); if (atOp(',') || atOp('|')) params.kw.push({ name: t.v, req: true }); else params.kw.push({ name: t.v, def: ternary() }); }
        else { const t = expect('ident'); declare(t.v); if (accept('op', '=')) params.opt.push({ name: t.v, def: ternary() }); else if (params.rest) params.post.push(t.v); else params.req.push(t.v); }
        if (!accept('op', ',')) break;
      }
      expect('op', '|'); inBlockParams--;
      return params;
    }
    function braceBlock() { const t = next(); pushScope(false); skipNlOnly(); const params = blockParams(); const body = stmts(['}']); expect('op', '}'); popScope(); return N('blockfn', { params, body: N('block', { body }), numbered: usesIt(body) }, t); }
    function doBlock() { const t = next(); pushScope(false); skipNlOnly(); const params = blockParams(); const b = bodyWithRescue(['end']); expect('kw', 'end'); popScope(); return N('blockfn', { params, body: b }, t); }
    function usesIt() { return false; }

    // begin/def bodies can carry rescue/else/ensure
    function bodyWithRescue(enders) {
      const body = stmts(['rescue', 'else', 'ensure', ...enders]);
      const rescues = []; let elseB = null, ensureB = null;
      while (atKw('rescue')) {
        const t = next(); const classes = []; let varName = null;
        while (!at('nl') && !atKw('then') && !atOp('=>') && !atOp(';')) { classes.push(range()); if (!accept('op', ',')) break; }
        if (accept('op', '=>')) { varName = next().v; declare(varName); }
        accept('kw', 'then');
        const rb = stmts(['rescue', 'else', 'ensure', ...enders]);
        rescues.push({ classes, varName, body: N('block', { body: rb }, t) });
      }
      if (atKw('else')) { next(); elseB = N('block', { body: stmts(['ensure', ...enders]) }); }
      if (atKw('ensure')) { next(); ensureB = N('block', { body: stmts(enders) }); }
      const blk = N('block', { body });
      if (!rescues.length && !elseB && !ensureB) return blk;
      return N('begin', { body: blk, rescues, elseB, ensureB });
    }

    function params(endTok) {
      const ps = { req: [], opt: [], rest: null, kw: [], kwrest: null, block: null, post: [] };
      while (!(endTok === ')' ? atOp(')') : (at('nl') || atOp(';')))) {
        if (accept('op', '*')) { const nm = at('ident') ? next().v : '*'; declare(nm); ps.rest = nm; }
        else if (accept('op', '**')) { const nm = at('ident') ? next().v : '**'; declare(nm); ps.kwrest = nm; }
        else if (accept('op', '&')) { const nm = next().v; declare(nm); ps.block = nm; }
        else if (at('label')) { const t = next(); declare(t.v); if (atOp(',') || atOp(')') || at('nl')) ps.kw.push({ name: t.v, req: true }); else ps.kw.push({ name: t.v, def: ternary() }); }
        else { const t = expect('ident'); declare(t.v); if (accept('op', '=')) ps.opt.push({ name: t.v, def: ternary() }); else if (ps.rest) ps.post.push(t.v); else ps.req.push(t.v); }
        skipNlOnly(); if (!accept('op', ',')) break; skipNlOnly();
      }
      return ps;
    }

    function primary() {
      const t = peek();
      switch (t.t) {
        case 'int': next(); return N('int', { v: t.v }, t);
        case 'float': next(); return N('float', { v: t.v }, t);
        case 'str': {
          next(); let node = strNode(t.v, t);
          while (at('str') && peek().sp !== undefined && !atOp(',')) { const k = next(); node = N('dstr', { parts: [...(node.type === 'dstr' ? node.parts : [node]), ...strNode(k.v, k).parts || [strNode(k.v, k)]] }, t); } // adjacent literal concatenation
          return node;
        }
        case 'words': next(); return N('array', { items: t.v.map(w => N('str', { v: w })) }, t);
        case 'symbols': next(); return N('array', { items: t.v.map(w => N('sym', { v: w })) }, t);
        case 'regex': next(); return N('regex', { parts: t.v.map(x => typeof x === 'string' ? x : subParse(x.code, x.line)), flags: t.flags }, t);
        case 'sym': next(); return N('sym', { v: t.v }, t);
        case 'dsym': next(); return N('dsym', { parts: t.v.map(x => typeof x === 'string' ? x : subParse(x.code, x.line)) }, t);
        case 'ivar': next(); return N('ivar', { name: t.v }, t);
        case 'cvar': next(); return N('cvar', { name: t.v }, t);
        case 'gvar': next(); return N('gvar', { name: t.v }, t);
        case 'label': fail();
        case 'const': {
          next();
          if ((atOp('(') && !peek().sp) || (canStartCommandArg() && peek().t === 'str')) { const call = N('call', { recv: null, name: t.v, args: [] }, t); callArgs(call, t); return call; }
          return N('const', { name: t.v }, t);
        }
        case 'ident': return identifier();
        case 'kw': return keyword();
        case 'op': break;
        default: fail();
      }
      if (t.v === '(') {
        next(); skipNl();
        if (atOp(')')) { next(); return N('nil', {}, t); }
        const body = []; while (!atOp(')')) { body.push(stmt()); skipNl(); }
        expect('op', ')');
        return body.length === 1 ? N('paren', { e: body[0] }, t) : N('block', { body }, t);
      }
      if (t.v === '[') {
        next(); skipNl(); const items = []; inArgs++;
        while (!atOp(']')) { items.push(argItem()); skipNl(); if (!accept('op', ',')) break; skipNl(); }
        inArgs--; expect('op', ']');
        return N('array', { items }, t);
      }
      if (t.v === '{') {
        next(); skipNl(); const pairs = []; inArgs++;
        while (!atOp('}')) {
          if (at('label')) { const k = next(); skipNl(); if (atOp(',') || atOp('}')) pairs.push([N('sym', { v: k.v }), N('lvar_or_call', { name: k.v })]); else pairs.push([N('sym', { v: k.v }), argExpr()]); }
          else if (at('str') && peek(1).t === 'op' && peek(1).v === ':' && !peek(1).sp) { const k = next(); next(); skipNl(); pairs.push([N('dsym', { parts: k.v.map(x => typeof x === 'string' ? x : subParse(x.code, x.line)) }), argExpr()]); }
          else if (atOp('**')) { next(); pairs.push([null, argExpr()]); }
          else { const k = argExpr(); skipNl(); expect('op', '=>'); skipNl(); pairs.push([k, argExpr()]); }
          skipNl(); if (!accept('op', ',')) break; skipNl();
        }
        inArgs--; expect('op', '}');
        return N('hash', { pairs }, t);
      }
      if (t.v === '->') {
        next(); pushScope(false); let ps = { req: [], opt: [], rest: null, kw: [], kwrest: null, block: null, post: [] };
        if (accept('op', '(')) { ps = params(')'); expect('op', ')'); } else if (at('ident')) { ps = params('nl-or-brace'); }
        let body;
        if (accept('op', '{')) { body = N('block', { body: stmts(['}']) }); expect('op', '}'); }
        else { expect('kw', 'do'); body = bodyWithRescue(['end']); expect('kw', 'end'); }
        popScope();
        return N('lambda', { params: ps, body }, t);
      }
      if (t.v === '..' || t.v === '...') { next(); const e = oror(); return N('range', { b: N('nil', {}), e, excl: t.v === '...' }, t); }
      if (t.v === '::') { next(); const c = expect('const'); return N('const', { name: c.v, top: true }, c); }
      fail();
    }
    function strNode(parts, t) {
      if (parts.length === 1 && typeof parts[0] === 'string') return N('str', { v: parts[0] }, t);
      return N('dstr', { parts: parts.map(x => typeof x === 'string' ? x : subParse(x.code, x.line)) }, t);
    }
    function subParse(code, line) {
      const names = new Set(); for (let k = scopes.length - 1; k >= 0; k--) { for (const nm of scopes[k]) names.add(nm); if (scopes[k].hard) break; }
      let sub; try { sub = parse(code, names); } catch (e) { if (e instanceof RSyntaxError) e.line = line; throw e; }
      return sub.body.length === 1 ? sub.body[0] : sub;
    }
    function identifier() {
      const t = next();
      if (isLocal(t.v) && !(atOp('(') && !peek().sp)) {
        return N('lvar', { name: t.v }, t);
      }
      // method call (possibly command call)
      const call = N('call', { recv: null, name: t.v, args: [], fcall: true }, t);
      if (t.v === 'lambda' || t.v === 'proc') { if (atOp('{') || atKw('do')) { const b = atOp('{') ? braceBlock() : doBlock(); return N('lambda', { params: b.params, body: b.body, isProc: t.v === 'proc' }, t); } }
      if (t.v === 'loop' && (atOp('{') || atKw('do'))) { call.block = atOp('{') ? braceBlock() : doBlock(); return call; }
      if (['attr_accessor', 'attr_reader', 'attr_writer', 'puts', 'print', 'p', 'pp', 'require', 'require_relative', 'include', 'extend', 'raise', 'private', 'public', 'protected', 'format', 'printf', 'sleep', 'catch', 'throw', 'module_function', 'private_constant'].includes(t.v) && canStartCommandArg()) { commandArgs(call); blockAfter(call); return call; }
      callArgs(call, t);
      return call;
    }
    function keyword() {
      const t = next();
      switch (t.v) {
        case 'nil': return N('nil', {}, t);
        case 'true': return N('true', {}, t);
        case 'false': return N('false', {}, t);
        case 'self': return N('self', {}, t);
        case '__method__': return N('curmeth', {}, t);
        case 'if': case 'unless': {
          const cond = exprStmtNoDo(); accept('kw', 'then');
          const thenB = N('block', { body: stmts(['elsif', 'else', 'end']) });
          let elseB = null; const node = N('if', { cond: t.v === 'unless' ? N('not', { e: cond }) : cond, then: thenB, else: null }, t); let cur = node;
          while (atKw('elsif')) { const et = next(); const c = exprStmtNoDo(); accept('kw', 'then'); const b = N('block', { body: stmts(['elsif', 'else', 'end']) }); const nn = N('if', { cond: c, then: b, else: null }, et); cur.else = nn; cur = nn; }
          if (accept('kw', 'else')) { elseB = N('block', { body: stmts(['end']) }); cur.else = elseB; }
          expect('kw', 'end'); return node;
        }
        case 'while': case 'until': {
          const cond = exprStmtNoDo(); accept('kw', 'do'); const body = N('block', { body: stmts(['end']) }); expect('kw', 'end');
          return N('while', { cond: t.v === 'until' ? N('not', { e: cond }) : cond, body }, t);
        }
        case 'for': {
          const vars = []; do { const v = expect('ident'); declare(v.v); vars.push(v.v); } while (accept('op', ','));
          expect('kw', 'in'); const iter = exprStmtNoDo(); accept('kw', 'do'); const body = N('block', { body: stmts(['end']) }); expect('kw', 'end');
          return N('for', { vars, iter, body }, t);
        }
        case 'case': {
          const subject = at('nl') ? null : exprStmt(); skipNl(); const whens = []; let elseB = null;
          if (atKw('in')) fail('pattern matching (case/in) is not supported in this playground');
          while (atKw('when')) { const wt = next(); const conds = []; do { skipNlOnly(); conds.push(atOp('*') ? (next(), N('splat', { e: ternary() })) : ternary()); } while (accept('op', ',')); accept('kw', 'then'); const body = N('block', { body: stmts(['when', 'else', 'end']) }); whens.push({ conds, body, line: wt.line }); }
          if (accept('kw', 'else')) elseB = N('block', { body: stmts(['end']) });
          expect('kw', 'end'); return N('case', { subject, whens, elseB }, t);
        }
        case 'begin': { const b = bodyWithRescue(['end']); expect('kw', 'end'); return b.type === 'begin' ? b : N('begin', { body: b, rescues: [], elseB: null, ensureB: null }, t); }
        case 'def': return defNode(t);
        case 'class': return classNode(t);
        case 'module': { const nm = constPath(); pushScope(true); const body = stmts(['end']); popScope(); expect('kw', 'end'); return N('module', { path: nm, body: N('block', { body }) }, t); }
        case 'return': { const v = (at('nl') || atOp(';') || atKw('if') || atKw('unless') || atOp('}') || atKw('end')) ? null : rhsValues(); return N('return', { e: v }, t); }
        case 'break': case 'next': { const v = (at('nl') || atOp(';') || atKw('if') || atKw('unless') || atOp('}') || atKw('end')) ? null : rhsValues(); return N(t.v, { e: v }, t); }
        case 'redo': return N('redo', {}, t);
        case 'retry': return N('retry', {}, t);
        case 'yield': { const call = N('yield', { args: [] }, t); if (atOp('(') && !peek().sp) { next(); skipNl(); while (!atOp(')')) { call.args.push(argItem()); skipNl(); if (!accept('op', ',')) break; skipNl(); } expect('op', ')'); } else if (canStartCommandArg() || (peek().t !== 'nl' && peek().t !== 'kw' && !atOp(')') && !atOp('}') && !atOp(';') && !atOp('.') && !atOp(']') && !atOp('&&') && !atOp('||') && !atOp('==') && peek().sp)) { do { call.args.push(argItem()); } while (accept('op', ',')); } return postfix(call); }
        case 'super': { const call = N('super', { args: [], bare: true }, t); if (atOp('(') && !peek().sp) { call.bare = false; next(); skipNl(); while (!atOp(')')) { call.args.push(argItem()); skipNl(); if (!accept('op', ',')) break; skipNl(); } expect('op', ')'); } else if (canStartCommandArg()) { call.bare = false; do { call.args.push(argItem()); } while (accept('op', ',')); } blockAfter(call); return call; }
        case 'defined?': { const paren = accept('op', '('); const e = exprStmt(); if (paren) expect('op', ')'); return N('defined', { e }, t); }
        case 'alias': { const a = next(), b = next(); return N('alias', { to: a.v, from: b.v }, t); }
        case 'then': case 'do': default: p--; fail();
      }
    }
    function rhsValues() { const first = argExpr(); if (atOp(',')) { const items = [first]; while (accept('op', ',')) items.push(argExpr()); return N('array', { items }); } return first; }
    function exprStmtNoDo() { const sv = noDo; noDo = 1; try { return exprStmt(); } finally { noDo = sv; } }
    function constPath() { let c = N('const', { name: expect('const').v }); while (atOp('::')) { next(); c = N('colon2', { scope: c, name: expect('const').v }); } return c; }
    function classNode(t) {
      if (atOp('<<')) { next(); const target = atKw('self') ? (next(), null) : primary(); pushScope(true); const body = stmts(['end']); popScope(); expect('kw', 'end'); return N('sclass', { target, body: N('block', { body }) }, t); }
      const path = constPath(); let sup = null; if (accept('op', '<')) sup = ternary();
      pushScope(true); const body = stmts(['end']); popScope(); expect('kw', 'end');
      return N('class', { path, sup, body: N('block', { body }) }, t);
    }
    function defNode(t) {
      let singleton = false; let name;
      let nt = next();
      if (nt.t === 'kw' && nt.v === 'self' && atOp('.')) { next(); singleton = true; nt = next(); }
      if (nt.t === 'ident' || nt.t === 'const' || nt.t === 'kw') { name = nt.v; if (atOp('=') && !peek().sp && (peek(1).t === 'op' && peek(1).v === '(' )) { next(); name += '='; } }
      else if (nt.t === 'label') { name = nt.v; } // def name:  (unlikely)
      else if (nt.t === 'op') { name = nt.v; if (name === '[' ) { expect('op', ']'); name = '[]'; if (atOp('=') && !peek().sp) { next(); name = '[]='; } } else if ((name === '+' || name === '-' || name === '!' || name === '~') && atOp('@')) { next(); name += '@'; } else if (name === '=' && atOp('=')) { next(); name = '=='; } }
      else if (nt.t === 'ivar') fail();
      pushScope(true);
      let ps = { req: [], opt: [], rest: null, kw: [], kwrest: null, block: null, post: [] };
      if (atOp('(')) { next(); skipNlOnly(); ps = params(')'); skipNlOnly(); expect('op', ')'); }
      else if (!at('nl') && !atOp(';') && !atOp('=')) ps = params('nl');
      let body;
      if (atOp('=')) { next(); skipNlOnly(); body = N('block', { body: [stmt()] }); } // endless def
      else { body = bodyWithRescue(['end']); expect('kw', 'end'); }
      popScope();
      return N('def', { name, params: ps, body, singleton }, t);
    }

    const ast = program();
    return ast;
  }
  root.RubyCore = { lex, parse: src => parse(src), RSyntaxError };
})(typeof window !== 'undefined' ? window : globalThis);

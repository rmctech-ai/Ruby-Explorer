# Ruby Cheat Sheet

_Auto-generated from the Ruby Explorer lessons. One master memory hook + the key commands per lesson._

## 01 · Meet Ruby

> ★ "In Ruby, everything is an object, and objects answer to methods."

| Command | What it does |
|---|---|
| `puts x` | print + newline |
| `print x` | no newline |
| `p x` | inspect (debug) |
| `# comment` | comment |
| `obj.method` | call a method |
| `x.class` | what type? |
| `ruby main.rb` | run a file |

**Memory hooks:**

- **Your first Ruby program**: "puts = put string + newline."
- **puts, print and p**: "puts for people, p for programmers."
- **Everything is an object**: "value.method: ask the object to do it."
- **Methods chain**: "Chain left to right, like a pipeline."
- **Where Ruby lives in DevOps & security**: "Ruby powers config-as-code and compliance-as-code."

## 02 · Variables, Strings & Numbers

> ★ "Double quotes interpolate; integer division drops the decimals."

| Command | What it does |
|---|---|
| `"#{x}"` | interpolation |
| `s.split(":")` | string → array |
| `7 / 2 → 3` | integer division |
| `7.fdiv(2) → 3.5` | float division |
| `Integer("x")` | strict convert |
| `:sym` | symbol |
| `x \|\|= default` | set if nil |

**Memory hooks:**

- **Variables and interpolation**: "#{} only works in double quotes."
- **String methods**: "split breaks apart, join glues back."
- **Integer vs Float**: "Want decimals? Make one side a Float."
- **Converting between types**: "Strict input? Integer(), not to_i."
- **Symbols and nil**: "Only nil and false are falsy."

## 03 · Conditionals & Loops

> ★ "if for yes, unless for no, case for many."

| Command | What it does |
|---|---|
| `if c ... elsif ... else ... end` | branches |
| `x if cond · x unless cond` | modifiers |
| `c ? a : b` | ternary |
| `case x when 1..5 then ... end` | case/when |
| `n.times { \|i\| }` | repeat |
| `arr.each do \|x\| ... end` | iterate |
| `next · break` | skip · exit |

**Memory hooks:**

- **if, elsif, else, unless**: "Every if needs an end."
- **Modifiers and the ternary**: "action if condition."
- **case / when**: "when 90..100 checks the range for you."
- **Loops with blocks**: "Objects loop for you: times, each, upto."
- **while, until, next, break**: "next skips, break exits."

## 04 · Methods

> ★ "The last line is the answer."

| Command | What it does |
|---|---|
| `def m(a, b = 1) ... end` | define |
| `last expression` | implicit return |
| `def m(env: "dev")` | keyword arg |
| `def m(*ids, **opts)` | collect extras |
| `m(*list)` | spread |
| `name? · name!` | conventions |
| `yield x · block_given?` | blocks |

**Memory hooks:**

- **def and implicit return**: "No return needed: the last value comes back."
- **Default and keyword arguments**: "name: value at the call; name: default in the def."
- **Splat: any number of arguments**: "* collects positionals, ** collects keywords."
- **Naming: ? and !**: "? asks, ! changes."
- **Methods that take a block**: "yield hands control to the block."

## 05 · Arrays

> ★ "[0] is first, [-1] is last, 

| Command | What it does |
|---|---|
| `a[0] · a[-1] · a[1..2]` | index / slice |
| `a << x · a.push(x)` | append |
| `a.pop · a.shift · a.delete(x)` | remove |
| `a.include?(x)` | membership |
| `a.sort.uniq.compact` | clean up |
| `a - b · a & b · a \| b` | set ops |
| `a.join(", ") · s.split(",")` | convert |

**Memory hooks:**

- **Create and index**: "Negative indexes count from the end."
- **Add, remove, change**: "
- **Searching and testing**: "include? for one, all? for every."
- **Sort, unique, combine**: "allowed - actual = what's missing."
- **Join and split**: "split breaks, join glues."

## 06 · Hashes & Symbols

> ★ "h[:key] may be nil; fetch(:key) must exist."

| Command | What it does |
|---|---|
| `{ name: "x", cpu: 1 }` | symbol keys |
| `h[:k] · h.fetch(:k, d)` | read |
| `h[:k] = v · h.delete(:k)` | write |
| `a.merge(b)` | combine |
| `h.each { \|k, v\| }` | iterate |
| `Hash.new(0) · arr.tally` | counting |
| `h.dig(:a, 0, :b) · x&.m` | nested / nil-safe |

**Memory hooks:**

- **Create and read**: ":name and "name" are different keys."
- **Add, update, delete, test**: "defaults.merge(overrides)."
- **Iterate a hash**: "Block gets |key, value|."
- **Default values and counting**: "Counting? Hash.new(0) and += 1."
- **Nested data and dig**: "dig for deep data, &. for maybe-nil."

## 07 · Blocks, Procs & Lambdas

> ★ "A block is code you hand to a method; a lambda is a block you can keep."

| Command | What it does |
|---|---|
| `{ \|x\| ... } · do \|x\| ... end` | blocks |
| `yield(a) · block_given?` | run the block |
| `arr.map(&:name)` | symbol shorthand |
| `f = ->(x) { x * 2 }` | lambda |
| `f.call(3) · f.(3) · f[3]` | call it |
| `arr.map(&f)` | pass as block |
| `proc vs lambda` | relaxed vs strict |

**Memory hooks:**

- **Blocks are closures**: "Blocks see the variables around them."
- **yield with values**: "yield(x) → |x|, block result → back to the method."
- **&:symbol shorthand**: "&:name = { |x| x.name }."
- **Procs and lambdas**: "->(x) { } to make, .call to run, & to pass."
- **proc vs lambda**: "Lambdas are strict, procs are relaxed."

## 08 · Enumerable Power Tools

> ★ "select filters, map transforms, reduce summarizes, group_by buckets."

| Command | What it does |
|---|---|
| `map · select · reject` | transform / filter |
| `find · filter_map` | first / both |
| `reduce(0) { \|a, x\| }` | fold |
| `sum · minmax · count` | summaries |
| `group_by · tally · partition` | buckets |
| `sort_by { -x }.first(3)` | top N |
| `each_with_object({})` | build a result |

**Memory hooks:**

- **map and select**: "select to keep, map to change."
- **reduce and sum**: "reduce(start) { |acc, x| ... }."
- **group_by, tally, partition**: "group_by buckets, tally counts."
- **sort_by, min_by, take**: "sort_by { -score }.first(3) = top 3."
- **Chaining it all: a mini SIEM report**: "Parse → filter → count → rank → report."

## 09 · Classes & Objects

> ★ "Class = blueprint, object = the thing built, @var = its memory."

| Command | What it does |
|---|---|
| `class X ... end` | define |
| `X.new(a) → initialize(a)` | construct |
| `@var` | instance state |
| `attr_reader · attr_accessor` | getters/setters |
| `def to_s` | printable form |
| `def self.m` | class method |
| `obj.dup` | copy, not share |

**Memory hooks:**

- **class, new, initialize**: "new calls initialize; @vars hold the state."
- **attr_reader, attr_accessor**: "Expose as little as possible: reader first."
- **to_s, inspect and self**: "self.x = value for setters, or it's just a local."
- **Class methods and class state**: "self.method lives on the class, not the object."
- **Objects are references**: "Assignment shares, dup copies."

## 10 · Inheritance & Modules

> ★ "Inherit what something IS; include what something CAN DO."

| Command | What it does |
|---|---|
| `class B < A` | inherit |
| `super · super(a)` | call parent |
| `module M ... end; include M` | mixin |
| `include Comparable + def <=>` | comparisons |
| `include Enumerable + def each` | collection methods |
| `A::B` | namespace |
| `X.ancestors` | lookup chain |

**Memory hooks:**

- **Inheritance and super**: "Override, then super to keep the parent's part."
- **Modules as mixins**: "One parent, many modules."
- **Comparable: sortable objects**: " once, all comparisons free."
- **Enumerable: collection classes**: "each in, Enumerable out."
- **Namespaces**: "Module::Name avoids collisions."

## 11 · Errors & Exceptions

> ★ "Rescue what you can fix; let the rest crash loudly."

| Command | What it does |
|---|---|
| `begin ... rescue E => e ... end` | catch |
| `else · ensure` | success-only · always |
| `raise E, "msg"` | raise |
| `class MyError < StandardError` | custom error |
| `retry if attempt < n` | retry |
| `def m ... rescue ... end` | method-level |
| `raise (bare, in rescue)` | re-raise |

**Memory hooks:**

- **begin / rescue / ensure**: "ensure always runs."
- **raise and custom errors**: "class MyError 
- **retry with backoff**: "retry temporary errors, with a limit."
- **Method-level rescue and ensure**: "def ... rescue ... ensure ... end."
- **Exception hierarchy and good habits**: "Rescue StandardError or narrower, never Exception."

## 12 · Struct, JSON & Set

> ★ "Struct for records, JSON for the wire, Set for uniqueness."

| Command | What it does |
|---|---|
| `S = Struct.new(:a, :b)` | data class |
| `keyword_init: true` | S.new(a: 1) |
| `JSON.parse(t, symbolize_names: true)` | parse |
| `h.to_json · JSON.pretty_generate(h)` | generate |
| `rescue JSON::ParserError` | bad input |
| `Set.new(list)` | unique |
| `a - b · a & b · a.subset?(b)` | set math |

**Memory hooks:**

- **Struct: instant data classes**: "Struct = class with fields, no boilerplate."
- **Parsing JSON**: "symbolize_names: true → h[:key]."
- **Generating JSON**: "to_json for machines, pretty_generate for humans."
- **Set: unique items and set math**: "granted - used = what to remove."
- **JSON → Structs → report**: "Parse, model, decide, emit."

## 13 · Regex & Log Parsing

> ★ "match to extract, scan to collect, gsub to rewrite."

| Command | What it does |
|---|---|
| `s.match?(/re/i)` | test |
| `m = s.match(re); m[:name]` | named capture |
| `s[/re (\S+)/, 1]` | one group |
| `s.scan(/(\w+)=(\S+)/).to_h` | all key/values |
| `s.gsub(re, "\\1=***")` | replace/redact |
| `/\A...\z/` | validate whole string |

**Memory hooks:**

- **Matching and testing**: "match? for yes/no, =~ for where."
- **Capturing with groups**: "(?...) → m[:name]."
- **scan: every match**: "scan + groups + to_h = parsed key/values."
- **gsub: redact secrets**: "Redact before you ship logs."
- **Validating input**: "Validate with \A and \z, never ^ and $."

## 14 · Ruby DSLs: Config as Code

> ★ "A DSL is Ruby methods called inside a block with a different self."

| Command | What it does |
|---|---|
| `yield builder` | configure style |
| `obj.instance_eval(&blk)` | self = obj in block |
| `def m(name, &block)` | capture a block |
| `method_missing + allow-list` | flexible keys |
| `TASKS[name] = { deps:, action: }` | task runner |
| `Chef · Vagrant · Rake · InSpec` | Ruby DSLs |

**Memory hooks:**

- **Blocks as configuration**: "yield the builder, read it back."
- **instance_eval: changing self**: "instance_eval: the block talks to the builder directly."
- **Nested blocks**: "Each block, its own builder."
- **method_missing for flexible keys**: "method_missing catches unknown calls."
- **A Rake-style task runner**: "Run the dependencies first, each once."

## 15 · Compliance as Code (InSpec style)

> ★ "control → describe → expect → report."

| Command | What it does |
|---|---|
| `facts = { … }` | target data |
| `->(a, e) { [ok, why] }` | matcher |
| `control "id" do impact 1.0 ... end` | control DSL |
| `describe(x) { should :eq, v }` | expectation |
| `score = passed_impact / total_impact` | weighted score |
| `inspec exec … --reporter json` | real tool |

**Memory hooks:**

- **The target: facts about a server**: "Gather facts first, judge second."
- **Matchers**: "A matcher returns pass/fail plus why."
- **Controls and describe blocks**: "control = id + impact + describes."
- **Scoring and the report**: "Weight by impact, fix the highest first."
- **Full run against the target**: "Same checks, every build, stored evidence."

## 16 · Capstone: Cloud Security & Cost Report

> ★ "Parse → model → check → cost → report."

| Command | What it does |
|---|---|
| `JSON.parse(s, symbolize_names: true)` | load |
| `module Checkable; include` | shared behavior |
| `hourly * 730` | monthly cost |
| `flat_map · sort_by · group_by` | findings pipeline |
| `format("%-9s $%7.2f", …)` | aligned report |
| `payload.to_json` | machine output |

**Memory hooks:**

- **Load the inventory**: "Parse, then sanity-check the counts."
- **Model with classes and a module**: "Shared behavior in a module, specifics in each class."
- **Cost model and savings**: "Idle and running = money for nothing."
- **Rank findings by severity**: "flat_map, sort_by severity, group_by for counts."
- **The full report**: "One script: humans get a summary, machines get JSON."


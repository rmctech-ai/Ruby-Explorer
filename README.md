# 💎 Ruby Explorer: Ruby for DevOps, Cloud & Security

An interactive, step-by-step **Ruby** course for people heading into **Cloud Engineering, DevOps and Cloud Security**. Ruby powers a lot of ops and security tooling (Chef, Puppet, Vagrant, Rake, Fluentd, **Chef InSpec** and **Metasploit**), so the examples come from that world: server inventories, SSH logs, IAM users, S3 buckets, config DSLs and compliance checks for CloudOps PH, the same fictional company as the other Explorer courses.

Every lesson has an **animated diagram** (variables pointing at objects, data-flow graphs), a **terminal view** with real Ruby output, an **execution-flow log**, **analogies**, **memory hooks**, **trigger words**, a **quiz** with "why not the others" explanations, and a **challenge you solve by writing Ruby**.

> Created by **Raul** ([@rmctech-ai](https://github.com/rmctech-ai)) · on the path to Cloud Security.
> Part of the Explorer series on the [Cloud Learning Hub](https://rmctech-ai.github.io/). All text and examples are original.

![Compliance as code lesson](docs/screenshots/compliance.png)

---

## 📘 HOW IT WORKS

**Where it fits:** Security (optional) lane, step 5 of the [post-CCP study roadmap](https://rmctech-ai.github.io/roadmap.html).

| | |
|---|---|
| **The lab** | **Playground**: a Ruby interpreter written for this course, covering the Ruby the lessons teach. |
| **What you type** | Ruby code. |
| **Course tip** | Study it when a job or tool (Chef, older DevOps scripts) asks for Ruby. |
| **Then do it for real** | Install Ruby and run one log-parsing script. |

Everything runs in your browser. Nothing touches a real AWS account, so break things freely.

**The study loop (60–90 min per lesson)**

1. Read the overview and the "why" (5 min). Say where you'd use it at work.
2. Walk the 5 steps with the **Diagram** tab open (20 min). Write down each Memory Hook.
3. Retype the commands or code in the lab. Don't copy-paste (15 min).
4. Take the quiz (5 min). Reread the step behind every wrong answer.
5. Do the ⚑ challenge **without the hint** (15–30 min). Hint only after 15 minutes stuck.
6. Log it (5 min): one line in your learning log with what you built and what surprised you.

Progress and XP live in this browser's local storage, so study on one browser profile. Sunday: reread the Cheat Sheet and redo one old challenge with no hints.

---

## ▶ Run it

No build step. Plain HTML/CSS/JS.

```bash
python3 -m http.server 8000     # then open http://localhost:8000
```

Live: **https://rmctech-ai.github.io/Ruby-Explorer/**

**The Playground runs Ruby in your browser** with a JavaScript interpreter written for this course ([`js/rubycore.js`](js/rubycore.js) parser + [`js/ruby.js`](js/ruby.js) runtime). It covers the Ruby the lessons teach: strings and interpolation, Integer/Float maths, symbols, arrays, hashes (with defaults), ranges, blocks/procs/lambdas, `yield`, classes, modules, `Comparable`/`Enumerable`, `Struct`, `Set`, `JSON`, exceptions with `retry`/`ensure`, regex with named captures, `format`, heredocs, `instance_eval` DSLs and `method_missing`. It is a teaching interpreter, not full CRuby: there are no files, network or gems in the browser.

---

## 📚 The 16 lessons

| # | Lesson | Group | Challenge |
|---|---|---|---|
| 01 | Meet Ruby: `puts`/`p`, everything is an object | Basics | Upcase and length |
| 02 | Variables, Strings & Numbers: interpolation, Integer vs Float, symbols, `nil` | Basics | Monthly cost line |
| 03 | Conditionals & Loops: `if`/`unless`, `case`/`when`, `times`, `each`, `until` | Basics | Latency levels |
| 04 | Methods: implicit return, keyword args, `*args`, `?`/`!`, `yield` | Basics | ARN builder |
| 05 | Arrays: index, slice, add/remove, set operators, `join`/`split` | Collections | Unexpected ports |
| 06 | Hashes & Symbols: `fetch`, `merge`, `Hash.new(0)`, `dig` | Collections | Count actions |
| 07 | Blocks, Procs & Lambdas: closures, retry wrapper, `&:sym` | Collections | Risky-port lambda |
| 08 | Enumerable Power Tools: `group_by`, `tally`, `reduce`, mini SIEM report | Collections | Errors per service |
| 09 | Classes & Objects: `initialize`, `attr_*`, `to_s`, class methods, references | Objects | Finding class |
| 10 | Inheritance & Modules: `super`, mixins, `Comparable`, `Enumerable`, namespaces | Objects | Comparable versions |
| 11 | Errors & Exceptions: `rescue`/`ensure`, custom errors, `retry` with backoff | Objects | InvalidPort |
| 12 | Struct, JSON & Set: parse/generate JSON, least-privilege set math | Objects | Users without MFA |
| 13 | Regex & Log Parsing: named captures, `scan`, `gsub` redaction, `\A…\z` | Security | Extract external IPs |
| 14 | Ruby DSLs: `instance_eval`, Chef/Rake/Vagrant-style config, task runner | DevOps | Firewall DSL |
| 15 | Compliance as Code: an InSpec-style control framework with impact scoring | Security | Three controls |
| 16 | Capstone: cloud security & cost report from a JSON inventory | Cloud | User risk report |

80 steps · 64 quiz questions · 16 challenges · 80 runnable examples.

![Playground](docs/screenshots/playground.png)

---

## ✅ Checked against real Ruby 3.3

Every example and every challenge solution runs **twice**: once with real Ruby 3.3 and once with the in-browser interpreter, and the outputs and exit codes must match. The outputs shown in the lessons come from real Ruby. Two extra test files (`tools/cases.rb`, `tools/cases2.rb`) compare 31 broader scenarios: error messages, float formatting, `inspect` output, hashes, Structs, JSON, modules, `method_missing`, `catch`/`throw` and more.

```bash
node tools/verify.js                      # 80 examples + 16 challenges: real Ruby vs the browser interpreter
node tools/difftest.js tools/cases.rb     # broader differential tests (also tools/cases2.rb)
node tools/validate.js                    # lesson data structure checks
node tools/build-cheatsheet.js            # regenerate CHEATSHEET.md
node tools/rsim.js 'p [1, 2, 3].sum'      # run Ruby through the browser interpreter from a terminal
```

## 🧠 Study tools

Cheat sheet ([CHEATSHEET.md](CHEATSHEET.md)) · spaced-repetition Review deck (shared with all Explorer courses) · Flashcards · XP and levels · dark theme by default, light theme toggle.

![Variables are references](docs/screenshots/references.png)

## License

MIT © 2026 Raul (rmctech-ai)

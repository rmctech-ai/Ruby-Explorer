name = "Raul"
age = 45
puts "Hi #{name}, next year you'll be #{age + 1}"
puts 'single #{no}'
puts name.upcase, name.length, name.reverse
p name, age, 3.0, nil, true, :ok
#---
x = 10
y = 3
puts x / y, x % y, x.fdiv(y), x ** 2, -x / y, x.to_f / y
puts (x / y.to_f).round(2), 2.675.round(2), 1.005.round(2), 7.0.floor, 7.9.to_i, 10.0 / 4
puts 1_000_000 * 3, 2**64, 10.divmod(3).inspect
#---
fruits = ["apple", "banana", "cherry"]
fruits << "date"
fruits.push("elder")
puts fruits.length
puts fruits.first, fruits.last, fruits[1], fruits[-1], fruits[1..2].inspect, fruits[10].inspect
p fruits.map(&:upcase)
p fruits.select { |f| f.length > 5 }
p fruits.each_with_index.map { |f, i| "#{i}:#{f}" }
p fruits.sort.reverse, fruits.include?("apple"), fruits.index("cherry")
p fruits.join(", "), fruits.take(2), fruits.drop(3)
#---
h = { name: "Ana", role: "admin", mfa: true }
h[:region] = "ap-southeast-1"
p h
puts h[:name], h.fetch(:role), h.key?(:mfa), h.size
h.each { |k, v| puts "#{k} => #{v}" }
h.each_pair do |key, value|
  puts "#{key}: #{value.inspect}"
end
p h.keys, h.values, h.select { |k, v| v == true }, h.reject { |k, v| k == :name }
p h.map { |k, v| [k.to_s, v] }.to_h
p h.transform_values(&:to_s), h.min_by { |k, v| k.to_s }, h.sort_by { |k, v| k }.first
p h.to_a.first, h.any? { |k, v| v == "admin" }, h.count { |k, v| v.is_a?(String) }
#---
def greet(name, greeting = "Hello")
  "#{greeting}, #{name}!"
end
puts greet("Raul")
puts greet("Ana", "Kumusta")
def area(w:, h: 2)
  w * h
end
puts area(w: 5), area(h: 3, w: 4)
def total(*nums) = nums.sum
puts total(1, 2, 3)
def opts(a, **rest)
  p a, rest
end
opts(1, x: 2, y: 3)
#---
5.times { |i| print i, " " }
puts
1.upto(3) { |i| puts "step #{i}" }
3.downto(1) { |i| print i }
puts
(1..10).step(3) { |i| print i, "," }
puts
i = 0
while i < 3
  puts "while #{i}"
  i += 1
end
until i == 0
  i -= 1
end
puts i
for n in [1, 2, 3] do print n end
puts
loop do
  i += 1
  next if i == 2
  break if i > 3
  puts "loop #{i}"
end
#---
score = 85
grade = if score >= 90 then "A" elsif score >= 80 then "B" else "C" end
puts grade
puts "pass" if score > 50
puts "fail" unless score > 50
status = case score
         when 90..100 then "excellent"
         when 80...90 then "good"
         else "keep going"
         end
puts status
kind = case "t3.micro"
       when /^t3/ then "burstable"
       when String then "string"
       end
puts kind
puts score > 80 ? "high" : "low"
puts (score.between?(80, 90) && !false)
#---
class Server
  attr_reader :name, :cpu
  attr_accessor :status
  def initialize(name, cpu = 0)
    @name = name
    @cpu = cpu
    @status = "running"
  end
  def hot?
    @cpu > 80
  end
  def to_s
    "#{@name} (#{@cpu}%)"
  end
end
s = Server.new("web-01", 91)
puts s, s.hot?, s.name
s.status = "stopped"
puts s.status
puts "Server: #{s}"
p s.respond_to?(:hot?), s.is_a?(Server), Server.name, s.class
#---
class Animal
  def initialize(name) = @name = name
  def speak = "..."
  def intro
    "#{@name} says #{speak}"
  end
end
class Dog < Animal
  def speak = "Woof"
end
class Puppy < Dog
  def speak
    super + "!"
  end
end
puts Dog.new("Rex").intro, Puppy.new("Bit").intro
p Puppy.ancestors.take(3), Puppy.superclass
#---
module Greeter
  def greet = "Hi from #{self.class.name}"
end
module Util
  PI2 = 6.28
  def self.double(x) = x * 2
end
class Bot
  include Greeter
end
puts Bot.new.greet, Util.double(21), Util::PI2
p Bot.include?(Greeter), Bot.new.is_a?(Greeter)
#---
begin
  1 / 0
rescue ZeroDivisionError => e
  puts "caught: #{e.message} (#{e.class})"
ensure
  puts "always"
end
class QuotaError < StandardError
  def initialize(msg = "quota exceeded")
    super
  end
end
begin
  raise QuotaError
rescue QuotaError => e
  puts e.message
end
begin
  raise QuotaError, "only 5 left"
rescue StandardError => e
  puts e.message, e.is_a?(StandardError)
end
attempts = 0
begin
  attempts += 1
  raise "flaky" if attempts < 3
  puts "ok after #{attempts}"
rescue
  retry
end
def risky
  yield
rescue ArgumentError => e
  "rescued #{e.message}"
else
  "no error"
ensure
  puts "ensure ran"
end
puts risky { raise ArgumentError, "bad" }
puts risky { 1 }
x = Integer("42") rescue 0
y = Integer("abc") rescue -1
p x, y
#---
nums = [5, 3, 8, 1, 9, 2]
p nums.sort, nums.max, nums.min, nums.sum, nums.reduce(:+), nums.inject { |a, b| a * b }
p nums.sort_by { |n| -n }, nums.minmax, nums.each_slice(2).to_a, nums.partition(&:even?)
p nums.group_by(&:odd?), nums.tally, nums.count(&:even?), nums.find { |n| n > 4 }
p nums.each_with_object([]) { |n, acc| acc << n * 2 }, nums.zip(nums.map { |n| n * n }).first(2)
p nums.sum { |n| n * 10 }, nums.uniq, [1, [2, [3, nil]]].flatten.compact, nums.max(2), nums.min_by { |n| (n - 4).abs }
p (1..5).map { |n| n * n }, (1..5).select(&:even?), (1..4).reduce(:*), ('a'..'e').to_a, (1...4).to_a
p [3, 1, 2].sort { |a, b| b <=> a }, %w[x y z], %i[a b], [1, 2, 3].each_cons(2).to_a
#---
s = "  Hello, Cloud World  "
p s.strip, s.strip.downcase, s.split(","), s.strip.split, s.include?("Cloud"), s.strip.start_with?("Hello")
p "a-b-c".split("-"), "a,b,,c,,".split(","), "abc".chars, "hello world".split.map(&:capitalize).join(" ")
p "ruby" * 3, "ab" + "cd", "x".center(7, "*"), "x".ljust(4, ".") + "|", "7".rjust(3, "0")
p "AKIAIOSFODNN7EXAMPLE secret".sub(/AKIA\w+/, "[REDACTED]"), "a1b22c333".gsub(/\d+/) { |m| m.length.to_s }
p "2026-12-15".scan(/\d+/), "port=443 host=web".scan(/(\w+)=(\w+)/), "hello" =~ /ll/, "hello".match?(/xyz/)
m = "user=raul role=admin".match(/user=(?<user>\w+) role=(?<role>\w+)/)
p m[:user], m["role"], m[0], $~[1]
p "hello"[1], "hello"[1..3], "hello"[-3..], "tr-test".tr("a-y", "b-z"), "aaabbb".squeeze, "hello".count("l")
p "snake_case_name".split("_").map.with_index { |w, i| i.zero? ? w : w.capitalize }.join
p "%.2f" % 3.14159, "%-8s|" % "ab", "%05d" % 42, "%s and %s" % ["a", "b"], format("%08.3f", 3.14159), "%x" % 255
p "Ruby".frozen?, "abc".succ, "az".next, "a".ord, 97.chr, "hello world".delete("l"), "Hello".swapcase
str = +"abc"
str << "def"
str.upcase!
p str, str.length, str.empty?, "".empty?, "abc" <=> "abd", "b" > "a"
#---
require 'json'
data = { name: "web-01", ports: [80, 443], tags: { env: "prod" }, ok: true, cost: 12.5, none: nil }
puts data.to_json
puts JSON.generate(data)
puts JSON.pretty_generate(data)
parsed = JSON.parse('{"id": 7, "ratio": 0.5, "list": [1, "two", null], "nested": {"a": true}}')
p parsed, parsed["list"][1]
sym = JSON.parse('{"user": "ana", "age": 30}', symbolize_names: true)
p sym[:user], sym
begin
  JSON.parse("{bad")
rescue JSON::ParserError => e
  puts "invalid JSON: #{e.class}"
end
#---
Point = Struct.new(:x, :y) do
  def dist = Math.sqrt(x**2 + y**2)
end
pt = Point.new(3, 4)
p pt, pt.x, pt.dist, pt.to_a, pt == Point.new(3, 4)
Cfg = Struct.new(:region, :size, keyword_init: true)
c = Cfg.new(region: "ap-southeast-1", size: 3)
p c.region, c.to_h
require 'set'
st = Set.new([1, 2, 2, 3])
st << 4
p st, st.include?(2), st.size, st.to_a, (st & Set[3, 4, 5]).to_a
#---
counter = Hash.new(0)
%w[a b a c a b].each { |w| counter[w] += 1 }
p counter, counter.sort_by { |k, v| -v }.first(2), counter.max_by { |k, v| v }
groups = Hash.new { |h, k| h[k] = [] }
[["web", 1], ["db", 2], ["web", 3]].each { |role, id| groups[role] << id }
p groups, groups.fetch("db"), groups.dig("web", 0)
nested = { a: { b: { c: 42 } } }
p nested.dig(:a, :b, :c), nested[:a][:x]&.upcase, nested.fetch(:z, "default")
merged = { a: 1, b: 2 }.merge({ b: 3, c: 4 }) { |k, old, new| old + new }
p merged, merged.sum { |k, v| v }, merged.to_a.transpose
#---
square = ->(x) { x * x }
add = lambda { |a, b| a + b }
pr = proc { |a, b| "#{a}-#{b}" }
p square.call(4), square.(5), square[6], add.call(2, 3), pr.call(1), pr.call(1, 2, 3)
def run_twice
  yield 1
  yield 2
end
run_twice { |n| puts "block got #{n}" }
def with_block(&blk) = blk.call(10)
p with_block { |v| v + 1 }
def maybe
  return "no block" unless block_given?
  yield
end
p maybe, maybe { "yes" }
compose = square >> ->(v) { v + 1 }
p compose.call(3), [1, 2, 3].map(&square)
counter = 0
inc = -> { counter += 1 }
3.times(&inc)
p counter
#---
class Money
  include Comparable
  attr_reader :cents
  def initialize(cents) = @cents = cents
  def <=>(other) = cents <=> other.cents
  def +(other) = Money.new(cents + other.cents)
  def to_s = format("$%.2f", cents / 100.0)
end
a = Money.new(1050)
b = Money.new(299)
puts a + b, a > b, [a, b].max, [a, b].sort.map(&:to_s).inspect, a.between?(b, a)
#---
class Account
  attr_reader :balance
  def initialize = @balance = 0
  def deposit(amount)
    raise ArgumentError, "amount must be positive" unless amount.positive?
    @balance += amount
    self
  end
  private
  def secret = "hidden"
  public
  def reveal = secret
end
acct = Account.new
acct.deposit(100).deposit(50)
puts acct.balance, acct.reveal
begin
  acct.secret
rescue NoMethodError => e
  puts "NoMethodError raised"
end
begin
  acct.deposit(-5)
rescue ArgumentError => e
  puts e.message
end
#---
x = nil
p x.nil?, x.to_a, x.to_s, x&.length, (x || "fallback")
y ||= 5
y += 1
p y
a, b = 1, 2
a, b = b, a
p [a, b]
first, *rest = [1, 2, 3, 4]
p first, rest
*init, last = [1, 2, 3]
p init, last
p [[1, :a], [2, :b]].map { |num, sym| "#{num}#{sym}" }
p({ "k" => 1 }.map { |k, v| k * v })
CONST = [1, 2].freeze
p CONST.frozen?, defined?(CONST), defined?(zzz), __method__.inspect

def show
  yield
rescue => e
  puts "#{e.class}: #{e.message}"
end
class Foo; def bar(a, b) = a; end
show { nil.upcase }
show { Foo.new.baz }
show { Foo.new.bar(1) }
show { 1 + "2" }
show { "2" + 1 }
show { {a: 1}.fetch(:zz) }
show { [1, 2].fetch(10) }
show { undefined_thing }
show { Integer("1.5") }
show { raise "plain" }
show { "abc".freeze.upcase! }
show { [3, "a"].sort }
show { Float("x") }
show { def kw(a:) = a; kw }
show { Foo.bar }
show { 5.upto }
#---
e = StandardError.new("boom")
p e, e.message, RuntimeError.new, ArgumentError.new("x").inspect
p [1.0, 2.5, 1e100, -0.5, 100.0 / 3], 1.23456789e-7, 3.0 * 1.1
puts 1e3, 1.5e-3, 12345678.9, 0.1 * 3, 1.1 + 2.2, 3.14.round, 3.5.round, -2.5.round, 2.5.round
puts 10.0.to_s, 10.5.floor, 10.5.ceil, -7.5.truncate, 7.123456.round(3), 1234.5678.round(-2), 1234.round(-2)
#---
h = { "name" => "x", 1 => [1, { b: nil }], nil => true, [1, 2] => :arr, 2.5 => "f" }
p h
puts h
p({}), [], [nil], [[]], { a: {} }
puts [], [nil], nil.inspect
puts [1, [2, 3]].to_s, :sym.inspect, "q\"uote", "tab\tx".inspect, "\#{not}".inspect
print "no newline", 1, nil, :s, [1, 2], "\n"
p :"with space", :a?, :b=, :+, "multi\nline"
#---
class Temp
  def initialize(c) = @c = c
  def method_missing(name, *args)
    if name.to_s.start_with?("to_")
      "converted #{@c} via #{name}"
    else
      super
    end
  end
  def respond_to_missing?(name, include_private = false) = name.to_s.start_with?("to_") || super
end
t = Temp.new(30)
puts t.to_fahrenheit, t.respond_to?(:to_kelvin), t.respond_to?(:foo)
begin
  t.foo
rescue NoMethodError => e
  puts "NoMethodError ok"
end
#---
words = %w[pear fig apple kiwi banana date]
p words.sort_by(&:length), words.group_by(&:length), words.min_by(&:length), words.max_by(&:length)
p words.sort_by { |w| [-w.length, w] }, words.sort.first, words.each_slice(4).map(&:size), words.sum("") { |w| w[0] }
p words.chunk_while { |a, b| a.length == b.length }.to_a.size, words.each_with_index.select { |w, i| i.even? }.map(&:first)
p words.map.with_index(1) { |w, i| "#{i}.#{w}" }.first(2), words.reject { |w| w.include?("a") }, words.filter_map { |w| w.upcase if w.size == 4 }
p words.find_index("kiwi"), words.take_while { |w| w != "kiwi" }, words.inject(0) { |sum, w| sum + w.length }
#---
ports = [22, 80, 443, 3306, 8080]
risky = ports.select { |p| [22, 3306, 3389].include?(p) }
puts "Risky: #{risky.join(', ')}"
report = ports.map do |port|
  service = case port
            when 22 then "ssh"
            when 80, 8080 then "http"
            when 443 then "https"
            else "other"
            end
  "#{port}/#{service}"
end
puts report
puts ports.each_slice(2).map { |pair| pair.sum }.inspect
total = 0
ports.each do |p|
  next if p < 100
  total += p
end
puts total
#---
module Auditable
  def self.included(base)
    base.extend(ClassMethods)
  end
  module ClassMethods
    def audited? = true
  end
  def audit(action) = "#{self.class.name}: #{action}"
end
class Bucket
  include Auditable
  @@count = 0
  BUCKETS = []
  def self.create(name)
    @@count += 1
    b = new(name)
    BUCKETS << b
    b
  end
  def self.count = @@count
  attr_reader :name
  def initialize(name) = @name = name
end
Bucket.create("logs")
Bucket.create("backups")
p Bucket.count, Bucket::BUCKETS.map(&:name), Bucket.audited?, Bucket.new("x").audit("delete")
class << Bucket
  def describe = "Bucket class"
end
p Bucket.describe
#---
def fib(n) = n < 2 ? n : fib(n - 1) + fib(n - 2)
p (0..10).map { |n| fib(n) }
memo = {}
fibm = ->(n) { n < 2 ? n : (memo[n] ||= fibm.(n - 1) + fibm.(n - 2)) }
p fibm.(80)
p 2**100, 12345678901234567890 + 1, (1..20).reduce(:*)
p 100.digits, 255.to_s(2), "ff".hex, 3.7 % 1, -7.divmod(2), 7.lcm(3), 12.gcd(18)
p 10.clamp(1, 5), 0.1 + 0.2 == 0.3, (0.1 + 0.2 - 0.3).abs < Float::EPSILON, 5.0 == 5, 5.eql?(5.0)
#---
catch(:found) do
  [[1, 2], [3, 4]].each do |row|
    row.each { |v| throw :found if v == 3 }
  end
  puts "not found"
end
puts "after catch"
r = [1, 2, 3, 4].each do |v|
  break v * 10 if v == 2
end
p r
def find_first(arr)
  arr.each { |v| return v if v > 1 }
  nil
end
p find_first([1, 5, 7])
x = [1, 2, 3].each_with_index.to_a
p x
en = [10, 20, 30].each
p en.next, en.next
#---
text = <<~TEXT
  Server: web-01
  Region: ap-southeast-1
  Status: running
TEXT
puts text
info = text.lines.map { |l| l.chomp.split(": ") }.to_h
p info
raw = <<-EOS
    keep indent
    EOS
p raw
p "line1\nline2".lines, "a b  c".split(" "), "csv,data;mixed".split(/[,;]/)
#---
arr = [1, 2, 3]
arr2 = arr
arr2 << 4
p arr
copy = arr.dup
copy << 5
p arr, copy
s = "hi"
t = s
t << "!"
p s
frozen = "const".freeze
p frozen.frozen?, frozen.dup.frozen?
def mutate(list) = list.push(99)
mutate(arr)
p arr
p arr.object_id == arr2.object_id, arr.equal?(copy)

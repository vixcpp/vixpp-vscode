const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {DiagnosticLines} = require('../out/diagnostics');

test('separate warnings at one source location retain both instantiation messages', () => {
  const parser = new DiagnosticLines('/tmp/project with spaces');
  parser.feed('warning[C5001]: unused variable [T = int]\n  --> src/main.cpp:4:7\n');
  parser.feed('warning[C5001]: unused variable [T = double]\n  --> src/main.cpp:4:7\n');
  assert.deepEqual(parser.finish().map(f => [f.message, f.file, f.line, f.column]), [
    ['unused variable [T = int]', '/tmp/project with spaces/src/main.cpp', 4, 7],
    ['unused variable [T = double]', '/tmp/project with spaces/src/main.cpp', 4, 7],
  ]);
});

test('no invented location for package errors or related compiler notes', () => {
  const parser = new DiagnosticLines('/tmp/project');
  parser.feed('error[P0000]: package not found\n  = note: package: acme/missing\n');
  parser.feed('  --> unrelated.cpp:5:2\n');
  assert.equal(parser.finish().length, 0);
});

test('absolute and project-relative locations preserve severity and identity', () => {
  const parser = new DiagnosticLines('/tmp/project/nested');
  parser.feed('error[C1002]: undeclared\n  --> src/a file.cpp:2:9\n');
  parser.feed('warning[C5001]: unused\n  --> /tmp/external/header.hpp:8:3\n');
  const findings = parser.finish();
  assert.equal(findings[0].file, path.resolve('/tmp/project/nested/src/a file.cpp'));
  assert.equal(findings[0].code, 'C1002');
  assert.equal(findings[0].severity, 'error');
  assert.equal(findings[1].file, '/tmp/external/header.hpp');
  assert.equal(findings[1].severity, 'warning');
});

test('compiler note with a real location remains related to the primary finding', () => {
  const parser = new DiagnosticLines('/tmp/project');
  parser.feed('error[C4002]: substitution failed\n  --> src/template.hpp:7:9\n  |\n7 | value\n  = note: instantiated here\n  --> src/main.cpp:12:4\n');
  const findings = parser.finish();
  assert.equal(findings.length, 1);
  assert.deepEqual(findings[0].related, [{file:'/tmp/project/src/main.cpp', line:12,
    column:4, message:'instantiated here'}]);
});

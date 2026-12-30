import assert from "node:assert/strict";
import { csv, format, filename, diff } from "../site/packet-data.mjs";
assert.deepEqual(csv('A,B\r\n"1,2","one\ntwo"').rows, [["1,2", "one\ntwo"]]);
assert.throws(() => csv("A,A\n1,2"));
assert.throws(() => csv('A\n"open'));
assert.throws(() => format("2026-02-29", "Date"));
assert.equal(format("1250.20", "USD"), "$1,250.20");
assert.throws(() => format("5.333", "USD"));
assert.notEqual(filename("Alex", 1), filename("Alex", 2));
assert.equal(
  diff(new Map([["sig", { box: [1] }]]), new Map([["sig", { box: [2] }]]))[0]
    .what,
  "Position or page changed",
);

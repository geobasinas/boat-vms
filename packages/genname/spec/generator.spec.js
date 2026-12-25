const { describe, it, beforeEach } = require('node:test');
var _ = require('lodash'),
  nouns = require('../src/nouns'),
  adjectives = require('../src/adjectives'),
  generate = require('../src/generator'),
  assert = require('node:assert/strict');

describe('generator', function () {
  it('has a generate function', function () {
    assert.strictEqual(typeof generate, 'function');
  });

  describe('generate', function () {
    describe('when called with no argument', function () {
      var projName;

      beforeEach(function () {
        projName = generate();
      });

      it('returns an object with keys: dashed, spaced, raw', function () {
        assert.notStrictEqual(projName, undefined);
        assert.notStrictEqual(projName.dashed, undefined);
        assert.notStrictEqual(projName.spaced, undefined);
        assert.notStrictEqual(projName.raw, undefined);
      });

      it('has a property raw which is an array of two strings', function () {
        assert.strictEqual(projName.raw.length, 2);
        assert.strictEqual(typeof projName.raw[0], 'string');
        assert.strictEqual(typeof projName.raw[1], 'string');
      });

      it('has an array raw, the first item of which is from the adjectives array', function () {
        assert.strictEqual(_.includes(adjectives, projName.raw[0]), true);
      });

      it('has an array raw, the second item of which is from the nouns array', function () {
        assert.strictEqual(_.includes(nouns, projName.raw[1]), true);
      });

      it("has a property dashed, which is a string of raw's items joined with a dash", function () {
        assert.strictEqual(projName.dashed, projName.raw.join('-'));
      });

      it("has a property spaced, which is a string of raw's items joined with a space", function () {
        assert.strictEqual(projName.spaced, projName.raw.join(' '));
      });
    });

    describe('when called with an options object', function () {
      var projName;

      it('with {}, shows default behaviour', function () {
        projName = generate({});
        assert.strictEqual(projName.raw.length, 2);
        assert.strictEqual(typeof projName.raw[0], 'string');
        assert.strictEqual(typeof projName.raw[1], 'string');
      });

      it('with {number: true}, includes number', function () {
        projName = generate({number: true});
        assert.strictEqual(projName.raw.length, 3);
        assert.strictEqual(typeof projName.raw[0], 'string');
        assert.strictEqual(typeof projName.raw[1], 'string');
        assert.strictEqual(typeof projName.raw[2], 'number');
      });

      it('with {words: n}, has n-1 adjectives and 1 noun', function () {
        projName = generate({words: 3});
        assert.strictEqual(projName.raw.length, 3);
        assert.strictEqual(_.includes(adjectives, projName.raw[0]), true);
        assert.strictEqual(_.includes(adjectives, projName.raw[1]), true);
        assert.strictEqual(_.includes(nouns, projName.raw[2]), true);

        projName = generate({words: 5});
        assert.strictEqual(projName.raw.length, 5);
        assert.strictEqual(_.includes(adjectives, projName.raw[0]), true);
        assert.strictEqual(_.includes(adjectives, projName.raw[1]), true);
        assert.strictEqual(_.includes(adjectives, projName.raw[2]), true);
        assert.strictEqual(_.includes(adjectives, projName.raw[3]), true);
        assert.strictEqual(_.includes(nouns, projName.raw[4]), true);
      });

      it('with {words: 3, number: true}, has 2 adjectives, 1 noun and 1 number', function () {
        projName = generate({words: 3, number: true});
        assert.strictEqual(projName.raw.length, 4);
        assert.strictEqual(_.includes(adjectives, projName.raw[0]), true);
        assert.strictEqual(_.includes(adjectives, projName.raw[1]), true);
        assert.strictEqual(_.includes(nouns, projName.raw[2]), true);
        assert.strictEqual(typeof projName.raw[3], 'number');
      });

      it('with {words: 2, number: false, alliterative: true}, has 1 adjective and 1 noun beginning with same letter', function() {
        projName = generate({words: 2, number: false, alliterative: true});
        assert.strictEqual(projName.raw.length, 2);
        assert.strictEqual(_.includes(adjectives, projName.raw[0]), true);
        assert.strictEqual(_.includes(nouns, projName.raw[1]), true);
        assert.strictEqual(projName.raw[0].substring(0, 1).toLowerCase() === projName.raw[1].substring(0, 1).toLowerCase(), true);
      });
    });
  });

  describe('legacy generate property', function () {
    it('is also available as a generate property', function () {
      var name = require('../src/generator').generate();
      assert.notStrictEqual(name.dashed, undefined);
      assert.notStrictEqual(name.spaced, undefined);
      assert.notStrictEqual(name.raw, undefined);
    });
  });
});

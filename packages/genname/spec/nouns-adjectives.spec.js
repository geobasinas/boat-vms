const { describe, it, beforeEach } = require('node:test');
var _ = require('lodash'),
  nouns = require('../src/nouns'),
  adjectives = require('../src/adjectives'),
  helpers = require('./spec-helpers'),
  assert = require('node:assert/strict');

describe('nouns', stringArrayTestSuite.bind(this, nouns));
describe('adjectives', stringArrayTestSuite.bind(this, adjectives));

function stringArrayTestSuite(collection) {
  it('is an array', function () {
    assert.strictEqual(helpers.isArray(collection), true);
  });

  it('has at least one item', function () {
    assert.ok(collection.length > 0);
  });

  it('has each item as a string', function () {
    var everyItemIsAString = _.every(collection, function (item) {
      return typeof item === 'string';
    });
    assert.strictEqual(everyItemIsAString, true);
  });

  it('has every item with no spaces', function () {
    var anyItemWithSpaces = _.some(collection, function (item) {
      return item.indexOf(' ') !== -1;
    });
    assert.strictEqual(anyItemWithSpaces, false);
  });

  it('has every item with no dashes', function () {
    var anyItemWithDashes = _.some(collection, function (item) {
      return item.indexOf('-') !== -1;
    });
    assert.strictEqual(anyItemWithDashes, false);
  });

}

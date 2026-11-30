import test from 'node:test';
import assert from 'node:assert/strict';
import { familyKey } from '../dist/core/family.js';

const same = (...words) => assert.equal(new Set(words.map(familyKey)).size, 1, words.join(' / '));
const differ = (a, b) => assert.notEqual(familyKey(a), familyKey(b), a + ' / ' + b);

test('words built on the same root share a family', () => {
  same('Manage', 'Manager', 'Management');
  same('Support', 'Supporter', 'supportive');
  same('Invest', 'Investor', 'Investment');
  same('Compete', 'Competence', 'Competent', 'Competency');
  same('Decorate', 'Decoration', 'Decorator');
  same('Apply', 'Applicant');
  same('Profit', 'Profitable');
  same('Reason', 'Reasonable');
  same('Manage', 'Managerial');
  same('Finance', 'Financial');
});

test('look-alike words that are not related stay apart', () => {
  differ('spin', 'Spine');
  differ('Statement', 'Stationery');
  differ('overfeed', 'overfly');
  differ('car', 'career');
  differ('Product', 'Produce');
  // Found by reviewing every family the rules build from the catalogue.
  for (const [a, b] of [['sign','signal'],['customer','customs'],['form','formal'],['experience','experiment'],['install','installment'],
    ['depart','department'],['scalability','scaly'],['author','authentication'],['direct','directory'],['part','party'],['vacate','vacation'],
    ['premier','premiere'],['rehearse','rehear'],['conservation','conservative'],['intern','internal'],['mention','mentor'],['fold','folder'],
    ['profession','professor'],['conduct','conductive'],['memory','memorial'],['office','official'],['special','specify'],
    ['confidence','confidential'],['substance','substantial']]) differ(a, b);
  same('formal', 'formality');
  same('author', 'authority', 'authorize');
});

test('phrases and short words have no family', () => {
  assert.equal(familyKey('take over'), null);
  assert.equal(familyKey('look forward to'), null);
  assert.equal(familyKey('bus'), null);
});

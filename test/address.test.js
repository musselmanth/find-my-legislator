import { test } from 'node:test';
import assert from 'node:assert/strict';
import { outsideWyoming } from '../src/address.js';

test('rejects addresses that name another state or ZIP', () => {
  const cases = {
    '1600 Broadway, Denver, CO 80202': 'CO',
    '1600 Broadway Denver CO 80202': 'CO',
    '1600 Broadway, Denver, Colorado': 'CO',
    '123 Main St, Boise, Idaho': 'ID',
    '123 Main St, Salt Lake City, UT, USA': 'UT',
    '123 Main St, Billings MT 59101': 'MT',
    '1 Main St, Charleston, West Virginia 25301': 'WV',
    '123 Main St, Rapid City, sd.': 'SD',
  };
  for (const [address, state] of Object.entries(cases)) {
    assert.deepEqual(outsideWyoming(address), { reason: 'state', value: state }, address);
  }
  assert.deepEqual(outsideWyoming('123 Main St, Billings, 59101'), { reason: 'zip', value: '59101' });
  assert.deepEqual(outsideWyoming('123 Main St, Cheyenne, WY 80202'), { reason: 'zip', value: '80202' });
});

test('never turns away Wyoming addresses', () => {
  for (const address of [
    '200 W 24th St, Cheyenne, WY 82001',
    '200 W 24th St Cheyenne Wyoming 82001-1234',
    '200 W 24th St, Cheyenne, Wyoming, USA',
    '123 Main St, Kemmerer, WY 83101',
    '123 Co Rd 5, Wheatland',
    '12345 County Road 102',
    '1234 County Road 12345',
    '500 Washington St, Thermopolis',
    '2 Colorado Ave, Laramie',
    '45 Indiana Ave, Casper', // "IN"/"Indiana" mid-address
    '10 Pine Mt',
    '123 Main St Cheyenne',
  ]) {
    assert.equal(outsideWyoming(address), null, address);
  }
});

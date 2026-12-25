const { describe, it } = require('node:test');
const assert = require('node:assert');

const {
	toApiDate,
	toCreateBody,
	toList,
	toUpdateBody,
} = require('../dist/nodes/DroneBundle/helpers');

describe('toApiDate', () => {
	it('keeps the day the person picked, whatever the time zone', () => {
		assert.equal(toApiDate('2026-04-15T00:00:00'), '2026-04-15');
		assert.equal(toApiDate('2026-04-15T00:30:00.000+02:00'), '2026-04-15');
		assert.equal(toApiDate('2026-04-15T23:30:00.000-07:00'), '2026-04-15');
	});

	it('keeps the day of a date from an expression such as $now', () => {
		assert.equal(toApiDate({ toISO: () => '2026-04-15T22:30:00.000-07:00' }), '2026-04-15');
	});

	it('passes dates that came from DroneBundle on unchanged', () => {
		assert.equal(toApiDate('2026-04-14T22:00:00.000Z'), '2026-04-14T22:00:00.000Z');
		assert.equal(toApiDate('2026-04-15'), '2026-04-15');
	});

	it('leaves anything else for the API to refuse', () => {
		assert.equal(toApiDate('next week'), 'next week');
		assert.equal(toApiDate(undefined), undefined);
	});
});

describe('toList', () => {
	it('takes a list or comma separated text', () => {
		assert.deepEqual(toList(['a', ' b ']), ['a', 'b']);
		assert.deepEqual(toList('a, b,,'), ['a', 'b']);
		assert.deepEqual(toList(undefined), []);
	});
});

describe('toCreateBody', () => {
	it('drops empty fields and keeps zero', () => {
		assert.deepEqual(
			toCreateBody({
				name: 'Roof',
				description: '',
				latitude: 0,
				end_date: '',
				capture_types: [],
				weeks_of_month: [1, -1],
				selected_days_of_week: '1, 0',
			}),
			{ name: 'Roof', latitude: 0, weeks_of_month: [1, -1], selected_days_of_week: [1, 0] },
		);
	});
});

describe('toUpdateBody', () => {
	it('clears the fields that can be cleared', () => {
		assert.deepEqual(
			toUpdateBody({ end_date: '', external_id: '', capture_types: [], description: '' }),
			{ end_date: null, external_id: null, capture_types: null, description: '' },
		);
	});

	it('keeps values that are set', () => {
		assert.deepEqual(toUpdateBody({ status: 'in_review', end_date: '2026-05-01T00:00:00' }), {
			status: 'in_review',
			end_date: '2026-05-01',
		});
	});
});

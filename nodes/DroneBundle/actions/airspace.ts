import type { IDataObject, INodeProperties } from 'n8n-workflow';

import { simplifyField, type ActionHandler } from '../helpers';
import { publicRequest } from '../transport';

export const airspaceProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['airspace'] } },
		options: [
			{
				name: 'Check',
				value: 'check',
				description: 'Find out if a drone can fly at a spot. Free, no API key needed.',
				action: 'Check airspace',
			},
		],
		default: 'check',
	},
	{
		displayName: 'Search By',
		name: 'mode',
		type: 'options',
		options: [
			{ name: 'Coordinates', value: 'coordinates' },
			{ name: 'Place Name or Address', value: 'place' },
		],
		default: 'coordinates',
		displayOptions: { show: { resource: ['airspace'], operation: ['check'] } },
	},
	{
		displayName: 'Latitude',
		name: 'latitude',
		type: 'number',
		typeOptions: { minValue: -90, maxValue: 90, numberPrecision: 7 },
		required: true,
		default: 0,
		displayOptions: {
			show: { resource: ['airspace'], operation: ['check'], mode: ['coordinates'] },
		},
	},
	{
		displayName: 'Longitude',
		name: 'longitude',
		type: 'number',
		typeOptions: { minValue: -180, maxValue: 180, numberPrecision: 7 },
		required: true,
		default: 0,
		displayOptions: {
			show: { resource: ['airspace'], operation: ['check'], mode: ['coordinates'] },
		},
	},
	{
		displayName: 'Place',
		name: 'place',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Golden Gate Bridge, San Francisco',
		displayOptions: { show: { resource: ['airspace'], operation: ['check'], mode: ['place'] } },
	},
	simplifyField('airspace', ['check']),
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: { resource: ['airspace'], operation: ['check'] } },
		options: [
			{
				displayName: 'Flight Time',
				name: 'at',
				type: 'dateTime',
				default: '',
				description:
					'When you plan to fly, up to 30 days ahead. Uses the local time at the spot. Leave empty to check now.',
			},
		],
	},
	{
		displayName:
			'This is a planning aid. Check NOTAMs and the national authority before you fly. Credit DroneBundle or show the map link wherever you show the answer.',
		name: 'airspaceNotice',
		type: 'notice',
		default: '',
		displayOptions: { show: { resource: ['airspace'] } },
	},
];

const simplify = (result: IDataObject): IDataObject => {
	const verdict = (result.verdict ?? {}) as IDataObject;
	const location = (result.location ?? {}) as IDataObject;
	const zones = (result.zones ?? []) as IDataObject[];
	return {
		place: location.place ?? null,
		level: verdict.level ?? null,
		headline: verdict.headline ?? null,
		explanation: verdict.explanation ?? null,
		permission: verdict.permission ?? null,
		maxAltitudeFt: verdict.maxAltitudeFt ?? null,
		maxAltitudeM: verdict.maxAltitudeM ?? null,
		zones: zones.map(({ name }) => String(name)),
		map: result.map ?? null,
		notice: result.notice ?? null,
	};
};

export const airspaceActions: Record<string, ActionHandler> = {
	async check(itemIndex) {
		const { at } = this.getNodeParameter('options', itemIndex, {}) as IDataObject;
		const spot =
			this.getNodeParameter('mode', itemIndex) === 'place'
				? { q: this.getNodeParameter('place', itemIndex) as string }
				: {
						lat: this.getNodeParameter('latitude', itemIndex) as number,
						lng: this.getNodeParameter('longitude', itemIndex) as number,
					};
		const result = await publicRequest.call(this, '/v1/airspace/check', {
			qs: { ...spot, ...(at && { at }) },
			itemIndex,
		});
		return this.getNodeParameter('simplify', itemIndex, true) ? simplify(result) : result;
	},
};

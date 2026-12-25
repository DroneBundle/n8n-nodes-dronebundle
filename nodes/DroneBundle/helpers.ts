import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

export type ActionHandler = (
	this: IExecuteFunctions,
	itemIndex: number,
) => Promise<IDataObject | IDataObject[]>;

export const segment = (value: unknown): string => encodeURIComponent(String(value).trim());

interface LuxonDate {
	toISO: () => string;
}

const isLuxonDate = (value: unknown): value is LuxonDate =>
	typeof (value as LuxonDate | null)?.toISO === 'function';

export const toApiDate = (value: unknown): unknown => {
	if (isLuxonDate(value)) {
		return value.toISO().slice(0, 10);
	}
	if (typeof value !== 'string') {
		return value;
	}
	const text = value.trim();
	return /^\d{4}-\d{2}-\d{2}T/.test(text) && !/z$/i.test(text) ? text.slice(0, 10) : text;
};

export const toList = (value: unknown): string[] => {
	const items = Array.isArray(value) ? value : String(value ?? '').split(',');
	return items.map((item) => String(item).trim()).filter(Boolean);
};

const DATE_FIELDS = new Set(['start_date', 'end_date']);
const NUMBER_LIST_FIELDS = new Set(['selected_days_of_week', 'weeks_of_month']);
const LIST_FIELDS = new Set(['capture_types']);
const CLEARABLE_FIELDS = new Set([
	'end_date',
	'external_id',
	'laanc_number',
	'capture_types',
	'weeks_of_month',
]);

const convert = (key: string, value: unknown): unknown => {
	if (DATE_FIELDS.has(key)) {
		return toApiDate(value);
	}
	if (NUMBER_LIST_FIELDS.has(key)) {
		return toList(value).map(Number);
	}
	return LIST_FIELDS.has(key) ? toList(value) : value;
};

const isEmpty = (value: unknown): boolean =>
	value === undefined ||
	value === null ||
	value === '' ||
	(Array.isArray(value) && value.length === 0);

export const toCreateBody = (fields: IDataObject): IDataObject => {
	const body: IDataObject = {};
	for (const [key, value] of Object.entries(fields)) {
		const converted = convert(key, value);
		if (!isEmpty(converted)) {
			body[key] = converted as IDataObject[string];
		}
	}
	return body;
};

export const toUpdateBody = (fields: IDataObject): IDataObject => {
	const body: IDataObject = {};
	for (const [key, value] of Object.entries(fields)) {
		const converted = convert(key, value);
		body[key] =
			isEmpty(converted) && CLEARABLE_FIELDS.has(key)
				? null
				: ((converted ?? '') as IDataObject[string]);
	}
	return body;
};

export const pick = (item: IDataObject, keys: string[]): IDataObject =>
	Object.fromEntries(keys.map((key) => [key, item[key] ?? null]));

export const paginationFields = (resource: string): INodeProperties[] => [
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: { resource: [resource], operation: ['getAll'] } },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: { resource: [resource], operation: ['getAll'], returnAll: [false] } },
	},
];

export const simplifyField = (resource: string, operations: string[]): INodeProperties => ({
	displayName: 'Simplify',
	name: 'simplify',
	type: 'boolean',
	default: true,
	description: 'Whether to return a simplified version of the response instead of the raw data',
	displayOptions: { show: { resource: [resource], operation: operations } },
});

export function getLimit(this: IExecuteFunctions, itemIndex: number): number {
	return this.getNodeParameter('returnAll', itemIndex, false)
		? Infinity
		: (this.getNodeParameter('limit', itemIndex, 50) as number);
}

export function getId(this: IExecuteFunctions, name: string, itemIndex: number): string {
	return String(this.getNodeParameter(name, itemIndex, '', { extractValue: true })).trim();
}

export function getUpdateFields(this: IExecuteFunctions, itemIndex: number): IDataObject {
	const fields = this.getNodeParameter('updateFields', itemIndex, {}) as IDataObject;
	if (Object.keys(fields).length === 0) {
		throw new NodeOperationError(this.getNode(), 'There is nothing to update', {
			itemIndex,
			description: 'Add at least one field under Update Fields.',
		});
	}
	return fields;
}

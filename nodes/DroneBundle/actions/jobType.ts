import type { IDataObject, INodeProperties } from 'n8n-workflow';

import {
	getId,
	getLimit,
	getUpdateFields,
	paginationFields,
	segment,
	toCreateBody,
	type ActionHandler,
} from '../helpers';
import { apiRequest, apiRequestAllItems } from '../transport';

const iconField: INodeProperties = {
	displayName: 'Icon',
	name: 'icon',
	type: 'string',
	default: '',
	placeholder: 'e.g. building-2',
	description:
		'Icon shown in the dashboard. See <a href="https://dronebundle.com/docs/api-reference/jobs/create-job-type">the icon list</a>.',
};

export const jobTypeProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['jobType'] } },
		options: [
			{
				name: 'Create',
				value: 'create',
				description: 'Create a new job type',
				action: 'Create job type',
			},
			{
				name: 'Delete',
				value: 'delete',
				description: 'Remove one of your own job types. Jobs that use it keep it.',
				action: 'Delete job type',
			},
			{
				name: 'Get',
				value: 'get',
				description: 'Retrieve a job type',
				action: 'Get job type',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Retrieve a list of job types',
				action: 'Get many job types',
			},
			{
				name: 'Update',
				value: 'update',
				description: 'Update or restore one of your own job types',
				action: 'Update job type',
			},
		],
		default: 'create',
	},
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Facade survey',
		description: 'Up to 50 characters',
		displayOptions: { show: { resource: ['jobType'], operation: ['create'] } },
	},
	{
		displayName: 'Job Type Name or ID',
		name: 'jobTypeId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getJobTypes' },
		required: true,
		default: '',
		description:
			'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
		displayOptions: { show: { resource: ['jobType'], operation: ['get'] } },
	},
	{
		displayName: 'Job Type Name or ID',
		name: 'jobTypeId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getCustomJobTypes' },
		required: true,
		default: '',
		description:
			'Only your own job types can be changed. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		displayOptions: { show: { resource: ['jobType'], operation: ['delete', 'update'] } },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { resource: ['jobType'], operation: ['create'] } },
		options: [iconField],
	},
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { resource: ['jobType'], operation: ['update'] } },
		options: [
			iconField,
			{
				displayName: 'Name',
				name: 'name',
				type: 'string',
				default: '',
				description: 'Up to 50 characters',
			},
			{
				displayName: 'Removed',
				name: 'removed',
				type: 'boolean',
				default: false,
				description: 'Whether the job type is removed. Turn off to restore it.',
			},
		],
	},
	...paginationFields('jobType'),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: { resource: ['jobType'], operation: ['getAll'] } },
		options: [
			{
				displayName: 'Include Removed',
				name: 'includeRemoved',
				type: 'boolean',
				default: true,
				description: 'Whether to also return job types that were removed',
			},
		],
	},
];

export const jobTypeActions: Record<string, ActionHandler> = {
	async create(itemIndex) {
		const { id } = await apiRequest.call(this, 'POST', '/v1/job-types', {
			body: toCreateBody({
				name: this.getNodeParameter('name', itemIndex) as string,
				...(this.getNodeParameter('additionalFields', itemIndex, {}) as IDataObject),
			}),
			itemIndex,
		});
		return { id };
	},

	async delete(itemIndex) {
		const id = getId.call(this, 'jobTypeId', itemIndex);
		await apiRequest.call(this, 'DELETE', `/v1/job-types/${segment(id)}`, { itemIndex });
		return { deleted: true };
	},

	async get(itemIndex) {
		const id = getId.call(this, 'jobTypeId', itemIndex);
		return await apiRequest.call(this, 'GET', `/v1/job-types/${segment(id)}`, { itemIndex });
	},

	async getAll(itemIndex) {
		const { includeRemoved } = this.getNodeParameter('filters', itemIndex, {}) as IDataObject;
		return await apiRequestAllItems.call(
			this,
			'/v1/job-types',
			'job_types',
			{ itemIndex },
			getLimit.call(this, itemIndex),
			(type) => includeRemoved === true || type.removed !== true,
		);
	},

	async update(itemIndex) {
		const id = getId.call(this, 'jobTypeId', itemIndex);
		await apiRequest.call(this, 'PATCH', `/v1/job-types/${segment(id)}`, {
			body: getUpdateFields.call(this, itemIndex),
			itemIndex,
		});
		return { id, updated: true };
	},
};

import type { IDataObject, INodeProperties } from 'n8n-workflow';

import { externalIdField, projectField, statusField, statusReasonField } from '../fields';
import {
	getId,
	getLimit,
	getUpdateFields,
	paginationFields,
	pick,
	segment,
	simplifyField,
	toCreateBody,
	toList,
	toUpdateBody,
	type ActionHandler,
} from '../helpers';
import { apiRequest, apiRequestAllItems } from '../transport';
import { createProject } from './create';

const SIMPLE_FIELDS = [
	'id',
	'name',
	'description',
	'status',
	'start_date',
	'end_date',
	'external_id',
	'archived',
	'created',
	'updated',
];

export const projectProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['project'] } },
		options: [
			{
				name: 'Archive',
				value: 'archive',
				description: 'Hide a project from the project list',
				action: 'Archive project',
			},
			{
				name: 'Create',
				value: 'create',
				description: 'Create a new project',
				action: 'Create project',
			},
			{
				name: 'Delete',
				value: 'delete',
				description: 'Delete a project permanently',
				action: 'Delete project',
			},
			{
				name: 'Get',
				value: 'get',
				description: 'Retrieve a project',
				action: 'Get project',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Retrieve a list of projects',
				action: 'Get many projects',
			},
			{
				name: 'Unarchive',
				value: 'unarchive',
				description: 'Bring an archived project back',
				action: 'Unarchive project',
			},
			{
				name: 'Update',
				value: 'update',
				description: 'Update a project',
				action: 'Update project',
			},
		],
		default: 'create',
	},
	projectField({
		required: true,
		displayOptions: {
			show: {
				resource: ['project'],
				operation: ['archive', 'delete', 'get', 'unarchive', 'update'],
			},
		},
	}),
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Bridge inspection Q2',
		description: 'Up to 100 characters',
		displayOptions: { show: { resource: ['project'], operation: ['create'] } },
	},
	{
		displayName: 'Start Date',
		name: 'startDate',
		type: 'dateTime',
		typeOptions: { dateOnly: true },
		required: true,
		default: '',
		displayOptions: { show: { resource: ['project'], operation: ['create'] } },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { resource: ['project'], operation: ['create'] } },
		options: [
			{
				displayName: 'Description',
				name: 'description',
				type: 'string',
				typeOptions: { rows: 3 },
				default: '',
			},
			{
				displayName: 'End Date',
				name: 'end_date',
				type: 'dateTime',
				typeOptions: { dateOnly: true },
				default: '',
				description: 'Must be after the start date',
			},
			externalIdField,
			statusField('Project'),
			statusReasonField,
		],
	},
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { resource: ['project'], operation: ['update'] } },
		options: [
			{
				displayName: 'Description',
				name: 'description',
				type: 'string',
				typeOptions: { rows: 3 },
				default: '',
				description: 'Up to 1000 characters',
			},
			{
				displayName: 'End Date',
				name: 'end_date',
				type: 'dateTime',
				typeOptions: { dateOnly: true },
				default: '',
				description: 'Must be after the start date. Leave empty to clear it.',
			},
			externalIdField,
			{
				displayName: 'LAANC Number',
				name: 'laanc_number',
				type: 'string',
				default: '',
				description: 'LAANC authorization number. Up to 100 characters.',
			},
			{
				displayName: 'Name',
				name: 'name',
				type: 'string',
				default: '',
				description: 'Up to 100 characters',
			},
			{
				displayName: 'Start Date',
				name: 'start_date',
				type: 'dateTime',
				typeOptions: { dateOnly: true },
				default: '',
			},
			statusField('Project'),
			statusReasonField,
		],
	},
	...paginationFields('project'),
	simplifyField('project', ['get', 'getAll']),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: { resource: ['project'], operation: ['getAll'] } },
		options: [
			{
				displayName: 'Archived',
				name: 'archived',
				type: 'boolean',
				default: true,
				description: 'Whether to return archived projects instead of the current ones',
			},
			{
				displayName: 'Status Names or IDs',
				name: 'status',
				type: 'multiOptions',
				typeOptions: { loadOptionsMethod: 'getProjectStatuses' },
				default: [],
				description:
					'Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
			},
		],
	},
];

const setArchived = (archived: boolean): ActionHandler =>
	async function (itemIndex) {
		const id = getId.call(this, 'projectId', itemIndex);
		await apiRequest.call(this, 'POST', `/v1/projects/${segment(id)}/archive`, {
			body: { archived },
			itemIndex,
		});
		return { id, archived };
	};

export const projectActions: Record<string, ActionHandler> = {
	archive: setArchived(true),
	unarchive: setArchived(false),

	async create(itemIndex) {
		const { id } = await createProject.call(
			this,
			toCreateBody({
				name: this.getNodeParameter('name', itemIndex) as string,
				start_date: this.getNodeParameter('startDate', itemIndex) as string,
				...(this.getNodeParameter('additionalFields', itemIndex, {}) as IDataObject),
			}),
			itemIndex,
		);
		return { id };
	},

	async delete(itemIndex) {
		const id = getId.call(this, 'projectId', itemIndex);
		await apiRequest.call(this, 'DELETE', `/v1/projects/${segment(id)}`, { itemIndex });
		return { deleted: true };
	},

	async get(itemIndex) {
		const id = getId.call(this, 'projectId', itemIndex);
		const project = await apiRequest.call(this, 'GET', `/v1/projects/${segment(id)}`, {
			itemIndex,
		});
		return this.getNodeParameter('simplify', itemIndex, true)
			? pick(project, SIMPLE_FIELDS)
			: project;
	},

	async getAll(itemIndex) {
		const filters = this.getNodeParameter('filters', itemIndex, {}) as IDataObject;
		const status = toList(filters.status).join(',');
		const projects = await apiRequestAllItems.call(
			this,
			'/v1/projects',
			'projects',
			{
				qs: { ...(status && { status }), ...(filters.archived === true && { archived: 'true' }) },
				itemIndex,
			},
			getLimit.call(this, itemIndex),
		);
		return this.getNodeParameter('simplify', itemIndex, true)
			? projects.map((project) => pick(project, SIMPLE_FIELDS))
			: projects;
	},

	async update(itemIndex) {
		const id = getId.call(this, 'projectId', itemIndex);
		await apiRequest.call(this, 'PATCH', `/v1/projects/${segment(id)}`, {
			body: toUpdateBody(getUpdateFields.call(this, itemIndex)),
			itemIndex,
		});
		return { id, updated: true };
	},
};

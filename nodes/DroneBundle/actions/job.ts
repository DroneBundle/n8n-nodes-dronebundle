import type { IDataObject, INodeProperties } from 'n8n-workflow';

import {
	externalIdField,
	jobField,
	jobTypeField,
	pilotsField,
	projectField,
	statusField,
	statusReasonField,
} from '../fields';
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
import { createJob, createJobWithProject } from './create';

const SIMPLE_FIELDS = [
	'id',
	'name',
	'status',
	'type',
	'priority',
	'start_date',
	'end_date',
	'latitude',
	'longitude',
	'project_id',
];

const captureTypesField: INodeProperties = {
	displayName: 'Capture Types',
	name: 'capture_types',
	type: 'multiOptions',
	options: [
		{ name: '3D Mapping', value: '3d_mapping' },
		{ name: 'Drone Inspection', value: 'drone_inspection' },
		{ name: 'Ground 360°', value: 'ground_360' },
		{ name: 'Ground Smartphone', value: 'ground_smartphone' },
		{ name: 'LiDAR Scan', value: 'lidar_scan' },
		{ name: 'Orthomosaic', value: 'orthomosaic' },
		{ name: 'Panorama', value: 'panorama' },
		{ name: 'Thermal Inspection', value: 'thermal_inspection' },
		{ name: 'Video Capture', value: 'video_capture' },
	],
	default: [],
};

const descriptionField: INodeProperties = {
	displayName: 'Description',
	name: 'description',
	type: 'string',
	typeOptions: { rows: 3 },
	default: '',
	description: 'Up to 1000 characters',
};

const flightsPerDayField: INodeProperties = {
	displayName: 'Flights per Day',
	name: 'flights_per_occurrence',
	type: 'number',
	typeOptions: { minValue: 1, maxValue: 10 },
	default: 1,
};

const inspectionNotesField: INodeProperties = {
	displayName: 'Inspection Notes',
	name: 'inspection_notes',
	type: 'string',
	typeOptions: { rows: 3 },
	default: '',
	description: 'Up to 2000 characters',
};

const latitudeField: INodeProperties = {
	displayName: 'Latitude',
	name: 'latitude',
	type: 'number',
	typeOptions: { minValue: -90, maxValue: 90, numberPrecision: 7 },
	default: 0,
	description: 'Add Longitude too',
};

const longitudeField: INodeProperties = {
	displayName: 'Longitude',
	name: 'longitude',
	type: 'number',
	typeOptions: { minValue: -180, maxValue: 180, numberPrecision: 7 },
	default: 0,
	description: 'Add Latitude too',
};

const priorityField: INodeProperties = {
	displayName: 'Priority',
	name: 'priority',
	type: 'options',
	options: [
		{ name: 'Low', value: 'low' },
		{ name: 'Medium', value: 'medium' },
		{ name: 'High', value: 'high' },
	],
	default: 'medium',
};

const intervalField: INodeProperties = {
	displayName: 'Repeat Interval',
	name: 'recurring_interval',
	type: 'number',
	typeOptions: { minValue: 1, maxValue: 365 },
	default: 1,
	description: 'For example 2 to repeat every 2 weeks. Not used with Flexible.',
};

const FREQUENCIES = [
	{ name: 'Day', value: 'daily' },
	{ name: 'Flexible', value: 'flexible' },
	{ name: 'Month', value: 'monthly' },
	{ name: 'Week', value: 'weekly' },
	{ name: 'Year', value: 'yearly' },
];

const PATTERNS = [
	{ name: 'One Time', value: 'one_time' },
	{ name: 'Recurring', value: 'recurring' },
];

const WEEKDAYS = [
	{ name: 'Monday', value: 1 },
	{ name: 'Tuesday', value: 2 },
	{ name: 'Wednesday', value: 3 },
	{ name: 'Thursday', value: 4 },
	{ name: 'Friday', value: 5 },
	{ name: 'Saturday', value: 6 },
	{ name: 'Sunday', value: 0 },
];

const weeksOfMonthField: INodeProperties = {
	displayName: 'Weeks of the Month',
	name: 'weeks_of_month',
	type: 'multiOptions',
	options: [
		{ name: 'First', value: 1 },
		{ name: 'Second', value: 2 },
		{ name: 'Third', value: 3 },
		{ name: 'Fourth', value: 4 },
		{ name: 'Last', value: -1 },
	],
	default: [],
	description: 'For jobs that repeat every month',
};

export const jobProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['job'] } },
		options: [
			{
				name: 'Assign Pilots',
				value: 'assignPilots',
				description: 'Assign pilots to every flight of a job',
				action: 'Assign pilots to job',
			},
			{
				name: 'Create',
				value: 'create',
				description: 'Create a new job',
				action: 'Create job',
			},
			{
				name: 'Delete',
				value: 'delete',
				description: 'Delete a job permanently',
				action: 'Delete job',
			},
			{
				name: 'Get',
				value: 'get',
				description: 'Retrieve a job',
				action: 'Get job',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Retrieve a list of jobs',
				action: 'Get many jobs',
			},
			{
				name: 'Unassign Pilots',
				value: 'unassignPilots',
				description: 'Remove pilots from every flight of a job',
				action: 'Unassign pilots from job',
			},
			{
				name: 'Update',
				value: 'update',
				description: 'Update a job',
				action: 'Update job',
			},
		],
		default: 'create',
	},
	{
		displayName: 'Add To',
		name: 'addTo',
		type: 'options',
		required: true,
		options: [
			{
				name: 'Existing Project',
				value: 'existingProject',
				description: 'Add the job to a project you already have',
			},
			{
				name: 'New Project With the Same Name',
				value: 'newProject',
				description: 'Give the job its own project. Use this if your workspace has Jobs only.',
			},
		],
		default: 'existingProject',
		description: 'Where the new job goes',
		displayOptions: { show: { resource: ['job'], operation: ['create'] } },
	},
	projectField({
		required: true,
		displayOptions: {
			show: { resource: ['job'], operation: ['create'], addTo: ['existingProject'] },
		},
	}),
	projectField({
		required: true,
		displayOptions: {
			show: {
				resource: ['job'],
				operation: ['assignPilots', 'delete', 'get', 'unassignPilots', 'update'],
			},
		},
	}),
	jobField({
		required: true,
		displayOptions: {
			show: {
				resource: ['job'],
				operation: ['assignPilots', 'delete', 'get', 'unassignPilots', 'update'],
			},
		},
	}),
	pilotsField({
		required: true,
		displayOptions: {
			show: { resource: ['job'], operation: ['assignPilots', 'unassignPilots'] },
		},
	}),
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Roof inspection building A',
		description: 'Up to 100 characters',
		displayOptions: { show: { resource: ['job'], operation: ['create'] } },
	},
	jobTypeField({
		required: true,
		displayOptions: { show: { resource: ['job'], operation: ['create'] } },
	}),
	{
		displayName: 'Start Date',
		name: 'startDate',
		type: 'dateTime',
		typeOptions: { dateOnly: true },
		required: true,
		default: '',
		description: 'Cannot be more than 6 months ago',
		displayOptions: { show: { resource: ['job'], operation: ['create'] } },
	},
	{
		displayName: 'Schedule',
		name: 'jobPattern',
		type: 'options',
		required: true,
		options: PATTERNS,
		default: 'one_time',
		description: 'Whether the job happens once or repeats',
		displayOptions: { show: { resource: ['job'], operation: ['create'] } },
	},
	{
		displayName: 'Repeat Every',
		name: 'frequency',
		type: 'options',
		required: true,
		options: FREQUENCIES,
		default: 'weekly',
		displayOptions: {
			show: { resource: ['job'], operation: ['create'], jobPattern: ['recurring'] },
		},
	},
	{
		displayName: 'On These Days',
		name: 'weekdays',
		type: 'multiOptions',
		required: true,
		options: WEEKDAYS,
		default: [],
		displayOptions: {
			show: {
				resource: ['job'],
				operation: ['create'],
				jobPattern: ['recurring'],
				frequency: ['weekly', 'monthly'],
			},
		},
	},
	{
		displayName: 'Repeat Options',
		name: 'repeatOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: {
			show: { resource: ['job'], operation: ['create'], jobPattern: ['recurring'] },
		},
		options: [flightsPerDayField, intervalField, weeksOfMonthField],
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { resource: ['job'], operation: ['create'] } },
		options: [
			captureTypesField,
			descriptionField,
			{
				displayName: 'End Date',
				name: 'end_date',
				type: 'dateTime',
				typeOptions: { dateOnly: true },
				default: '',
			},
			externalIdField,
			inspectionNotesField,
			latitudeField,
			longitudeField,
			priorityField,
			statusField('Job'),
			statusReasonField,
		],
	},
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { resource: ['job'], operation: ['update'] } },
		options: [
			captureTypesField,
			descriptionField,
			{
				displayName: 'End Date',
				name: 'end_date',
				type: 'dateTime',
				typeOptions: { dateOnly: true },
				default: '',
				description: 'Leave empty to clear it',
			},
			externalIdField,
			flightsPerDayField,
			inspectionNotesField,
			jobTypeField(),
			latitudeField,
			longitudeField,
			{
				displayName: 'Name',
				name: 'name',
				type: 'string',
				default: '',
				description: 'Up to 100 characters',
			},
			{
				displayName: 'On These Days',
				name: 'selected_days_of_week',
				type: 'multiOptions',
				options: WEEKDAYS,
				default: [],
				description: 'For recurring jobs. Changing it plans the flights again.',
			},
			priorityField,
			{
				displayName: 'Repeat Every',
				name: 'recurring_frequency',
				type: 'options',
				options: FREQUENCIES,
				default: 'weekly',
				description: 'For recurring jobs. Changing it plans the flights again.',
			},
			intervalField,
			{
				displayName: 'Schedule',
				name: 'job_pattern',
				type: 'options',
				options: PATTERNS,
				default: 'one_time',
				description:
					'Whether the job happens once or repeats. Changing it plans the flights again.',
			},
			{
				displayName: 'Start Date',
				name: 'start_date',
				type: 'dateTime',
				typeOptions: { dateOnly: true },
				default: '',
				description: 'Cannot be more than 6 months ago',
			},
			statusField('Job'),
			statusReasonField,
			weeksOfMonthField,
		],
	},
	...paginationFields('job'),
	simplifyField('job', ['get', 'getAll']),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: { resource: ['job'], operation: ['getAll'] } },
		options: [
			{
				displayName: 'Exclude Completed',
				name: 'excludeCompleted',
				type: 'boolean',
				default: true,
				description: 'Whether to leave out completed jobs',
			},
			projectField(),
		],
	},
];

const changePilots = (path: 'assign' | 'unassign'): ActionHandler =>
	async function (itemIndex) {
		const projectId = getId.call(this, 'projectId', itemIndex);
		const jobId = getId.call(this, 'jobId', itemIndex);
		return await apiRequest.call(
			this,
			'POST',
			`/v1/projects/${segment(projectId)}/jobs/${segment(jobId)}/${path}`,
			{ body: { pilots: toList(this.getNodeParameter('pilots', itemIndex)) }, itemIndex },
		);
	};

export const jobActions: Record<string, ActionHandler> = {
	assignPilots: changePilots('assign'),
	unassignPilots: changePilots('unassign'),

	async create(itemIndex) {
		const pattern = this.getNodeParameter('jobPattern', itemIndex) as string;
		const recurring = pattern === 'recurring';
		const frequency = recurring ? (this.getNodeParameter('frequency', itemIndex) as string) : '';
		const repeatsOnDays = ['weekly', 'monthly'].includes(frequency);

		const job = toCreateBody({
			name: this.getNodeParameter('name', itemIndex) as string,
			type: this.getNodeParameter('type', itemIndex) as string,
			start_date: this.getNodeParameter('startDate', itemIndex) as string,
			job_pattern: pattern,
			...(this.getNodeParameter('additionalFields', itemIndex, {}) as IDataObject),
			...(recurring && {
				recurring_frequency: frequency,
				...(this.getNodeParameter('repeatOptions', itemIndex, {}) as IDataObject),
			}),
			...(repeatsOnDays && {
				selected_days_of_week: this.getNodeParameter('weekdays', itemIndex, []) as number[],
			}),
		});

		return this.getNodeParameter('addTo', itemIndex, 'existingProject') === 'newProject'
			? await createJobWithProject.call(this, job, itemIndex)
			: await createJob.call(this, getId.call(this, 'projectId', itemIndex), job, itemIndex);
	},

	async delete(itemIndex) {
		const projectId = getId.call(this, 'projectId', itemIndex);
		const jobId = getId.call(this, 'jobId', itemIndex);
		await apiRequest.call(
			this,
			'DELETE',
			`/v1/projects/${segment(projectId)}/jobs/${segment(jobId)}`,
			{ itemIndex },
		);
		return { deleted: true };
	},

	async get(itemIndex) {
		const projectId = getId.call(this, 'projectId', itemIndex);
		const jobId = getId.call(this, 'jobId', itemIndex);
		const job = await apiRequest.call(
			this,
			'GET',
			`/v1/projects/${segment(projectId)}/jobs/${segment(jobId)}`,
			{ itemIndex },
		);
		return this.getNodeParameter('simplify', itemIndex, true) ? pick(job, SIMPLE_FIELDS) : job;
	},

	async getAll(itemIndex) {
		const filters = this.getNodeParameter(
			'filters',
			itemIndex,
			{},
			{
				extractValue: true,
			},
		) as IDataObject;
		const excludeCompleted = filters.excludeCompleted === true;
		const project = filters.projectId as IDataObject | string | undefined;
		const projectId = String((typeof project === 'object' ? project?.value : project) ?? '').trim();

		const jobs = await apiRequestAllItems.call(
			this,
			projectId ? `/v1/projects/${segment(projectId)}/jobs` : '/v1/jobs',
			'jobs',
			{
				qs: projectId ? {} : { limit: 100, ...(excludeCompleted && { excludeCompleted: 'true' }) },
				itemIndex,
			},
			getLimit.call(this, itemIndex),
			(job) => !excludeCompleted || (job.status !== 'completed' && !job.completed_at),
		);
		return this.getNodeParameter('simplify', itemIndex, true)
			? jobs.map((job) => pick(job, SIMPLE_FIELDS))
			: jobs;
	},

	async update(itemIndex) {
		const projectId = getId.call(this, 'projectId', itemIndex);
		const jobId = getId.call(this, 'jobId', itemIndex);
		await apiRequest.call(
			this,
			'PATCH',
			`/v1/projects/${segment(projectId)}/jobs/${segment(jobId)}`,
			{
				body: toUpdateBody(getUpdateFields.call(this, itemIndex)),
				itemIndex,
			},
		);
		return { id: jobId, project_id: projectId, updated: true };
	},
};
